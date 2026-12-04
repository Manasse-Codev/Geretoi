import { Outlet } from 'react-router-dom';
import { Button } from '@/components/Button';
import { useAuth } from '@/features/auth/useAuth';
import { fr } from '@/i18n/fr';

export function AuthGate() {
  const { user, loading, errorMessage, retry } = useAuth();
  if (loading) {
    return <main className="auth-loading" role="status"><span className="auth-loading__mark" aria-hidden="true" />{fr.auth.loading}</main>;
  }
  if (!user) return <main className="auth-loading" role="alert">{errorMessage ?? fr.auth.errors.unknown}<Button onClick={retry}>{fr.actions.retry}</Button></main>;
  return <Outlet />;
}
