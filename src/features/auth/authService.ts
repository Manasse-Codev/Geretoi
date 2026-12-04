import { signInAnonymously } from 'firebase/auth';
import { auth } from '@/lib/firebase';

let anonymousSignIn: Promise<void> | null = null;
export function continueAnonymously(): Promise<void> {
  if (auth.currentUser) return Promise.resolve();
  if (!anonymousSignIn) {
    anonymousSignIn = signInAnonymously(auth)
      .then(() => undefined)
      .finally(() => { anonymousSignIn = null; });
  }
  return anonymousSignIn;
}
