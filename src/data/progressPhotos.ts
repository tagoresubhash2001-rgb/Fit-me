import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, storage } from '../lib/firebase';
import { prepareImage } from '../lib/image';
import { isNative, platform } from '../lib/platform';
import type { BaseRecord } from '../domain/models';
import { createRecord, newId, softDelete, restore } from './records';
import { NativeNotify } from './notify';
import { currentUid, useSession } from './session';

/**
 * Private progress photos (PRD module 9 and section 11). Files: Storage users/{uid}/progressPhotos/{id}.jpg, readable
 * only by the owner (storage.rules); records: users/{uid}/progressPhotos/{id}. Photos are loaded with the user's
 * sign-in (never a shareable link), are never sent to analytics, are blurred until tapped when the user wants that,
 * and the screen is protected from screenshots on Android. Included in the data export, removed by account deletion.
 */
export const POSES = ['front', 'side', 'back'] as const;
export type Pose = (typeof POSES)[number];

export type ProgressPhoto = BaseRecord & {
  pose: Pose;
  path: string;
  width: number;
  height: number;
  bytes: number;
  weightKg: number | null;
};

export async function saveProgressPhoto(file: Blob, o: { pose: Pose; date: string; weightKg: number | null }): Promise<string> {
  const uid = currentUid();
  const id = newId('progressPhotos');
  const img = await prepareImage(file, { maxSide: 1600, quality: 0.82 });
  const path = `users/${uid}/progressPhotos/${id}.jpg`;
  const { ref, uploadBytes } = await import('firebase/storage');
  await uploadBytes(ref(await storage(), path), img.blob, { contentType: 'image/jpeg', cacheControl: 'private, max-age=0, no-store' });
  await createRecord('progressPhotos', { pose: o.pose, path, width: img.width, height: img.height, bytes: img.blob.size, weightKg: o.weightKg }, { id, date: o.date });
  return id;
}

/** Deleting hides the photo at once (undo stays possible for a few seconds); the file is removed after that. */
export function deleteProgressPhoto(p: ProgressPhoto): { undo: () => void } {
  void softDelete('progressPhotos', p.id);
  const timer = setTimeout(() => void purgeProgressPhoto(p), 8000);
  return {
    undo: () => {
      clearTimeout(timer);
      void restore('progressPhotos', p.id);
    },
  };
}

async function purgeProgressPhoto(p: Pick<ProgressPhoto, 'id' | 'path'>) {
  const uid = currentUid();
  const { ref, deleteObject } = await import('firebase/storage');
  await deleteObject(ref(await storage(), p.path)).catch((e: { code?: string }) => {
    if (e?.code !== 'storage/object-not-found') throw e;
  });
  await deleteDoc(doc(db(), `users/${uid}/progressPhotos/${p.id}`));
}

/** All progress photos, newest first; deleted ones whose file is still there are removed now. */
export function useProgressPhotos(): { rows: ProgressPhoto[]; loading: boolean; error: boolean } {
  const uid = useSession((s) => s.user?.uid);
  const [state, setState] = useState<{ rows: ProgressPhoto[]; loading: boolean; error: boolean }>({ rows: [], loading: true, error: false });
  useEffect(() => {
    if (!uid) return;
    let purged = false;
    return onSnapshot(
      query(collection(db(), `users/${uid}/progressPhotos`), orderBy('date', 'desc'), limit(300)),
      (snap) => {
        const all = snap.docs.map((d) => d.data() as ProgressPhoto);
        setState({ rows: all.filter((p) => p.status !== 'deleted'), loading: false, error: false });
        // Left over from a delete whose undo window ended while the app was closed.
        if (!purged && !snap.metadata.fromCache) {
          purged = true;
          for (const p of all) if (p.status === 'deleted') void purgeProgressPhoto(p).catch(() => undefined);
        }
      },
      () => setState({ rows: [], loading: false, error: true }),
    );
  }, [uid]);
  return state;
}

const urls = new Map<string, Promise<string>>();

/** Object URL for a photo, downloaded with the user's sign-in (owner-only rule). Cached for the session. */
export function usePhotoUrl(path: string | null): { url: string | null; error: boolean } {
  const [s, setS] = useState<{ url: string | null; error: boolean }>({ url: null, error: false });
  useEffect(() => {
    if (!path) return;
    let alive = true;
    let p = urls.get(path);
    if (!p) {
      p = (async () => {
        const { ref, getBlob } = await import('firebase/storage');
        return URL.createObjectURL(await getBlob(ref(await storage(), path)));
      })();
      urls.set(path, p);
      p.catch(() => urls.delete(path));
    }
    p.then((url) => alive && setS({ url, error: false })).catch(() => alive && setS({ url: null, error: true }));
    return () => {
      alive = false;
    };
  }, [path]);
  return s;
}

/** Sign-out: forget downloaded photos. */
export function clearPhotoCache() {
  urls.forEach((p) => void p.then((u) => URL.revokeObjectURL(u)).catch(() => undefined));
  urls.clear();
}

/** Blur photos until tapped (default on). users/{uid}/settings/privacy. */
export function usePhotoPrivacy(): { blur: boolean; setBlur: (v: boolean) => Promise<void> } {
  const uid = useSession((s) => s.user?.uid);
  const [blur, set] = useState(true);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db(), `users/${uid}/settings/privacy`), (s) => set(s.data()?.blurProgressPhotos !== false), () => undefined);
  }, [uid]);
  return { blur, setBlur: (v) => setDoc(doc(db(), `users/${currentUid()}/settings/privacy`), { blurProgressPhotos: v, updatedAt: serverTimestamp() }, { merge: true }) };
}

/** Android: block screenshots and the recent-apps preview while private photos are on screen. */
export function useSecureScreen(on: boolean) {
  useEffect(() => {
    if (!on || !isNative() || platform() !== 'android') return;
    void NativeNotify.secureScreen({ on: true }).catch(() => undefined);
    return () => void NativeNotify.secureScreen({ on: false }).catch(() => undefined);
  }, [on]);
}
