export const BATTALIONS = [1, 2, 3] as const;
export const COMPANIES = [1, 2, 3, 4, 5] as const;
export const platoons = [1, 2, 3, 4, 5] as const;
export const PLATOONS = platoons;

export type BattalionNum = (typeof BATTALIONS)[number];
export type CompanyNum = (typeof COMPANIES)[number];
export type PlatoonNum = (typeof PLATOONS)[number];

export const ROLE_ID_CODES = [
  { code: 'MP', label: 'MP · מפקד פלוגה', role: 'מפ' },
  { code: 'MM', label: 'MM · מפקד מחלקה', role: 'ממ' },
  { code: 'C', label: 'C · מפקד כיתה', role: 'מפקד_ישיר' },
  { code: 'H', label: 'H · חופ״ל', role: 'חופל' },
  { code: 'T', label: 'T · משק תורנויות', role: 'אחראי_תורנויות' },
] as const;

export type RoleIdCode = (typeof ROLE_ID_CODES)[number]['code'];

export interface ParsedUnitId {
  raw: string;
  normalized: string;
  battalion?: BattalionNum;
  company?: CompanyNum;
  platoon?: PlatoonNum;
  unitPrefix: string; // e.g., "121", "12", "1"
  suffix?: string; // e.g., "MP", "MM", "C", "H", "T", "04"
  isValid: boolean;
}

// New compact format: [battalion][company?][platoon?][MP|MM|C|H|T] or [digits]-[soldierNum]
// Examples: 12MP, 121MM, 12H, 121C, 12T, 1T, 121-04
const COMPACT_ROLE_REGEX = /^([1-3])(?:([1-5])(?:([1-5]))?)?(MP|MM|C|H|T)$/i;
const COMPACT_UNIT_OR_SOLDIER_REGEX = /^([1-3])(?:([1-5])(?:([1-5]))?)?(?:-([A-Z0-9]+))?$/i;

// Legacy G#P#M# format kept for backward compatibility with existing Sheets rows
const LEGACY_UNIT_REGEX = /^G([1-3])(?:P([1-5]))?(?:M([1-5]))?(?:-([A-Z0-9]+))?$/i;

const COMPACT_ROLE_SET = new Set(['MP', 'MM', 'C', 'H', 'T']);

export function buildUnitCode(
  battalion?: number | '',
  company?: number | '',
  platoon?: number | '',
  suffix?: string
): string {
  let code = '';
  if (battalion && battalion >= 1 && battalion <= 3) {
    code += `${battalion}`;
    if (company && company >= 1 && company <= 5) {
      code += `${company}`;
      if (platoon && platoon >= 1 && platoon <= 5) {
        code += `${platoon}`;
      }
    }
  }
  const cleanSuffix = (suffix || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code && cleanSuffix) {
    if (COMPACT_ROLE_SET.has(cleanSuffix)) {
      return `${code}${cleanSuffix}`;
    }
    return `${code}-${cleanSuffix}`;
  }
  return code;
}

export function parseUnitId(input?: string | null): ParsedUnitId {
  const raw = String(input || '').trim();
  const normalized = raw.toUpperCase();

  // 1) Compact role format: 12MP, 121MM, 12H, 121C, 12T
  const roleMatch = normalized.match(COMPACT_ROLE_REGEX);
  if (roleMatch) {
    const battalion = Number(roleMatch[1]) as BattalionNum;
    const company = roleMatch[2] ? (Number(roleMatch[2]) as CompanyNum) : undefined;
    const platoon = roleMatch[3] ? (Number(roleMatch[3]) as PlatoonNum) : undefined;
    const suffix = roleMatch[4].toUpperCase();
    const unitPrefix = `${battalion}${company ?? ''}${platoon ?? ''}`;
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

  // 2) Compact unit scope or soldier ID: 1, 12, 121, 121-04
  const compactMatch = normalized.match(COMPACT_UNIT_OR_SOLDIER_REGEX);
  if (compactMatch) {
    const battalion = Number(compactMatch[1]) as BattalionNum;
    const company = compactMatch[2] ? (Number(compactMatch[2]) as CompanyNum) : undefined;
    const platoon = compactMatch[3] ? (Number(compactMatch[3]) as PlatoonNum) : undefined;
    const suffix = compactMatch[4] || undefined;
    const unitPrefix = `${battalion}${company ?? ''}${platoon ?? ''}`;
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

  // 3) Legacy G#P#M# fallback
  const legacyMatch = normalized.match(LEGACY_UNIT_REGEX);
  if (legacyMatch) {
    const battalion = Number(legacyMatch[1]) as BattalionNum;
    const company = legacyMatch[2] ? (Number(legacyMatch[2]) as CompanyNum) : undefined;
    const platoon = legacyMatch[3] ? (Number(legacyMatch[3]) as PlatoonNum) : undefined;
    const suffix = legacyMatch[4] || undefined;
    const unitPrefix = `${battalion}${company ?? ''}${platoon ?? ''}`;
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

  return {
    raw,
    normalized,
    unitPrefix: '',
    isValid: false,
  };
}

export function formatUnitLabel(input?: string | null): string {
  const parsed = parseUnitId(input);
  if (!parsed.isValid) return '';
  const parts: string[] = [];
  if (parsed.battalion) parts.push(`גדוד ${parsed.battalion}`);
  if (parsed.company) parts.push(`פלוגה ${parsed.company}`);
  if (parsed.platoon) parts.push(`מחלקה ${parsed.platoon}`);
  const roleShort = getRoleSuffixLabel(parsed.suffix);
  if (roleShort && COMPACT_ROLE_SET.has((parsed.suffix || '').toUpperCase())) {
    parts.unshift(roleShort);
  }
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

  // Battalions must match unless viewer has global scope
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
    case 'C':
    case 'CMD':
      return 'מפקד כיתה';
    case 'MM':
      return 'מ"מ';
    case 'MP':
      return 'מ"פ';
    case 'H':
    case 'MEDIC':
      return 'חופ"ל';
    case 'T':
    case 'DUTY':
      return 'משק תורנויות';
    default:
      return suffix ? `חייל #${suffix}` : '';
  }
}

export function commanderIdForSoldier(soldierId: string): string {
  const parsed = parseUnitId(soldierId);
  if (!parsed.isValid) return '121C';
  if (parsed.company && parsed.platoon) {
    return `${parsed.battalion}${parsed.company}${parsed.platoon}C`;
  }
  if (parsed.company) {
    return `${parsed.battalion}${parsed.company}MP`;
  }
  return `${parsed.battalion}H`;
}

/**
 * Looks up optional initials for a soldier/user ID (case-insensitive) and returns
 * a compact control label, e.g. "121-04 · י.כ". Returns the raw ID if no initials exist.
 */
export function formatIdWithInitials(
  id?: string | null,
  initialsMap?: Record<string, string>,
  sep = ' · '
): string {
  const cleanId = String(id || '').trim();
  if (!cleanId) return '';
  if (!initialsMap) return cleanId;
  const init = initialsMap[cleanId.toUpperCase()] || initialsMap[cleanId];
  return init ? `${cleanId}${sep}${init}` : cleanId;
}

/**
 * Checks whether a soldier/user ID or unitCode belongs strictly to targetUnitCode's hierarchy.
 * E.g. target "12" matches "12", "121", "12-01", "121-04", "121MM", "12H",
 * but NEVER matches "ALL", "1", "11", or "22".
 */
export function matchesUnitScopeCode(candidate?: string | null, targetUnitCode?: string | null): boolean {
  const target = parseUnitId(targetUnitCode);
  if (!target.isValid || !target.unitPrefix) return false;
  if (String(targetUnitCode || '').trim().toUpperCase() === 'ALL') return false;

  const rawCand = String(candidate || '').trim();
  if (!rawCand || rawCand.toUpperCase() === 'ALL') return false;
  const cand = parseUnitId(rawCand);
  if (!cand.isValid || !cand.unitPrefix) return false;

  return cand.unitPrefix === target.unitPrefix || cand.unitPrefix.startsWith(target.unitPrefix);
}
