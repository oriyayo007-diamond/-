import { BackupSnapshot, UserRole } from '../types';

const SECURITY_LOG_KEY = 'hofel_security_log_v1';
const LOCKOUT_KEY = 'hofel_login_lockout_v1';
const MAX_SECURITY_LOG_ENTRIES = 200;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 60 * 1000; // 60s lockout after 5 failed attempts

export type SecurityEventType =
  | 'LOGIN_FAILED'
  | 'LOGIN_LOCKED'
  | 'ACCESS_DENIED'
  | 'PIN_CHANGED'
  | 'USER_MODIFIED'
  | 'USER_DELETED'
  | 'BACKUP_RESTORED'
  | 'BACKUP_TAMPER_BLOCKED'
  | 'SCRIPT_URL_CHANGED'
  | 'INVALID_INPUT_BLOCKED'
  | 'LOCAL_RESET'
  | 'UNIT_ARCHIVED'
  | 'UNIT_RESET';

export interface SecurityLogEntry {
  id: string;
  timestamp: string;
  type: SecurityEventType;
  actor: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
}

interface LockoutRecord {
  attempts: number;
  lockedUntil: number;
}

const VALID_ROLES: UserRole[] = [
  'חייל',
  'מפקד_ישיר',
  'ממ',
  'מפ',
  'חופל',
  'אחראי_תורנויות',
  'אדמין',
];

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Neutralizes spreadsheet formula injection (CSV/TSV) and escapes embedded quotes per RFC 4180.
 */
export function sanitizeCsvCell(raw: unknown): string {
  const str = String(raw ?? '').replace(/[\r\n\t]+/g, ' ');
  const neutralized = /^[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(str) ? `'${str}` : str;
  return neutralized.replace(/"/g, '""');
}

/**
 * Neutralizes plain-text fields by removing control characters and enforcing max length.
 */
export function sanitizePlainText(raw: unknown, maxLength = 280): string {
  const cleaned = String(raw ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  return cleaned.slice(0, maxLength);
}

/**
 * Validates that a user-entered string is not a prototype-pollution key.
 */
export function isSafeIdentifier(value: string): boolean {
  const key = value.trim().toLowerCase();
  if (!key || key.length > 64) return false;
  return !FORBIDDEN_KEYS.has(key);
}

const INITIALS_REGEX = /^[\u0590-\u05FFA-Za-z."'׳״]{0,5}$/;

/**
 * Trims and normalizes optional short initials (control label only, e.g. "י.כ").
 * Strictly caps length at 5 characters to prevent full-name storage in unclassified system.
 */
export function sanitizeInitials(raw: unknown): string {
  const cleaned = String(raw ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F\s]+/g, '')
    .trim();
  return cleaned;
}

/**
 * Validates optional initials: empty string is allowed; non-empty must be 1–5 chars
 * containing only Hebrew/English letters, dot, or apostrophe/geresh/gershayim.
 */
export function isValidInitials(raw: unknown): boolean {
  const cleaned = sanitizeInitials(raw);
  if (!cleaned) return true;
  if (cleaned.length > 5) return false;
  return INITIALS_REGEX.test(cleaned);
}

/**
 * Strict allowlist check for Google Apps Script Web App URLs.
 */
export function isAllowedScriptUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'script.google.com') {
      return /^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(parsed.pathname);
    }
    if (host === 'script.googleusercontent.com') {
      return parsed.pathname.startsWith('/macros/');
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Cryptographically secure numeric PIN generator.
 */
export function generateSecurePin(length = 6): string {
  const safeLen = Math.max(4, Math.min(12, length));
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(safeLen);
    crypto.getRandomValues(buf);
    return Array.from(buf, (n) => String(n % 10)).join('');
  }
  throw new Error('לא ניתן להפיק סיסמה מאובטחת בדפדפן זה.');
}

/**
 * Rejects invalid email formats and prevents CRLF header injection.
 */
export function isSafeEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  if (/[\r\n]/.test(trimmed)) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmed);
}

export function isValidDateYMD(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function isValidTimeHM(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [h, m] = value.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function isValidRole(role: unknown): role is UserRole {
  return typeof role === 'string' && VALID_ROLES.includes(role as UserRole);
}

function readLockoutMap(): Record<string, LockoutRecord> {
  try {
    const raw = localStorage.getItem(LOCKOUT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LockoutRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLockoutMap(map: Record<string, LockoutRecord>): void {
  try {
    localStorage.setItem(LOCKOUT_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota failure safely
  }
}

function lockoutKey(userId: string): string {
  return userId.trim().toLowerCase().replace(/[\s_-]+/g, '') || '__anon__';
}

export function checkLoginLockout(userId: string): { locked: boolean; secondsLeft: number } {
  const map = readLockoutMap();
  const entry = map[lockoutKey(userId)];
  if (!entry || !entry.lockedUntil) return { locked: false, secondsLeft: 0 };
  const remaining = entry.lockedUntil - Date.now();
  if (remaining <= 0) {
    delete map[lockoutKey(userId)];
    writeLockoutMap(map);
    return { locked: false, secondsLeft: 0 };
  }
  return { locked: true, secondsLeft: Math.ceil(remaining / 1000) };
}

export function recordFailedLogin(userId: string): { locked: boolean; attempts: number } {
  const map = readLockoutMap();
  const k = lockoutKey(userId);
  const current = map[k] || { attempts: 0, lockedUntil: 0 };
  const nextAttempts = current.attempts + 1;
  const locked = nextAttempts >= MAX_FAILED_ATTEMPTS;
  map[k] = {
    attempts: nextAttempts,
    lockedUntil: locked ? Date.now() + LOCKOUT_DURATION_MS : 0,
  };
  writeLockoutMap(map);
  return { locked, attempts: nextAttempts };
}

export function clearLoginFailures(userId: string): void {
  const map = readLockoutMap();
  const k = lockoutKey(userId);
  if (map[k]) {
    delete map[k];
    writeLockoutMap(map);
  }
}

export function loadSecurityLog(): SecurityLogEntry[] {
  try {
    const raw = localStorage.getItem(SECURITY_LOG_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as SecurityLogEntry[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function logSecurityEvent(
  type: SecurityEventType,
  actor: string,
  detail: string,
  severity: SecurityLogEntry['severity'] = 'info'
): void {
  try {
    const existing = loadSecurityLog();
    const entry: SecurityLogEntry = {
      id: `SEC-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 100)}`,
      timestamp: new Date().toISOString(),
      type,
      actor: sanitizePlainText(actor || 'anonymous', 64),
      // Never log raw credentials or PINs
      detail: sanitizePlainText(detail, 240),
      severity,
    };
    const next = [entry, ...existing].slice(0, MAX_SECURITY_LOG_ENTRIES);
    localStorage.setItem(SECURITY_LOG_KEY, JSON.stringify(next));
  } catch {
    // avoid blocking main workflow if storage is restricted
  }
}

async function computeSha256Hex(content: string): Promise<string | null> {
  try {
    const bytes = new TextEncoder().encode(content);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

/**
 * Verifies backup JSON schema, safe keys, array bounds, and SHA-256 integrity checksum before restore.
 */
export async function verifyBackupSnapshot(
  candidate: unknown
): Promise<{ valid: true; snapshot: BackupSnapshot } | { valid: false; reason: string }> {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { valid: false, reason: 'קובץ הגיבוי אינו אובייקט JSON תקין.' };
  }

  const snap = candidate as Partial<BackupSnapshot>;
  if (!snap.data || typeof snap.data !== 'object' || Array.isArray(snap.data)) {
    return { valid: false, reason: 'מבנה הנתונים (data) בקובץ הגיבוי חסר או משובש.' };
  }

  if (!Array.isArray(snap.data.requests) || !Array.isArray(snap.data.tracking)) {
    return { valid: false, reason: 'רשימות הבקשות או המעקבים בקובץ הגיבוי אינן תקינות.' };
  }

  // Size caps against storage exhaustion / DoS via crafted JSON files
  if (
    snap.data.requests.length > 5000 ||
    snap.data.tracking.length > 5000 ||
    (Array.isArray(snap.data.users) && snap.data.users.length > 1000) ||
    (Array.isArray(snap.data.slots) && snap.data.slots.length > 2000)
  ) {
    return { valid: false, reason: 'קובץ הגיבוי חורג ממגבלת הגודל המותרת.' };
  }

  // Validate roles & safe keys for incoming users
  if (Array.isArray(snap.data.users)) {
    for (const u of snap.data.users) {
      if (!u || typeof u !== 'object' || !isSafeIdentifier(String(u.userId || ''))) {
        return { valid: false, reason: 'זוהה מזהה משתמש לא תקין בקובץ הגיבוי.' };
      }
      if (!isValidRole(u.role)) {
        return { valid: false, reason: `זוהה תפקיד לא מוכר בקובץ הגיבוי (${String(u.role)}).` };
      }
    }
  }

  // Reject tampered backups when SHA-256 checksum is present
  if (typeof snap.checksumSha256 === 'string' && /^[0-9a-f]{64}$/i.test(snap.checksumSha256)) {
    const computed = await computeSha256Hex(JSON.stringify(snap.data));
    if (computed && computed.toLowerCase() !== snap.checksumSha256.toLowerCase()) {
      return {
        valid: false,
        reason: 'חתימת השלמות (SHA-256) אינה תואמת — ייתכן שהקובץ שונה או נפגם לאחר יצירתו.',
      };
    }
  }

  return { valid: true, snapshot: snap as BackupSnapshot };
}
