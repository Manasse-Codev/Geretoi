import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Clock3, Moon, Settings, Sun, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BottomNav, type BottomNavTab } from '@/components/BottomNav';
import { Button } from '@/components/Button';
import { Logo } from '@/components/Logo';
import { RetryNotice } from '@/components/RetryNotice';
import { SyncIndicator } from '@/components/SyncIndicator';
import { InstallCard } from '@/features/install/InstallCard';
import { InstallGuideSheet } from '@/features/install/InstallGuideSheet';
import { InstallPromptProvider } from '@/features/install/InstallPromptProvider';
import { useInstallPrompt } from '@/features/install/useInstallPrompt';
import { InstallToast } from '@/features/install/InstallToast';
import { usePreferences } from '@/features/settings/usePreferences';
import { useAuth } from '@/features/auth/useAuth';
import { preloadPrimaryRoutes } from '@/app/router';
import { fr } from '@/i18n/fr';
import { hasPendingUnsavedChanges } from '@/lib/unsavedChanges';
import { WelcomeDialog } from '@/components/WelcomeDialog';
import { firebaseApp } from '@/lib/firebase';
import { getMessaging, isSupported, onMessage } from 'firebase/messaging';

export function AppLayout() {
  return <InstallPromptProvider><AppLayoutContent /></InstallPromptProvider>;
}

function AppLayoutContent() {
  const location = useLocation(); const navigate = useNavigate(); const { user } = useAuth(); const { preferences, update, error: preferencesError, retry: retryPreferences, loading: preferencesLoading } = usePreferences();
  const install = useInstallPrompt();
  const isTaskForm = location.pathname === '/new' || location.pathname.startsWith('/edit/');
  const isSettingsPage = location.pathname === '/settings';
  const prefersReducedMotion = useReducedMotion() ?? false;
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const taskFormOpenerRef = useRef<HTMLElement | null>(null);
  const taskFormOpenerSelectorRef = useRef<string | null>(null);
  const restoreTaskFormFocusRef = useRef(false);
  const isTaskFormRef = useRef(isTaskForm);
  isTaskFormRef.current = isTaskForm;
  const previousPath = useRef(location.pathname);
  const [pulseKey, setPulseKey] = useState(0);
  const [pushToast, setPushToast] = useState<{ title: string; body: string } | null>(null);
  const [welcomeOpen, setWelcomeOpen] = useState(() => {
    try { return localStorage.getItem('dayflow-welcome-seen') !== 'true'; } catch { return true; }
  });
  const [isEditingText, setIsEditingText] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
    document.documentElement.dataset.timeFormat = preferences.timeFormat;
    document.documentElement.dataset.density = preferences.density;
  }, [preferences.density, preferences.theme, preferences.timeFormat]);
  useEffect(() => {
    const onTaskCreated = () => setPulseKey((value) => value + 1);
    window.addEventListener('dayflow:task-created', onTaskCreated);
    return () => window.removeEventListener('dayflow:task-created', onTaskCreated);
  }, []);
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let timer = 0;
    void isSupported().then((supported) => {
      if (supported && 'Notification' in window && Notification.permission === 'granted') unsubscribe = onMessage(getMessaging(firebaseApp), (payload) => {
        setPushToast({ title: payload.data?.title ?? payload.notification?.title ?? 'Rappel', body: payload.data?.body ?? payload.notification?.body ?? 'Une tâche vous attend.' });
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setPushToast(null), 6000);
      });
    }).catch(() => undefined);
    return () => { unsubscribe?.(); window.clearTimeout(timer); };
  }, []);
  useEffect(() => {
    const isEditingElement = (element: Element | null) => element instanceof HTMLElement &&
      element.matches('input:not([type="button"]):not([type="submit"]):not([type="checkbox"]), textarea, select, [contenteditable="true"]');
    const hasTextDraft = () => [...document.querySelectorAll<HTMLInputElement>('input[type="text"], input[type="search"], input[type="email"], textarea')]
      .some((input) => input.value.trim().length > 0);
    const updateEditingState = (event: Event) => {
      if (event.type === 'focusin') setIsEditingText(event.target instanceof Element && isEditingElement(event.target));
      else if (event.type === 'input') setIsEditingText(true);
      else if (event.type === 'focusout') window.setTimeout(() => {
        const active = document.activeElement;
        setIsEditingText(isEditingElement(active) || hasTextDraft());
      }, 0);
    };
    document.addEventListener('focusin', updateEditingState);
    document.addEventListener('focusout', updateEditingState);
    document.addEventListener('input', updateEditingState);
    return () => {
      document.removeEventListener('focusin', updateEditingState);
      document.removeEventListener('focusout', updateEditingState);
      document.removeEventListener('input', updateEditingState);
    };
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const hasDraft = [...document.querySelectorAll<HTMLInputElement>('input[type="text"], input[type="search"], input[type="email"], textarea')]
        .some((input) => input.value.trim().length > 0);
      setIsEditingText(hasDraft);
    }, 360);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);
  useEffect(() => {
    const rememberOpener = (event: MouseEvent) => {
      if (isTaskFormRef.current || !(event.target instanceof Element)) return;
      const control = event.target.closest<HTMLElement>('button, a[href]');
      if (control) {
        taskFormOpenerRef.current = control;
        taskFormOpenerSelectorRef.current = control.hasAttribute('data-task-create-trigger')
          ? '[data-task-create-trigger]'
          : control.dataset.taskEditTrigger
            ? `[data-task-edit-trigger="${CSS.escape(control.dataset.taskEditTrigger)}"]`
            : null;
      }
    };
    document.addEventListener('click', rememberOpener, true);
    return () => document.removeEventListener('click', rememberOpener, true);
  }, []);
  useEffect(() => {
    if ((previousPath.current === '/new' || previousPath.current.startsWith('/edit/')) && location.pathname !== '/new' && !location.pathname.startsWith('/edit/')) {
      restoreTaskFormFocusRef.current = true;
    }
    previousPath.current = location.pathname;
  }, [location.pathname]);
  function restoreTaskFormFocus() {
    if (!restoreTaskFormFocusRef.current) return;
    restoreTaskFormFocusRef.current = false;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      const matchingOpener = taskFormOpenerSelectorRef.current
        ? document.querySelector<HTMLElement>(taskFormOpenerSelectorRef.current)
        : null;
      const opener = matchingOpener ?? taskFormOpenerRef.current;
      if (opener?.isConnected) opener.focus();
      else addButtonRef.current?.focus();
      taskFormOpenerRef.current = null;
      taskFormOpenerSelectorRef.current = null;
    }));
  }
  useEffect(() => {
    if (!user) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number } }).connection;
    if (connection?.saveData || connection?.effectiveType === 'slow-2g' || connection?.effectiveType === '2g' || (connection?.downlink !== undefined && connection.downlink < 0.5)) return;
    const hasIdleCallback = 'requestIdleCallback' in window;
    const idle = hasIdleCallback
      ? window.requestIdleCallback(() => { void preloadPrimaryRoutes(); })
      : window.setTimeout(() => { void preloadPrimaryRoutes(); }, 1200);
    return () => {
      if (hasIdleCallback) window.cancelIdleCallback?.(idle as number);
      else window.clearTimeout(idle as number);
    };
  }, [user]);
  const active: BottomNavTab = location.pathname.startsWith('/planner') ? 'planner' : location.pathname.startsWith('/lists') ? 'lists' : location.pathname.startsWith('/stats') || location.pathname.startsWith('/history') || location.pathname.startsWith('/trash') ? 'stats' : 'today';
  const toggleTheme = () => void update({ theme: preferences.theme === 'dark' ? 'light' : 'dark' }).catch(() => undefined);

  function requestCreateTask() { navigate('/new'); }

  return <div className="app-shell">
    {!isTaskForm && <header className="app-topbar">
      <Link aria-label="DayFlow, accueil" className="app-brand" to="/"><Logo size="sm" /></Link>
      <SyncIndicator />
      <nav aria-label="Liens secondaires" className="app-topbar__actions">
        <Button aria-label={fr.pages.history} onClick={() => navigate('/history')}><Clock3 size={18} /><span className="desktop-label">{fr.pages.history}</span></Button>
        <Button aria-label={preferences.theme === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre'} onClick={toggleTheme}><span className="theme-toggle__icon">{preferences.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</span><span className="desktop-label">Thème</span></Button>
        <Button aria-label={fr.pages.settings} onClick={() => navigate('/settings')}><Settings size={18} /><span className="desktop-label">{fr.pages.settings}</span></Button>
      </nav>
    </header>}
    {isTaskForm && <div className="app-sync--form"><SyncIndicator /></div>}
    {preferencesError && <div className="page-content"><RetryNotice loading={preferencesLoading} message={fr.settingsPage.saveError} onRetry={retryPreferences} /></div>}
    <AnimatePresence initial={false} mode="wait" onExitComplete={restoreTaskFormFocus}>
      <motion.main
        animate={{ opacity: 1, y: 0 }}
        className="page-content"
        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
        key={location.pathname}
        transition={prefersReducedMotion ? { duration: 0.12 } : { duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      ><Outlet /></motion.main>
    </AnimatePresence>
    {!isTaskForm && <BottomNav active={active} addButtonRef={addButtonRef} onAdd={requestCreateTask} onNavigate={(tab) => navigate(tab === 'today' ? '/' : `/${tab}`)} pulseKey={pulseKey} />}
    {!isTaskForm && !isSettingsPage && install.showCard && !isEditingText && !hasPendingUnsavedChanges() && <InstallCard isIOS={install.isIOS} onInstall={install.requestInstall} onLater={install.dismissCard} visible />}
    <InstallGuideSheet isIOS={install.isIOS} isSafari={install.isSafari} onClose={install.closeGuide} open={install.guideOpen} />
    {install.successToast && <InstallToast onDismiss={install.dismissToast} />}
    {pushToast && <aside className="push-toast surface-raised" role="status"><Bell aria-hidden="true" size={18} /><span><strong>{pushToast.title}</strong><span>{pushToast.body}</span></span><button aria-label="Fermer" className="icon-button" onClick={() => setPushToast(null)} type="button"><X size={16} /></button></aside>}
    {!isTaskForm && <WelcomeDialog onClose={() => setWelcomeOpen(false)} open={welcomeOpen} />}
  </div>;
}
