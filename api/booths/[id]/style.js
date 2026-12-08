import {
  VALID_SEAMS,
  VALID_THEMES,
  getMissingSupabaseMessage,
  isKvConfigured,
  isSupabaseConfigured,
  kvGetBooth,
  kvSaveBooth,
  mapSupabaseError,
  normalizeRoomCode,
  parseBody,
  sanitizeText,
  supabaseUpdateStyle,
} from '../../_store.js';

export default async function handler(req, res) {
  if (req.method !== 'PATCH') {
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

  const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
  const id = normalizeRoomCode(rawId);
  const body = parseBody(req);

  const nextSeam =
    typeof body.seamStyle === 'string' && VALID_SEAMS.has(body.seamStyle)
      ? body.seamStyle
      : undefined;
  const nextTheme =
    typeof body.frameTheme === 'string' && VALID_THEMES.has(body.frameTheme)
      ? body.frameTheme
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
      res.status(500).json({ error: mapSupabaseError(err) });
      return;
    }
  }

  try {
    const existing = await kvGetBooth(id);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy phòng chụp.' });
      return;
    }

    const updated = {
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
