import {
  LAYOUT_COUNTS,
  VALID_FILTERS,
  VALID_LAYOUTS,
  VALID_SEAMS,
  VALID_THEMES,
  generateRoomCode,
  getMissingSupabaseMessage,
  getRoomTtlMs,
  isKvConfigured,
  isSupabaseConfigured,
  kvGetBooth,
  kvSaveBooth,
  mapSupabaseError,
  parseBody,
  sanitizeText,
  supabaseCreateBooth,
  validatePhotoArray,
} from './_store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const useSupabase = isSupabaseConfigured();
  const useKv = isKvConfigured();

  if (!useSupabase && !useKv) {
    res.status(503).json({
      error: getMissingSupabaseMessage(),
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  const body = parseBody(req);
  const layout = body.layout;
  const seamStyle = body.seamStyle;
  const frameTheme = body.frameTheme;
  const filterA = body.filterA;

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
      res.status(500).json({ error: mapSupabaseError(err) });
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
    const session = {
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
