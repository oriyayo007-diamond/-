import { TreatmentStatus, UrgencyLevel, UserRole } from '../types';

export function formatHebrewDateTime(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatHebrewDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function toDateTimeLocalInput(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function computeDeadlines(status: TreatmentStatus, fixedAppointment?: string): {
  deadline14Days: string;
  deadline48Hours: string;
} {
  if (status === 'סגור') {
    return { deadline14Days: '', deadline48Hours: '' };
  }

  const now = new Date();

  if (fixedAppointment) {
    const appt = new Date(fixedAppointment);
    if (!Number.isNaN(appt.getTime())) {
      const returnFindings = new Date(appt.getTime() + 48 * 60 * 60 * 1000);
      return {
        deadline14Days: '',
        deadline48Hours: returnFindings.toISOString(),
      };
    }
  }

  const fourteenDays = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const needsFindings = status === 'רופא_יחידה' || status === 'הפניה_חיצונית';
  return {
    deadline14Days: fourteenDays.toISOString(),
    deadline48Hours: needsFindings ? '' : '',
  };
}

export type DeadlineUrgency = 'none' | 'normal' | 'soon' | 'overdue';

export function evaluateDeadline(isoDate?: string): {
  state: DeadlineUrgency;
  label: string;
  hoursRemaining?: number;
} {
  if (!isoDate) return { state: 'none', label: '—' };
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return { state: 'none', label: isoDate };

  const diffMs = target.getTime() - Date.now();
  const hours = diffMs / (1000 * 60 * 60);

  if (diffMs < 0) {
    const overdueDays = Math.max(1, Math.ceil(Math.abs(hours) / 24));
    return {
      state: 'overdue',
      label: `חריגה (${overdueDays} ימים)`,
      hoursRemaining: hours,
    };
  }
  if (hours <= 48) {
    const h = Math.max(1, Math.round(hours));
    return {
      state: 'soon',
      label: `נותרו ${h} שעות`,
      hoursRemaining: hours,
    };
  }
  const days = Math.ceil(hours / 24);
  return {
    state: 'normal',
    label: `נותרו ${days} ימים`,
    hoursRemaining: hours,
  };
}

export function roleLabel(role: UserRole): string {
  switch (role) {
    case 'חייל':
      return 'חייל';
    case 'מפקד_ישיר':
      return 'מפקד ישיר';
    case 'ממ':
      return 'מ"מ';
    case 'מפ':
      return 'מ"פ';
    case 'חופל':
      return 'חופ"ל';
    case 'אחראי_תורנויות':
      return 'אחראי תורנויות';
    case 'אדמין':
      return 'אדמין (מנהלת מערכת)';
    default:
      return role;
  }
}

export function treatmentStatusLabel(status: TreatmentStatus): string {
  switch (status) {
    case 'סגור':
      return 'סגור (ללא המשך)';
    case 'מעקב_חופל':
      return 'מעקב חופ"ל';
    case 'רופא_יחידה':
      return 'רופא יחידה';
    case 'הפניה_חיצונית':
      return 'הפניה חיצונית / מומחה';
    default:
      return status;
  }
}

export function urgencyRank(level: UrgencyLevel): number {
  if (level === 'דחופה') return 3;
  if (level === 'בינונית') return 2;
  return 1;
}

const SENSITIVE_PATTERNS: { regex: RegExp; message: string }[] = [
  {
    regex: /(?<!\d)05\d[\s-]?\d{3}[\s-]?\d{4}(?!\d)/,
    message: 'זוהה מספר טלפון — נא לא להזין מספרי טלפון במערכת בלמ"ס.',
  },
  {
    regex: /(?<!\d)\d{7,9}(?!\d)/,
    message: 'זוהה רצף של 7–9 ספרות (עלול להיות מ"א או ת"ז) — יש להשתמש במזהה אנונימי בלבד.',
  },
  {
    regex: /(אבחנ|תרופ|מרשם|דלקת|כאב|שבר|חום|אנטיביוטי|פרופיל|קב"ן|דיכאון|חרדה|בדיקת דם|צילום רנטגן)/,
    message: 'זוהה ביטוי שעלול להיות מידע רפואי — נא לנסח כהערה מנהלתית בלבד (רמת טופס 102).',
  },
];

export function scanForm102Warnings(text: string): string[] {
  if (!text.trim()) return [];
  return SENSITIVE_PATTERNS.filter((p) => p.regex.test(text)).map((p) => p.message);
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8;'
): void {
  const needsBom = !mimeType.includes('json') && !content.startsWith('\uFEFF');
  const blob = new Blob([needsBom ? '\uFEFF' + content : content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
