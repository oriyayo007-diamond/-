import { useCallback, useEffect, useState } from 'react';

export interface UnitStructureConfig {
  /** When true, the system runs as a single company with shorter IDs (no company digit). */
  singleCompany: boolean;
  /** Active number of companies (1..5) when singleCompany is false. */
  companyCount: number;
  /** Active number of platoons per company (1..5). */
  platoonCount: number;
}

export const DEFAULT_UNIT_STRUCTURE: UnitStructureConfig = {
  singleCompany: false,
  companyCount: 5,
  platoonCount: 5,
};

const STORAGE_KEY = 'hofel_unit_structure_v1';
const CHANGE_EVENT = 'hofel:unit-structure-changed';

function clampCount(raw: unknown, fallback = 5): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(5, Math.round(num)));
}

export function loadUnitStructureConfig(): UnitStructureConfig {
  if (typeof window === 'undefined') return DEFAULT_UNIT_STRUCTURE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_UNIT_STRUCTURE;
    const parsed = JSON.parse(raw) as Partial<UnitStructureConfig>;
    const singleCompany = Boolean(parsed.singleCompany);
    return {
      singleCompany,
      companyCount: singleCompany ? 1 : clampCount(parsed.companyCount, 5),
      platoonCount: clampCount(parsed.platoonCount, 5),
    };
  } catch {
    return DEFAULT_UNIT_STRUCTURE;
  }
}

export function saveUnitStructureConfig(next: UnitStructureConfig): UnitStructureConfig {
  const normalized: UnitStructureConfig = {
    singleCompany: Boolean(next.singleCompany),
    companyCount: next.singleCompany ? 1 : clampCount(next.companyCount, 5),
    platoonCount: clampCount(next.platoonCount, 5),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: normalized }));
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function getCompanyOptions(config: UnitStructureConfig): number[] {
  if (config.singleCompany) return [];
  const count = clampCount(config.companyCount, 5);
  return Array.from({ length: count }, (_, i) => i + 1);
}

export function getPlatoonOptions(config: UnitStructureConfig): number[] {
  const count = clampCount(config.platoonCount, 5);
  return Array.from({ length: count }, (_, i) => i + 1);
}

export function useUnitStructure() {
  const [config, setConfig] = useState<UnitStructureConfig>(() => loadUnitStructureConfig());

  useEffect(() => {
    const handleSync = () => {
      setConfig(loadUnitStructureConfig());
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) handleSync();
    };
    window.addEventListener(CHANGE_EVENT, handleSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handleSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updateConfig = useCallback((patch: Partial<UnitStructureConfig>) => {
    setConfig((prev) => {
      const merged: UnitStructureConfig = {
        singleCompany: patch.singleCompany ?? prev.singleCompany,
        companyCount: patch.companyCount ?? prev.companyCount,
        platoonCount: patch.platoonCount ?? prev.platoonCount,
      };
      return saveUnitStructureConfig(merged);
    });
  }, []);

  return {
    config,
    companies: getCompanyOptions(config),
    platoons: getPlatoonOptions(config),
    updateConfig,
  };
}
