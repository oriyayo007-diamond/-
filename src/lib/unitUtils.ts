import { loadUnitStructureConfig, UnitStructureConfig } from './unitStructure';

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
  unitPrefix: string; // e.g. "21", "2", "1" (or legacy "121")
  suffix?: string; // e.g. "MP", "MM", "C", "H", "T", "04"
  isSingleCompanyStyle?: boolean;
  isValid: boolean;
}

const COMPACT_ROLE_SET = new Set(['MP', 'MM', 'C', 'H', 'T']);

// Single-company short role IDs: MP, H, T, MM, C (no digits)
const SINGLE_COMPANY_ROOT_ROLE_REGEX = /^(MP|MM|C|H|T)$/i;
// Single-company platoon role IDs: 1MM, 2C, 1H, 1T, 1MP
const SINGLE_COMPANY_PLATOON_ROLE_REGEX = /^([1-5])(MM|C|H|T|MP)$/i;
// Single-company soldier IDs: 1-04, 2-12
const SINGLE_COMPANY_SOLDIER_REGEX = /^([1-5])-([A-Z0-9]+)$/i;

// Battalion-free multi-company role IDs: 2MP, 2H, 2T, 21MM, 21C, 21H, 21T
const NO_BATTALION_COMPANY_ROLE_REGEX = /^([1-5])(MP|H|T)$/i;
const NO_BATTALION_PLATOON_ROLE_REGEX = /^([1-5])([1-5])(MM|C|H|T|MP)$/i;
const NO_BATTALION_SOLDIER_REGEX = /^([1-5])([1-5])?-([A-Z0-9]+)$/i;

// Legacy 3-digit compact format (kept for backward compatibility with existing records/demo data)
// Examples: 12MP, 12H, 12T, 121MM, 121C, 121-04
const LEGACY_COMPACT_COMPANY_ROLE_REGEX = /^([1-3])([1-5])(MP|H|T)$/i;
const LEGACY_COMPACT_PLATOON_ROLE_REGEX = /^([1-3])([1-5])([1-5])(MM|C|H|T|MP)$/i;
const LEGACY_COMPACT_SOLDIER_REGEX = /^([1-3])([1-5])([1-5])-([A-Z0-9]+)$/i;
const LEGACY_UNIT_REGEX = /^G([1-3])(?:P([1-5]))?(?:M([1-5]))?(?:-([A-Z0-9]+))?$/i;

// Pure unit scope digits (1 digit: company or single-company platoon; 2 digits: company+platoon; 3 digits: legacy)
const SCOPE_ONE_DIGIT_REGEX = /^([1-5])$/;
const SCOPE_TWO_DIGITS_REGEX = /^([1-5])([1-5])$/;
const SCOPE_THREE_DIGITS_REGEX = /^([1-3])([1-5])([1-5])$/;

/**
 * Builds a compact unit/user ID without battalion digits.
 * - Single-company mode: MP, H, T, 1MM, 1C, 1-04
 * - Multi-company mode (no battalion): 2MP, 2H, 2T, 21MM, 21C, 21-04
 */
export function buildUnitCode(
  company?: number | '',
  platoon?: number | '',
  suffix?: string,
  configOverride?: UnitStructureConfig
): string {
  const cfg = configOverride || loadUnitStructureConfig();
  const cleanSuffix = (suffix || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  let code = '';
  if (cfg.singleCompany) {
    if (platoon && platoon >= 1 && platoon <= 5) {
      code += `${platoon}`;
    }
    if (cleanSuffix) {
      if (COMPACT_ROLE_SET.has(cleanSuffix)) {
        // MP, H, T remain ultra-compact in single-company mode when no platoon is chosen
        return code ? `${code}${cleanSuffix}` : cleanSuffix;
      }
      return code ? `${code}-${cleanSuffix}` : cleanSuffix;
    }
    return code;
  }

  // Multi-company mode (no battalion!)
  if (company && company >= 1 && company <= 5) {
    code += `${company}`;
    if (platoon && platoon >= 1 && platoon <= 5) {
      code += `${platoon}`;
    }
  }
  if (code && cleanSuffix) {
    if (COMPACT_ROLE_SET.has(cleanSuffix)) {
      return `${code}${cleanSuffix}`;
    }
    return `${code}-${cleanSuffix}`;
  }
  return code;
}

export function parseUnitId(
  input?: string | null,
  configOverride?: UnitStructureConfig
): ParsedUnitId {
  const raw = String(input || '').trim();
  const normalized = raw.toUpperCase();
  if (!normalized) {
    return { raw, normalized, unitPrefix: '', isValid: false };
  }

  const cfg = configOverride || loadUnitStructureConfig();

  // 1) Legacy G#P#M# fallback
  const legacyMatch = normalized.match(LEGACY_UNIT_REGEX);
  if (legacyMatch) {
    const battalion = Number(legacyMatch[1]) as BattalionNum;
    const company = legacyMatch[2] ? (Number(legacyMatch[2]) as CompanyNum) : undefined;
    const platoon = legacyMatch[3] ? (Number(legacyMatch[3]) as PlatoonNum) : undefined;
    const suffix = legacyMatch[4] || undefined;
    const unitPrefix = `${battalion}${company ?? ''}${platoon ?? ''}`;
    return { raw, normalized, battalion, company, platoon, unitPrefix, suffix, isValid: true };
  }

  // 2) Single-company root roles: MP, H, T, MM, C
  const scRootMatch = normalized.match(SINGLE_COMPANY_ROOT_ROLE_REGEX);
  if (scRootMatch) {
    return {
      raw,
      normalized,
      company: 1,
      unitPrefix: 'SC',
      suffix: scRootMatch[1].toUpperCase(),
      isSingleCompanyStyle: true,
      isValid: true,
    };
  }

  // 3) Single-company platoon role: 1MM, 2C (or multi-company 1-digit company role: 2MP, 2H, 2T)
  const scCompanyRoleMatch = normalized.match(NO_BATTALION_COMPANY_ROLE_REGEX);
  if (scCompanyRoleMatch) {
    const digit = Number(scCompanyRoleMatch[1]);
    const suffix = scCompanyRoleMatch[2].toUpperCase();
    if (cfg.singleCompany) {
      return {
        raw,
        normalized,
        company: 1,
        platoon: digit as PlatoonNum,
        unitPrefix: `SC${digit}`,
        suffix,
        isSingleCompanyStyle: true,
        isValid: true,
      };
    }
    return {
      raw,
      normalized,
      company: digit as CompanyNum,
      unitPrefix: `${digit}`,
      suffix,
      isValid: true,
    };
  }

  const scPlatoonRoleMatch = normalized.match(SINGLE_COMPANY_PLATOON_ROLE_REGEX);
  if (scPlatoonRoleMatch) {
    const platoon = Number(scPlatoonRoleMatch[1]) as PlatoonNum;
    const suffix = scPlatoonRoleMatch[2].toUpperCase();
    return {
      raw,
      normalized,
      company: 1,
      platoon,
      unitPrefix: `SC${platoon}`,
      suffix,
      isSingleCompanyStyle: true,
      isValid: true,
    };
  }

  // 4) Single-company soldier ID: 1-04 (or company soldier in multi-company: 2-04)
  const scSoldierMatch = normalized.match(SINGLE_COMPANY_SOLDIER_REGEX);
  if (scSoldierMatch) {
    const digit = Number(scSoldierMatch[1]);
    const suffix = scSoldierMatch[2];
    if (cfg.singleCompany) {
      return {
        raw,
        normalized,
        company: 1,
        platoon: digit as PlatoonNum,
        unitPrefix: `SC${digit}`,
        suffix,
        isSingleCompanyStyle: true,
        isValid: true,
      };
    }
    return {
      raw,
      normalized,
      company: digit as CompanyNum,
      unitPrefix: `${digit}`,
      suffix,
      isValid: true,
    };
  }

  // 5) Legacy 3-digit compact IDs (121MM, 121C, 121-04)
  const legacyPlatoonRoleMatch = normalized.match(LEGACY_COMPACT_PLATOON_ROLE_REGEX);
  if (legacyPlatoonRoleMatch) {
    const battalion = Number(legacyPlatoonRoleMatch[1]) as BattalionNum;
    const company = Number(legacyPlatoonRoleMatch[2]) as CompanyNum;
    const platoon = Number(legacyPlatoonRoleMatch[3]) as PlatoonNum;
    const suffix = legacyPlatoonRoleMatch[4].toUpperCase();
    return {
      raw,
      normalized,
      battalion,
      company,
      platoon,
      unitPrefix: `${battalion}${company}${platoon}`,
      suffix,
      isValid: true,
    };
  }

  const legacySoldierMatch = normalized.match(LEGACY_COMPACT_SOLDIER_REGEX);
  if (legacySoldierMatch) {
    const battalion = Number(legacySoldierMatch[1]) as BattalionNum;
    const company = Number(legacySoldierMatch[2]) as CompanyNum;
    const platoon = Number(legacySoldierMatch[3]) as PlatoonNum;
    const suffix = legacySoldierMatch[4];
    return {
      raw,
      normalized,
      battalion,
      company,
      platoon,
      unitPrefix: `${battalion}${company}${platoon}`,
      suffix,
      isValid: true,
    };
  }

  // 6) Legacy 2-digit company roles (12MP, 12H, 12T)
  const legacyCompanyRoleMatch = normalized.match(LEGACY_COMPACT_COMPANY_ROLE_REGEX);
  if (legacyCompanyRoleMatch) {
    const battalion = Number(legacyCompanyRoleMatch[1]) as BattalionNum;
    const company = Number(legacyCompanyRoleMatch[2]) as CompanyNum;
    const suffix = legacyCompanyRoleMatch[3].toUpperCase();
    return {
      raw,
      normalized,
      battalion,
      company,
      unitPrefix: `${battalion}${company}`,
      suffix,
      isValid: true,
    };
  }

  // 7) New battalion-free multi-company IDs (21MM, 21C, 21-04)
  const nbPlatoonRoleMatch = normalized.match(NO_BATTALION_PLATOON_ROLE_REGEX);
  if (nbPlatoonRoleMatch) {
    const company = Number(nbPlatoonRoleMatch[1]) as CompanyNum;
    const platoon = Number(nbPlatoonRoleMatch[2]) as PlatoonNum;
    const suffix = nbPlatoonRoleMatch[3].toUpperCase();
    return {
      raw,
      normalized,
      company,
      platoon,
      unitPrefix: `${company}${platoon}`,
      suffix,
      isValid: true,
    };
  }

  const nbSoldierMatch = normalized.match(NO_BATTALION_SOLDIER_REGEX);
  if (nbSoldierMatch) {
    const company = Number(nbSoldierMatch[1]) as CompanyNum;
    const platoon = nbSoldierMatch[2] ? (Number(nbSoldierMatch[2]) as PlatoonNum) : undefined;
    const suffix = nbSoldierMatch[3];
    return {
      raw,
      normalized,
      company,
      platoon,
      unitPrefix: `${company}${platoon ?? ''}`,
      suffix,
      isValid: true,
    };
  }

  // 8) Pure unit scope digits (used in scopes & unit reset dropdown)
  const oneDigit = normalized.match(SCOPE_ONE_DIGIT_REGEX);
  if (oneDigit) {
    const d = Number(oneDigit[1]);
    if (cfg.singleCompany) {
      return {
        raw,
        normalized,
        company: 1,
        platoon: d as PlatoonNum,
        unitPrefix: `SC${d}`,
        isSingleCompanyStyle: true,
        isValid: true,
      };
    }
    return {
      raw,
      normalized,
      company: d as CompanyNum,
      unitPrefix: `${d}`,
      isValid: true,
    };
  }

  const twoDigits = normalized.match(SCOPE_TWO_DIGITS_REGEX);
  if (twoDigits) {
    const company = Number(twoDigits[1]) as CompanyNum;
    const platoon = Number(twoDigits[2]) as PlatoonNum;
    return {
      raw,
      normalized,
      company,
      platoon,
      unitPrefix: `${company}${platoon}`,
      isValid: true,
    };
  }

  const threeDigits = normalized.match(SCOPE_THREE_DIGITS_REGEX);
  if (threeDigits) {
    const battalion = Number(threeDigits[1]) as BattalionNum;
    const company = Number(threeDigits[2]) as CompanyNum;
    const platoon = Number(threeDigits[3]) as PlatoonNum;
    return {
      raw,
      normalized,
      battalion,
      company,
      platoon,
      unitPrefix: `${battalion}${company}${platoon}`,
      isValid: true,
    };
  }

  return { raw, normalized, unitPrefix: '', isValid: false };
}

export function formatUnitLabel(input?: string | null): string {
  const parsed = parseUnitId(input);
  if (!parsed.isValid) return '';
  const cfg = loadUnitStructureConfig();
  const parts: string[] = [];

  if (parsed.isSingleCompanyStyle || cfg.singleCompany) {
    if (parsed.platoon) parts.push(`מחלקה ${parsed.platoon}`);
    else parts.push('פלוגה יחידה');
  } else {
    // Battalion numbers are intentionally omitted across the UI
    if (parsed.company) parts.push(`פלוגה ${parsed.company}`);
    if (parsed.platoon) parts.push(`מחלקה ${parsed.platoon}`);
  }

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
  filter: { battalion?: string; company: string; platoon: string }
): boolean {
  const parsed = parseUnitId(soldierId);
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

  // Only enforce battalion matching when both legacy IDs specify one
  if (viewer.battalion && target.battalion && viewer.battalion !== target.battalion) {
    return false;
  }

  if (viewerRole === 'חופל' || viewerRole === 'אחראי_תורנויות') {
    if (!viewer.isSingleCompanyStyle && viewer.company && target.company && viewer.company !== target.company) {
      return false;
    }
    return true;
  }

  if (viewerRole === 'מפ') {
    if (!viewer.isSingleCompanyStyle && viewer.company && target.company && viewer.company !== target.company) {
      return false;
    }
    return true;
  }

  if (viewerRole === 'ממ' || viewerRole === 'מפקד_ישיר') {
    if (!viewer.isSingleCompanyStyle && viewer.company && target.company && viewer.company !== target.company) {
      return false;
    }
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
  const cfg = loadUnitStructureConfig();
  if (!parsed.isValid) return cfg.singleCompany ? '1C' : '21C';
  if (cfg.singleCompany || parsed.isSingleCompanyStyle) {
    return parsed.platoon ? `${parsed.platoon}C` : 'MP';
  }
  if (parsed.company && parsed.platoon) {
    return `${parsed.company}${parsed.platoon}C`;
  }
  if (parsed.company) {
    return `${parsed.company}MP`;
  }
  return 'H';
}

/**
 * Looks up optional initials for a soldier/user ID (case-insensitive) and returns
 * a compact control label, e.g. "21-04 · י.כ". Returns the raw ID if no initials exist.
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
