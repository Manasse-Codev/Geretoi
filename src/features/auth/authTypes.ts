import type { User } from 'firebase/auth';

export type AuthErrorCode =
  | 'offline'
  | 'networkUnavailable'
  | 'providerUnavailable'
  | 'unknown';

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  errorMessage: string | null;
  retry: () => void;
}
