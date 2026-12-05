import crypto from 'node:crypto';
import type {
  BoothLayout,
  BoothSession,
  FilterPreset,
  FrameTheme,
  SeamStyle,
} from '../src/types/booth';

export interface VercelApiRequest {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export interface VercelApiResponse {
  status: (code: number) => VercelApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export const ID_REGEX = /^[A-Za-z0-9_-]{6,24}$/;
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DATA_URL_REGEX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE_CHARS = 1_500_000;

export const VALID_LAYOUTS = new Set<BoothLayout>(['duo-1', 'duo-2', 'strip-4']);
export const VALID_SEAMS = new Set<SeamStyle>(['clean', 'soft-blend', 'torn-paper', 'diagonal']);
export const VALID_THEMES = new Set<FrameTheme>(['cream', 'darkroom', 'cherry', 'cobalt', 'checkered']);
export const VALID_FILTERS = new Set<FilterPreset>(['noir', 'natural', 'kodak', 'pastel', 'ccd']);

export const LAYOUT_COUNTS: Record<BoothLayout, number> = {
  'duo-1': 1,
  'duo-2': 2,
  'strip-4': 4,
};

function getKvConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

export function isKvConfigured(): boolean {
  return getKvConfig() !== null;
}

export function normalizeRoomCode(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  return str.length === 6 ? str.toUpperCase() : str;
}

export function generateRoomCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
  }
  return code;
}

export function sanitizeText(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

export function validatePhotoArray(photos: unknown, expectedCount: number): string[] | null {
  if (!Array.isArray(photos) || photos.length !== expectedCount) return null;
  const validated: string[] = [];
  for (const item of photos) {
    if (
      typeof item !== 'string' ||
      item.length > MAX_IMAGE_CHARS ||
      !DATA_URL_REGEX.test(item)
    ) {
      return null;
    }
    validated.push(item);
  }
  return validated;
}

async function kvCommand(args: (string | number)[]): Promise<unknown> {
  const cfg = getKvConfig();
  if (!cfg) throw new Error('KV_NOT_CONFIGURED');
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    throw new Error(`KV_ERROR_${res.status}`);
  }
  const data = (await res.json()) as { result?: unknown };
  return data.result ?? null;
}

export async function kvGetBooth(id: string): Promise<BoothSession | null> {
  const normalized = normalizeRoomCode(id);
  if (!ID_REGEX.test(normalized)) return null;
  const raw = await kvCommand(['GET', `booth:${normalized}`]);
  if (typeof raw !== 'string' || !raw) return null;
  try {
    return JSON.parse(raw) as BoothSession;
  } catch {
    return null;
  }
}

export async function kvSaveBooth(session: BoothSession): Promise<void> {
  const normalized = normalizeRoomCode(session.id);
  await kvCommand([
    'SET',
    `booth:${normalized}`,
    JSON.stringify(session),
    'EX',
    2592000,
  ]);
}
