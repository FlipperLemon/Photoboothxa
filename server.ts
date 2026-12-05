import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import {
  ID_REGEX,
  LAYOUT_COUNTS,
  VALID_FILTERS,
  VALID_LAYOUTS,
  VALID_SEAMS,
  VALID_THEMES,
  generateRoomCode,
  getRoomTtlMs,
  isSupabaseConfigured,
  normalizeRoomCode,
  sanitizeText,
  supabaseCompleteBooth,
  supabaseCreateBooth,
  supabaseDeleteBooth,
  supabaseGetBooth,
  supabaseUpdateStyle,
  validatePhotoArray,
} from './api/_store.ts';
import type {
  BoothLayout,
  BoothSession,
  FilterPreset,
  FrameTheme,
  SeamStyle,
} from './src/types/booth.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data', 'booths');
fs.mkdirSync(DATA_DIR, { recursive: true });

function resolveBoothPath(id: string): string | null {
  const normalized = normalizeRoomCode(id);
  if (!ID_REGEX.test(normalized)) {
    return null;
  }
  const resolved = path.resolve(DATA_DIR, `${normalized}.json`);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function readLocalBooth(id: string): { booth: BoothSession | null; expired: boolean } {
  const filePath = resolveBoothPath(id);
  if (!filePath || !fs.existsSync(filePath)) {
    return { booth: null, expired: false };
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as BoothSession;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
      fs.unlinkSync(filePath);
      return { booth: null, expired: true };
    }
    return { booth: { ...parsed, storageMode: 'local' }, expired: false };
  } catch {
    return { booth: null, expired: false };
  }
}

function writeLocalBooth(session: BoothSession): boolean {
  const filePath = resolveBoothPath(session.id);
  if (!filePath) {
    return false;
  }
  const tempPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(session), 'utf8');
  fs.renameSync(tempPath, filePath);
  return true;
}

function deleteLocalBooth(id: string): boolean {
  const filePath = resolveBoothPath(id);
  if (!filePath || !fs.existsSync(filePath)) {
    return false;
  }
  fs.unlinkSync(filePath);
  return true;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, mode: isSupabaseConfigured() ? 'supabase' : 'local' });
  });

  app.post('/api/booths', async (req: Request, res: Response) => {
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

    if (isSupabaseConfigured()) {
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
        res.status(500).json({ error: 'Không thể lưu phòng lên Supabase.' });
        return;
      }
    }

    let id = generateRoomCode();
    while (readLocalBooth(id).booth) {
      id = generateRoomCode();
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
      storageMode: 'local',
    };

    if (!writeLocalBooth(session)) {
      res.status(500).json({ error: 'Không thể lưu phiên chụp ảnh.' });
      return;
    }

    res.status(201).json({ booth: session });
  });

  app.get('/api/booths/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (isSupabaseConfigured()) {
      try {
        const { booth, expired } = await supabaseGetBooth(id);
        if (expired) {
          res.status(410).json({ error: 'Phòng chụp này đã hết hạn lưu trữ và đã được xóa.' });
          return;
        }
        if (!booth) {
          res.status(404).json({ error: 'Không tìm thấy phòng chụp hoặc mã phòng không đúng.' });
          return;
        }
        res.json({ booth });
        return;
      } catch (err) {
        console.error('Supabase get booth error:', err);
        res.status(500).json({ error: 'Không thể tải dữ liệu phòng từ Supabase.' });
        return;
      }
    }

    const { booth, expired } = readLocalBooth(id);
    if (expired) {
      res.status(410).json({ error: 'Phòng chụp này đã hết hạn lưu trữ và đã được xóa.' });
      return;
    }
    if (!booth) {
      res.status(404).json({ error: 'Không tìm thấy phòng chụp hoặc mã phòng không đúng.' });
      return;
    }
    res.json({ booth });
  });

  app.delete('/api/booths/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (isSupabaseConfigured()) {
      try {
        const deleted = await supabaseDeleteBooth(id);
        if (!deleted) {
          res.status(404).json({ error: 'Không tìm thấy phòng để xóa.' });
          return;
        }
        res.json({ deleted: true });
        return;
      } catch (err) {
        console.error('Supabase delete booth error:', err);
        res.status(500).json({ error: 'Không thể xóa ảnh và phòng chụp.' });
        return;
      }
    }

    const deleted = deleteLocalBooth(id);
    if (!deleted) {
      res.status(404).json({ error: 'Không tìm thấy phòng để xóa.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/booths/:id/complete', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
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

    if (isSupabaseConfigured()) {
      if (!Array.isArray(body.photosB)) {
        res.status(400).json({ error: 'Thiếu dữ liệu ảnh nửa bên phải.' });
        return;
      }
      const photosB = validatePhotoArray(body.photosB, body.photosB.length);
      if (!photosB) {
        res.status(400).json({ error: 'Định dạng ảnh không hợp lệ.' });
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
        res.json({ booth: result.booth });
        return;
      } catch (err) {
        console.error('Supabase complete booth error:', err);
        res.status(500).json({ error: 'Không thể hoàn tất ghép ảnh.' });
        return;
      }
    }

    const { booth: existing, expired } = readLocalBooth(id);
    if (expired) {
      res.status(410).json({ error: 'Phòng chụp này đã hết hạn lưu trữ.' });
      return;
    }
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

    if (!writeLocalBooth(updated)) {
      res.status(500).json({ error: 'Không thể hoàn tất ghép ảnh.' });
      return;
    }

    res.json({ booth: updated });
  });

  app.patch('/api/booths/:id/style', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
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
    const nextSongLyric =
      typeof body.songLyric === 'string' ? sanitizeText(body.songLyric, '', 90) : undefined;

    if (isSupabaseConfigured()) {
      try {
        const result = await supabaseUpdateStyle(id, {
          seamStyle: nextSeam,
          frameTheme: nextTheme,
          caption: nextCaption || undefined,
          songLyric: nextLyricOrUndefined(nextSongLyric),
        });
        if (result.errorStatus) {
          res.status(result.errorStatus).json({ error: result.errorMessage });
          return;
        }
        res.json({ booth: result.booth });
        return;
      } catch (err) {
        console.error('Supabase style update error:', err);
        res.status(500).json({ error: 'Không thể cập nhật phong cách khung.' });
        return;
      }
    }

    const { booth: existing, expired } = readLocalBooth(id);
    if (expired) {
      res.status(410).json({ error: 'Phòng chụp này đã hết hạn lưu trữ.' });
      return;
    }
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy phòng chụp.' });
      return;
    }

    const updated: BoothSession = {
      ...existing,
      seamStyle: nextSeam ?? existing.seamStyle,
      frameTheme: nextTheme ?? existing.frameTheme,
      caption: nextCaption || existing.caption,
      songLyric: nextSongLyric || existing.songLyric,
    };

    if (!writeLocalBooth(updated)) {
      res.status(500).json({ error: 'Không thể cập nhật phong cách khung.' });
      return;
    }

    res.json({ booth: updated });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Goc Doi photobooth server running on http://0.0.0.0:${PORT}`);
  });
}

function nextLyricOrUndefined(val: string | undefined): string | undefined {
  return val && val.trim() ? val : undefined;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
