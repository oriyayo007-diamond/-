export const BATTALIONS = [1, 2, 3] as const;
export const COMPANIES = [1, 2, 3, 4, 5] as const;
export const platoons = [1, 2, 3, 4, 5] as const;
export const PLATOONS = platoons;

export type BattalionNum = (typeof BATTALIONS)[number];
export type CompanyNum = (typeof COMPANIES)[number];
export type PlatoonNum = (typeof PLATOONS)[number];

export interface ParsedUnitId {
  raw: string;
  normalized: string;
  battalion?: BattalionNum;
  company?: CompanyNum;
  platoon?: PlatoonNum;
  unitPrefix: string; // e.g., "G1P2M3", "G1P2", "G1"
  suffix?: string; // e.g., "04", "CMD", "MM", "MP", "MEDIC", "DUTY"
  isValid: boolean;
}

const UNIT_REGEX = /^G([1-3])(?:P([1-5]))?(?:M([1-5]))?(?:-([A-Z0-9]+))?$/i;

export function buildUnitCode(
  battalion?: number | '',
  company?: number | '',
  platoon?: number | '',
  suffix?: string
): string {
  let code = '';
  if (battalion && battalion >= 1 && battalion <= 3) {
    code += `G${battalion}`;
    if (company && company >= 1 && company <= 5) {
      code += `P${company}`;
      if (platoon && platoon >= 1 && platoon <= 5) {
        code += `M${platoon}`;
      }
    }
  }
  const cleanSuffix = (suffix || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code && cleanSuffix) {
    return `${code}-${cleanSuffix}`;
  }
  return code;
}

export function parseUnitId(input?: string | null): ParsedUnitId {
  const raw = String(input || '').trim();
  const normalized = raw.toUpperCase();
  const match = normalized.match(UNIT_REGEX);

  if (!match) {
    return {
      raw,
      normalized,
      unitPrefix: '',
      isValid: false,
    };
  }

  const battalion = Number(match[1]) as BattalionNum;
  const company = match[2] ? (Number(match[2]) as CompanyNum) : undefined;
  const platoon = match[3] ? (Number(match[3]) as PlatoonNum) : undefined;
  const suffix = match[4] || undefined;

  let unitPrefix = `G${battalion}`;
  if (company) unitPrefix += `P${company}`;
  if (platoon) unitPrefix += `M${platoon}`;

  return {
    raw,
    normalized,
    battalion,
    company,
    platoon,
    unitPrefix,
    suffix,
    isValid: true,
  };
}

export function formatUnitLabel(input?: string | null): string {
  const parsed = parseUnitId(input);
  if (!parsed.isValid) return '';
  const parts: string[] = [];
  if (parsed.battalion) parts.push(`גדוד ${parsed.battalion}`);
  if (parsed.company) parts.push(`פלוגה ${parsed.company}`);
  if (parsed.platoon) parts.push(`מחלקה ${parsed.platoon}`);
  return parts.join(' · ');
}

export function formatUnitShort(input?: string | null): string {
  const parsed = parseUnitId(input);
  if (!parsed.isValid) return '';
  return parsed.unitPrefix;
}

export function matchesUnitFilter(
  soldierId: string,
  filter: { battalion: string; company: string; platoon: string }
): boolean {
  const parsed = parseUnitId(soldierId);
  if (filter.battalion && String(parsed.battalion || '') !== filter.battalion) {
    return false;
  }
  if (filter.company && String(parsed.company || '') !== filter.company) {
    return false;
  }
  if (filter.platoon && String(parsed.platoon || '') !== filter.platoon) {
    return false;
  }
  return true;
}

export function isWithinCommanderScope(
  viewerId: string,
  targetSoldierId: string,
  viewerRole: string,
  viewerUnitScope?: string
): boolean {
  if (viewerRole === 'אדמין') return true;
  if (viewerUnitScope && viewerUnitScope.toUpperCase() === 'ALL') return true;

  const effectiveScope = viewerUnitScope && viewerUnitScope.trim() ? viewerUnitScope : viewerId;
  const viewer = parseUnitId(effectiveScope);
  const target = parseUnitId(targetSoldierId);

  if (viewerId.trim().toUpperCase() === target.normalized) return true;
  if (/^MEDIC-(0?[1-9]|10)$/i.test(viewerId.trim()) && (!viewerUnitScope || viewerUnitScope === 'ALL')) {
    return true;
  }

  if (!viewer.isValid || !target.isValid) {
    return viewerId.trim().toUpperCase() === target.normalized;
  }

  // Battalions must match unless viewer is a global medic/duty with no battalion
  if (viewer.battalion !== target.battalion) {
    return false;
  }

  if (viewerRole === 'חופל' || viewerRole === 'אחראי_תורנויות') {
    if (viewer.company && viewer.company !== target.company) return false;
    return true;
  }

  if (viewerRole === 'מפ') {
    if (viewer.company && viewer.company !== target.company) return false;
    return true;
  }

  if (viewerRole === 'ממ' || viewerRole === 'מפקד_ישיר') {
    if (viewer.company && viewer.company !== target.company) return false;
    if (viewer.platoon && viewer.platoon !== target.platoon) return false;
    return true;
  }

  return false;
}

export function getRoleSuffixLabel(suffix?: string): string {
  switch ((suffix || '').toUpperCase()) {
    case 'CMD':
      return 'מפקד ישיר';
    case 'MM':
      return 'מ"מ';
    case 'MP':
      return 'מ"פ';
    case 'MEDIC':
      return 'חופ"ל';
    case 'DUTY':
      return 'אחראי תורנויות';
    default:
      return suffix ? `חייל #${suffix}` : '';
  }
}

export function commanderIdForSoldier(soldierId: string): string {
  const parsed = parseUnitId(soldierId);
  if (!parsed.isValid) return 'G1P1M1-CMD';
  if (parsed.company && parsed.platoon) {
    return `G${parsed.battalion}P${parsed.company}M${parsed.platoon}-CMD`;
  }
  if (parsed.company) {
    return `G${parsed.battalion}P${parsed.company}-MP`;
  }
  return `G${parsed.battalion}-MEDIC`;
}
