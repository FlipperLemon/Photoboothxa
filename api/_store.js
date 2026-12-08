import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export const ID_REGEX = /^[A-Za-z0-9_-]{6,24}$/;
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DATA_URL_REGEX = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
const MAX_IMAGE_CHARS = 1_500_000;
const SIGNED_URL_TTL_SECONDS = 3600;

export const VALID_LAYOUTS = new Set(['duo-1', 'duo-2', 'strip-4']);
export const VALID_SEAMS = new Set(['clean', 'soft-blend', 'torn-paper', 'diagonal']);
export const VALID_THEMES = new Set(['cream', 'darkroom', 'cherry', 'cobalt', 'checkered']);
export const VALID_FILTERS = new Set(['noir', 'natural', 'kodak', 'pastel', 'ccd']);

export const LAYOUT_COUNTS = {
  'duo-1': 1,
  'duo-2': 2,
  'strip-4': 4,
};

export function parseBody(req) {
  if (!req || req.body == null) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  if (typeof req.body === 'object') return req.body;
  return {};
}

export function getRoomTtlMs() {
  const hours = Number(process.env.ROOM_TTL_HOURS || 168);
  const safeHours = Number.isFinite(hours) && hours >= 1 && hours <= 720 ? hours : 168;
  return safeHours * 60 * 60 * 1000;
}

export function normalizeRoomCode(raw) {
  const str = typeof raw === 'string' ? raw.trim() : '';
  return str.length >= 6 && str.length <= 12 ? str.toUpperCase() : str;
}

export function generateRoomCode() {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
  }
  return code;
}

export function sanitizeText(value, fallback, maxLen) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

export function validatePhotoArray(photos, expectedCount) {
  if (!Array.isArray(photos) || photos.length !== expectedCount) return null;
  const validated = [];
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

let cachedSupabase = null;
let bucketVerified = false;

function getSupabaseEnv() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();
  return { url, key };
}

export function isSupabaseConfigured() {
  const { url, key } = getSupabaseEnv();
  return Boolean(url && key);
}

export function getMissingSupabaseMessage() {
  const { url, key } = getSupabaseEnv();
  if (!url && !key) {
    return 'Chưa gắn SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY trong Vercel Environment Variables.';
  }
  if (!url) {
    return 'Thiếu SUPABASE_URL trong Vercel Environment Variables.';
  }
  return 'Thiếu SUPABASE_SERVICE_ROLE_KEY (Service Role Key) trong Vercel Environment Variables.';
}

function getSupabaseBucket() {
  return (process.env.SUPABASE_STORAGE_BUCKET || 'photobooth-photos').trim();
}

function getSupabaseClient() {
  if (!cachedSupabase) {
    const { url, key } = getSupabaseEnv();
    cachedSupabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedSupabase;
}

export function mapSupabaseError(err) {
  const msg = String(err?.message || err || '');
  if (msg.includes('42P01') || msg.includes('photobooth_rooms')) {
    return 'Chưa tạo bảng photobooth_rooms trên Supabase. Hãy chạy file supabase/schema.sql trong Supabase SQL Editor.';
  }
  if (msg.includes('Invalid API key') || msg.includes('JWT') || msg.includes('401') || msg.includes('403')) {
    return 'SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY không hợp lệ.';
  }
  if (msg.includes('Bucket') || msg.includes('storage') || msg.includes('STORAGE_UPLOAD_FAILED')) {
    return 'Không thể lưu ảnh vào Supabase Storage bucket photobooth-photos.';
  }
  return 'Không thể kết nối cơ sở dữ liệu Supabase. Vui lòng thử lại.';
}

async function ensurePrivateBucket(client, bucket) {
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

function decodeDataUrl(dataUrl) {
  const match = dataUrl.match(DATA_URL_REGEX);
  if (!match) throw new Error('INVALID_PHOTO_FORMAT');
  const mime = match[1];
  const subtype = match[2];
  const ext = subtype === 'jpeg' ? 'jpg' : subtype;
  const buffer = Buffer.from(match[3], 'base64');
  return { buffer, mime, ext };
}

async function uploadSidePhotos(client, bucket, roomId, side, photos) {
  const uploadedPaths = [];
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

async function signRoomRow(client, bucket, row) {
  const pathsA = Array.isArray(row.photos_a_paths) ? row.photos_a_paths : [];
  const pathsB = Array.isArray(row.photos_b_paths) ? row.photos_b_paths : [];
  const allPaths = [...pathsA, ...pathsB];

  const signedMap = new Map();
  if (allPaths.length > 0) {
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrls(allPaths, SIGNED_URL_TTL_SECONDS);
    if (error || !data) {
      throw new Error(`SIGN_URL_FAILED: ${error?.message || 'unknown'}`);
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

export async function supabaseCreateBooth(input) {
  const client = getSupabaseClient();
  const bucket = getSupabaseBucket();
  await ensurePrivateBucket(client, bucket);

  let id = generateRoomCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error: checkErr } = await client
      .from('photobooth_rooms')
      .select('id')
      .eq('id', id)
      .maybeSingle();
    if (checkErr) {
      throw new Error(`DB_READ_FAILED: ${checkErr.code || ''} ${checkErr.message}`);
    }
    if (!data) break;
    id = generateRoomCode();
  }

  const pathsA = await uploadSidePhotos(client, bucket, id, 'left', input.photosA);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + getRoomTtlMs()).toISOString();

  const rowToInsert = {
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
    throw new Error(`DB_INSERT_FAILED: ${error?.code || ''} ${error?.message || 'unknown'}`);
  }

  return signRoomRow(client, bucket, inserted);
}

export async function supabaseGetBooth(rawId) {
  const id = normalizeRoomCode(rawId);
  if (!ID_REGEX.test(id)) return { booth: null, expired: false };

  const client = getSupabaseClient();
  const bucket = getSupabaseBucket();
  const { data, error } = await client
    .from('photobooth_rooms')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(`DB_READ_FAILED: ${error.code || ''} ${error.message}`);
  if (!data) return { booth: null, expired: false };

  if (new Date(data.expires_at).getTime() <= Date.now()) {
    await supabaseDeleteBooth(id);
    return { booth: null, expired: true };
  }

  const booth = await signRoomRow(client, bucket, data);
  return { booth, expired: false };
}

export async function supabaseCompleteBooth(rawId, input) {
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

  if (error) throw new Error(`DB_READ_FAILED: ${error.code || ''} ${error.message}`);
  if (!data) {
    return { errorStatus: 404, errorMessage: 'Không tìm thấy phòng chụp.' };
  }

  if (new Date(data.expires_at).getTime() <= Date.now()) {
    await supabaseDeleteBooth(id);
    return {
      errorStatus: 410,
      errorMessage: 'Phòng chụp này đã hết hạn lưu trữ và đã được xóa.',
    };
  }
  if (data.status === 'completed') {
    return { errorStatus: 409, errorMessage: 'Phòng chụp này đã hoàn thành ghép đôi rồi.' };
  }

  const expectedCount = LAYOUT_COUNTS[data.layout];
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
      caption: input.caption ?? data.caption,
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

  const booth = await signRoomRow(client, bucket, updated);
  return { booth };
}

export async function supabaseUpdateStyle(rawId, patch) {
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

  if (error) throw new Error(`DB_READ_FAILED: ${error.code || ''} ${error.message}`);
  if (!data) {
    return { errorStatus: 404, errorMessage: 'Không tìm thấy phòng chụp.' };
  }

  if (new Date(data.expires_at).getTime() <= Date.now()) {
    await supabaseDeleteBooth(id);
    return {
      errorStatus: 410,
      errorMessage: 'Phòng chụp này đã hết hạn lưu trữ.',
    };
  }

  const { data: updated, error: updateError } = await client
    .from('photobooth_rooms')
    .update({
      seam_style: patch.seamStyle ?? data.seam_style,
      frame_theme: patch.frameTheme ?? data.frame_theme,
      caption: patch.caption ?? data.caption,
      song_lyric: patch.songLyric ?? data.song_lyric,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (updateError || !updated) {
    throw new Error(`DB_UPDATE_FAILED: ${updateError?.message || 'unknown'}`);
  }

  const booth = await signRoomRow(client, bucket, updated);
  return { booth };
}

export async function supabaseDeleteBooth(rawId) {
  const id = normalizeRoomCode(rawId);
  if (!ID_REGEX.test(id)) return false;

  const client = getSupabaseClient();
  const bucket = getSupabaseBucket();

  const { data } = await client
    .from('photobooth_rooms')
    .select('photos_a_paths, photos_b_paths')
    .eq('id', id)
    .maybeSingle();

  const pathsToDelete = [];
  if (data) {
    if (Array.isArray(data.photos_a_paths)) pathsToDelete.push(...data.photos_a_paths);
    if (Array.isArray(data.photos_b_paths)) pathsToDelete.push(...data.photos_b_paths);
  }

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

function getKvConfig() {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

export function isKvConfigured() {
  return getKvConfig() !== null;
}

async function kvCommand(args) {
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
  const data = await res.json();
  return data.result ?? null;
}

export async function kvGetBooth(id) {
  const normalized = normalizeRoomCode(id);
  if (!ID_REGEX.test(normalized)) return null;
  const raw = await kvCommand(['GET', `booth:${normalized}`]);
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
      await kvDeleteBooth(normalized);
      return null;
    }
    return { ...parsed, storageMode: 'kv' };
  } catch {
    return null;
  }
}

export async function kvSaveBooth(session) {
  const normalized = normalizeRoomCode(session.id);
  const ttlSeconds = Math.max(60, Math.round(getRoomTtlMs() / 1000));
  const withExpiry = {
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

export async function kvDeleteBooth(id) {
  const normalized = normalizeRoomCode(id);
  if (!ID_REGEX.test(normalized)) return false;
  const res = await kvCommand(['DEL', `booth:${normalized}`]);
  return Number(res) > 0;
}
