import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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
const DATA_URL_REGEX = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
const MAX_IMAGE_CHARS = 1_500_000;
const SIGNED_URL_TTL_SECONDS = 3600;

export const VALID_LAYOUTS = new Set<BoothLayout>(['duo-1', 'duo-2', 'strip-4']);
export const VALID_SEAMS = new Set<SeamStyle>(['clean', 'soft-blend', 'torn-paper', 'diagonal']);
export const VALID_THEMES = new Set<FrameTheme>(['cream', 'darkroom', 'cherry', 'cobalt', 'checkered']);
export const VALID_FILTERS = new Set<FilterPreset>(['noir', 'natural', 'kodak', 'pastel', 'ccd']);

export const LAYOUT_COUNTS: Record<BoothLayout, number> = {
  'duo-1': 1,
  'duo-2': 2,
  'strip-4': 4,
};

export function getRoomTtlMs(): number {
  const hours = Number(process.env.ROOM_TTL_HOURS || 168);
  const safeHours = Number.isFinite(hours) && hours >= 1 && hours <= 720 ? hours : 168;
  return safeHours * 60 * 60 * 1000;
}

export function normalizeRoomCode(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  return str.length >= 6 && str.length <= 12 ? str.toUpperCase() : str;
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

// ---------- SUPABASE STORAGE + DATABASE ----------

interface SupabaseRoomRow {
  id: string;
  layout: BoothLayout;
  seam_style: SeamStyle;
  frame_theme: FrameTheme;
  filter_a: FilterPreset;
  filter_b: FilterPreset | null;
  creator_name: string;
  friend_name: string | null;
  city_a: string;
  city_b: string | null;
  song_lyric: string;
  song_id: string;
  caption: string;
  photos_a_paths: string[];
  photos_b_paths: string[] | null;
  status: 'waiting' | 'completed';
  created_at: string;
  completed_at: string | null;
  expires_at: string;
}

let cachedSupabase: SupabaseClient | null = null;
let bucketVerified = false;

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function getSupabaseBucket(): string {
  return (process.env.SUPABASE_STORAGE_BUCKET || 'photobooth-photos').trim();
}

function getSupabaseClient(): SupabaseClient {
  if (!cachedSupabase) {
    const url = process.env.SUPABASE_URL || '';
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    cachedSupabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedSupabase;
}

async function ensurePrivateBucket(client: SupabaseClient, bucket: string): Promise<void> {
  if (bucketVerified) return;
  const { data } = await client.storage.getBucket(bucket);
  if (!data) {
    const { error } = await client.storage.createBucket(bucket, {
      public: false,
      fileSizeLimit: 2_097_152,
    });
    if (error && !error.message.toLowerCase().includes('already exists')) {
      throw new Error(`BUCKET_INIT_FAILED: ${error.message}`);
    }
  }
  bucketVerified = true;
}

function decodeDataUrl(dataUrl: string): { buffer: Buffer; mime: string; ext: string } {
  const match = dataUrl.match(DATA_URL_REGEX);
  if (!match) throw new Error('INVALID_PHOTO_FORMAT');
  const mime = match[1];
  const subtype = match[2];
  const ext = subtype === 'jpeg' ? 'jpg' : subtype;
  const buffer = Buffer.from(match[3], 'base64');
  return { buffer, mime, ext };
}

async function uploadSidePhotos(
  client: SupabaseClient,
  bucket: string,
  roomId: string,
  side: 'left' | 'right',
  photos: string[]
): Promise<string[]> {
  const uploadedPaths: string[] = [];
  for (let i = 0; i < photos.length; i++) {
    const { buffer, mime, ext } = decodeDataUrl(photos[i]);
    const objectPath = `${roomId}/${side}-${i}.${ext}`;
    const { error } = await client.storage.from(bucket).upload(objectPath, buffer, {
      contentType: mime,
      upsert: true,
    });
    if (error) {
      if (uploadedPaths.length > 0) {
        await client.storage.from(bucket).remove(uploadedPaths).catch(() => {});
      }
      throw new Error(`STORAGE_UPLOAD_FAILED: ${error.message}`);
    }
    uploadedPaths.push(objectPath);
  }
  return uploadedPaths;
}

async function signRoomRow(
  client: SupabaseClient,
  bucket: string,
  row: SupabaseRoomRow
): Promise<BoothSession> {
  const pathsA = Array.isArray(row.photos_a_paths) ? row.photos_a_paths : [];
  const pathsB = Array.isArray(row.photos_b_paths) ? row.photos_b_paths : [];
  const allPaths = [...pathsA, ...pathsB];

  const signedMap = new Map<string, string>();
  if (allPaths.length > 0) {
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrls(allPaths, SIGNED_URL_TTL_SECONDS);
    if (error || !data) {
      throw new Error('SIGN_URL_FAILED');
    }
    for (const item of data) {
      if (item.path && item.signedUrl) {
        signedMap.set(item.path, item.signedUrl);
      }
    }
  }

  return {
    id: row.id,
    layout: row.layout,
    seamStyle: row.seam_style,
    frameTheme: row.frame_theme,
    filterA: row.filter_a,
    filterB: row.filter_b,
    creatorName: row.creator_name,
    friendName: row.friend_name,
    cityA: row.city_a,
    cityB: row.city_b,
    songLyric: row.song_lyric,
    songId: row.song_id,
    caption: row.caption,
    photosA: pathsA.map((p) => signedMap.get(p) || ''),
    photosB: pathsB.length > 0 ? pathsB.map((p) => signedMap.get(p) || '') : null,
    status: row.status,
    createdAt: row.created_at,
    completedAt: row.completed_at,
    expiresAt: row.expires_at,
    storageMode: 'supabase',
  };
}

export async function supabaseCreateBooth(input: {
  layout: BoothLayout;
  seamStyle: SeamStyle;
  frameTheme: FrameTheme;
  filterA: FilterPreset;
  creatorName: string;
  cityA: string;
  songLyric: string;
  songId: string;
  caption: string;
  photosA: string[];
}): Promise<BoothSession> {
  const client = getSupabaseClient();
  const bucket = getSupabaseBucket();
  await ensurePrivateBucket(client, bucket);

  let id = generateRoomCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data } = await client
      .from('photobooth_rooms')
      .select('id')
      .eq('id', id)
      .maybeSingle();
    if (!data) break;
    id = generateRoomCode();
  }

  const pathsA = await uploadSidePhotos(client, bucket, id, 'left', input.photosA);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + getRoomTtlMs()).toISOString();

  const rowToInsert: SupabaseRoomRow = {
    id,
    layout: input.layout,
    seam_style: input.seamStyle,
    frame_theme: input.frameTheme,
    filter_a: input.filterA,
    filter_b: null,
    creator_name: input.creatorName,
    friend_name: null,
    city_a: input.cityA,
    city_b: null,
    song_lyric: input.songLyric,
    song_id: input.songId,
    caption: input.caption,
    photos_a_paths: pathsA,
    photos_b_paths: null,
    status: 'waiting',
    created_at: now.toISOString(),
    completed_at: null,
    expires_at: expiresAt,
  };

  const { data: inserted, error } = await client
    .from('photobooth_rooms')
    .insert(rowToInsert)
    .select('*')
    .single();

  if (error || !inserted) {
    await client.storage.from(bucket).remove(pathsA).catch(() => {});
    throw new Error(`DB_INSERT_FAILED: ${error?.message || 'unknown'}`);
  }

  return signRoomRow(client, bucket, inserted as SupabaseRoomRow);
}

export async function supabaseGetBooth(
  rawId: string
): Promise<{ booth: BoothSession | null; expired: boolean }> {
  const id = normalizeRoomCode(rawId);
  if (!ID_REGEX.test(id)) return { booth: null, expired: false };

  const client = getSupabaseClient();
  const bucket = getSupabaseBucket();
  const { data, error } = await client
    .from('photobooth_rooms')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(`DB_READ_FAILED: ${error.message}`);
  if (!data) return { booth: null, expired: false };

  const row = data as SupabaseRoomRow;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await supabaseDeleteBooth(id);
    return { booth: null, expired: true };
  }

  const booth = await signRoomRow(client, bucket, row);
  return { booth, expired: false };
}

export async function supabaseCompleteBooth(
  rawId: string,
  input: {
    friendName: string;
    cityB: string;
    filterB: FilterPreset;
    photosB: string[];
    caption?: string;
  }
): Promise<{ booth?: BoothSession; errorStatus?: number; errorMessage?: string }> {
  const id = normalizeRoomCode(rawId);
  if (!ID_REGEX.test(id)) {
    return { errorStatus: 404, errorMessage: 'Mã phòng không hợp lệ.' };
  }

  const client = getSupabaseClient();
  const bucket = getSupabaseBucket();
  await ensurePrivateBucket(client, bucket);

  const { data, error } = await client
    .from('photobooth_rooms')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(`DB_READ_FAILED: ${error.message}`);
  if (!data) {
    return { errorStatus: 404, errorMessage: 'Không tìm thấy phòng chụp.' };
  }

  const row = data as SupabaseRoomRow;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await supabaseDeleteBooth(id);
    return {
      errorStatus: 410,
      errorMessage: 'Phòng chụp này đã hết hạn lưu trữ và đã được xóa.',
    };
  }
  if (row.status === 'completed') {
    return { errorStatus: 409, errorMessage: 'Phòng chụp này đã hoàn thành ghép đôi rồi.' };
  }

  const expectedCount = LAYOUT_COUNTS[row.layout];
  if (input.photosB.length !== expectedCount) {
    return {
      errorStatus: 400,
      errorMessage: `Cần đủ ${expectedCount} ảnh hợp lệ cho nửa bên phải.`,
    };
  }

  const pathsB = await uploadSidePhotos(client, bucket, id, 'right', input.photosB);
  const completedAt = new Date().toISOString();

  const { data: updated, error: updateError } = await client
    .from('photobooth_rooms')
    .update({
      friend_name: input.friendName,
      city_b: input.cityB,
      filter_b: input.filterB,
      photos_b_paths: pathsB,
      caption: input.caption ?? row.caption,
      status: 'completed',
      completed_at: completedAt,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (updateError || !updated) {
    await client.storage.from(bucket).remove(pathsB).catch(() => {});
    throw new Error(`DB_UPDATE_FAILED: ${updateError?.message || 'unknown'}`);
  }

  const booth = await signRoomRow(client, bucket, updated as SupabaseRoomRow);
  return { booth };
}

export async function supabaseUpdateStyle(
  rawId: string,
  patch: {
    seamStyle?: SeamStyle;
    frameTheme?: FrameTheme;
    caption?: string;
    songLyric?: string;
  }
): Promise<{ booth?: BoothSession; errorStatus?: number; errorMessage?: string }> {
  const id = normalizeRoomCode(rawId);
  if (!ID_REGEX.test(id)) {
    return { errorStatus: 404, errorMessage: 'Mã phòng không hợp lệ.' };
  }

  const client = getSupabaseClient();
  const bucket = getSupabaseBucket();

  const { data, error } = await client
    .from('photobooth_rooms')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(`DB_READ_FAILED: ${error.message}`);
  if (!data) {
    return { errorStatus: 404, errorMessage: 'Không tìm thấy phòng chụp.' };
  }

  const row = data as SupabaseRoomRow;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await supabaseDeleteBooth(id);
    return {
      errorStatus: 410,
      errorMessage: 'Phòng chụp này đã hết hạn lưu trữ.',
    };
  }

  const { data: updated, error: updateError } = await client
    .from('photobooth_rooms')
    .update({
      seam_style: patch.seamStyle ?? row.seam_style,
      frame_theme: patch.frameTheme ?? row.frame_theme,
      caption: patch.caption ?? row.caption,
      song_lyric: patch.songLyric ?? row.song_lyric,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (updateError || !updated) {
    throw new Error(`DB_UPDATE_FAILED: ${updateError?.message || 'unknown'}`);
  }

  const booth = await signRoomRow(client, bucket, updated as SupabaseRoomRow);
  return { booth };
}

export async function supabaseDeleteBooth(rawId: string): Promise<boolean> {
  const id = normalizeRoomCode(rawId);
  if (!ID_REGEX.test(id)) return false;

  const client = getSupabaseClient();
  const bucket = getSupabaseBucket();

  const { data } = await client
    .from('photobooth_rooms')
    .select('photos_a_paths, photos_b_paths')
    .eq('id', id)
    .maybeSingle();

  const pathsToDelete: string[] = [];
  if (data) {
    const row = data as Pick<SupabaseRoomRow, 'photos_a_paths' | 'photos_b_paths'>;
    if (Array.isArray(row.photos_a_paths)) pathsToDelete.push(...row.photos_a_paths);
    if (Array.isArray(row.photos_b_paths)) pathsToDelete.push(...row.photos_b_paths);
  }

  // Also list folder in storage to ensure zero orphaned objects remain
  const { data: listed } = await client.storage.from(bucket).list(id);
  if (Array.isArray(listed)) {
    for (const obj of listed) {
      if (obj.name) {
        const fullPath = `${id}/${obj.name}`;
        if (!pathsToDelete.includes(fullPath)) pathsToDelete.push(fullPath);
      }
    }
  }

  if (pathsToDelete.length > 0) {
    await client.storage.from(bucket).remove(pathsToDelete).catch(() => {});
  }

  const { error } = await client.from('photobooth_rooms').delete().eq('id', id);
  if (error) throw new Error(`DB_DELETE_FAILED: ${error.message}`);
  return Boolean(data);
}

// ---------- OPTIONAL KV FALLBACK ----------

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
    const parsed = JSON.parse(raw) as BoothSession;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
      await kvDeleteBooth(normalized);
      return null;
    }
    return { ...parsed, storageMode: 'kv' };
  } catch {
    return null;
  }
}

export async function kvSaveBooth(session: BoothSession): Promise<void> {
  const normalized = normalizeRoomCode(session.id);
  const ttlSeconds = Math.max(60, Math.round(getRoomTtlMs() / 1000));
  const withExpiry: BoothSession = {
    ...session,
    expiresAt: session.expiresAt || new Date(Date.now() + getRoomTtlMs()).toISOString(),
    storageMode: 'kv',
  };
  await kvCommand([
    'SET',
    `booth:${normalized}`,
    JSON.stringify(withExpiry),
    'EX',
    ttlSeconds,
  ]);
}

export async function kvDeleteBooth(id: string): Promise<boolean> {
  const normalized = normalizeRoomCode(id);
  if (!ID_REGEX.test(normalized)) return false;
  const res = await kvCommand(['DEL', `booth:${normalized}`]);
  return Number(res) > 0;
}
