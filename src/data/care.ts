import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { currentUid, useSession } from './session';
import { cleanTargets, type GlucoseTargets, type GlucoseUnit } from '../domain/glucose';

/** The user's glucose unit and doctor-given target ranges (owner-only settings/glucose). */
export interface GlucoseSettings {
  unit: GlucoseUnit;
  targets: GlucoseTargets;
}

export function useGlucoseSettings(): GlucoseSettings & { loading: boolean } {
  const uid = useSession((s) => s.user?.uid);
  const country = useSession((s) => s.profile?.country);
  // mmol/L is the usual unit in the UK, Canada and Australia; mg/dL in India, the US and most other countries.
  const fallback: GlucoseUnit = ['GB', 'CA', 'AU', 'NZ', 'IE'].includes(country ?? '') ? 'mmol' : 'mgdl';
  const [s, setS] = useState<GlucoseSettings & { loading: boolean }>({ unit: fallback, targets: {}, loading: true });
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db(), `users/${uid}/settings/glucose`),
      (snap) => {
        const d = snap.data() ?? {};
        setS({ unit: d.unit === 'mmol' || d.unit === 'mgdl' ? d.unit : fallback, targets: cleanTargets((d.targets ?? {}) as GlucoseTargets), loading: false });
      },
      () => setS((p) => ({ ...p, loading: false })),
    );
  }, [uid, fallback]);
  return s;
}

export const saveGlucoseSettings = (s: GlucoseSettings) =>
  setDoc(doc(db(), `users/${currentUid()}/settings/glucose`), { unit: s.unit, targets: cleanTargets(s.targets), updatedAt: serverTimestamp() });
