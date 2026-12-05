import {
  VALID_SEAMS,
  VALID_THEMES,
  isKvConfigured,
  isSupabaseConfigured,
  kvGetBooth,
  kvSaveBooth,
  normalizeRoomCode,
  sanitizeText,
  supabaseUpdateStyle,
  type VercelApiRequest,
  type VercelApiResponse,
} from '../../_store';
import type { BoothSession, FrameTheme, SeamStyle } from '../../../src/types/booth';

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
  if (req.method !== 'PATCH') {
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

  const nextSeam =
    typeof body.seamStyle === 'string' && VALID_SEAMS.has(body.seamStyle as SeamStyle)
      ? (body.seamStyle as SeamStyle)
      : undefined;
  const nextTheme =
    typeof body.frameTheme === 'string' && VALID_THEMES.has(body.frameTheme as FrameTheme)
      ? (body.frameTheme as FrameTheme)
      : undefined;
  const nextCaption =
    typeof body.caption === 'string' ? sanitizeText(body.caption, '', 80) : undefined;
  const nextLyric =
    typeof body.songLyric === 'string' ? sanitizeText(body.songLyric, '', 90) : undefined;

  if (useSupabase) {
    try {
      const result = await supabaseUpdateStyle(id, {
        seamStyle: nextSeam,
        frameTheme: nextTheme,
        caption: nextCaption || undefined,
        songLyric: nextLyric || undefined,
      });
      if (result.errorStatus) {
        res.status(result.errorStatus).json({ error: result.errorMessage });
        return;
      }
      res.status(200).json({ booth: result.booth });
      return;
    } catch (err) {
      console.error('Supabase style update error:', err);
      res.status(500).json({ error: 'Không thể cập nhật phong cách khung.' });
      return;
    }
  }

  try {
    const existing = await kvGetBooth(id);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy phòng chụp.' });
      return;
    }

    const updated: BoothSession = {
      ...existing,
      seamStyle: nextSeam ?? existing.seamStyle,
      frameTheme: nextTheme ?? existing.frameTheme,
      caption: nextCaption || existing.caption,
      songLyric: nextLyric || existing.songLyric,
    };

    await kvSaveBooth(updated);
    res.status(200).json({ booth: updated });
  } catch {
    res.status(503).json({ error: 'Không thể cập nhật phong cách khung.' });
  }
}
