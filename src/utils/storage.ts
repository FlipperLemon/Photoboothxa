import type { LocalBoothSummary } from '../types/booth';

const STORAGE_KEY = 'gocdoi_recent_booths_v1';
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
    // Ignore quota exceeded if localStorage is full
  }
  return next;
}

export function removeRecentBooth(id: string): LocalBoothSummary[] {
  const next = loadRecentBooths().filter((item) => item.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
