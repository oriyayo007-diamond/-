import { BackendConfig, UrgencyLevel } from '../types';
import { callBackend } from './backend';
import { sanitizePlainText, isValidDateYMD, isValidTimeHM } from './security';
import { formatUnitLabel, parseUnitId } from './unitUtils';

export type CalendarEventCategory = 'ישיבה' | 'אימון' | 'בדיקה' | 'תורנות' | 'כללי';

export const CALENDAR_CATEGORIES: CalendarEventCategory[] = [
  'ישיבה',
  'אימון',
  'בדיקה',
  'תורנות',
  'כללי',
];

export interface ManualCalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  unitCode: string; // 'ALL' or '1', '12', '121'
  assigneeId?: string; // Optional anonymous ID (e.g. 121-04 / 12H)
  category: CalendarEventCategory;
  urgency?: UrgencyLevel;
  note?: string;
  createdBy?: string;
  createdAt: string;
}

export interface ExportableCalendarEvent {
  uid: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  allDay?: boolean;
  description?: string;
  location?: string;
  category?: string;
}

const STORAGE_KEY = 'hofel_manual_calendar_events_v1';
const MAX_EVENTS = 500;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidCategory(value: unknown): value is CalendarEventCategory {
  return typeof value === 'string' && CALENDAR_CATEGORIES.includes(value as CalendarEventCategory);
}

function isValidUrgency(value: unknown): value is UrgencyLevel {
  return value === 'רגילה' || value === 'בינונית' || value === 'דחופה';
}

export function loadManualEvents(): ManualCalendarEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ManualCalendarEvent =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          isValidDateYMD(String(item.date || '')) &&
          isValidTimeHM(String(item.startTime || '')) &&
          isValidTimeHM(String(item.endTime || ''))
      )
      .map((item) => ({
        id: sanitizePlainText(item.id, 64),
        title: sanitizePlainText(item.title, 120),
        date: item.date,
        startTime: item.startTime,
        endTime: item.endTime,
        unitCode: sanitizePlainText(item.unitCode || 'ALL', 24).toUpperCase() || 'ALL',
        assigneeId: item.assigneeId
          ? sanitizePlainText(item.assigneeId, 40).toUpperCase()
          : undefined,
        category: isValidCategory(item.category) ? item.category : 'כללי',
        urgency: isValidUrgency(item.urgency) ? item.urgency : 'רגילה',
        note: item.note ? sanitizePlainText(item.note, 220) : undefined,
        createdBy: item.createdBy ? sanitizePlainText(item.createdBy, 64) : undefined,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      }))
      .slice(0, MAX_EVENTS);
  } catch {
    return [];
  }
}

export function saveManualEvents(events: ManualCalendarEvent[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(0, MAX_EVENTS)));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function upsertManualEvent(
  eventInput: Omit<ManualCalendarEvent, 'id' | 'createdAt'> & { id?: string }
): ManualCalendarEvent[] {
  const existing = loadManualEvents();
  const id = eventInput.id?.trim() || `EVT-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 90 + 10)}`;
  const prev = existing.find((e) => e.id === id);

  const normalized: ManualCalendarEvent = {
    id: sanitizePlainText(id, 64),
    title: sanitizePlainText(eventInput.title, 120),
    date: eventInput.date,
    startTime: eventInput.startTime,
    endTime: eventInput.endTime,
    unitCode: sanitizePlainText(eventInput.unitCode || 'ALL', 24).toUpperCase() || 'ALL',
    assigneeId: eventInput.assigneeId?.trim()
      ? sanitizePlainText(eventInput.assigneeId, 40).toUpperCase()
      : undefined,
    category: isValidCategory(eventInput.category) ? eventInput.category : 'כללי',
    urgency: isValidUrgency(eventInput.urgency) ? eventInput.urgency : 'רגילה',
    note: eventInput.note?.trim() ? sanitizePlainText(eventInput.note, 220) : undefined,
    createdBy: eventInput.createdBy
      ? sanitizePlainText(eventInput.createdBy, 64)
      : prev?.createdBy,
    createdAt: prev?.createdAt || new Date().toISOString(),
  };

  const next = prev
    ? existing.map((e) => (e.id === id ? normalized : e))
    : [normalized, ...existing];

  saveManualEvents(next);
  return next;
}

export function deleteManualEvent(eventId: string): ManualCalendarEvent[] {
  const next = loadManualEvents().filter((e) => e.id !== eventId);
  saveManualEvents(next);
  return next;
}

export function formatManualUnitLabel(unitCode: string): string {
  const normalized = (unitCode || 'ALL').trim().toUpperCase();
  if (!normalized || normalized === 'ALL') return 'כלל היחידה';
  return formatUnitLabel(normalized) || normalized;
}

export function matchesManualEventUnitFilter(
  event: ManualCalendarEvent,
  filter?: { battalion: string; company: string; platoon: string }
): boolean {
  if (!filter || (!filter.battalion && !filter.company && !filter.platoon)) {
    return true;
  }

  const unitCode = (event.unitCode || 'ALL').toUpperCase();
  if (unitCode === 'ALL') return true;

  const parsedUnit = parseUnitId(unitCode);
  if (parsedUnit.isValid) {
    if (filter.battalion && String(parsedUnit.battalion || '') !== filter.battalion) {
      return false;
    }
    if (filter.company && parsedUnit.company && String(parsedUnit.company) !== filter.company) {
      return false;
    }
    if (filter.platoon && parsedUnit.platoon && String(parsedUnit.platoon) !== filter.platoon) {
      return false;
    }
    return true;
  }

  if (event.assigneeId) {
    const parsedAssignee = parseUnitId(event.assigneeId);
    if (parsedAssignee.isValid) {
      if (filter.battalion && String(parsedAssignee.battalion || '') !== filter.battalion) {
        return false;
      }
      if (filter.company && String(parsedAssignee.company || '') !== filter.company) {
        return false;
      }
      if (filter.platoon && String(parsedAssignee.platoon || '') !== filter.platoon) {
        return false;
      }
      return true;
    }
  }

  return true;
}

function escapeIcsText(raw: string): string {
  return String(raw || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatUtcIcsStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function formatDateOnlyIcs(dateYmd: string, addDays = 0): string {
  const [y, m, d] = dateYmd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + addDays));
  return `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}`;
}

function toLocalEventRange(event: ExportableCalendarEvent): {
  start: Date;
  end: Date;
} | null {
  if (!isValidDateYMD(event.date)) return null;
  const [y, m, d] = event.date.split('-').map(Number);
  const [sh, sm] = isValidTimeHM(event.startTime || '')
    ? (event.startTime as string).split(':').map(Number)
    : [9, 0];
  const start = new Date(y, m - 1, d, sh, sm, 0);

  let end: Date;
  if (isValidTimeHM(event.endTime || '')) {
    const [eh, em] = (event.endTime as string).split(':').map(Number);
    end = new Date(y, m - 1, d, eh, em, 0);
    if (end.getTime() <= start.getTime()) {
      end = new Date(start.getTime() + 30 * 60 * 1000);
    }
  } else {
    end = new Date(start.getTime() + 30 * 60 * 1000);
  }
  return { start, end };
}

/**
 * Generates an RFC 5545 .ics file (Form 102 anonymous content only).
 */
export function generateIcsContent(
  events: ExportableCalendarEvent[],
  calendarName = 'יומן חופ״לת (בלמ״ס)'
): string {
  const dtStamp = formatUtcIcsStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HOFEL//ScheduleCalendar//HE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:Asia/Jerusalem',
  ];

  for (const event of events) {
    if (!isValidDateYMD(event.date)) continue;
    const safeUid = `${event.uid.replace(/[^A-Za-z0-9_.-]/g, '')}@hofel.local`;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${safeUid}`);
    lines.push(`DTSTAMP:${dtStamp}`);

    if (event.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatDateOnlyIcs(event.date, 0)}`);
      lines.push(`DTEND;VALUE=DATE:${formatDateOnlyIcs(event.date, 1)}`);
    } else {
      const range = toLocalEventRange(event);
      if (!range) {
        lines.pop();
        lines.pop();
        lines.pop();
        continue;
      }
      lines.push(`DTSTART:${formatUtcIcsStamp(range.start)}`);
      lines.push(`DTEND:${formatUtcIcsStamp(range.end)}`);
    }

    lines.push(`SUMMARY:${escapeIcsText(event.title)}`);
    if (event.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    }
    if (event.location) {
      lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    }
    if (event.category) {
      lines.push(`CATEGORIES:${escapeIcsText(event.category)}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcsFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates a zero-OAuth Google Calendar deep link for adding a single event.
 */
export function buildGoogleCalendarAddUrl(event: ExportableCalendarEvent): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
  });

  if (event.allDay && isValidDateYMD(event.date)) {
    params.set(
      'dates',
      `${formatDateOnlyIcs(event.date, 0)}/${formatDateOnlyIcs(event.date, 1)}`
    );
  } else {
    const range = toLocalEventRange(event);
    if (range) {
      params.set(
        'dates',
        `${formatUtcIcsStamp(range.start)}/${formatUtcIcsStamp(range.end)}`
      );
    }
  }

  if (event.description) {
    params.set('details', event.description);
  }
  if (event.location) {
    params.set('location', event.location);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Builds a concise, Form 102 anonymous Hebrew summary for sharing via WhatsApp/email/clipboard.
 */
export function buildScheduleShareText(
  periodTitle: string,
  events: ExportableCalendarEvent[],
  unitLabel?: string
): string {
  const header = [
    'יומן חופ״לת (בלמ״ס)',
    `תקופה: ${periodTitle}`,
    unitLabel ? `מסגרת: ${unitLabel}` : '',
    '',
  ].filter(Boolean);

  if (events.length === 0) {
    return [...header, 'אין אירועים מתוזמנים בתקופה זו.'].join('\n');
  }

  const sorted = [...events].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    return (a.startTime || '23:59').localeCompare(b.startTime || '23:59');
  });

  const grouped = new Map<string, ExportableCalendarEvent[]>();
  for (const ev of sorted) {
    const list = grouped.get(ev.date) || [];
    list.push(ev);
    grouped.set(ev.date, list);
  }

  const body: string[] = [];
  grouped.forEach((dayEvents, dateKey) => {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dayHeader = dt.toLocaleDateString('he-IL', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
    });
    body.push(`📅 ${dayHeader}`);
    for (const ev of dayEvents) {
      const time = ev.allDay
        ? 'יום שלם'
        : ev.endTime
        ? `${ev.startTime || '09:00'}–${ev.endTime}`
        : ev.startTime || '';
      const meta = [ev.location, ev.category].filter(Boolean).join(' · ');
      body.push(`• ${time ? `${time} | ` : ''}${ev.title}${meta ? ` (${meta})` : ''}`);
    }
    body.push('');
  });

  body.push('— מידע מנהלתי בלבד (ללא פרטים אישיים או רפואיים)');
  return [...header, ...body].join('\n');
}

export function buildMailtoShareUrl(subject: string, body: string): string {
  const params = new URLSearchParams({
    subject,
    body,
  });
  return `mailto:?${params.toString().replace(/\+/g, '%20')}`;
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function shareScheduleNatively(params: {
  title: string;
  text: string;
  icsFilename: string;
  icsContent: string;
}): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }

  try {
    const file = new File([params.icsContent], params.icsFilename, {
      type: 'text/calendar;charset=utf-8',
    });
    if (
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: params.title,
        text: params.text,
        files: [file],
      });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    // fall through to text-only native share
  }

  try {
    await navigator.share({
      title: params.title,
      text: params.text,
    });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

const CALENDAR_SYNC_KEY = 'hofel_calendar_sync_settings_v1';

export interface CalendarSyncSettings {
  autoSyncEnabled: boolean;
  calendarName?: string;
  lastSyncAt?: string;
  lastSyncCount?: number;
  lastSyncStatus?: 'idle' | 'ok' | 'local_pending' | 'error';
  lastSyncError?: string;
}

export function loadCalendarSyncSettings(): CalendarSyncSettings {
  try {
    const raw = localStorage.getItem(CALENDAR_SYNC_KEY);
    if (!raw) return { autoSyncEnabled: false, lastSyncStatus: 'idle' };
    const parsed = JSON.parse(raw) as Partial<CalendarSyncSettings>;
    return {
      autoSyncEnabled: Boolean(parsed.autoSyncEnabled),
      calendarName: typeof parsed.calendarName === 'string' ? parsed.calendarName : undefined,
      lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : undefined,
      lastSyncCount: typeof parsed.lastSyncCount === 'number' ? parsed.lastSyncCount : undefined,
      lastSyncStatus:
        parsed.lastSyncStatus === 'ok' ||
        parsed.lastSyncStatus === 'local_pending' ||
        parsed.lastSyncStatus === 'error'
          ? parsed.lastSyncStatus
          : 'idle',
      lastSyncError: typeof parsed.lastSyncError === 'string' ? parsed.lastSyncError : undefined,
    };
  } catch {
    return { autoSyncEnabled: false, lastSyncStatus: 'idle' };
  }
}

export function saveCalendarSyncSettings(next: CalendarSyncSettings): void {
  try {
    localStorage.setItem(CALENDAR_SYNC_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export async function syncCalendarWithBackend(params: {
  config: BackendConfig;
  userId?: string;
  pin?: string;
  events: ExportableCalendarEvent[];
}): Promise<{
  ok: boolean;
  skipped?: boolean;
  synced?: number;
  calendarName?: string;
  at?: string;
  error?: string;
}> {
  if (params.config.mode !== 'live') {
    return {
      ok: true,
      skipped: true,
      synced: params.events.length,
      at: new Date().toISOString(),
    };
  }
  if (!params.userId || !params.pin) {
    return { ok: false, error: 'נדרש אימות משתמש לסנכרון ליומן Google.' };
  }
  try {
    const res = await callBackend<{
      synced: number;
      calendarName?: string;
      at?: string;
    }>(
      'syncCalendar',
      {
        userId: params.userId,
        pin: params.pin,
        events: params.events.slice(0, 250),
      },
      params.config
    );
    return {
      ok: true,
      synced: res.synced ?? params.events.length,
      calendarName: res.calendarName,
      at: res.at || new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'שגיאה בסנכרון ליומן Google.',
    };
  }
}
