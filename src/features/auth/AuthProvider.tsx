import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { FirebaseError } from 'firebase/app';
import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { fr } from '@/i18n/fr';
import { AuthContext } from '@/features/auth/authContext';
import { auth } from '@/lib/firebase';
import { continueAnonymously } from '@/features/auth/authService';
import type { AuthContextValue, AuthErrorCode } from '@/features/auth/authTypes';
import type { UserPreferences } from '@/types/models';

const defaultPreferences: UserPreferences = {
  theme: 'auto',
  language: 'fr',
  firstDayOfWeek: 'monday',
  timeFormat: '24h',
  density: 'comfortable',
};

function toAuthErrorCode(error: unknown): AuthErrorCode {
  const code = error instanceof FirebaseError ? error.code : '';
  if (typeof navigator !== 'undefined' && !navigator.onLine && ['auth/network-request-failed', 'unavailable', 'deadline-exceeded'].includes(code)) return 'offline';
  if (code === 'auth/operation-not-allowed') return 'providerUnavailable';
  if (['auth/network-request-failed', 'unavailable', 'deadline-exceeded'].includes(code)) return 'networkUnavailable';
  return 'unknown';
}

async function ensureProfileExists(uid: string): Promise<void> {
  const [{ doc, getDocFromCache, runTransaction }, { firestore }] = await Promise.all([
    import('firebase/firestore'), import('@/lib/firestore'),
  ]);
  const profileRef = doc(firestore, 'users', uid, 'profile', 'preferences');
  try {
    const cachedProfile = await getDocFromCache(profileRef);
    if (cachedProfile.exists()) return;
  } catch {
    // A cache miss is expected on a first connection; the transaction below checks the server.
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  await runTransaction(firestore, async (transaction) => {
    const profileSnapshot = await transaction.get(profileRef);
    if (!profileSnapshot.exists()) transaction.set(profileRef, defaultPreferences);
  });
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AuthErrorCode | null>(null);

  const reportError = useCallback((caught: unknown) => setError(toAuthErrorCode(caught)), []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(
      auth,
      (currentUser) => {
        if (!active) return;
        if (currentUser) {
          setUser(currentUser);
          setLoading(false);
          setError(null);
          return;
        }
        setLoading(true);
        void continueAnonymously().catch((caught: unknown) => {
          if (!active) return;
          setError(toAuthErrorCode(caught));
          setLoading(false);
        });
      },
      (caught) => {
        if (!active) return;
        setError(toAuthErrorCode(caught));
        setLoading(false);
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [reportError]);

  const retry = useCallback(() => {
    setLoading(true);
    setError(null);
    void continueAnonymously().catch((caught: unknown) => {
      setError(toAuthErrorCode(caught));
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [retry]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const ensure = () => {
      void ensureProfileExists(user.uid).catch((caught: unknown) => {
        if (active) reportError(caught);
      });
    };
    ensure();
    window.addEventListener('online', ensure);
    return () => {
      active = false;
      window.removeEventListener('online', ensure);
    };
  }, [reportError, user]);

  const authenticatedUid = user?.uid;
  useEffect(() => {
    if (!authenticatedUid) return;
    void Promise.all([import('@/features/tasks/taskRepository'), import('@/features/tasks/dataErrors')])
      .then(([repository, errors]) => repository.purgeExpiredTasks(authenticatedUid)
        .catch((caught: unknown) => {
          if (import.meta.env.DEV) console.error(fr.data.errors[errors.toDataError(caught).code]);
        }));
  }, [authenticatedUid]);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    loading,
    errorMessage: error ? (fr.auth.errors[error] ?? fr.auth.errors.unknown) : null,
    retry,
  }), [error, loading, retry, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
