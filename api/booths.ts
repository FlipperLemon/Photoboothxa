import {
  LAYOUT_COUNTS,
  VALID_FILTERS,
  VALID_LAYOUTS,
  VALID_SEAMS,
  VALID_THEMES,
  generateRoomCode,
  isKvConfigured,
  kvGetBooth,
  kvSaveBooth,
  sanitizeText,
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

  if (!isKvConfigured()) {
    res.status(503).json({ error: 'KV_NOT_CONFIGURED' });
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

  try {
    let id = generateRoomCode();
    let existing = await kvGetBooth(id);
    while (existing) {
      id = generateRoomCode();
      existing = await kvGetBooth(id);
    }

    const session: BoothSession = {
      id,
      layout,
      seamStyle,
      frameTheme,
      filterA,
      filterB: null,
      creatorName: sanitizeText(body.creatorName, 'Bạn A', 32),
      friendName: null,
      cityA: sanitizeText(body.cityA, 'Hà Nội', 32),
      cityB: null,
      songLyric: sanitizeText(body.songLyric, 'LAST CHRISTMAS / I GAVE U MY HEART', 90),
      songId: sanitizeText(body.songId, 'last-christmas', 32),
      caption: sanitizeText(body.caption, 'other half · 4 poses · 1 song · 2 cities', 80),
      photosA,
      photosB: null,
      status: 'waiting',
      createdAt: new Date().toISOString(),
      completedAt: null,
    };

    await kvSaveBooth(session);
    res.status(201).json({ booth: session });
  } catch {
    res.status(503).json({ error: 'KV_STORE_FAILED' });
  }
}
