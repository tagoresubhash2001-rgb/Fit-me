import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useSession } from './session';

export interface InboxItem {
  id: string;
  kind: string;
  /** Reminder category for kind 'local' (water, medication ...). */
  category?: string;
  title: Record<string, string>;
  body: Record<string, string>;
  createdAt: number | null;
  /** When this device showed a reminder (kind 'local'). */
  shownAt?: number;
  readAt: number | null;
}

/** The member's inbox (admin messages, support replies, reminders), newest first, live. */
export function useInbox(): InboxItem[] {
  const uid = useSession((s) => s.user?.uid);
  const [items, setItems] = useState<InboxItem[]>([]);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      query(collection(db(), `users/${uid}/inbox`), orderBy('createdAt', 'desc'), limit(50)),
      (snap) =>
        setItems(
          snap.docs.map((d) => {
            const x = d.data();
            return { id: d.id, kind: String(x.kind ?? 'admin'), ...(typeof x.category === 'string' ? { category: x.category } : {}), ...(x.shownAt?.toMillis ? { shownAt: x.shownAt.toMillis() } : {}), title: x.title ?? {}, body: x.body ?? {}, createdAt: x.createdAt?.toMillis?.() ?? null, readAt: x.readAt?.toMillis?.() ?? null };
          }),
        ),
      () => setItems([]),
    );
  }, [uid]);
  return items;
}

export const markRead = (uid: string, id: string) => updateDoc(doc(db(), `users/${uid}/inbox/${id}`), { readAt: serverTimestamp() });
export const removeInboxItem = (uid: string, id: string) => deleteDoc(doc(db(), `users/${uid}/inbox/${id}`));

/** Marks every unread message as read in one write. */
export async function markAllRead(uid: string, items: InboxItem[]) {
  const unread = items.filter((i) => !i.readAt);
  if (!unread.length) return;
  const batch = writeBatch(db());
  for (const i of unread) batch.update(doc(db(), `users/${uid}/inbox/${i.id}`), { readAt: serverTimestamp() });
  await batch.commit();
}

/** Deletes every message shown (the person asked to clear the list). */
export async function clearInbox(uid: string, items: InboxItem[]) {
  const batch = writeBatch(db());
  for (const i of items) batch.delete(doc(db(), `users/${uid}/inbox/${i.id}`));
  await batch.commit();
}

/**
 * Keeps a reminder that this device really showed, so it can be found again in the notification list. The id is
 * fixed per reminder and time, and Security Rules allow create only, so the same reminder is never stored twice.
 * Nothing is written for a reminder that was only scheduled.
 */
export async function recordShownReminder(uid: string, r: { key: string; category: string; title: string; body: string; shownAt: number; language: string }) {
  const at = Math.min(r.shownAt, Date.now() - 1000);
  const id = `local-${r.key.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80)}-${Math.floor(at / 60000)}`;
  await setDoc(doc(db(), `users/${uid}/inbox/${id}`), {
    kind: 'local',
    category: r.category.slice(0, 30),
    title: { [r.language]: r.title.slice(0, 200) },
    body: { [r.language]: r.body.slice(0, 500) },
    createdAt: serverTimestamp(),
    shownAt: Timestamp.fromMillis(at),
    readAt: null,
  }).catch(() => undefined); // already stored (an update is refused by the rules) or offline: nothing to do
}
