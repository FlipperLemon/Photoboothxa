import {
  LAYOUT_COUNTS,
  VALID_FILTERS,
  isKvConfigured,
  kvGetBooth,
  kvSaveBooth,
  normalizeRoomCode,
  sanitizeText,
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

  if (!isKvConfigured()) {
    res.status(503).json({ error: 'KV_NOT_CONFIGURED' });
    return;
  }

  const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
  const id = normalizeRoomCode(rawId);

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

    const body = (req.body || {}) as Record<string, unknown>;
    const filterB = body.filterB as FilterPreset;
    if (!VALID_FILTERS.has(filterB)) {
      res.status(400).json({ error: 'Bộ lọc màu không hợp lệ.' });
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
      friendName: sanitizeText(body.friendName, 'Bạn B', 32),
      cityB: sanitizeText(body.cityB, 'Sài Gòn', 32),
      filterB,
      photosB,
      caption:
        typeof body.caption === 'string' && body.caption.trim()
          ? sanitizeText(body.caption, existing.caption, 80)
          : existing.caption,
      status: 'completed',
      completedAt: new Date().toISOString(),
    };

    await kvSaveBooth(updated);
    res.status(200).json({ booth: updated });
  } catch {
    res.status(503).json({ error: 'KV_STORE_FAILED' });
  }
}
