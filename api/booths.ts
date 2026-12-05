import {
  LAYOUT_COUNTS,
  VALID_FILTERS,
  VALID_LAYOUTS,
  VALID_SEAMS,
  VALID_THEMES,
  generateRoomCode,
  getRoomTtlMs,
  isKvConfigured,
  isSupabaseConfigured,
  kvGetBooth,
  kvSaveBooth,
  sanitizeText,
  supabaseCreateBooth,
  validatePhotoArray,
  type VercelApiRequest,
  type VercelApiResponse,
} from './_store';
import type {
  BoothLayout,
  BoothSession,
  FilterPreset,
  FrameTheme,
  SeamStyle,
} from '../src/types/booth';

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const useSupabase = isSupabaseConfigured();
  const useKv = isKvConfigured();

  if (!useSupabase && !useKv) {
    res.status(503).json({
      error:
        'Chưa cấu hình Supabase trên Vercel. Vui lòng thêm SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY vào Environment Variables.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const layout = body.layout as BoothLayout;
  const seamStyle = body.seamStyle as SeamStyle;
  const frameTheme = body.frameTheme as FrameTheme;
  const filterA = body.filterA as FilterPreset;

  if (!VALID_LAYOUTS.has(layout)) {
    res.status(400).json({ error: 'Bố cục ảnh không hợp lệ.' });
    return;
  }
  if (!VALID_SEAMS.has(seamStyle)) {
    res.status(400).json({ error: 'Kiểu ghép ranh giới không hợp lệ.' });
    return;
  }
  if (!VALID_THEMES.has(frameTheme)) {
    res.status(400).json({ error: 'Chủ đề khung không hợp lệ.' });
    return;
  }
  if (!VALID_FILTERS.has(filterA)) {
    res.status(400).json({ error: 'Bộ lọc màu không hợp lệ.' });
    return;
  }

  const expectedCount = LAYOUT_COUNTS[layout];
  const photosA = validatePhotoArray(body.photosA, expectedCount);
  if (!photosA) {
    res.status(400).json({
      error: `Cần đủ ${expectedCount} ảnh hợp lệ (JPEG/PNG/WebP dưới 1MB mỗi ảnh).`,
    });
    return;
  }

  const creatorName = sanitizeText(body.creatorName, 'Bạn A', 32);
  const cityA = sanitizeText(body.cityA, 'Hà Nội', 32);
  const songLyric = sanitizeText(body.songLyric, 'LAST CHRISTMAS / I GAVE U MY HEART', 90);
  const songId = sanitizeText(body.songId, 'last-christmas', 32);
  const caption = sanitizeText(body.caption, 'other half · 4 poses · 1 song · 2 cities', 80);

  if (useSupabase) {
    try {
      const booth = await supabaseCreateBooth({
        layout,
        seamStyle,
        frameTheme,
        filterA,
        creatorName,
        cityA,
        songLyric,
        songId,
        caption,
        photosA,
      });
      res.status(201).json({ booth });
      return;
    } catch (err) {
      console.error('Supabase create booth error:', err);
      res.status(500).json({
        error: 'Không thể lưu phòng lên Supabase. Vui lòng kiểm tra bảng photobooth_rooms và Storage bucket.',
      });
      return;
    }
  }

  try {
    let id = generateRoomCode();
    let existing = await kvGetBooth(id);
    while (existing) {
      id = generateRoomCode();
      existing = await kvGetBooth(id);
    }

    const now = new Date();
    const session: BoothSession = {
      id,
      layout,
      seamStyle,
      frameTheme,
      filterA,
      filterB: null,
      creatorName,
      friendName: null,
      cityA,
      cityB: null,
      songLyric,
      songId,
      caption,
      photosA,
      photosB: null,
      status: 'waiting',
      createdAt: now.toISOString(),
      completedAt: null,
      expiresAt: new Date(now.getTime() + getRoomTtlMs()).toISOString(),
      storageMode: 'kv',
    };

    await kvSaveBooth(session);
    res.status(201).json({ booth: session });
  } catch {
    res.status(503).json({ error: 'Không thể lưu phòng chụp. Vui lòng thử lại.' });
  }
}
