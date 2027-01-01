import { useMemo, useState, FormEvent } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AvailabilitySlot,
  BackendConfig,
  BackupHistoryEntry,
  BackupSettings,
  BackupSnapshot,
  ManagedUser,
  RequestRecord,
  TrackingRecord,
  UnitResetResult,
  UnitSoldierResetAction,
  UserRole,
} from '../types';
import { roleLabel } from '../lib/dateUtils';
import { buildUnitCode } from '../lib/unitUtils';
import { useUnitStructure } from '../lib/unitStructure';
import { generateSecurePin, isValidInitials, sanitizeInitials } from '../lib/security';
import { BackupSection } from './BackupSection';
import { SecurityLogSection } from './SecurityLogSection';
import { UnitStructureSection } from './UnitStructureSection';
import { UnitDeployGuideSection } from './UnitDeployGuideSection';
import { InfoTrigger } from './HelpContext';

interface AdminViewProps {
  adminId: string;
  users: ManagedUser[];
  requests: RequestRecord[];
  tracking: TrackingRecord[];
  slots: AvailabilitySlot[];
  loading: boolean;
  onSetPin: (targetUserId: string, newPin: string) => Promise<void>;
  onUpsertUser: (payload: {
    targetUserId: string;
    role: UserRole;
    unitCode: string;
    label: string;
    active: boolean;
    initials?: string;
    newPin?: string;
  }) => Promise<void>;
  onDeleteUser: (targetUserId: string) => Promise<void>;
  onResetUnitData: (payload: {
    unitCode: string;
    confirmUnitCode: string;
    soldierAction: UnitSoldierResetAction;
  }) => Promise<UnitResetResult>;
  backupSettings: BackupSettings;
  backupHistory: BackupHistoryEntry[];
  backendConfig: BackendConfig;
  backupRunning: boolean;
  onSaveBackupSettings: (next: BackupSettings) => void;
  onRunBackupNow: (downloadFiles: boolean) => Promise<void>;
  onRestoreSnapshot: (snapshot: BackupSnapshot) => Promise<void>;
  isDemoMode?: boolean;
  onOpenServerModal?: () => void;
}

type RoleFilter = 'all' | 'medics' | 'admin' | 'commanders' | 'duty' | 'soldiers';
type AdminSubTab = 'users' | 'backup' | 'security' | 'deploy';

function generateRandomPin(): string {
  return generateSecurePin(6);
}

export function AdminView({
  adminId,
  users,
  requests,
  tracking,
  slots,
  loading,
  onSetPin,
  onUpsertUser,
  onDeleteUser,
  onResetUnitData,
  backupSettings,
  backupHistory,
  backendConfig,
  backupRunning,
  onSaveBackupSettings,
  onRunBackupNow,
  onRestoreSnapshot,
  isDemoMode = false,
  onOpenServerModal,
}: AdminViewProps) {
  const [subTab, setSubTab] = useState<AdminSubTab>('users');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [draftPins, setDraftPins] = useState<Record<string, string>>({});
  const [draftInitials, setDraftInitials] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add new user form
  const [newId, setNewId] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newInitials, setNewInitials] = useState('');
  const [newInitialsError, setNewInitialsError] = useState('');
  const { config: unitCfg, companies, platoons } = useUnitStructure();
  const [newRole, setNewRole] = useState<UserRole>('חופל');
  const [newP, setNewP] = useState('');
  const [newM, setNewM] = useState('');
  const [newPin, setNewPin] = useState('');
  const [creating, setCreating] = useState(false);

  const kpis = useMemo(() => {
    const total = users.length;
    const activeMedics = users.filter((u) => u.role === 'חופל' && u.active).length;
    const commanders = users.filter((u) =>
      ['מפקד_ישיר', 'ממ', 'מפ', 'אדמין'].includes(u.role)
    ).length;
    const disabled = users.filter((u) => !u.active).length;
    return { total, activeMedics, commanders, disabled };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => {
        if (roleFilter === 'medics') return u.role === 'חופל';
        if (roleFilter === 'admin') return u.role === 'אדמין';
        if (roleFilter === 'commanders') {
          return u.role === 'מפקד_ישיר' || u.role === 'ממ' || u.role === 'מפ';
        }
        if (roleFilter === 'duty') return u.role === 'אחראי_תורנויות';
        if (roleFilter === 'soldiers') return u.role === 'חייל';
        return true;
      })
      .filter((u) =>
        q
          ? u.userId.toLowerCase().includes(q) ||
            u.label.toLowerCase().includes(q) ||
            u.unitCode.toLowerCase().includes(q) ||
            (u.initials || '').toLowerCase().includes(q)
          : true
      );
  }, [users, roleFilter, search]);

  function toggleReveal(userId: string) {
    setRevealedPins((prev) => ({ ...prev, [userId]: !prev[userId] }));
  }

  async function handleSavePin(user: ManagedUser) {
    const nextPin = (draftPins[user.userId] ?? '').trim();
    if (!nextPin || nextPin.length < 4) return;
    setSavingId(user.userId);
    try {
      await onSetPin(user.userId, nextPin);
      setDraftPins((prev) => {
        const copy = { ...prev };
        delete copy[user.userId];
        return copy;
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleCopyCredentials(user: ManagedUser) {
    const text = `מזהה: ${user.userId} | תפקיד: ${roleLabel(user.role)} | מסגרת: ${user.unitCode} | קוד PIN: ${user.pin}`;
    await navigator.clipboard.writeText(text);
    setCopiedId(user.userId);
    setTimeout(() => setCopiedId(null), 1800);
  }

  async function handleScopeChange(user: ManagedUser, nextUnitCode: string) {
    setSavingId(user.userId);
    try {
      await onUpsertUser({
        targetUserId: user.userId,
        role: user.role,
        unitCode: nextUnitCode,
        label: user.label,
        active: user.active,
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleToggleActive(user: ManagedUser) {
    if (user.isProtected) return;
    setSavingId(user.userId);
    try {
      await onUpsertUser({
        targetUserId: user.userId,
        role: user.role,
        unitCode: user.unitCode,
        label: user.label,
        active: !user.active,
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleSaveInitials(user: ManagedUser) {
    const raw = draftInitials[user.userId] ?? user.initials ?? '';
    const cleaned = sanitizeInitials(raw);
    if (!isValidInitials(cleaned)) return;
    setSavingId(user.userId);
    try {
      await onUpsertUser({
        targetUserId: user.userId,
        role: user.role,
        unitCode: user.unitCode,
        label: user.label,
        active: user.active,
        initials: cleaned,
      });
      setDraftInitials((prev) => {
        const copy = { ...prev };
        delete copy[user.userId];
        return copy;
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setNewInitialsError('');
    if (!newId.trim() || newPin.trim().length < 4) return;
    const cleanedInit = sanitizeInitials(newInitials);
    if (!isValidInitials(cleanedInit)) {
      setNewInitialsError('עד 5 תווים בלבד: אותיות, נקודה או גרשיים (למשל י.כ).');
      return;
    }
    const computedScope = unitCfg.singleCompany
      ? newM
        ? buildUnitCode('', Number(newM), '', unitCfg)
        : 'ALL'
      : newP
      ? buildUnitCode(Number(newP), newM ? Number(newM) : '', '', unitCfg)
      : 'ALL';
    setCreating(true);
    try {
      await onUpsertUser({
        targetUserId: newId.trim(),
        role: newRole,
        unitCode: computedScope || 'ALL',
        label: newLabel.trim() || newId.trim(),
        active: true,
        initials: cleanedInit,
        newPin: newPin.trim(),
      });
      setNewId('');
      setNewLabel('');
      setNewInitials('');
      setNewPin('');
      setNewP('');
      setNewM('');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Admin Sub-tabs */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#E2E8F0]/70 p-1 sm:w-fit">
        <button
          type="button"
          onClick={() => setSubTab('users')}
          className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
            subTab === 'users'
              ? 'bg-white text-[#0F172A] shadow-xs'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          ניהול משתמשים וסיסמאות
        </button>
        <button
          type="button"
          onClick={() => setSubTab('backup')}
          className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
            subTab === 'backup'
              ? 'bg-white text-[#0F172A] shadow-xs'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          גיבוי יומי ושחזור ({backupHistory.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('security')}
          className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
            subTab === 'security'
              ? 'bg-white text-[#0F172A] shadow-xs'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          יומן אבטחה
        </button>
        <button
          type="button"
          onClick={() => setSubTab('deploy')}
          className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
            subTab === 'deploy'
              ? 'bg-[#1B365D] text-white shadow-xs'
              : 'text-[#1B365D] hover:bg-white/60'
          }`}
        >
          התקנה ליחידה נפרדת
        </button>
      </div>

      {isDemoMode && subTab !== 'deploy' && (
        <div className="flex items-center gap-2 rounded-lg border border-[#D7C7A8] bg-[#EFE8D5]/70 px-3.5 py-2 text-xs text-[#4A351C]">
          <FlaskConical className="h-4 w-4 shrink-0 text-[#6B4E2E]" aria-hidden="true" />
          <span>
            מצב <strong>DEMO</strong> פעיל: ניהול המשתמשים, הגיבוי, איפוס המסגרת ויומן האבטחה
            מתבצעים בארגז החול המבודד בלבד ואינם משפיעים על הנתונים האמיתיים.
          </span>
        </div>
      )}

      {subTab === 'deploy' ? (
        <UnitDeployGuideSection onOpenServerModal={isDemoMode ? undefined : onOpenServerModal} />
      ) : subTab === 'security' ? (
        <SecurityLogSection isDemoMode={isDemoMode} />
      ) : subTab === 'backup' ? (
        <BackupSection
          adminId={adminId}
          users={users}
          requests={requests}
          tracking={tracking}
          slots={slots}
          settings={backupSettings}
          history={backupHistory}
          backendConfig={backendConfig}
          running={backupRunning}
          onSaveSettings={onSaveBackupSettings}
          onRunBackupNow={onRunBackupNow}
          onRestoreSnapshot={onRestoreSnapshot}
          onResetUnitData={onResetUnitData}
        />
      ) : (
        <>
          {/* KPI strip */}
          <section className="grid grid-cols-2 divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white sm:grid-cols-4 sm:divide-x sm:divide-x-reverse sm:divide-y-0">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-[#64748B]">סה״כ חשבונות</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#0F172A] tabular-nums">
            {kpis.total}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-[#64748B]">חופ״לים פעילים</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#15803D] tabular-nums">
            {kpis.activeMedics}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-[#64748B]">מפקדים ואדמין</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#1B365D] tabular-nums">
            {kpis.commanders}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-[#64748B]">חשבונות מושבתים</p>
          <p
            className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${
              kpis.disabled > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'
            }`}
          >
            {kpis.disabled}
          </p>
        </div>
      </section>

      {/* Unit Structure Configuration (Single-Company toggle / Company & Platoon counts / No Battalions) */}
      <UnitStructureSection />

      {/* Add User Form */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-[#0F172A]">
              הוספת חשבון / בעל תפקיד חדש
            </h2>
            <InfoTrigger topicId="admin-users" label="הסבר על ניהול משתמשים וסיסמאות" />
          </div>
        </div>

        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="newUserId" className="mb-1 block text-xs font-medium text-[#0F172A]">
                מזהה משתמש
              </label>
              <input
                id="newUserId"
                type="text"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="לדוגמה: 12MP / 121MM / 12H"
                required
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label htmlFor="newUserLabel" className="mb-1 block text-xs font-medium text-[#0F172A]">
                תיאור תפקיד
              </label>
              <input
                id="newUserLabel"
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="לדוגמה: חופ״ל גדוד 1, פלוגה 2"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label htmlFor="newUserInitials" className="mb-1 block text-xs font-medium text-[#0F172A]">
                ראשי תיבות (בקרה)
              </label>
              <input
                id="newUserInitials"
                type="text"
                maxLength={5}
                value={newInitials}
                onChange={(e) => {
                  setNewInitials(e.target.value);
                  if (newInitialsError) setNewInitialsError('');
                }}
                placeholder="י.כ"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
              />
              {newInitialsError ? (
                <p className="mt-1 text-[11px] text-[#B91C1C]">{newInitialsError}</p>
              ) : (
                <p className="mt-1 text-[10px] text-[#64748B]">אופציונלי · עד 5 תווים (ללא שם מלא)</p>
              )}
            </div>
            <div>
              <label htmlFor="newUserRole" className="mb-1 block text-xs font-medium text-[#0F172A]">
                הרשאת תפקיד
              </label>
              <select
                id="newUserRole"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
              >
                <option value="חופל">חופ״ל (H)</option>
                <option value="מפקד_ישיר">מפקד כיתה (C)</option>
                <option value="ממ">מ״מ (MM)</option>
                <option value="מפ">מ״פ (MP)</option>
                <option value="אחראי_תורנויות">משק תורנויות (T)</option>
                <option value="חייל">חייל</option>
                <option value="אדמין">אדמין</option>
              </select>
            </div>
            <div>
              <label htmlFor="newUserPin" className="mb-1 block text-xs font-medium text-[#0F172A]">
                קוד PIN (4+ תווים)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="newUserPin"
                  type="text"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="****"
                  minLength={4}
                  required
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => setNewPin(generateRandomPin())}
                  title="הפק קוד אקראי"
                  aria-label="הפק קוד אקראי"
                  className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[#475569] hover:border-[#1B365D] hover:text-[#1B365D]"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2">
              {!unitCfg.singleCompany && (
                <div>
                  <label htmlFor="newP" className="mb-1 block text-[11px] font-medium text-[#64748B]">
                    הרשאת פלוגה
                  </label>
                  <select
                    id="newP"
                    value={newP}
                    onChange={(e) => {
                      setNewP(e.target.value);
                      if (!e.target.value) setNewM('');
                    }}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0F172A]"
                  >
                    <option value="">כלל היחידה (ALL)</option>
                    {companies.map((p) => (
                      <option key={p} value={String(p)}>
                        פלוגה {p}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {(unitCfg.singleCompany || newP) && (
                <div>
                  <label htmlFor="newM" className="mb-1 block text-[11px] font-medium text-[#64748B]">
                    מחלקה
                  </label>
                  <select
                    id="newM"
                    value={newM}
                    onChange={(e) => setNewM(e.target.value)}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0F172A]"
                  >
                    <option value="">כל המחלקות</option>
                    {platoons.map((m) => (
                      <option key={m} value={String(m)}>
                        מחלקה {m}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={creating}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1B365D] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#142A4A] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {creating ? 'יוצר...' : 'הוסף חשבון'}
            </button>
          </div>
        </form>
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="חיפוש לפי מזהה, חופ״ל או מסגרת..."
            className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 pr-9 pl-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
          />
        </div>

        <div className="sm:hidden">
          <select
            aria-label="סינון לפי תפקיד"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
          >
            <option value="all">הכל</option>
            <option value="medics">חופ״לים (1–10)</option>
            <option value="admin">אדמין</option>
            <option value="commanders">מפקדים</option>
            <option value="duty">תורנויות</option>
            <option value="soldiers">חיילים</option>
          </select>
        </div>

        <div className="hidden items-center gap-1 rounded-lg bg-[#E2E8F0]/70 p-1 sm:flex">
          {(
            [
              { id: 'all', label: 'הכל' },
              { id: 'medics', label: 'חופ״לים (1–10)' },
              { id: 'admin', label: 'אדמין' },
              { id: 'commanders', label: 'מפקדים' },
              { id: 'duty', label: 'תורנויות' },
              { id: 'soldiers', label: 'חיילים' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                roleFilter === tab.id
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Password & Users Directory Table */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[#0F172A]">
            <KeyRound className="h-4 w-4 text-[#1B365D]" aria-hidden="true" />
            <span>ניהול סיסמאות והרשאות ({filteredUsers.length})</span>
            <InfoTrigger topicId="admin-users" label="הסבר על איפוס סיסמאות והרשאות" />
          </h3>
          {loading && <span className="text-xs text-[#64748B]">טוען משתמשים...</span>}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-3 pr-2 font-medium">מזהה חשבון</th>
                <th className="py-2.5 px-3 font-medium">ראשי תיבות</th>
                <th className="py-2.5 px-3 font-medium">תפקיד</th>
                <th className="py-2.5 px-3 font-medium">הרשאת מסגרת</th>
                <th className="py-2.5 px-3 font-medium">PIN נוכחי</th>
                <th className="py-2.5 px-3 font-medium">עדכון סיסמה</th>
                <th className="py-2.5 px-3 font-medium">סטטוס</th>
                <th className="py-2.5 pr-3 pl-2 font-medium">פעולות</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredUsers.map((u) => {
                const isRevealed = Boolean(revealedPins[u.userId]);
                const draft = draftPins[u.userId] ?? '';
                const hasInitDraft = Object.prototype.hasOwnProperty.call(draftInitials, u.userId);
                const initVal = hasInitDraft ? draftInitials[u.userId] : u.initials || '';
                const initValid = isValidInitials(initVal);
                const isBusy = savingId === u.userId;

                return (
                  <tr key={u.userId} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pl-3 pr-2">
                      <div className="font-mono text-sm font-semibold text-[#0F172A]">
                        {u.userId}
                        {u.initials && (
                          <span className="mr-1.5 font-sans text-xs font-medium text-[#1B365D]">
                            ({u.initials})
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#64748B]">{u.label}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          maxLength={5}
                          value={initVal}
                          onChange={(e) =>
                            setDraftInitials((prev) => ({ ...prev, [u.userId]: e.target.value }))
                          }
                          placeholder="י.כ"
                          aria-label={`ראשי תיבות עבור ${u.userId}`}
                          className={`w-16 rounded-md border bg-white px-2 py-1 text-center text-xs text-[#0F172A] ${
                            initValid ? 'border-[#CBD5E1]' : 'border-[#B91C1C]'
                          }`}
                        />
                        {hasInitDraft && (
                          <button
                            type="button"
                            disabled={isBusy || !initValid}
                            onClick={() => void handleSaveInitials(u)}
                            className="rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold text-[#1B365D] hover:border-[#1B365D] disabled:opacity-40"
                          >
                            שמור
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-[#334155]">
                      {roleLabel(u.role)}
                    </td>
                    <td className="py-3 px-3">
                      {u.isProtected ? (
                        <span className="font-mono text-xs font-semibold text-[#1B365D]">
                          ALL (מלא)
                        </span>
                      ) : (
                        <select
                          aria-label={`הרשאת מסגרת עבור ${u.userId}`}
                          value={u.unitCode}
                          disabled={isBusy}
                          onChange={(e) => void handleScopeChange(u, e.target.value)}
                          className="rounded-md border border-[#CBD5E1] bg-white px-2 py-1 font-mono text-xs text-[#0F172A]"
                        >
                          <option value="ALL">ALL</option>
                          <option value="1">גדוד 1 (1)</option>
                          <option value="2">גדוד 2 (2)</option>
                          <option value="3">גדוד 3 (3)</option>
                          {!['ALL', '1', '2', '3'].includes(u.unitCode) && (
                            <option value={u.unitCode}>{u.unitCode}</option>
                          )}
                        </select>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs text-[#0F172A] tabular-nums">
                          {isRevealed ? u.pin : '••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleReveal(u.userId)}
                          aria-label={isRevealed ? 'הסתר סיסמה' : 'הצג סיסמה'}
                          className="text-[#64748B] hover:text-[#0F172A]"
                        >
                          {isRevealed ? (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={draft}
                          onChange={(e) =>
                            setDraftPins((prev) => ({ ...prev, [u.userId]: e.target.value }))
                          }
                          placeholder="PIN חדש"
                          aria-label={`קוד PIN חדש עבור ${u.userId}`}
                          className="w-24 rounded-md border border-[#CBD5E1] bg-white px-2 py-1 font-mono text-xs text-[#0F172A]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftPins((prev) => ({
                              ...prev,
                              [u.userId]: generateRandomPin(),
                            }))
                          }
                          title="הפק סיסמה אקראית"
                          aria-label={`הפק סיסמה אקראית עבור ${u.userId}`}
                          className="rounded-md border border-[#CBD5E1] bg-white p-1 text-[#64748B] hover:border-[#1B365D] hover:text-[#1B365D]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || draft.trim().length < 4}
                          onClick={() => void handleSavePin(u)}
                          className="whitespace-nowrap rounded-md bg-[#1B365D] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#142A4A] disabled:opacity-40"
                        >
                          עדכן
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        disabled={u.isProtected || isBusy}
                        onClick={() => void handleToggleActive(u)}
                        className={`text-xs font-semibold ${
                          u.active ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        } ${u.isProtected ? 'cursor-default' : 'underline-offset-4 hover:underline'}`}
                      >
                        {u.active ? 'פעיל' : 'מושבת'}
                      </button>
                    </td>
                    <td className="py-3 pr-3 pl-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyCredentials(u)}
                          title="העתק פרטי התחברות"
                          aria-label={`העתק פרטי התחברות עבור ${u.userId}`}
                          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[#1B365D] hover:underline"
                        >
                          {copiedId === u.userId ? (
                            <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {copiedId === u.userId ? 'הועתק' : 'העתק'}
                        </button>
                        {!u.isProtected && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onDeleteUser(u.userId)}
                            title="מחק חשבון"
                            aria-label={`מחק חשבון ${u.userId}`}
                            className="text-[#94A3B8] transition-colors hover:text-[#B91C1C] disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
        </>
      )}
    </div>
  );
}
