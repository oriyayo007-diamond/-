import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, HelpCircle, Lock, LogOut, Menu, RefreshCw, Server, X } from 'lucide-react';
import {
  AuthSession,
  BackendConfig,
  BackupHistoryEntry,
  BackupSettings,
  BackupSnapshot,
  DashboardData,
  DemoRoleOptionId,
  ExportFormat,
  ManagedUser,
  RequestType,
  TreatmentStatus,
  UnitResetResult,
  UnitSoldierResetAction,
  UrgencyLevel,
  UserRole,
  WebhookEvent,
} from './types';
import {
  callBackend,
  getWebhookLog,
  loadBackendConfig,
  resetLocalStore,
  restoreLocalFromSnapshot,
  saveBackendConfig,
} from './lib/backend';
import {
  demoDispatch,
  enterDemoAsRole,
  getDemoWebhookLog,
  loadDemoBackupHistory,
  loadDemoBackupSettings,
  recordDemoBackupSnapshot,
  resetDemoStore,
  restoreDemoFromSnapshot,
  saveDemoBackupSettings,
} from './lib/demoStore';
import {
  createBackupSnapshot,
  isDailyBackupDue,
  loadBackupHistory,
  loadBackupSettings,
  runAndPersistBackup,
  saveBackupSettings,
} from './lib/backup';
import { roleLabel } from './lib/dateUtils';
import { formatUnitLabel } from './lib/unitUtils';
import { LoginView } from './components/LoginView';
import { DemoBanner } from './components/DemoBanner';
import { SoldierView } from './components/SoldierView';
import { CommanderView } from './components/CommanderView';
import { MedicView } from './components/MedicView';
import { DutyOfficerView } from './components/DutyOfficerView';
import { AdminView } from './components/AdminView';
import { IntegrationModal } from './components/IntegrationModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineBanner } from './components/OfflineBanner';
import { HelpProvider, useHelp } from './components/HelpContext';
import { HelpModal } from './components/HelpModal';
import { AppFooter } from './components/AppFooter';
import { useViewport } from './hooks/useViewport';
import { logSecurityEvent } from './lib/security';

function HelpTriggerButton({
  variant,
  isAdmin,
  onAfterClick,
}: {
  variant: 'icon' | 'drawer';
  isAdmin: boolean;
  onAfterClick?: () => void;
}) {
  const { openHelp } = useHelp();
  const handleClick = () => {
    openHelp(undefined, isAdmin ? 'admin' : 'user');
    onAfterClick?.();
  };

  if (variant === 'drawer') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F5F6F8] px-3 text-xs font-semibold text-[#1B365D] transition-colors hover:border-[#1B365D]"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
        מדריך
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="מדריך"
      title="מדריך"
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#1B365D] transition-colors hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white"
    >
      <HelpCircle className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

type SectionId = 'soldier' | 'commander' | 'medic' | 'duty' | 'admin';

interface NavTab {
  id: SectionId;
  label: string;
}

const ADMIN_SUB_TABS: NavTab[] = [
  { id: 'admin', label: 'ניהול סיסמאות' },
  { id: 'commander', label: 'פיקוד' },
  { id: 'duty', label: 'תורנויות' },
  { id: 'soldier', label: 'טופס חייל' },
];

function getTabsForRole(role: UserRole): NavTab[] {
  if (role === 'אדמין') {
    return [{ id: 'medic', label: 'ניהול חופ״ל' }, ...ADMIN_SUB_TABS];
  }
  if (role === 'אחראי_תורנויות') {
    return [{ id: 'duty', label: 'חסימות תורנויות' }];
  }
  const tabs: NavTab[] = [{ id: 'soldier', label: 'טופס חייל' }];
  if (['מפקד_ישיר', 'ממ', 'מפ', 'חופל'].includes(role)) {
    tabs.push({ id: 'commander', label: 'דשבורד מפקד' });
  }
  if (role === 'חופל') {
    tabs.push({ id: 'medic', label: 'ניהול חופ״ל' });
  }
  return tabs;
}

function getDefaultTabForRole(role: UserRole): SectionId {
  if (role === 'אדמין') return 'medic';
  if (role === 'אחראי_תורנויות') return 'duty';
  if (role === 'חופל') return 'medic';
  if (['מפקד_ישיר', 'ממ', 'מפ'].includes(role)) return 'commander';
  return 'soldier';
}

export default function App() {
  const { isDesktop, isMobile } = useViewport();
  const [config, setConfig] = useState<BackendConfig>(() => loadBackendConfig());
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeTab, setActiveTab] = useState<SectionId>('soldier');
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const adminMenuRef = useRef<HTMLDivElement | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [submittingReq, setSubmittingReq] = useState(false);
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [showIntegration, setShowIntegration] = useState(false);
  const [webhookLog, setWebhookLog] = useState<WebhookEvent[]>([]);
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [backupSettings, setBackupSettings] = useState<BackupSettings>(() => loadBackupSettings());
  const [backupHistory, setBackupHistory] = useState<BackupHistoryEntry[]>(() => loadBackupHistory());
  const [backupRunning, setBackupRunning] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'default' | 'error' } | null>(null);

  const notify = useCallback((text: string, tone: 'default' | 'error' = 'default') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshWebhookLog = useCallback(() => {
    setWebhookLog(session?.isDemo ? getDemoWebhookLog() : getWebhookLog());
  }, [session?.isDemo]);

  useEffect(() => {
    refreshWebhookLog();
  }, [refreshWebhookLog]);

  useEffect(() => {
    if (!adminMenuOpen || !isDesktop) return;
    function handleOutsideClick(e: MouseEvent) {
      if (adminMenuRef.current && !adminMenuRef.current.contains(e.target as Node)) {
        setAdminMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setAdminMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [adminMenuOpen, isDesktop]);

  const navTabs = useMemo(
    () => (session ? getTabsForRole(session.role) : []),
    [session]
  );

  const loadManagedUsers = useCallback(
    async (userId: string, pin: string, overrideConfig?: BackendConfig, isDemo?: boolean) => {
      setUsersLoading(true);
      try {
        const list = isDemo
          ? demoDispatch<ManagedUser[]>('listUsers', { userId, pin })
          : await callBackend<ManagedUser[]>(
              'listUsers',
              { userId, pin },
              overrideConfig ?? config
            );
        setManagedUsers(list);
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'שגיאה בטעינת רשימת המשתמשים',
          'error'
        );
      } finally {
        setUsersLoading(false);
      }
    },
    [config, notify]
  );

  const refreshDashboard = useCallback(
    async (current?: AuthSession | null, overrideConfig?: BackendConfig) => {
      const target = current ?? session;
      if (!target) return;
      setRefreshing(true);
      try {
        const data = target.isDemo
          ? demoDispatch<DashboardData>('loginAndFetch', { userId: target.userId })
          : await callBackend<DashboardData>(
              'loginAndFetch',
              { userId: target.userId, pin: target.pin },
              overrideConfig ?? config
            );
        setSession({
          ...target,
          role: data.role,
          initials: data.initials,
          data,
          mode: target.isDemo ? 'local' : (overrideConfig ?? config).mode,
        });
        if (data.role === 'אדמין') {
          await loadManagedUsers(target.userId, target.pin, overrideConfig, target.isDemo);
        }
        setWebhookLog(target.isDemo ? getDemoWebhookLog() : getWebhookLog());
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'שגיאה ברענון הנתונים',
          'error'
        );
      } finally {
        setRefreshing(false);
      }
    },
    [config, loadManagedUsers, notify, session]
  );

  async function handleLogin(userId: string, pin: string) {
    setLoginLoading(true);
    setLoginError('');
    try {
      const data = await callBackend<DashboardData>(
        'loginAndFetch',
        { userId, pin },
        config
      );
      setSession({
        userId: userId.trim(),
        pin,
        role: data.role,
        initials: data.initials,
        data,
        mode: config.mode,
        isDemo: false,
      });
      setBackupSettings(loadBackupSettings());
      setBackupHistory(loadBackupHistory());
      setActiveTab(getDefaultTabForRole(data.role));
      if (data.role === 'אדמין') {
        await loadManagedUsers(userId.trim(), pin, undefined, false);
      } else {
        setManagedUsers([]);
      }
      setWebhookLog(getWebhookLog());
      notify(`התחברת בהצלחה כ${roleLabel(data.role)}`);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'שגיאת התחברות');
    } finally {
      setLoginLoading(false);
    }
  }

  function handleEnterDemo(roleId: DemoRoleOptionId) {
    setLoginError('');
    setShowIntegration(false);
    const demoSession = enterDemoAsRole(roleId);
    setSession(demoSession);
    setActiveTab(getDefaultTabForRole(demoSession.role));
    setBackupSettings(loadDemoBackupSettings());
    setBackupHistory(loadDemoBackupHistory());
    setWebhookLog(getDemoWebhookLog());
    if (demoSession.role === 'אדמין') {
      setManagedUsers(demoDispatch<ManagedUser[]>('listUsers', { userId: demoSession.userId }));
    } else {
      setManagedUsers([]);
    }
    notify(`נכנסת למצב DEMO (ארגז חול מבודד) כ${roleLabel(demoSession.role)}`);
  }

  function handleResetDemo() {
    if (!session?.isDemo) return;
    resetDemoStore();
    const currentOptId =
      session.role === 'אדמין'
        ? 'admin'
        : session.role === 'חופל'
        ? 'medic'
        : session.role === 'אחראי_תורנויות'
        ? 'duty'
        : session.role === 'מפ'
        ? 'company'
        : session.role === 'ממ'
        ? 'platoon'
        : session.role === 'מפקד_ישיר'
        ? 'squad'
        : 'soldier';
    const nextSession = enterDemoAsRole(currentOptId);
    setSession(nextSession);
    setBackupSettings(loadDemoBackupSettings());
    setBackupHistory(loadDemoBackupHistory());
    setWebhookLog(getDemoWebhookLog());
    if (nextSession.role === 'אדמין') {
      setManagedUsers(demoDispatch<ManagedUser[]>('listUsers', { userId: nextSession.userId }));
    }
    notify('נתוני ה-DEMO בארגז החול אופסו לברירת המחדל');
  }

  function handleLogout() {
    setSession(null);
    setManagedUsers([]);
    setLoginError('');
    setMenuOpen(false);
    setAdminMenuOpen(false);
    setShowIntegration(false);
    setBackupSettings(loadBackupSettings());
    setBackupHistory(loadBackupHistory());
    setWebhookLog(getWebhookLog());
  }

  async function handleSetUserPin(targetUserId: string, newPin: string) {
    if (!session) return;
    try {
      if (session.isDemo) {
        demoDispatch('setUserPin', { adminId: session.userId, targetUserId, newPin });
        await loadManagedUsers(session.userId, session.pin, undefined, true);
      } else {
        await callBackend(
          'setUserPin',
          {
            adminId: session.userId,
            adminPin: session.pin,
            userId: session.userId,
            pin: session.pin,
            targetUserId,
            newPin,
          },
          config
        );
        const isSelf =
          targetUserId.trim().toLowerCase().replace(/[\s_-]+/g, '') ===
          session.userId.trim().toLowerCase().replace(/[\s_-]+/g, '');
        const nextPin = isSelf ? newPin : session.pin;
        if (isSelf) {
          setSession({ ...session, pin: newPin });
        }
        await loadManagedUsers(session.userId, nextPin, undefined, false);
      }
      notify(`הסיסמה (PIN) של ${targetUserId} עודכנה בהצלחה`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בעדכון סיסמה', 'error');
    }
  }

  async function handleUpsertUser(payload: {
    targetUserId: string;
    role: UserRole;
    unitCode: string;
    label: string;
    active: boolean;
    initials?: string;
    newPin?: string;
  }) {
    if (!session) return;
    try {
      if (session.isDemo) {
        demoDispatch('upsertUser', { adminId: session.userId, ...payload });
        await loadManagedUsers(session.userId, session.pin, undefined, true);
      } else {
        await callBackend(
          'upsertUser',
          {
            adminId: session.userId,
            adminPin: session.pin,
            ...payload,
          },
          config
        );
        await loadManagedUsers(session.userId, session.pin, undefined, false);
      }
      if (payload.targetUserId.trim().toLowerCase() === session.userId.trim().toLowerCase()) {
        await refreshDashboard(session);
      }
      notify(`החשבון ${payload.targetUserId} נשמר בהצלחה`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בשמירת חשבון', 'error');
    }
  }

  async function handleResetUnitData(payload: {
    unitCode: string;
    confirmUnitCode: string;
    soldierAction: UnitSoldierResetAction;
  }): Promise<UnitResetResult> {
    if (!session || session.role !== 'אדמין') {
      throw new Error('פעולה זו זמינה לאדמין בלבד.');
    }
    const result = session.isDemo
      ? demoDispatch<UnitResetResult>('resetUnitData', { adminId: session.userId, ...payload })
      : await callBackend<UnitResetResult>(
          'resetUnitData',
          {
            adminId: session.userId,
            adminPin: session.pin,
            ...payload,
          },
          config
        );
    await refreshDashboard(session);
    notify(
      `איפוס מסגרת ${result.unitCode} הושלם (${result.deletedRequests} בקשות, ${result.deletedTracking} מעקבים, ${result.releasedSlots} סלוטים)`
    );
    return result;
  }

  async function handleDeleteUser(targetUserId: string) {
    if (!session) return;
    try {
      if (session.isDemo) {
        demoDispatch('deleteUser', { adminId: session.userId, targetUserId });
        await loadManagedUsers(session.userId, session.pin, undefined, true);
      } else {
        await callBackend(
          'deleteUser',
          {
            adminId: session.userId,
            adminPin: session.pin,
            targetUserId,
          },
          config
        );
        await loadManagedUsers(session.userId, session.pin, undefined, false);
      }
      notify(`החשבון ${targetUserId} הוסר`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה במחיקת חשבון', 'error');
    }
  }

  function handleSaveConfig(next: BackendConfig) {
    saveBackendConfig(next);
    setConfig(next);
    logSecurityEvent(
      'SCRIPT_URL_CHANGED',
      session?.userId || 'unknown',
      next.mode === 'live' ? 'עודכן חיבור שרת חי (Apps Script)' : 'מעבר למצב מקומי',
      'warning'
    );
    if (session) {
      setSession(null);
    }
    notify(
      next.mode === 'live'
        ? 'נשמר חיבור חי אל Google Apps Script'
        : 'עברת למצב עבודה מקומי בדפדפן'
    );
  }

  function handleResetLocal() {
    logSecurityEvent('LOCAL_RESET', session?.userId || 'unknown', 'איפוס מאגר הנתונים המקומי', 'warning');
    resetLocalStore();
    refreshWebhookLog();
    if (session && config.mode === 'local') {
      void refreshDashboard(session);
    }
    notify('נתוני המערכת המקומיים אופסו לברירת המחדל');
  }

  const executeBackup = useCallback(
    async (
      trigger: 'auto_daily' | 'manual',
      downloadFiles: boolean,
      activeSession?: AuthSession | null,
      usersSnapshot?: ManagedUser[],
      settingsSnapshot?: BackupSettings
    ) => {
      const target = activeSession ?? session;
      if (!target || target.role !== 'אדמין') return;
      const currentSettings = settingsSnapshot ?? backupSettings;
      setBackupRunning(true);
      try {
        const snapshot = await createBackupSnapshot({
          createdBy: target.userId,
          trigger,
          includePins: currentSettings.includePinsInBackup,
          users: usersSnapshot ?? managedUsers,
          requests: target.data.requests || [],
          tracking: target.data.tracking || [],
          slots: target.data.slots || [],
          webhookLog: target.isDemo ? getDemoWebhookLog() : getWebhookLog(),
        });
        if (target.isDemo) {
          const { updatedSettings } = recordDemoBackupSnapshot(
            snapshot,
            currentSettings,
            downloadFiles
          );
          setBackupSettings(updatedSettings);
          setBackupHistory(loadDemoBackupHistory());
          notify('גיבוי דמו נשמר בתוך ארגז החול המבודד');
        } else {
          const { entry, updatedSettings } = await runAndPersistBackup({
            snapshot,
            settings: currentSettings,
            backendConfig: config,
            adminId: target.userId,
            adminPin: target.pin,
            downloadFiles,
          });
          setBackupSettings(updatedSettings);
          setBackupHistory(loadBackupHistory());
          if (entry.destinations.email === 'error') {
            notify(
              `הגיבוי נשמר מקומית, אך שליחת הדוא״ל נכשלה: ${entry.emailError || 'שגיאה'}`,
              'error'
            );
          } else {
            notify(
              trigger === 'auto_daily'
                ? 'גיבוי יומי אוטומטי הושלם ונשמר בהיסטוריה'
                : 'גיבוי וכפילות קבצים הושלמו בהצלחה'
            );
          }
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'שגיאה בביצוע הגיבוי', 'error');
      } finally {
        setBackupRunning(false);
      }
    },
    [backupSettings, config, managedUsers, notify, session]
  );

  // Trigger automatic daily backup when real admin signs in and today's backup is due (never in DEMO)
  useEffect(() => {
    if (
      session?.role === 'אדמין' &&
      !session.isDemo &&
      !backupRunning &&
      managedUsers.length > 0 &&
      isDailyBackupDue(backupSettings)
    ) {
      void executeBackup('auto_daily', false, session, managedUsers, backupSettings);
    }
  }, [session, backupSettings, backupRunning, managedUsers, executeBackup]);

  function handleSaveBackupSettings(next: BackupSettings) {
    if (session?.isDemo) {
      saveDemoBackupSettings(next);
      setBackupSettings(next);
      notify('הגדרות גיבוי הדמו נשמרו בארגז החול');
      return;
    }
    saveBackupSettings(next);
    setBackupSettings(next);
    notify('הגדרות הגיבוי היומי נשמרו');
  }

  async function handleRestoreSnapshot(snapshot: BackupSnapshot) {
    if (!session || session.role !== 'אדמין') return;
    try {
      if (session.isDemo) {
        restoreDemoFromSnapshot(snapshot.data);
        await refreshDashboard(session);
        notify('נתוני ארגז החול שוחזרו מנקודת הגיבוי');
        return;
      }
      if (config.mode === 'local') {
        restoreLocalFromSnapshot(snapshot.data);
        logSecurityEvent(
          'BACKUP_RESTORED',
          session.userId,
          `שוחזרו נתונים מנקודת גיבוי מתאריך ${snapshot.createdAt.slice(0, 10)}`,
          'warning'
        );
        await refreshDashboard(session);
        notify('המערכת שוחזרה מנקודת הגיבוי בהצלחה');
      } else {
        notify(
          'במצב חי (Apps Script) יש לשחזר את הגיבוי ישירות אל Google Sheets באמצעות קובץ ה-JSON.',
          'error'
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בשחזור הגיבוי', 'error');
    }
  }

  async function handleSubmitRequest(payload: {
    soldierId: string;
    requestType: RequestType;
    constraints: string;
  }) {
    if (!session) return;
    setSubmittingReq(true);
    try {
      const reqPayload = {
        userId: session.userId,
        pin: session.pin,
        soldierId: payload.soldierId,
        channel: 'WebForm',
        requestType: payload.requestType,
        constraints: payload.constraints,
      };
      const res = session.isDemo
        ? demoDispatch<{ reqId: string }>('submitRequest', reqPayload)
        : await callBackend<{ reqId: string }>('submitRequest', reqPayload, config);
      notify(`בקשה ${res.reqId} נקלטה ונשלחה לאישור מפקד`);
      await refreshDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בשליחת בקשה', 'error');
    } finally {
      setSubmittingReq(false);
    }
  }

  async function handleApproveRequest(reqId: string, slotId?: string) {
    if (!session) return;
    setBusyReqId(reqId);
    try {
      const reqPayload = {
        userId: session.userId,
        pin: session.pin,
        reqId,
        ...(slotId ? { slotId } : {}),
      };
      const res = session.isDemo
        ? demoDispatch<{ slotDate: string; slotTime: string }>('approveRequest', reqPayload)
        : await callBackend<{ slotDate: string; slotTime: string }>(
            'approveRequest',
            reqPayload,
            config
          );
      notify(`אושר ושובץ לתאריך ${res.slotDate} בשעה ${res.slotTime}`);
      await refreshDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בשיבוץ הבקשה', 'error');
    } finally {
      setBusyReqId(null);
    }
  }

  async function handleRejectRequest(reqId: string) {
    if (!session) return;
    setBusyReqId(reqId);
    try {
      const reqPayload = { userId: session.userId, pin: session.pin, reqId };
      if (session.isDemo) demoDispatch('rejectRequest', reqPayload);
      else await callBackend('rejectRequest', reqPayload, config);
      notify(`בקשה ${reqId} נדחתה`);
      await refreshDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בדחיית הבקשה', 'error');
    } finally {
      setBusyReqId(null);
    }
  }

  async function handleAddSlot(payload: { date: string; startTime: string; endTime: string }) {
    if (!session) return;
    try {
      const reqPayload = { userId: session.userId, pin: session.pin, ...payload };
      if (session.isDemo) demoDispatch('addAvailabilitySlot', reqPayload);
      else await callBackend('addAvailabilitySlot', reqPayload, config);
      notify('סלוט זמינות נוסף בהצלחה');
      await refreshDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בהוספת סלוט', 'error');
    }
  }

  async function handleDeleteSlot(slotId: string) {
    if (!session) return;
    try {
      const reqPayload = { userId: session.userId, pin: session.pin, slotId };
      if (session.isDemo) demoDispatch('deleteSlot', reqPayload);
      else await callBackend('deleteSlot', reqPayload, config);
      notify(`סלוט ${slotId} הוסר`);
      await refreshDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה במחיקת סלוט', 'error');
    }
  }

  async function handleSaveFollowUp(payload: {
    soldierId: string;
    status: TreatmentStatus;
    fixedAppointment: string;
    urgency: UrgencyLevel;
    adminNote: string;
  }) {
    if (!session) return;
    try {
      const reqPayload = { userId: session.userId, pin: session.pin, ...payload };
      if (session.isDemo) demoDispatch('updateFollowUp', reqPayload);
      else await callBackend('updateFollowUp', reqPayload, config);
      notify('רשומת המעקב עודכנה');
      await refreshDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בעדכון מעקב', 'error');
    }
  }

  async function handleExport(format: ExportFormat): Promise<string> {
    if (!session) return '';
    try {
      const reqPayload = { userId: session.userId, pin: session.pin, format };
      const text = session.isDemo
        ? demoDispatch<string>('exportMilitary', reqPayload)
        : await callBackend<string>('exportMilitary', reqPayload, config);
      notify('הייצוא הופק בהצלחה');
      return text;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בהפקת הייצוא', 'error');
      return '';
    }
  }

  const isAdmin = session?.role === 'אדמין';
  const activeTabLabel =
    navTabs.find((t) => t.id === activeTab)?.label || 'חופ״לת';

  return (
    <HelpProvider isAdmin={isAdmin}>
    <div className="bg-topo-sand flex min-h-screen flex-col text-[#0F172A]">
      {/* Single Clean Sticky Header — adapts to mobile, tablet, and desktop with zero duplicate rows */}
      <header className="sticky top-0 z-30 border-b border-[#E2D9C5] bg-[#F7F3E6]/92 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* Brand / Active View Title */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              if (session) setActiveTab(getDefaultTabForRole(session.role));
            }}
            className="flex min-w-0 shrink items-center gap-2.5 whitespace-nowrap font-display text-base font-bold tracking-tight text-[#1B365D] sm:text-lg"
          >
            <img
              src="./logo-emblem.png"
              alt="סמל חופלת"
              className="h-10 w-10 shrink-0 rounded-full object-cover shadow-xs"
            />
            <span className="truncate">
              {isMobile && session ? activeTabLabel : 'חופ״לת'}
            </span>
          </a>

          {/* Desktop inline navigation */}
          {isDesktop && session && (
            <nav className="flex items-center gap-6" aria-label="תצוגות ראשיות">
              {isAdmin ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('medic');
                      setAdminMenuOpen(false);
                    }}
                    className={`shrink-0 whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-colors ${
                      activeTab === 'medic'
                        ? 'border-[#1B365D] text-[#0F172A]'
                        : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    ניהול חופ״ל
                  </button>

                  <div ref={adminMenuRef} className="relative">
                    <button
                      type="button"
                      aria-expanded={adminMenuOpen}
                      aria-haspopup="menu"
                      onClick={() => setAdminMenuOpen((v) => !v)}
                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-colors ${
                        activeTab !== 'medic'
                          ? 'border-[#1B365D] text-[#0F172A]'
                          : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      <span>ניהול</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          adminMenuOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {adminMenuOpen && (
                      <div
                        role="menu"
                        aria-label="תפריט ניהול ותפקידים"
                        className="absolute right-0 top-full z-40 mt-0.5 min-w-[200px] overflow-hidden rounded-xl border border-[#CBD5E1] bg-white py-1.5 shadow-lg"
                      >
                        {ADMIN_SUB_TABS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setActiveTab(t.id);
                              setAdminMenuOpen(false);
                            }}
                            className={`flex w-full items-center justify-between px-4 py-2.5 text-right text-sm transition-colors ${
                              activeTab === t.id
                                ? 'bg-[#EEF2F7] font-semibold text-[#1B365D]'
                                : 'text-[#334155] hover:bg-[#F5F6F8] hover:text-[#0F172A]'
                            }`}
                          >
                            <span>{t.label}</span>
                            {activeTab === t.id && (
                              <span className="h-1.5 w-1.5 rounded-full bg-[#1B365D]" aria-hidden="true" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                navTabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`shrink-0 whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-colors ${
                      activeTab === t.id
                        ? 'border-[#1B365D] text-[#0F172A]'
                        : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))
              )}
            </nav>
          )}

          {/* Actions Zone: Desktop stays quiet & single-row; narrow screens collapse into one Menu button */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {session && (
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void refreshDashboard()}
                aria-label="רענן נתונים"
                title="רענן נתונים"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#334155] transition-colors hover:border-[#1B365D] hover:text-[#1B365D] disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}

            {isDesktop ? (
              <>
                {isAdmin && !session?.isDemo && (
                  <button
                    type="button"
                    onClick={() => setShowIntegration(true)}
                    aria-label="חיבור שרת ו-Webhook (נעול בסיסמה)"
                    title="חיבור שרת ו-Webhook (נעול בסיסמה)"
                    className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#334155] transition-colors hover:border-[#1B365D] hover:text-[#1B365D]"
                  >
                    <Server className="h-4 w-4" aria-hidden="true" />
                    <Lock
                      className="absolute -bottom-0.5 -left-0.5 h-3 w-3 rounded-full bg-white p-[1px] text-[#1B365D]"
                      aria-hidden="true"
                    />
                  </button>
                )}
                <HelpTriggerButton variant="icon" isAdmin={isAdmin} />
                <PWAInstallButton variant="header" />
                {session && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1B365D]"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    התנתק
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-label={menuOpen ? 'סגור תפריט' : 'פתח תפריט'}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1B365D]"
              >
                {menuOpen ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Menu className="h-4 w-4" aria-hidden="true" />
                )}
                <span>תפריט</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Mobile / Tablet Menu Drawer — replaces all duplicate tab bars & toolbars */}
        {!isDesktop && menuOpen && (
          <div className="border-t border-[#E2E8F0] bg-white px-4 py-3 shadow-sm sm:px-6">
            {session ? (
              <div className="mx-auto max-w-[1200px] space-y-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-[#F1F5F9] pb-2.5 text-xs text-[#64748B]">
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {session.userId}
                    {session.initials ? ` (${session.initials})` : ''}
                  </span>
                  {formatUnitLabel(session.userId) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{formatUnitLabel(session.userId)}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{roleLabel(session.role)}</span>
                </div>

                {navTabs.length > 1 && (
                  <nav className="grid grid-cols-1 gap-1" aria-label="ניווט מכשיר">
                    {isAdmin ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('medic');
                            setMenuOpen(false);
                          }}
                          className={`flex min-h-[42px] items-center rounded-lg px-3 text-right text-sm font-medium transition-colors ${
                            activeTab === 'medic'
                              ? 'bg-[#1B365D] text-white'
                              : 'text-[#334155] hover:bg-[#F5F6F8]'
                          }`}
                        >
                          ניהול חופ״ל
                        </button>

                        <button
                          type="button"
                          aria-expanded={adminMenuOpen}
                          onClick={() => setAdminMenuOpen((v) => !v)}
                          className={`flex min-h-[42px] items-center justify-between rounded-lg px-3 text-right text-sm font-medium transition-colors ${
                            activeTab !== 'medic'
                              ? 'bg-[#EEF2F7] text-[#1B365D]'
                              : 'text-[#334155] hover:bg-[#F5F6F8]'
                          }`}
                        >
                          <span>ניהול</span>
                          <ChevronDown
                            className={`h-4 w-4 transition-transform ${
                              adminMenuOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>

                        {adminMenuOpen && (
                          <div className="mr-3 grid grid-cols-1 gap-1 border-r-2 border-[#E2E8F0] pr-2 sm:grid-cols-2">
                            {ADMIN_SUB_TABS.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  setActiveTab(t.id);
                                  setAdminMenuOpen(false);
                                  setMenuOpen(false);
                                }}
                                className={`flex min-h-[40px] items-center rounded-lg px-3 text-right text-sm font-medium transition-colors ${
                                  activeTab === t.id
                                    ? 'bg-[#1B365D] text-white'
                                    : 'text-[#334155] hover:bg-[#F5F6F8]'
                                }`}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                        {navTabs.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setActiveTab(t.id);
                              setMenuOpen(false);
                            }}
                            className={`flex min-h-[42px] items-center rounded-lg px-3 text-right text-sm font-medium transition-colors ${
                              activeTab === t.id
                                ? 'bg-[#1B365D] text-white'
                                : 'text-[#334155] hover:bg-[#F5F6F8]'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </nav>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] pt-2.5">
                  {isAdmin && !session?.isDemo && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowIntegration(true);
                        setMenuOpen(false);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F5F6F8] px-3 text-xs font-medium text-[#334155]"
                    >
                      <Lock className="h-3.5 w-3.5 text-[#1B365D]" aria-hidden="true" />
                      <Server className="h-3.5 w-3.5" aria-hidden="true" />
                      חיבור שרת ו-Webhook
                    </button>
                  )}
                  <HelpTriggerButton
                    variant="drawer"
                    isAdmin={isAdmin}
                    onAfterClick={() => setMenuOpen(false)}
                  />
                  <PWAInstallButton variant="header" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mr-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#B91C1C]"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    התנתק
                  </button>
                </div>
              </div>
            ) : (
              <div className="mx-auto flex max-w-[520px] flex-col gap-2">
                <HelpTriggerButton
                  variant="drawer"
                  isAdmin={false}
                  onAfterClick={() => setMenuOpen(false)}
                />
                <PWAInstallButton variant="card" />
              </div>
            )}
          </div>
        )}
      </header>

      {/* Calm DEMO Sandbox Banner */}
      {session?.isDemo && (
        <DemoBanner
          currentUserId={session.userId}
          onSwitchRole={handleEnterDemo}
          onResetDemo={handleResetDemo}
          onExitDemo={handleLogout}
        />
      )}

      {/* Main Content */}
      <main id="top" className="pb-14">
        {!session ? (
          <LoginView
            config={config}
            loading={loginLoading}
            error={loginError}
            onLogin={handleLogin}
            onEnterDemo={handleEnterDemo}
          />
        ) : (
          <div className="mx-auto max-w-[1200px] space-y-5 px-4 py-4 sm:px-6 sm:py-6">
            {/* Subtle single-line desktop session caption (no duplicate toolbar buttons) */}
            {isDesktop && (
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {session.userId}
                    {session.initials ? ` (${session.initials})` : ''}
                  </span>
                  {formatUnitLabel(session.userId) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{formatUnitLabel(session.userId)}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{roleLabel(session.role)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {session.isDemo
                      ? 'מצב DEMO (ארגז חול מבודד)'
                      : config.mode === 'live'
                      ? 'חי (Apps Script)'
                      : 'מצב מקומי'}
                  </span>
                </div>
              </div>
            )}

            {/* Active Role Section */}
            {activeTab === 'soldier' && (
              <SoldierView
                userId={session.userId}
                requests={session.data.requests || []}
                tracking={session.data.tracking || []}
                initialsMap={session.data.initialsMap}
                submitting={submittingReq}
                onSubmitRequest={handleSubmitRequest}
              />
            )}

            {activeTab === 'commander' && (
              <CommanderView
                userId={session.userId}
                userPin={session.pin}
                backendConfig={config}
                requests={session.data.requests || []}
                tracking={session.data.tracking || []}
                slots={session.data.slots}
                initialsMap={session.data.initialsMap}
                busyReqId={busyReqId}
                onApprove={handleApproveRequest}
                onReject={handleRejectRequest}
              />
            )}

            {activeTab === 'medic' && (
              <MedicView
                userId={session.userId}
                userPin={session.pin}
                backendConfig={config}
                requests={session.data.requests || []}
                tracking={session.data.tracking || []}
                slots={session.data.slots || []}
                initialsMap={session.data.initialsMap}
                isLocalMode={session.isDemo ? true : config.mode === 'local'}
                busyReqId={busyReqId}
                onAddSlot={handleAddSlot}
                onDeleteSlot={handleDeleteSlot}
                onSaveFollowUp={handleSaveFollowUp}
                onAssignRequest={handleApproveRequest}
                onExport={handleExport}
              />
            )}

            {activeTab === 'duty' && (
              <DutyOfficerView
                blockedDuties={session.data.blockedDuties || []}
                initialsMap={session.data.initialsMap}
              />
            )}

            {activeTab === 'admin' && session.role === 'אדמין' && (
              <AdminView
                adminId={session.userId}
                users={managedUsers}
                requests={session.data.requests || []}
                tracking={session.data.tracking || []}
                slots={session.data.slots || []}
                loading={usersLoading}
                onSetPin={handleSetUserPin}
                onUpsertUser={handleUpsertUser}
                onDeleteUser={handleDeleteUser}
                onResetUnitData={handleResetUnitData}
                backupSettings={backupSettings}
                backupHistory={backupHistory}
                backendConfig={config}
                backupRunning={backupRunning}
                onSaveBackupSettings={handleSaveBackupSettings}
                onRunBackupNow={(downloadFiles) => executeBackup('manual', downloadFiles)}
                onRestoreSnapshot={handleRestoreSnapshot}
                isDemoMode={Boolean(session.isDemo)}
                onOpenServerModal={() => setShowIntegration(true)}
              />
            )}

          </div>
        )}
      </main>

      {/* Global Footer: developer attribution & license symbols */}
      <AppFooter />

      {/* Integration & Deployment Modal — real ADMIN only, locked with login password */}
      {showIntegration && isAdmin && session && !session.isDemo && (
        <IntegrationModal
          config={config}
          webhookLog={webhookLog}
          requiredPin={session.pin}
          adminId={session.userId}
          onSaveConfig={handleSaveConfig}
          onResetLocal={handleResetLocal}
          onClose={() => setShowIntegration(false)}
        />
      )}

      {/* Visual Help & Training Modal */}
      <HelpModal />

      {/* Offline Status Banner */}
      <OfflineBanner />

      {/* Non-blocking Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-5 z-50 max-w-sm rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-lg ${
            toast.tone === 'error' ? 'bg-[#B91C1C]' : 'bg-[#0F172A]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
    </HelpProvider>
  );
}
