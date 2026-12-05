import {
  LAYOUT_COUNTS,
  VALID_FILTERS,
  isKvConfigured,
  isSupabaseConfigured,
  kvGetBooth,
  kvSaveBooth,
  normalizeRoomCode,
  sanitizeText,
  supabaseCompleteBooth,
  validatePhotoArray,
  type VercelApiRequest,
  type VercelApiResponse,
} from '../../_store';
import type { BoothSession, FilterPreset } from '../../../src/types/booth';

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const useSupabase = isSupabaseConfigured();
  const useKv = isKvConfigured();

  if (!useSupabase && !useKv) {
    res.status(503).json({
      error: 'Chưa cấu hình Supabase trên Vercel.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
  const id = normalizeRoomCode(rawId);
  const body = (req.body || {}) as Record<string, unknown>;
  const filterB = body.filterB as FilterPreset;

  if (!VALID_FILTERS.has(filterB)) {
    res.status(400).json({ error: 'Bộ lọc màu không hợp lệ.' });
    return;
  }

  const friendName = sanitizeText(body.friendName, 'Bạn B', 32);
  const cityB = sanitizeText(body.cityB, 'Sài Gòn', 32);
  const caption =
    typeof body.caption === 'string' && body.caption.trim()
      ? sanitizeText(body.caption, '', 80)
      : undefined;

  if (useSupabase) {
    if (!Array.isArray(body.photosB)) {
      res.status(400).json({ error: 'Thiếu dữ liệu ảnh nửa bên phải.' });
      return;
    }
    const photosB = validatePhotoArray(body.photosB, body.photosB.length);
    if (!photosB) {
      res.status(400).json({ error: 'Định dạng ảnh không hợp lệ (JPEG/PNG/WebP dưới 1MB).' });
      return;
    }
    try {
      const result = await supabaseCompleteBooth(id, {
        friendName,
        cityB,
        filterB,
        photosB,
        caption,
      });
      if (result.errorStatus) {
        res.status(result.errorStatus).json({ error: result.errorMessage });
        return;
      }
      res.status(200).json({ booth: result.booth });
      return;
    } catch (err) {
      console.error('Supabase complete booth error:', err);
      res.status(500).json({ error: 'Không thể lưu ảnh nửa phải lên Supabase.' });
      return;
    }
  }

  try {
    const existing = await kvGetBooth(id);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy phòng chụp.' });
      return;
    }
    if (existing.status === 'completed') {
      res.status(409).json({ error: 'Phòng chụp này đã hoàn thành ghép đôi rồi.' });
      return;
    }

    const expectedCount = LAYOUT_COUNTS[existing.layout];
    const photosB = validatePhotoArray(body.photosB, expectedCount);
    if (!photosB) {
      res.status(400).json({
        error: `Cần đủ ${expectedCount} ảnh hợp lệ cho nửa bên phải.`,
      });
      return;
    }

    const updated: BoothSession = {
      ...existing,
      friendName,
      cityB,
      filterB,
      photosB,
      caption: caption ?? existing.caption,
      status: 'completed',
      completedAt: new Date().toISOString(),
    };

    await kvSaveBooth(updated);
    res.status(200).json({ booth: updated });
  } catch {
    res.status(503).json({ error: 'Không thể hoàn tất ghép ảnh.' });
  }
}
