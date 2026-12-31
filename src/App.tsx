import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Server, ShieldAlert } from 'lucide-react';
import {
  AuthSession,
  BackendConfig,
  BackupHistoryEntry,
  BackupSettings,
  BackupSnapshot,
  DashboardData,
  ExportFormat,
  ManagedUser,
  RequestType,
  TreatmentStatus,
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
import { SoldierView } from './components/SoldierView';
import { CommanderView } from './components/CommanderView';
import { MedicView } from './components/MedicView';
import { DutyOfficerView } from './components/DutyOfficerView';
import { AdminView } from './components/AdminView';
import { IntegrationModal } from './components/IntegrationModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineBanner } from './components/OfflineBanner';

type SectionId = 'soldier' | 'commander' | 'medic' | 'duty' | 'admin';

interface NavTab {
  id: SectionId;
  label: string;
}

function getTabsForRole(role: UserRole): NavTab[] {
  if (role === 'אדמין') {
    return [
      { id: 'admin', label: 'ניהול סיסמאות' },
      { id: 'medic', label: 'ניהול חופ״ל' },
      { id: 'commander', label: 'פיקוד' },
      { id: 'duty', label: 'תורנויות' },
      { id: 'soldier', label: 'טופס חייל' },
    ];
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
  if (role === 'אדמין') return 'admin';
  if (role === 'אחראי_תורנויות') return 'duty';
  if (role === 'חופל') return 'medic';
  if (['מפקד_ישיר', 'ממ', 'מפ'].includes(role)) return 'commander';
  return 'soldier';
}

export default function App() {
  const [config, setConfig] = useState<BackendConfig>(() => loadBackendConfig());
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeTab, setActiveTab] = useState<SectionId>('soldier');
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
    setWebhookLog(getWebhookLog());
  }, []);

  useEffect(() => {
    refreshWebhookLog();
  }, [refreshWebhookLog]);

  const navTabs = useMemo(
    () => (session ? getTabsForRole(session.role) : []),
    [session]
  );

  const loadManagedUsers = useCallback(
    async (userId: string, pin: string, overrideConfig?: BackendConfig) => {
      setUsersLoading(true);
      try {
        const list = await callBackend<ManagedUser[]>(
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
        const data = await callBackend<DashboardData>(
          'loginAndFetch',
          { userId: target.userId, pin: target.pin },
          overrideConfig ?? config
        );
        setSession({
          ...target,
          role: data.role,
          data,
          mode: (overrideConfig ?? config).mode,
        });
        if (data.role === 'אדמין') {
          await loadManagedUsers(target.userId, target.pin, overrideConfig);
        }
        refreshWebhookLog();
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'שגיאה ברענון הנתונים',
          'error'
        );
      } finally {
        setRefreshing(false);
      }
    },
    [config, loadManagedUsers, notify, refreshWebhookLog, session]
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
        data,
        mode: config.mode,
      });
      setActiveTab(getDefaultTabForRole(data.role));
      if (data.role === 'אדמין') {
        await loadManagedUsers(userId.trim(), pin);
      } else {
        setManagedUsers([]);
      }
      refreshWebhookLog();
      notify(`התחברת בהצלחה כ${roleLabel(data.role)}`);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'שגיאת התחברות');
    } finally {
      setLoginLoading(false);
    }
  }

  function handleLogout() {
    setSession(null);
    setManagedUsers([]);
    setLoginError('');
  }

  async function handleSetUserPin(targetUserId: string, newPin: string) {
    if (!session) return;
    try {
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
      await loadManagedUsers(session.userId, nextPin);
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
    newPin?: string;
  }) {
    if (!session) return;
    try {
      await callBackend(
        'upsertUser',
        {
          adminId: session.userId,
          adminPin: session.pin,
          ...payload,
        },
        config
      );
      await loadManagedUsers(session.userId, session.pin);
      notify(`החשבון ${payload.targetUserId} נשמר בהצלחה`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בשמירת חשבון', 'error');
    }
  }

  async function handleDeleteUser(targetUserId: string) {
    if (!session) return;
    try {
      await callBackend(
        'deleteUser',
        {
          adminId: session.userId,
          adminPin: session.pin,
          targetUserId,
        },
        config
      );
      await loadManagedUsers(session.userId, session.pin);
      notify(`החשבון ${targetUserId} הוסר`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה במחיקת חשבון', 'error');
    }
  }

  function handleSaveConfig(next: BackendConfig) {
    saveBackendConfig(next);
    setConfig(next);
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
          webhookLog: getWebhookLog(),
        });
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
      } catch (err) {
        notify(err instanceof Error ? err.message : 'שגיאה בביצוע הגיבוי', 'error');
      } finally {
        setBackupRunning(false);
      }
    },
    [backupSettings, config, managedUsers, notify, session]
  );

  // Trigger automatic daily backup when Chief Hopelet signs in and today's backup is due
  useEffect(() => {
    if (
      session?.role === 'אדמין' &&
      !backupRunning &&
      managedUsers.length > 0 &&
      isDailyBackupDue(backupSettings)
    ) {
      void executeBackup('auto_daily', false, session, managedUsers, backupSettings);
    }
  }, [session, backupSettings, backupRunning, managedUsers, executeBackup]);

  function handleSaveBackupSettings(next: BackupSettings) {
    saveBackupSettings(next);
    setBackupSettings(next);
    notify('הגדרות הגיבוי היומי נשמרו');
  }

  async function handleRestoreSnapshot(snapshot: BackupSnapshot) {
    if (!session || session.role !== 'אדמין') return;
    try {
      if (config.mode === 'local') {
        restoreLocalFromSnapshot(snapshot.data);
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
    setSubmittingReq(true);
    try {
      const res = await callBackend<{ reqId: string }>(
        'submitRequest',
        {
          soldierId: payload.soldierId,
          channel: 'WebForm',
          requestType: payload.requestType,
          constraints: payload.constraints,
        },
        config
      );
      notify(`בקשה ${res.reqId} נקלטה ונשלחה לאישור מפקד`);
      await refreshDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בשליחת בקשה', 'error');
    } finally {
      setSubmittingReq(false);
    }
  }

  async function handleApproveRequest(reqId: string, slotId?: string) {
    setBusyReqId(reqId);
    try {
      const res = await callBackend<{ slotDate: string; slotTime: string }>(
        'approveRequest',
        { reqId, ...(slotId ? { slotId } : {}) },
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
    setBusyReqId(reqId);
    try {
      await callBackend('rejectRequest', { reqId }, config);
      notify(`בקשה ${reqId} נדחתה`);
      await refreshDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בדחיית הבקשה', 'error');
    } finally {
      setBusyReqId(null);
    }
  }

  async function handleAddSlot(payload: { date: string; startTime: string; endTime: string }) {
    try {
      await callBackend('addAvailabilitySlot', payload, config);
      notify('סלוט זמינות נוסף בהצלחה');
      await refreshDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בהוספת סלוט', 'error');
    }
  }

  async function handleDeleteSlot(slotId: string) {
    try {
      await callBackend('deleteSlot', { slotId }, config);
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
      await callBackend(
        'updateFollowUp',
        {
          userId: session.userId,
          pin: session.pin,
          ...payload,
        },
        config
      );
      notify('רשומת המעקב עודכנה');
      await refreshDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בעדכון מעקב', 'error');
    }
  }

  async function handleExport(format: ExportFormat): Promise<string> {
    if (!session) return '';
    try {
      const text = await callBackend<string>(
        'exportMilitary',
        {
          userId: session.userId,
          pin: session.pin,
          format,
        },
        config
      );
      notify('הייצוא הופק בהצלחה');
      return text;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'שגיאה בהפקת הייצוא', 'error');
      return '';
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F8FA] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-3 px-4 sm:gap-8 sm:px-6">
          {/* Zone 1: Compact circular emblem + single wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              if (session) setActiveTab(getDefaultTabForRole(session.role));
            }}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap font-display text-base font-bold tracking-tight text-[#1B365D] sm:text-lg"
          >
            <img
              src="./logo-emblem.png"
              alt="סמל חופלת"
              className="h-8 w-8 shrink-0 rounded-full object-cover"
            />
            <span>חופ״לת ופיקוד</span>
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden items-center gap-6 md:flex" aria-label="תצוגות ראשיות">
            {session ? (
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
            ) : (
              <span className="shrink-0 whitespace-nowrap text-xs text-[#64748B]">
                תיאום ומעקב מנהלתי · בלמ״ס
              </span>
            )}
          </nav>

          {/* Zone 3: Install + single primary action */}
          <div className="flex shrink-0 items-center gap-2">
            <PWAInstallButton variant="header" className="hidden sm:inline-flex" />
            {session ? (
              <button
                type="button"
                onClick={handleLogout}
                className="shrink-0 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1B365D] hover:bg-[#F8FAFC]"
              >
                התנתק
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowIntegration(true)}
                className="shrink-0 whitespace-nowrap rounded-lg bg-[#1B365D] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142A4A]"
              >
                חיבור שרת
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="pb-16">
        {!session ? (
          <LoginView
            config={config}
            loading={loginLoading}
            error={loginError}
            onLogin={handleLogin}
            onOpenIntegration={() => setShowIntegration(true)}
          />
        ) : (
          <div className="mx-auto max-w-[1200px] space-y-5 px-4 py-6 sm:px-6">
            {/* Compact Balamas reminder + workspace toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="font-mono font-semibold text-[#0F172A]">{session.userId}</span>
                {formatUnitLabel(session.userId) && (
                  <>
                    <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                    <span className="text-xs font-medium text-[#475569]">
                      {formatUnitLabel(session.userId)}
                    </span>
                  </>
                )}
                <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                <span className="text-[#334155]">{roleLabel(session.role)}</span>
                <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                <span className="text-xs text-[#64748B]">
                  {config.mode === 'live' ? 'מחובר ל-Apps Script' : 'מצב מקומי (localStorage)'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <PWAInstallButton variant="link" className="sm:hidden" />
                <button
                  type="button"
                  onClick={() => setShowIntegration(true)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[#475569] underline-offset-4 hover:text-[#1B365D] hover:underline"
                >
                  <Server className="h-3.5 w-3.5" aria-hidden="true" />
                  חיבור ו-Webhook
                </button>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => void refreshDashboard()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#1B365D] disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  רענן
                </button>
              </div>
            </div>

            {/* Mobile role tabs */}
            {navTabs.length > 1 && (
              <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#E2E8F0]/70 p-1 md:hidden">
                {navTabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                      activeTab === t.id
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            {/* Quiet Form 102 line */}
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-950">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
              <span>
                סיווג בלמ״ס — תיאום מנהלתי בלבד (טופס 102). אין להזין שמות מלאים, מ״א, אבחנות או ממצאים רפואיים.
              </span>
            </div>

            {/* Active Role Section */}
            {activeTab === 'soldier' && (
              <SoldierView
                userId={session.userId}
                requests={session.data.requests || []}
                tracking={session.data.tracking || []}
                submitting={submittingReq}
                onSubmitRequest={handleSubmitRequest}
              />
            )}

            {activeTab === 'commander' && (
              <CommanderView
                requests={session.data.requests || []}
                tracking={session.data.tracking || []}
                slots={session.data.slots}
                busyReqId={busyReqId}
                onApprove={handleApproveRequest}
                onReject={handleRejectRequest}
              />
            )}

            {activeTab === 'medic' && (
              <MedicView
                requests={session.data.requests || []}
                tracking={session.data.tracking || []}
                slots={session.data.slots || []}
                isLocalMode={config.mode === 'local'}
                busyReqId={busyReqId}
                onAddSlot={handleAddSlot}
                onDeleteSlot={handleDeleteSlot}
                onSaveFollowUp={handleSaveFollowUp}
                onAssignRequest={handleApproveRequest}
                onExport={handleExport}
              />
            )}

            {activeTab === 'duty' && (
              <DutyOfficerView blockedDuties={session.data.blockedDuties || []} />
            )}

            {activeTab === 'admin' && session.role === 'אדמין' && (
              <AdminView
                users={managedUsers}
                loading={usersLoading}
                onSetPin={handleSetUserPin}
                onUpsertUser={handleUpsertUser}
                onDeleteUser={handleDeleteUser}
                backupSettings={backupSettings}
                backupHistory={backupHistory}
                backendConfig={config}
                backupRunning={backupRunning}
                onSaveBackupSettings={handleSaveBackupSettings}
                onRunBackupNow={(downloadFiles) => executeBackup('manual', downloadFiles)}
                onRestoreSnapshot={handleRestoreSnapshot}
              />
            )}
          </div>
        )}
      </main>

      {/* Integration & Deployment Modal */}
      {showIntegration && (
        <IntegrationModal
          config={config}
          webhookLog={webhookLog}
          onSaveConfig={handleSaveConfig}
          onResetLocal={handleResetLocal}
          onClose={() => setShowIntegration(false)}
        />
      )}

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
  );
}
