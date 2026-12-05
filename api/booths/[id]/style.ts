import {
  VALID_SEAMS,
  VALID_THEMES,
  isKvConfigured,
  kvGetBooth,
  kvSaveBooth,
  normalizeRoomCode,
  sanitizeText,
  type VercelApiRequest,
  type VercelApiResponse,
} from '../../_store';
import type { BoothSession, FrameTheme, SeamStyle } from '../../../src/types/booth';

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
  if (req.method !== 'PATCH') {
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

    const body = (req.body || {}) as Record<string, unknown>;
    const updated: BoothSession = {
      ...existing,
      seamStyle:
        typeof body.seamStyle === 'string' && VALID_SEAMS.has(body.seamStyle as SeamStyle)
          ? (body.seamStyle as SeamStyle)
          : existing.seamStyle,
      frameTheme:
        typeof body.frameTheme === 'string' && VALID_THEMES.has(body.frameTheme as FrameTheme)
          ? (body.frameTheme as FrameTheme)
          : existing.frameTheme,
      caption:
        typeof body.caption === 'string'
          ? sanitizeText(body.caption, existing.caption, 80)
          : existing.caption,
      songLyric:
        typeof body.songLyric === 'string'
          ? sanitizeText(body.songLyric, existing.songLyric, 90)
          : existing.songLyric,
    };

    await kvSaveBooth(updated);
    res.status(200).json({ booth: updated });
  } catch {
    res.status(503).json({ error: 'KV_STORE_FAILED' });
  }
}
