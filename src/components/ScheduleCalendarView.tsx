import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  AvailabilitySlot,
  BackendConfig,
  RequestRecord,
  TrackingRecord,
  UrgencyLevel,
} from '../types';
import {
  evaluateDeadline,
  formatHebrewDateTime,
  scanForm102Warnings,
  treatmentStatusLabel,
} from '../lib/dateUtils';
import {
  BATTALIONS,
  buildUnitCode,
  COMPANIES,
  formatIdWithInitials,
  formatUnitLabel,
  parseUnitId,
  PLATOONS,
} from '../lib/unitUtils';
import {
  buildGoogleCalendarAddUrl,
  buildMailtoShareUrl,
  buildScheduleShareText,
  buildWhatsAppShareUrl,
  CALENDAR_CATEGORIES,
  CalendarEventCategory,
  CalendarSyncSettings,
  deleteManualEvent,
  downloadIcsFile,
  ExportableCalendarEvent,
  formatManualUnitLabel,
  generateIcsContent,
  loadCalendarSyncSettings,
  loadManualEvents,
  ManualCalendarEvent,
  matchesManualEventUnitFilter,
  saveCalendarSyncSettings,
  shareScheduleNatively,
  syncCalendarWithBackend,
  upsertManualEvent,
} from '../lib/calendarUtils';
import { useViewport } from '../hooks/useViewport';
import { HelpTopicId } from '../data/helpTopics';
import { UnitFilterValue } from './UnitFilterBar';
import { InfoTrigger } from './HelpContext';

type CalendarMode = 'week' | 'day';
type ShareScope = 'period' | 'all';

type CalendarItem =
  | {
      kind: 'slot_free';
      key: string;
      dateKey: string;
      timeLabel: string;
      sortTime: string;
      isPast: boolean;
      slot: AvailabilitySlot;
    }
  | {
      kind: 'slot_assigned';
      key: string;
      dateKey: string;
      timeLabel: string;
      sortTime: string;
      isPast: boolean;
      urgency: UrgencyLevel;
      slot: AvailabilitySlot;
    }
  | {
      kind: 'appointment';
      key: string;
      dateKey: string;
      timeLabel: string;
      sortTime: string;
      isPast: boolean;
      urgency: UrgencyLevel;
      record: TrackingRecord;
    }
  | {
      kind: 'deadline14';
      key: string;
      dateKey: string;
      timeLabel: string;
      sortTime: string;
      isPast: boolean;
      urgency: UrgencyLevel;
      record: TrackingRecord;
      overdue: boolean;
    }
  | {
      kind: 'manual';
      key: string;
      dateKey: string;
      timeLabel: string;
      sortTime: string;
      isPast: boolean;
      urgency: UrgencyLevel;
      event: ManualCalendarEvent;
    };

interface ScheduleCalendarViewProps {
  slots: AvailabilitySlot[];
  tracking: TrackingRecord[];
  requests?: RequestRecord[];
  initialsMap?: Record<string, string>;
  infoTopicId: HelpTopicId;
  unitFilter?: UnitFilterValue;
  currentUserId?: string;
  userPin?: string;
  backendConfig?: BackendConfig;
  isLocalMode?: boolean;
  canManageManual?: boolean;
  onEditTracking?: (record: TrackingRecord) => void;
  onDeleteSlot?: (slotId: string) => Promise<void>;
}

const HEBREW_DAY_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseIsoToLocalDateKey(iso?: string): { dateKey: string; timeLabel: string } | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return {
    dateKey: toDateKey(d),
    timeLabel: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`,
  };
}

function addMinutesToHm(hm: string, minutes: number): string {
  const [h, m] = hm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return '10:00';
  const total = (h * 60 + m + minutes) % (24 * 60);
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

function startOfWeekSunday(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() - copy.getDay());
  return copy;
}

function addDays(date: Date, delta: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + delta);
  return copy;
}

function formatDayShort(date: Date): string {
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

function formatWeekTitle(start: Date): string {
  const end = addDays(start, 6);
  const startLabel = start.toLocaleDateString('he-IL', { day: 'numeric', month: 'long' });
  const endLabel = end.toLocaleDateString('he-IL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return `${startLabel} – ${endLabel}`;
}

function formatDayTitle(date: Date): string {
  return date.toLocaleDateString('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function isEventPast(dateKey: string, endTime: string | undefined, nowMs: number): boolean {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return false;
  const [y, m, d] = parts;
  const hm = endTime && /^\d{2}:\d{2}$/.test(endTime) ? endTime : '23:59';
  const [hh, mm] = hm.split(':').map(Number);
  const end = new Date(y, m - 1, d, hh, mm, 59);
  return end.getTime() < nowMs;
}

function requestTypeToUrgency(reqType?: string): UrgencyLevel {
  if (reqType === 'דחוף') return 'דחופה';
  if (reqType === 'מעקב') return 'בינונית';
  return 'רגילה';
}

function getUrgencyPalette(urgency: UrgencyLevel): {
  compact: string;
  timeText: string;
  badgeText: string;
  rowAccent: string;
  label: string;
} {
  if (urgency === 'דחופה') {
    return {
      compact: 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]',
      timeText: 'text-[#B91C1C]',
      badgeText: 'text-[#B91C1C]',
      rowAccent: 'border-r-[3px] border-r-[#B91C1C] bg-[#FEF2F2]/40',
      label: 'דחופה',
    };
  }
  if (urgency === 'בינונית') {
    return {
      compact: 'border-[#B45309] bg-[#FFFBEB] text-[#92400E]',
      timeText: 'text-[#B45309]',
      badgeText: 'text-[#B45309]',
      rowAccent: 'border-r-[3px] border-r-[#B45309] bg-[#FFFBEB]/40',
      label: 'בינונית',
    };
  }
  return {
    compact: 'border-[#1B365D] bg-[#EEF2F7] text-[#1B365D]',
    timeText: 'text-[#1B365D]',
    badgeText: 'text-[#1B365D]',
    rowAccent: 'border-r-[3px] border-r-[#1B365D]',
    label: 'רגילה',
  };
}

const PAST_COMPACT_CLASS =
  'opacity-45 grayscale-[60%] blur-[0.45px] transition-all hover:opacity-90 hover:grayscale-0 hover:blur-0';
const PAST_ROW_CLASS =
  'opacity-45 grayscale-[60%] blur-[0.45px] transition-all hover:opacity-90 hover:grayscale-0 hover:blur-0';

function parseUnitCodeToParts(unitCode?: string): {
  battalion: string;
  company: string;
  platoon: string;
} {
  if (!unitCode || unitCode === 'ALL') {
    return { battalion: '', company: '', platoon: '' };
  }
  const parsed = parseUnitId(unitCode);
  if (!parsed.isValid) return { battalion: '', company: '', platoon: '' };
  return {
    battalion: parsed.battalion ? String(parsed.battalion) : '',
    company: parsed.company ? String(parsed.company) : '',
    platoon: parsed.platoon ? String(parsed.platoon) : '',
  };
}

function calendarItemToExportable(
  item: CalendarItem,
  initialsMap?: Record<string, string>
): ExportableCalendarEvent {
  if (item.kind === 'slot_free') {
    return {
      uid: `slot-free-${item.slot.id}`,
      title: `סלוט פנוי ליחידה (${item.slot.id})`,
      date: item.dateKey,
      startTime: item.slot.startTime,
      endTime: item.slot.endTime,
      location: 'כלל היחידה · חופ״ל',
      category: 'סלוט יחידה',
      description: `סלוט פנוי לשיבוץ · מזהה סלוט: ${item.slot.id}`,
    };
  }
  if (item.kind === 'slot_assigned') {
    const unit = formatUnitLabel(item.slot.assignedSoldierId || '');
    const idLabel = item.slot.assignedSoldierId
      ? formatIdWithInitials(item.slot.assignedSoldierId, initialsMap)
      : 'חייל';
    return {
      uid: `slot-assigned-${item.slot.id}`,
      title: `תור חופ״ל משובץ · ${idLabel}`,
      date: item.dateKey,
      startTime: item.slot.startTime,
      endTime: item.slot.endTime,
      location: unit || 'יחידה · חופ״ל',
      category: 'סלוט משובץ',
      description: [
        `מזהה סלוט: ${item.slot.id}`,
        item.slot.assignedReqId ? `בקשה: ${item.slot.assignedReqId}` : '',
        unit ? `מסגרת: ${unit}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }
  if (item.kind === 'appointment') {
    const unit = formatUnitLabel(item.record.מזהה_חייל);
    const idLabel = formatIdWithInitials(item.record.מזהה_חייל, initialsMap);
    return {
      uid: `appt-${item.record.מזהה_חייל}-${item.dateKey}`,
      title: `תור קבוע · ${idLabel}`,
      date: item.dateKey,
      startTime: item.timeLabel,
      endTime: addMinutesToHm(item.timeLabel, 30),
      location: unit || 'חופ״ל',
      category: 'תור קבוע',
      description: [
        `סטטוס: ${treatmentStatusLabel(item.record.סטטוס_טיפול)}`,
        `דחיפות: ${item.record.דרגת_דחיפות}`,
        item.record.הערה_מנהלתית ? `הערה מנהלתית: ${item.record.הערה_מנהלתית}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }
  if (item.kind === 'manual') {
    const unitLabel = formatManualUnitLabel(item.event.unitCode);
    const assigneeLabel = item.event.assigneeId
      ? formatIdWithInitials(item.event.assigneeId, initialsMap)
      : '';
    return {
      uid: `manual-${item.event.id}`,
      title: item.event.title,
      date: item.dateKey,
      startTime: item.event.startTime,
      endTime: item.event.endTime,
      location: unitLabel,
      category: item.event.category,
      description: [
        `סוג: ${item.event.category}`,
        `שיוך ליחידה: ${unitLabel}`,
        assigneeLabel ? `מזהה משויך: ${assigneeLabel}` : '',
        item.event.note ? `הערה מנהלתית: ${item.event.note}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }
  const unit = formatUnitLabel(item.record.מזהה_חייל);
  const idLabel = formatIdWithInitials(item.record.מזהה_חייל, initialsMap);
  return {
    uid: `deadline14-${item.record.מזהה_חייל}-${item.dateKey}`,
    title: `יעד 14 יום · ${idLabel}`,
    date: item.dateKey,
    allDay: true,
    location: unit || 'חופ״ל',
    category: 'יעד 14 יום',
    description: [
      `סטטוס: ${treatmentStatusLabel(item.record.סטטוס_טיפול)}`,
      item.overdue ? 'מצב: חריגה מיעד' : 'יעד גג לביצוע טיפול',
    ].join('\n'),
  };
}

export function ScheduleCalendarView({
  slots,
  tracking,
  requests = [],
  initialsMap,
  infoTopicId,
  unitFilter,
  currentUserId,
  userPin,
  backendConfig,
  isLocalMode = false,
  canManageManual = true,
  onEditTracking,
  onDeleteSlot,
}: ScheduleCalendarViewProps) {
  const { isMobile } = useViewport();
  const [mode, setMode] = useState<CalendarMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });

  // Manual events (persisted locally)
  const [manualEvents, setManualEvents] = useState<ManualCalendarEvent[]>(() =>
    loadManualEvents()
  );

  // Manual event editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(() => toDateKey(new Date()));
  const [evStart, setEvStart] = useState('10:00');
  const [evEnd, setEvEnd] = useState('10:30');
  const [evBattalion, setEvBattalion] = useState('');
  const [evCompany, setEvCompany] = useState('');
  const [evPlatoon, setEvPlatoon] = useState('');
  const [evAssigneeId, setEvAssigneeId] = useState('');
  const [evCategory, setEvCategory] = useState<CalendarEventCategory>('ישיבה');
  const [evUrgency, setEvUrgency] = useState<UrgencyLevel>('רגילה');
  const [evNote, setEvNote] = useState('');
  const [evError, setEvError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Share panel state
  const [shareOpen, setShareOpen] = useState(false);
  const [shareScope, setShareScope] = useState<ShareScope>('period');
  const [shareCopied, setShareCopied] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  // Auto Google Calendar sync state (via Apps Script CalendarApp)
  const [syncSettings, setSyncSettings] = useState<CalendarSyncSettings>(() =>
    loadCalendarSyncSettings()
  );
  const [syncing, setSyncing] = useState(false);
  const lastSyncedSignatureRef = useRef<string>('');

  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const weekStart = useMemo(() => startOfWeekSunday(anchorDate), [anchorDate]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const activeDayKey = toDateKey(anchorDate);
  const periodTitle = mode === 'week' ? formatWeekTitle(weekStart) : formatDayTitle(anchorDate);

  const activeFilterUnitLabel = useMemo(() => {
    if (!unitFilter || (!unitFilter.battalion && !unitFilter.company && !unitFilter.platoon)) {
      return '';
    }
    const code = buildUnitCode(
      unitFilter.battalion ? Number(unitFilter.battalion) : '',
      unitFilter.company ? Number(unitFilter.company) : '',
      unitFilter.platoon ? Number(unitFilter.platoon) : ''
    );
    return formatUnitLabel(code);
  }, [unitFilter]);

  const filteredManualEvents = useMemo(
    () => manualEvents.filter((ev) => matchesManualEventUnitFilter(ev, unitFilter)),
    [manualEvents, unitFilter]
  );

  const { itemsByDate, allFilteredItems } = useMemo(() => {
    const nowMs = Date.now();
    const requestById = new Map<string, RequestRecord>();
    requests.forEach((r) => {
      requestById.set(r.מזהה_בקשה, r);
    });
    const trackingBySoldier = new Map<string, TrackingRecord>();
    tracking.forEach((t) => {
      trackingBySoldier.set(t.מזהה_חייל.toUpperCase(), t);
    });

    const map = new Map<string, CalendarItem[]>();
    const all: CalendarItem[] = [];
    const push = (item: CalendarItem) => {
      all.push(item);
      const list = map.get(item.dateKey) || [];
      list.push(item);
      map.set(item.dateKey, list);
    };

    slots.forEach((slot) => {
      if (!slot.date || !/^\d{4}-\d{2}-\d{2}/.test(slot.date)) return;
      const dateKey = slot.date.slice(0, 10);
      const isPast = isEventPast(dateKey, slot.endTime || slot.startTime, nowMs);

      if (slot.status === 'פנוי') {
        push({
          kind: 'slot_free',
          key: `slot-${slot.id}`,
          dateKey,
          timeLabel: `${slot.startTime}–${slot.endTime}`,
          sortTime: slot.startTime || '00:00',
          isPast,
          slot,
        });
      } else {
        const linkedReq = slot.assignedReqId
          ? requestById.get(slot.assignedReqId)
          : undefined;
        const linkedTrk = slot.assignedSoldierId
          ? trackingBySoldier.get(slot.assignedSoldierId.toUpperCase())
          : undefined;
        const urgency: UrgencyLevel = linkedReq
          ? requestTypeToUrgency(linkedReq.סוג_בקשה)
          : linkedTrk?.דרגת_דחיפות || 'רגילה';

        push({
          kind: 'slot_assigned',
          key: `slot-${slot.id}`,
          dateKey,
          timeLabel: `${slot.startTime}–${slot.endTime}`,
          sortTime: slot.startTime || '00:00',
          isPast,
          urgency,
          slot,
        });
      }
    });

    tracking.forEach((record) => {
      if (record.סטטוס_טיפול === 'סגור') return;
      const appt = parseIsoToLocalDateKey(record.מועד_תור_קבוע);
      if (appt) {
        const endHm = addMinutesToHm(appt.timeLabel, 30);
        push({
          kind: 'appointment',
          key: `appt-${record.מזהה_חייל}`,
          dateKey: appt.dateKey,
          timeLabel: appt.timeLabel,
          sortTime: appt.timeLabel,
          isPast: isEventPast(appt.dateKey, endHm, nowMs),
          urgency: record.דרגת_דחיפות || 'רגילה',
          record,
        });
      }
      const d14 = parseIsoToLocalDateKey(record.יעד_גג_14_יום);
      if (d14) {
        const eval14 = evaluateDeadline(record.יעד_גג_14_יום);
        const overdue = eval14.state === 'overdue';
        push({
          kind: 'deadline14',
          key: `d14-${record.מזהה_חייל}`,
          dateKey: d14.dateKey,
          timeLabel: 'יעד 14 יום',
          sortTime: '23:59',
          isPast: isEventPast(d14.dateKey, '23:59', nowMs),
          urgency: overdue ? 'דחופה' : 'בינונית',
          record,
          overdue,
        });
      }
    });

    filteredManualEvents.forEach((event) => {
      push({
        kind: 'manual',
        key: `manual-${event.id}`,
        dateKey: event.date,
        timeLabel: `${event.startTime}–${event.endTime}`,
        sortTime: event.startTime || '00:00',
        isPast: isEventPast(event.date, event.endTime || event.startTime, nowMs),
        urgency: event.urgency || 'רגילה',
        event,
      });
    });

    map.forEach((list) => {
      list.sort((a, b) => a.sortTime.localeCompare(b.sortTime));
    });
    return { itemsByDate: map, allFilteredItems: all };
  }, [slots, tracking, requests, filteredManualEvents]);

  const activeDayItems = itemsByDate.get(activeDayKey) || [];
  const weekDaysKeys = useMemo(() => new Set(weekDays.map(toDateKey)), [weekDays]);

  const periodItems = useMemo(() => {
    if (mode === 'day') {
      return activeDayItems;
    }
    return allFilteredItems.filter((item) => weekDaysKeys.has(item.dateKey));
  }, [mode, activeDayItems, allFilteredItems, weekDaysKeys]);

  const exportSourceItems = shareScope === 'period' ? periodItems : allFilteredItems;
  const exportableEvents = useMemo(
    () => exportSourceItems.map((it) => calendarItemToExportable(it, initialsMap)),
    [exportSourceItems, initialsMap]
  );

  const shareText = useMemo(
    () =>
      buildScheduleShareText(
        shareScope === 'period' ? periodTitle : 'כלל התאריכים המסוננים',
        exportableEvents,
        activeFilterUnitLabel || undefined
      ),
    [shareScope, periodTitle, exportableEvents, activeFilterUnitLabel]
  );

  const noteWarnings = useMemo(() => scanForm102Warnings(evNote), [evNote]);

  const flashNotice = useCallback((message: string) => {
    setStatusNotice(message);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === message ? '' : prev));
    }, 2800);
  }, []);

  const syncableEvents = useMemo(
    () => allFilteredItems.map((it) => calendarItemToExportable(it, initialsMap)),
    [allFilteredItems, initialsMap]
  );

  const syncSignature = useMemo(
    () =>
      syncableEvents
        .map((ev) => `${ev.uid}|${ev.date}|${ev.startTime || ''}|${ev.endTime || ''}|${ev.title}|${ev.location || ''}`)
        .sort()
        .join(';;'),
    [syncableEvents]
  );

  const isLiveSyncReady = Boolean(
    !isLocalMode && backendConfig?.mode === 'live' && currentUserId && userPin
  );

  const runCalendarSync = useCallback(
    async (silent: boolean) => {
      if (syncing) return;
      if (!backendConfig || backendConfig.mode !== 'live' || isLocalMode) {
        const next: CalendarSyncSettings = {
          ...syncSettings,
          lastSyncAt: new Date().toISOString(),
          lastSyncCount: syncableEvents.length,
          lastSyncStatus: 'local_pending',
          lastSyncError: undefined,
        };
        saveCalendarSyncSettings(next);
        setSyncSettings(next);
        if (!silent) {
          flashNotice('במצב מקומי הסנכרון החי מושהה — התחבר לשרת חי לסנכרון אוטומטי');
        }
        return;
      }

      setSyncing(true);
      try {
        const res = await syncCalendarWithBackend({
          config: backendConfig,
          userId: currentUserId,
          pin: userPin,
          events: syncableEvents,
        });
        if (res.ok) {
          lastSyncedSignatureRef.current = syncSignature;
          const next: CalendarSyncSettings = {
            ...syncSettings,
            calendarName: res.calendarName || syncSettings.calendarName || 'יומן חופ״לת (בלמ״ס)',
            lastSyncAt: res.at || new Date().toISOString(),
            lastSyncCount: res.synced ?? syncableEvents.length,
            lastSyncStatus: res.skipped ? 'local_pending' : 'ok',
            lastSyncError: undefined,
          };
          saveCalendarSyncSettings(next);
          setSyncSettings(next);
          if (!silent) {
            flashNotice(`סונכרנו ${next.lastSyncCount ?? 0} אירועים ליומן Google`);
          }
        } else {
          lastSyncedSignatureRef.current = syncSignature;
          const next: CalendarSyncSettings = {
            ...syncSettings,
            lastSyncStatus: 'error',
            lastSyncError: res.error || 'שגיאה בסנכרון ליומן Google',
          };
          saveCalendarSyncSettings(next);
          setSyncSettings(next);
          if (!silent) {
            flashNotice(next.lastSyncError || 'שגיאה בסנכרון ליומן Google');
          }
        }
      } finally {
        setSyncing(false);
      }
    },
    [
      backendConfig,
      currentUserId,
      flashNotice,
      isLocalMode,
      syncSettings,
      syncSignature,
      syncableEvents,
      syncing,
      userPin,
    ]
  );

  function handleToggleAutoSync(enabled: boolean) {
    const next: CalendarSyncSettings = {
      ...syncSettings,
      autoSyncEnabled: enabled,
    };
    saveCalendarSyncSettings(next);
    setSyncSettings(next);
    if (enabled && isLiveSyncReady) {
      lastSyncedSignatureRef.current = '';
      flashNotice('סנכרון אוטומטי הופעל');
    } else if (enabled) {
      flashNotice('סנכרון אוטומטי נשמר ויפעל עם חיבור שרת חי');
    } else {
      flashNotice('סנכרון אוטומטי כובה');
    }
  }

  useEffect(() => {
    if (!syncSettings.autoSyncEnabled || !isLiveSyncReady) return;
    if (syncSignature === lastSyncedSignatureRef.current) return;
    const timer = setTimeout(() => {
      void runCalendarSync(true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [syncSettings.autoSyncEnabled, isLiveSyncReady, syncSignature, runCalendarSync]);

  function shift(delta: number) {
    setAnchorDate((prev) => addDays(prev, mode === 'week' ? delta * 7 : delta));
  }

  function jumpToToday() {
    const now = new Date();
    setAnchorDate(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  }

  function openDay(day: Date) {
    setAnchorDate(day);
    setMode('day');
  }

  function openNewManualEvent(defaultDate?: string) {
    setEditingEventId(null);
    setEvTitle('');
    setEvDate(defaultDate || activeDayKey);
    setEvStart('10:00');
    setEvEnd('10:30');
    setEvBattalion(unitFilter?.battalion || '');
    setEvCompany(unitFilter?.company || '');
    setEvPlatoon(unitFilter?.platoon || '');
    setEvAssigneeId('');
    setEvCategory('ישיבה');
    setEvUrgency('רגילה');
    setEvNote('');
    setEvError('');
    setShareOpen(false);
    setEditorOpen(true);
  }

  function openEditManualEvent(event: ManualCalendarEvent) {
    const parts = parseUnitCodeToParts(event.unitCode);
    setEditingEventId(event.id);
    setEvTitle(event.title);
    setEvDate(event.date);
    setEvStart(event.startTime);
    setEvEnd(event.endTime);
    setEvBattalion(parts.battalion);
    setEvCompany(parts.company);
    setEvPlatoon(parts.platoon);
    setEvAssigneeId(event.assigneeId || '');
    setEvCategory(event.category);
    setEvUrgency(event.urgency || 'רגילה');
    setEvNote(event.note || '');
    setEvError('');
    setShareOpen(false);
    setEditorOpen(true);
  }

  function handleSaveManualEvent(e: FormEvent) {
    e.preventDefault();
    const trimmedTitle = evTitle.trim();
    if (!trimmedTitle) {
      setEvError('נא להזין כותרת לאירוע.');
      return;
    }
    if (!evDate || !evStart || !evEnd) {
      setEvError('נא להשלים תאריך ושעות.');
      return;
    }
    if (evEnd <= evStart) {
      setEvError('שעת הסיום חייבת להיות אחרי שעת ההתחלה.');
      return;
    }

    const builtUnit =
      buildUnitCode(
        evBattalion ? Number(evBattalion) : '',
        evCompany ? Number(evCompany) : '',
        evPlatoon ? Number(evPlatoon) : ''
      ) || 'ALL';

    const next = upsertManualEvent({
      id: editingEventId || undefined,
      title: trimmedTitle,
      date: evDate,
      startTime: evStart,
      endTime: evEnd,
      unitCode: builtUnit,
      assigneeId: evAssigneeId.trim() || undefined,
      category: evCategory,
      urgency: evUrgency,
      note: evNote.trim() || undefined,
      createdBy: currentUserId,
    });
    setManualEvents(next);
    setEditorOpen(false);
    setEditingEventId(null);
    setEvError('');

    const [y, m, d] = evDate.split('-').map(Number);
    if (!Number.isNaN(y) && !Number.isNaN(m) && !Number.isNaN(d)) {
      setAnchorDate(new Date(y, m - 1, d));
    }
    flashNotice(editingEventId ? 'האירוע עודכן ביומן' : 'האירוע נוסף ליומן');
  }

  function handleDeleteManualEvent(id: string) {
    const next = deleteManualEvent(id);
    setManualEvents(next);
    setConfirmDeleteId(null);
    if (editingEventId === id) {
      setEditorOpen(false);
      setEditingEventId(null);
    }
    flashNotice('האירוע הוסר מהיומן');
  }

  function buildCurrentIcs(): { filename: string; content: string } {
    const fileDate = shareScope === 'period' ? activeDayKey : todayKey;
    const content = generateIcsContent(exportableEvents, 'יומן חופ״לת (בלמ״ס)');
    return {
      filename: `hofel_calendar_${fileDate}.ics`,
      content,
    };
  }

  function handleDownloadIcs() {
    if (exportableEvents.length === 0) {
      flashNotice('אין אירועים לייצוא בתצוגה זו');
      return;
    }
    const { filename, content } = buildCurrentIcs();
    downloadIcsFile(filename, content);
    flashNotice(`יוצאו ${exportableEvents.length} אירועים לקובץ ‎.ics`);
  }

  async function handleCopyShareText() {
    try {
      await navigator.clipboard.writeText(shareText);
      setShareCopied(true);
      flashNotice('סיכום היומן הועתק ללוח');
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      flashNotice('לא ניתן להעתיק אוטומטית בדפדפן זה');
    }
  }

  async function handleNativeShare() {
    const { filename, content } = buildCurrentIcs();
    const res = await shareScheduleNatively({
      title: `יומן חופ״לת · ${shareScope === 'period' ? periodTitle : 'כלל התאריכים'}`,
      text: shareText,
      icsFilename: filename,
      icsContent: content,
    });
    if (res === 'shared') {
      flashNotice('היומן שותף בהצלחה');
    } else if (res === 'unsupported') {
      await handleCopyShareText();
    }
  }

  const weekTotalEvents = weekDays.reduce(
    (sum, day) => sum + (itemsByDate.get(toDateKey(day))?.length || 0),
    0
  );

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[#1B365D]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#0F172A]">יומן שבועי / יומי</h2>
          <InfoTrigger topicId={infoTopicId} label="הסבר על יומן סלוטים ותורים" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Action Buttons: Manual Event, Share, Export */}
          {canManageManual && (
            <button
              type="button"
              onClick={() => (editorOpen ? setEditorOpen(false) : openNewManualEvent())}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#115E59]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              אירוע ידני
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setEditorOpen(false);
              setShareOpen((prev) => !prev);
            }}
            aria-expanded={shareOpen}
            className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-colors ${
              shareOpen
                ? 'border-[#1B365D] bg-[#EEF2F7] text-[#1B365D]'
                : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#1B365D]'
            }`}
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            שיתוף
          </button>

          <button
            type="button"
            onClick={handleDownloadIcs}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1B365D] bg-white px-3 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-[#F8FAFC]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            ייצוא .ics
          </button>

          {/* Week / Day Toggle */}
          <div
            className="inline-flex items-center rounded-lg bg-[#E2E8F0]/70 p-1"
            role="tablist"
            aria-label="מצב תצוגת יומן"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'week'}
              onClick={() => setMode('week')}
              className={`min-h-[30px] whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors ${
                mode === 'week'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              שבועי
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'day'}
              onClick={() => setMode('day')}
              className={`min-h-[30px] whitespace-nowrap rounded-md px-3 text-xs font-semibold transition-colors ${
                mode === 'day'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              יומי
            </button>
          </div>

          {/* Date Navigation */}
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => shift(-1)}
              aria-label={mode === 'week' ? 'שבוע קודם' : 'יום קודם'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#1B365D] hover:text-[#1B365D]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="h-9 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:border-[#1B365D]"
            >
              היום
            </button>
            <button
              type="button"
              onClick={() => shift(1)}
              aria-label={mode === 'week' ? 'שבוע הבא' : 'יום הבא'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#1B365D] hover:text-[#1B365D]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Transient feedback */}
      {statusNotice && (
        <div
          role="status"
          className="mt-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1B365D]"
        >
          {statusNotice}
        </div>
      )}

      {/* Share Panel */}
      {shareOpen && (
        <div className="mt-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#0F172A]">שיתוף וייצוא יומן (בלמ״ס)</h3>
            <button
              type="button"
              onClick={() => setShareOpen(false)}
              aria-label="סגור חלון שיתוף"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#64748B] hover:bg-white hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-lg bg-[#E2E8F0]/80 p-1">
              <button
                type="button"
                onClick={() => setShareScope('period')}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  shareScope === 'period'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569]'
                }`}
              >
                {mode === 'week' ? 'שבוע נוכחי' : 'יום נוכחי'} ({periodItems.length})
              </button>
              <button
                type="button"
                onClick={() => setShareScope('all')}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  shareScope === 'all'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569]'
                }`}
              >
                כל המסוננים ({allFilteredItems.length})
              </button>
            </div>

            <span className="text-[11px] text-[#64748B]">
              ללא שמות מלאים, מספרי טלפון או מידע רפואי
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 text-xs font-semibold text-white hover:bg-[#142A4A]"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              שיתוף מהיר
            </button>

            <button
              type="button"
              onClick={() => void handleCopyShareText()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#0F172A] hover:border-[#1B365D]"
            >
              {shareCopied ? (
                <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {shareCopied ? 'הועתק' : 'העתקת סיכום'}
            </button>

            <a
              href={buildWhatsAppShareUrl(shareText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#15803D]/40 bg-white px-3.5 text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4]"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              WhatsApp
            </a>

            <a
              href={buildMailtoShareUrl(
                `יומן חופ״לת · ${shareScope === 'period' ? periodTitle : 'כלל התאריכים'}`,
                shareText
              )}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#334155] hover:border-[#1B365D]"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              דוא״ל
            </a>

            <button
              type="button"
              onClick={handleDownloadIcs}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1B365D] bg-white px-3.5 text-xs font-semibold text-[#1B365D] hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              הורד ל-Google / Outlook (.ics)
            </button>
          </div>

          <textarea
            value={shareText}
            readOnly
            rows={4}
            aria-label="תצוגה מקדימה לסיכום היומן לשיתוף"
            className="mt-3 w-full rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-xs leading-relaxed text-[#334155]"
          />

          {/* Automatic Google Calendar Sync (Apps Script CalendarApp) */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <label
                htmlFor="autoCalSyncToggle"
                className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0F172A]"
              >
                <input
                  id="autoCalSyncToggle"
                  type="checkbox"
                  checked={syncSettings.autoSyncEnabled}
                  onChange={(e) => handleToggleAutoSync(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] accent-[#1B365D]"
                />
                <span>סנכרון אוטומטי ליומן Google</span>
              </label>
              <p className="text-[11px] text-[#64748B]">
                {syncSettings.lastSyncStatus === 'ok' && syncSettings.lastSyncAt
                  ? `סונכרן לאחרונה: ${formatHebrewDateTime(syncSettings.lastSyncAt)} (${syncSettings.lastSyncCount ?? 0} אירועים)`
                  : syncSettings.lastSyncStatus === 'error'
                  ? syncSettings.lastSyncError || 'שגיאה בסנכרון האחרון'
                  : isLiveSyncReady
                  ? 'מסנכרן אל יומן "יומן חופ״לת (בלמ״ס)" דרך Apps Script'
                  : 'במצב מקומי הסנכרון יפעל לאחר חיבור שרת חי ועדכון Code.gs'}
              </p>
            </div>

            <button
              type="button"
              disabled={syncing}
              onClick={() => void runCalendarSync(false)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#1B365D] bg-white px-3 text-xs font-semibold text-[#1B365D] hover:bg-[#EEF2F7] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {syncing ? 'מסנכרן…' : 'סנכרן עכשיו'}
            </button>
          </div>
        </div>
      )}

      {/* Manual Event Create / Edit Panel */}
      {canManageManual && editorOpen && (
        <form
          onSubmit={handleSaveManualEvent}
          className="mt-3 space-y-3 rounded-xl border border-[#0F766E]/30 bg-[#F0FDFA]/50 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              {editingEventId ? 'עריכת אירוע ידני' : 'קביעת אירוע ידני ושיוך'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditorOpen(false);
                setEditingEventId(null);
              }}
              aria-label="סגור טופס אירוע"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#64748B] hover:bg-white hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="manualEvTitle"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                כותרת האירוע
              </label>
              <input
                id="manualEvTitle"
                type="text"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                required
                placeholder="לדוגמה: תדריך חופ״לים שבועי"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
              />
            </div>

            <div>
              <label
                htmlFor="manualEvCategory"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                סוג אירוע
              </label>
              <select
                id="manualEvCategory"
                value={evCategory}
                onChange={(e) => setEvCategory(e.target.value as CalendarEventCategory)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
              >
                {CALENDAR_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="manualEvUrgency"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                דחיפות
              </label>
              <select
                id="manualEvUrgency"
                value={evUrgency}
                onChange={(e) => setEvUrgency(e.target.value as UrgencyLevel)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
              >
                <option value="רגילה">רגילה (כחול)</option>
                <option value="בינונית">בינונית (כתום)</option>
                <option value="דחופה">דחופה (אדום)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="manualEvDate"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                תאריך
              </label>
              <input
                id="manualEvDate"
                type="date"
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                required
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="manualEvStart"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                שעת התחלה
              </label>
              <input
                id="manualEvStart"
                type="time"
                value={evStart}
                onChange={(e) => setEvStart(e.target.value)}
                required
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="manualEvEnd"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                שעת סיום
              </label>
              <input
                id="manualEvEnd"
                type="time"
                value={evEnd}
                onChange={(e) => setEvEnd(e.target.value)}
                required
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="manualEvAssignee"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                שיוך למזהה (אופציונלי)
              </label>
              <input
                id="manualEvAssignee"
                type="text"
                value={evAssigneeId}
                onChange={(e) => setEvAssigneeId(e.target.value)}
                placeholder="121-04 / 12H"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A]"
              />
            </div>
          </div>

          {/* Unit Assignment Row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="manualEvBattalion"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                שיוך לגדוד
              </label>
              <select
                id="manualEvBattalion"
                value={evBattalion}
                onChange={(e) => {
                  setEvBattalion(e.target.value);
                  if (!e.target.value) {
                    setEvCompany('');
                    setEvPlatoon('');
                  }
                }}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
              >
                <option value="">כלל היחידה</option>
                {BATTALIONS.map((g) => (
                  <option key={g} value={String(g)}>
                    גדוד {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="manualEvCompany"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                פלוגה
              </label>
              <select
                id="manualEvCompany"
                value={evCompany}
                disabled={!evBattalion}
                onChange={(e) => {
                  setEvCompany(e.target.value);
                  if (!e.target.value) setEvPlatoon('');
                }}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]"
              >
                <option value="">כל הפלוגות</option>
                {COMPANIES.map((p) => (
                  <option key={p} value={String(p)}>
                    פלוגה {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="manualEvPlatoon"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                מחלקה
              </label>
              <select
                id="manualEvPlatoon"
                value={evPlatoon}
                disabled={!evCompany}
                onChange={(e) => setEvPlatoon(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]"
              >
                <option value="">כל המחלקות</option>
                {PLATOONS.map((m) => (
                  <option key={m} value={String(m)}>
                    מחלקה {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="manualEvNote"
              className="mb-1 block text-xs font-medium text-[#0F172A]"
            >
              הערה מנהלתית (אופציונלי)
            </label>
            <input
              id="manualEvNote"
              type="text"
              value={evNote}
              onChange={(e) => setEvNote(e.target.value)}
              placeholder="מיקום / תיאום הסעה (ללא מידע אישי או רפואי)"
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>

          {noteWarnings.length > 0 && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
              <ul className="space-y-0.5">
                {noteWarnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {evError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {evError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div>
              {editingEventId &&
                (confirmDeleteId === editingEventId ? (
                  <div className="inline-flex items-center gap-2 text-xs">
                    <span className="font-medium text-[#B91C1C]">למחוק אירוע?</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteManualEvent(editingEventId)}
                      className="rounded-md bg-[#B91C1C] px-2.5 py-1 font-semibold text-white"
                    >
                      כן, מחק
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[#334155]"
                    >
                      ביטול
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(editingEventId)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    מחק אירוע
                  </button>
                ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditorOpen(false);
                  setEditingEventId(null);
                }}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#334155]"
              >
                ביטול
              </button>
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                {editingEventId ? 'עדכן אירוע' : 'שמור אירוע'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Period Title & Quiet Legend */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
        <p className="text-sm font-medium text-[#0F172A]">
          {periodTitle}
          {mode === 'week' && (
            <span className="mr-2 text-xs font-normal text-[#64748B] tabular-nums">
              ({weekTotalEvents})
            </span>
          )}
          {activeFilterUnitLabel && (
            <span className="mr-2 text-xs font-normal text-[#475569]">
              · {activeFilterUnitLabel}
            </span>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]" aria-label="מפתח דחיפות">
          <span className="font-semibold text-[#475569]">מפתח:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#15803D]" aria-hidden="true" />
            פנוי
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1B365D]" aria-hidden="true" />
            רגילה
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#B45309]" aria-hidden="true" />
            בינונית
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#B91C1C]" aria-hidden="true" />
            דחופה
          </span>
          <span className="inline-flex items-center gap-1.5 opacity-60">
            <span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8] blur-[0.4px]" aria-hidden="true" />
            עבר
          </span>
        </div>
      </div>

      {/* Weekly View */}
      {mode === 'week' &&
        (isMobile ? (
          <div className="mt-3 divide-y divide-[#F1F5F9]">
            {weekDays.map((day) => {
              const dk = toDateKey(day);
              const items = itemsByDate.get(dk) || [];
              const isToday = dk === todayKey;
              return (
                <div key={dk} className="py-2.5">
                  <button
                    type="button"
                    onClick={() => openDay(day)}
                    className="flex w-full items-center justify-between gap-2 text-right"
                  >
                    <span className="flex items-center gap-2 text-sm">
                      <span
                        className={`font-semibold ${
                          isToday ? 'text-[#1B365D]' : 'text-[#0F172A]'
                        }`}
                      >
                        יום {HEBREW_DAY_SHORT[day.getDay()]}
                      </span>
                      <span className="font-mono text-xs text-[#64748B] tabular-nums">
                        {formatDayShort(day)}
                      </span>
                      {isToday && (
                        <span className="text-[11px] font-semibold text-[#1B365D]">· היום</span>
                      )}
                    </span>
                    <span className="text-xs text-[#64748B] tabular-nums">
                      {items.length === 0 ? 'פנוי' : `${items.length} פריטים`}
                    </span>
                  </button>

                  {items.length > 0 && (
                    <div className="mt-2 space-y-1.5 pr-1">
                      {items.map((item) => (
                        <CompactCalendarRow key={item.key} item={item} initialsMap={initialsMap} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-7 gap-2">
            {weekDays.map((day) => {
              const dk = toDateKey(day);
              const items = itemsByDate.get(dk) || [];
              const isToday = dk === todayKey;
              return (
                <div
                  key={dk}
                  className={`flex min-h-[148px] flex-col rounded-lg border p-2 ${
                    isToday ? 'border-[#1B365D] bg-[#F8FAFC]' : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between border-b border-[#F1F5F9] pb-1.5">
                    <button
                      type="button"
                      onClick={() => openDay(day)}
                      className="flex flex-1 items-baseline justify-between text-right hover:text-[#1B365D]"
                    >
                      <span
                        className={`text-xs font-semibold ${
                          isToday ? 'text-[#1B365D]' : 'text-[#0F172A]'
                        }`}
                      >
                        {HEBREW_DAY_SHORT[day.getDay()]}
                      </span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          isToday ? 'font-bold text-[#1B365D]' : 'text-[#64748B]'
                        }`}
                      >
                        {formatDayShort(day)}
                      </span>
                    </button>
                  </div>

                  {items.length === 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        canManageManual ? openNewManualEvent(dk) : openDay(day)
                      }
                      className="mt-auto text-center text-[10px] text-[#94A3B8] hover:text-[#0F766E]"
                    >
                      {canManageManual ? '+ הוסף' : '—'}
                    </button>
                  ) : (
                    <div className="space-y-1.5">
                      {items.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => openDay(day)}
                          className="block w-full text-right"
                        >
                          <CompactCalendarRow item={item} initialsMap={initialsMap} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}

      {/* Daily View */}
      {mode === 'day' && (
        <div className="mt-4 space-y-4">
          {/* Quick 7-day selector strip */}
          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map((day) => {
              const dk = toDateKey(day);
              const selected = dk === activeDayKey;
              const isToday = dk === todayKey;
              const count = itemsByDate.get(dk)?.length || 0;
              return (
                <button
                  key={dk}
                  type="button"
                  onClick={() => setAnchorDate(day)}
                  className={`flex min-h-[54px] flex-col items-center justify-center rounded-lg border px-1 py-1.5 transition-colors ${
                    selected
                      ? 'border-[#1B365D] bg-[#1B365D] text-white'
                      : isToday
                      ? 'border-[#1B365D] bg-[#F8FAFC] text-[#1B365D]'
                      : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#1B365D]'
                  }`}
                >
                  <span className="text-[11px] font-semibold">
                    {HEBREW_DAY_SHORT[day.getDay()]}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums">
                    {formatDayShort(day)}
                  </span>
                  {count > 0 && (
                    <span
                      className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                        selected ? 'bg-white' : 'bg-[#15803D]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Agenda list for selected day */}
          {activeDayItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] py-8 text-center text-sm text-[#64748B]">
              <p>אין סלוטים, תורים או אירועים ביום זה.</p>
              {canManageManual && (
                <button
                  type="button"
                  onClick={() => openNewManualEvent(activeDayKey)}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  קבע אירוע ידני ליום זה
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9] rounded-lg border border-[#E2E8F0]">
              {activeDayItems.map((item) => {
                const exportEv = calendarItemToExportable(item, initialsMap);
                const gcalUrl = buildGoogleCalendarAddUrl(exportEv);

                if (item.kind === 'slot_free') {
                  return (
                    <div
                      key={item.key}
                      className={`flex flex-wrap items-center justify-between gap-3 border-r-[3px] border-r-[#15803D] px-4 py-3 ${
                        item.isPast ? PAST_ROW_CLASS : ''
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-24 shrink-0 font-mono text-xs font-semibold text-[#15803D] tabular-nums">
                          {item.timeLabel}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0F172A]">
                            סלוט יחידה פנוי
                            {item.isPast && (
                              <span className="mr-2 text-[11px] font-normal text-[#64748B]">
                                · עבר
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            <span className="font-mono">{item.slot.id}</span> · כלל היחידה
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={gcalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="הוסף ל-Google Calendar"
                          aria-label={`הוסף סלוט ${item.slot.id} ל-Google Calendar`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#CBD5E1] px-2 text-[11px] font-medium text-[#334155] hover:border-[#1B365D] hover:text-[#1B365D]"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">Google</span>
                        </a>
                        {isLocalMode && onDeleteSlot && (
                          <button
                            type="button"
                            onClick={() => void onDeleteSlot(item.slot.id)}
                            aria-label={`מחק סלוט ${item.slot.id}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#94A3B8] hover:bg-red-50 hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                if (item.kind === 'slot_assigned') {
                  const unit = formatUnitLabel(item.slot.assignedSoldierId || '');
                  const pal = getUrgencyPalette(item.urgency);
                  return (
                    <div
                      key={item.key}
                      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                        pal.rowAccent
                      } ${item.isPast ? PAST_ROW_CLASS : ''}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`w-24 shrink-0 font-mono text-xs font-semibold tabular-nums ${pal.timeText}`}
                        >
                          {item.timeLabel}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0F172A]">
                            סלוט משובץ ·{' '}
                            <span className="font-mono">
                              {item.slot.assignedSoldierId
                                ? formatIdWithInitials(item.slot.assignedSoldierId, initialsMap)
                                : '—'}
                            </span>
                            <span className={`mr-2 text-[11px] font-semibold ${pal.badgeText}`}>
                              · {pal.label}
                            </span>
                            {item.isPast && (
                              <span className="mr-1.5 text-[11px] font-normal text-[#64748B]">
                                · עבר
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            <span className="font-mono">{item.slot.id}</span>
                            {item.slot.assignedReqId ? ` · ${item.slot.assignedReqId}` : ''}
                            {unit ? ` · ${unit}` : ''}
                          </p>
                        </div>
                      </div>
                      <a
                        href={gcalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="הוסף ל-Google Calendar"
                        aria-label={`הוסף תור משובץ ${item.slot.id} ל-Google Calendar`}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[#CBD5E1] px-2 text-[11px] font-medium text-[#334155] hover:border-[#1B365D] hover:text-[#1B365D]"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Google</span>
                      </a>
                    </div>
                  );
                }

                if (item.kind === 'appointment') {
                  const unit = formatUnitLabel(item.record.מזהה_חייל);
                  const pal = getUrgencyPalette(item.urgency);
                  return (
                    <div
                      key={item.key}
                      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                        pal.rowAccent
                      } ${item.isPast ? PAST_ROW_CLASS : ''}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`inline-flex w-24 shrink-0 items-center gap-1 font-mono text-xs font-semibold tabular-nums ${pal.timeText}`}
                        >
                          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {item.timeLabel}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0F172A]">
                            <span>תור קבוע</span>
                            <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono">
                              {formatIdWithInitials(item.record.מזהה_חייל, initialsMap)}
                            </span>
                            <span className={`mr-2 text-[11px] font-semibold ${pal.badgeText}`}>
                              · {pal.label}
                            </span>
                            {item.isPast && (
                              <span className="mr-1.5 text-[11px] font-normal text-[#64748B]">
                                · עבר
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {treatmentStatusLabel(item.record.סטטוס_טיפול)}
                            {unit ? ` · ${unit}` : ''}
                            {item.record.הערה_מנהלתית ? ` · ${item.record.הערה_מנהלתית}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={gcalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="הוסף ל-Google Calendar"
                          aria-label={`הוסף תור קבוע ${item.record.מזהה_חייל} ל-Google Calendar`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#CBD5E1] px-2 text-[11px] font-medium text-[#334155] hover:border-[#1B365D] hover:text-[#1B365D]"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">Google</span>
                        </a>
                        {onEditTracking && (
                          <button
                            type="button"
                            onClick={() => onEditTracking(item.record)}
                            className="text-xs font-semibold text-[#1B365D] underline-offset-4 hover:underline"
                          >
                            ערוך
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                if (item.kind === 'manual') {
                  const unitLabel = formatManualUnitLabel(item.event.unitCode);
                  const pal = getUrgencyPalette(item.urgency);
                  return (
                    <div
                      key={item.key}
                      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                        item.urgency === 'רגילה'
                          ? 'border-r-[3px] border-r-[#0F766E] bg-[#F0FDFA]/40'
                          : pal.rowAccent
                      } ${item.isPast ? PAST_ROW_CLASS : ''}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`w-24 shrink-0 font-mono text-xs font-semibold tabular-nums ${
                            item.urgency === 'רגילה' ? 'text-[#0F766E]' : pal.timeText
                          }`}
                        >
                          {item.timeLabel}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0F172A]">
                            {item.event.title}
                            <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">
                              ·
                            </span>
                            <span
                              className={`text-xs font-medium ${
                                item.urgency === 'רגילה' ? 'text-[#0F766E]' : pal.badgeText
                              }`}
                            >
                              {item.event.category}
                              {item.urgency !== 'רגילה' ? ` · ${pal.label}` : ''}
                            </span>
                            {item.isPast && (
                              <span className="mr-1.5 text-[11px] font-normal text-[#64748B]">
                                · עבר
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {unitLabel}
                            {item.event.assigneeId ? (
                              <>
                                {' '}
                                ·{' '}
                                <span className="font-mono">
                                  {formatIdWithInitials(item.event.assigneeId, initialsMap)}
                                </span>
                              </>
                            ) : null}
                            {item.event.note ? ` · ${item.event.note}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <a
                          href={gcalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="הוסף ל-Google Calendar"
                          aria-label={`הוסף אירוע ${item.event.title} ל-Google Calendar`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 text-[11px] font-medium text-[#334155] hover:border-[#0F766E] hover:text-[#0F766E]"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">Google</span>
                        </a>
                        {canManageManual && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditManualEvent(item.event)}
                              aria-label={`ערוך אירוע ${item.event.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            {confirmDeleteId === item.event.id ? (
                              <div className="inline-flex items-center gap-1 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteManualEvent(item.event.id)}
                                  className="rounded bg-[#B91C1C] px-2 py-1 font-semibold text-white"
                                >
                                  מחק
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[#334155]"
                                >
                                  לא
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.event.id)}
                                aria-label={`מחק אירוע ${item.event.title}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#94A3B8] hover:bg-red-50 hover:text-[#B91C1C]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                }

                const unit = formatUnitLabel(item.record.מזהה_חייל);
                const pal = getUrgencyPalette(item.urgency);
                return (
                  <div
                    key={item.key}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                      pal.rowAccent
                    } ${item.isPast ? PAST_ROW_CLASS : ''}`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`inline-flex w-24 shrink-0 items-center gap-1 text-xs font-semibold ${pal.timeText}`}
                      >
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        14 יום
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0F172A]">
                          <span className="font-mono">
                            {formatIdWithInitials(item.record.מזהה_חייל, initialsMap)}
                          </span>
                          <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">
                            ·
                          </span>
                          <span>{treatmentStatusLabel(item.record.סטטוס_טיפול)}</span>
                          {item.isPast && (
                            <span className="mr-1.5 text-[11px] font-normal text-[#64748B]">
                              · עבר
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {unit || '—'}
                          {item.overdue ? ' · חריגה מיעד' : ''}
                        </p>
                      </div>
                    </div>
                    {onEditTracking && (
                      <button
                        type="button"
                        onClick={() => onEditTracking(item.record)}
                        className="text-xs font-semibold text-[#1B365D] underline-offset-4 hover:underline"
                      >
                        ערוך
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function CompactCalendarRow({
  item,
  initialsMap,
}: {
  item: CalendarItem;
  initialsMap?: Record<string, string>;
}) {
  const pastCls = item.isPast ? PAST_COMPACT_CLASS : '';

  if (item.kind === 'slot_free') {
    return (
      <div
        className={`rounded border-r-2 border-[#15803D] bg-[#F0FDF4] px-1.5 py-1 text-[10px] leading-tight text-[#14532D] ${pastCls}`}
      >
        <div className="font-mono font-semibold tabular-nums">{item.slot.startTime}</div>
        <div className="truncate">סלוט יחידה</div>
      </div>
    );
  }
  if (item.kind === 'slot_assigned') {
    const pal = getUrgencyPalette(item.urgency);
    return (
      <div
        className={`rounded border-r-2 px-1.5 py-1 text-[10px] leading-tight ${pal.compact} ${pastCls}`}
      >
        <div className="font-mono font-semibold tabular-nums">{item.slot.startTime}</div>
        <div className="truncate font-mono">
          {item.slot.assignedSoldierId
            ? formatIdWithInitials(item.slot.assignedSoldierId, initialsMap)
            : 'משובץ'}
        </div>
      </div>
    );
  }
  if (item.kind === 'appointment') {
    const pal = getUrgencyPalette(item.urgency);
    return (
      <div
        className={`rounded border-r-2 px-1.5 py-1 text-[10px] leading-tight ${pal.compact} ${pastCls}`}
      >
        <div className="flex items-center gap-0.5 font-mono font-semibold tabular-nums">
          <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
          <span>{item.timeLabel}</span>
        </div>
        <div className="truncate font-mono">
          קבוע · {formatIdWithInitials(item.record.מזהה_חייל, initialsMap)}
        </div>
      </div>
    );
  }
  if (item.kind === 'manual') {
    const unitTag = item.event.unitCode === 'ALL' ? 'יחידה' : item.event.unitCode;
    const styleCls =
      item.urgency === 'רגילה'
        ? 'border-[#0F766E] bg-[#F0FDFA] text-[#115E59]'
        : getUrgencyPalette(item.urgency).compact;
    return (
      <div className={`rounded border-r-2 px-1.5 py-1 text-[10px] leading-tight ${styleCls} ${pastCls}`}>
        <div className="flex items-center justify-between gap-1 font-mono font-semibold tabular-nums">
          <span>{item.event.startTime}</span>
          <span className="truncate font-sans text-[9px] font-medium opacity-80">
            {unitTag}
          </span>
        </div>
        <div className="truncate font-medium">{item.event.title}</div>
      </div>
    );
  }
  const pal = getUrgencyPalette(item.urgency);
  return (
    <div
      className={`rounded border-r-2 px-1.5 py-1 text-[10px] leading-tight ${pal.compact} ${pastCls}`}
    >
      <div className="font-semibold">יעד 14 יום</div>
      <div className="truncate font-mono">
        {formatIdWithInitials(item.record.מזהה_חייל, initialsMap)}
      </div>
    </div>
  );
}
