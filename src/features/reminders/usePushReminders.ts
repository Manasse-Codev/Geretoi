import { useCallback, useEffect, useState } from 'react';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import { firebaseApp, firebaseConfig } from '@/lib/firebase';
import { firestore } from '@/lib/firestore';
import { useAuth } from '@/features/auth/useAuth';

function isIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function isInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && (navigator as Navigator & { standalone?: boolean }).standalone === true);
}
function deviceId() {
  const key = 'dayflow.push.device-id';
  let value = localStorage.getItem(key);
  if (!value) { value = crypto.randomUUID(); localStorage.setItem(key, value); }
  return value;
}

export function usePushReminders() {
  const { user } = useAuth();
  const [available, setAvailable] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void isSupported().then((supported) => {
      const allowed = supported && 'Notification' in window && Notification.permission !== 'denied' &&
        'serviceWorker' in navigator && window.isSecureContext &&
        (!isIOS() || isInstalled()) && Boolean(import.meta.env.VITE_FIREBASE_VAPID_KEY && firebaseConfig.messagingSenderId) && Boolean(user);
      if (active) setAvailable(allowed);
      if (allowed && user) {
        const id = deviceId();
        void getDoc(doc(firestore, 'users', user.uid, 'notificationTokens', id)).then((snapshot) => {
          if (active) setEnabled(snapshot.exists() && snapshot.data().enabled === true);
        }).catch(() => undefined);
      }
    }).catch(() => { if (active) setAvailable(false); });
    return () => { active = false; };
  }, [user]);

  const enable = useCallback(async () => {
    if (!user || !available || busy) return;
    setBusy(true); setError(false);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { setAvailable(false); return; }
      const appBase = import.meta.env.BASE_URL;
      const config = encodeURIComponent(JSON.stringify(firebaseConfig));
      const registration = await navigator.serviceWorker.register(`${appBase}firebase-messaging-sw.js?config=${config}`, { scope: `${appBase}__firebase_messaging__/` });
      const messaging = getMessaging(firebaseApp);
      const token = await getToken(messaging, { vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration });
      if (!token) throw new Error('permission');
      const id = deviceId();
      const reference = doc(firestore, 'users', user.uid, 'notificationTokens', id);
      const previous = await getDoc(reference);
      await setDoc(reference, { token, enabled: true, ...(previous.exists() ? {} : { createdAt: serverTimestamp() }), updatedAt: serverTimestamp() }, { merge: true });
      setEnabled(true);
    } catch { setError(true); }
    finally { setBusy(false); }
  }, [available, busy, user]);

  const disable = useCallback(async () => {
    if (!user || busy) return;
    setBusy(true); setError(false);
    try {
      const id = deviceId();
      await deleteToken(getMessaging(firebaseApp)).catch(() => false);
      await deleteDoc(doc(firestore, 'users', user.uid, 'notificationTokens', id));
      setEnabled(false);
    } catch { setError(true); }
    finally { setBusy(false); }
  }, [busy, user]);

  return { available, enabled, busy, error, enable, disable };
}
