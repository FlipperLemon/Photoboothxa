import type { BoothSession, LocalBoothSummary } from '../types/booth';

const STORAGE_KEY = 'gocdoi_recent_booths_v1';
const SESSION_CACHE_PREFIX = 'gocdoi_session_';
const MAX_RECENT = 12;

export function loadRecentBooths(): LocalBoothSummary[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as LocalBoothSummary[];
  } catch {
    return [];
  }
}

export function saveRecentBooth(entry: LocalBoothSummary): LocalBoothSummary[] {
  const current = loadRecentBooths().filter((item) => item.id !== entry.id);
  const next = [entry, ...current].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota exceeded
  }
  return next;
}

export function removeRecentBooth(id: string): LocalBoothSummary[] {
  const next = loadRecentBooths().filter((item) => item.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    localStorage.removeItem(SESSION_CACHE_PREFIX + id);
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function saveLocalSessionCache(booth: BoothSession): void {
  try {
    localStorage.setItem(SESSION_CACHE_PREFIX + booth.id, JSON.stringify(booth));
  } catch {
    // Ignore quota exceeded
  }
}

export function loadLocalSessionCache(id: string): BoothSession | null {
  try {
    const raw = localStorage.getItem(SESSION_CACHE_PREFIX + id);
    if (!raw) return null;
    return JSON.parse(raw) as BoothSession;
  } catch {
    return null;
  }
}
