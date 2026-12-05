import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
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

const ID_REGEX = /^[A-Za-z0-9_-]{6,24}$/;
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DATA_URL_REGEX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE_CHARS = 1_500_000;

const VALID_LAYOUTS = new Set<BoothLayout>(['duo-1', 'duo-2', 'strip-4']);
const VALID_SEAMS = new Set<SeamStyle>(['clean', 'soft-blend', 'torn-paper', 'diagonal']);
const VALID_THEMES = new Set<FrameTheme>(['cream', 'darkroom', 'cherry', 'cobalt', 'checkered']);
const VALID_FILTERS = new Set<FilterPreset>(['noir', 'natural', 'kodak', 'pastel', 'ccd']);

const LAYOUT_COUNTS: Record<BoothLayout, number> = {
  'duo-1': 1,
  'duo-2': 2,
  'strip-4': 4,
};

function generateRoomCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
  }
  return code;
}

function normalizeBoothId(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.length === 6 ? trimmed.toUpperCase() : trimmed;
}

function resolveBoothPath(id: string): string | null {
  const normalized = normalizeBoothId(id);
  if (!ID_REGEX.test(normalized)) {
    return null;
  }
  const resolved = path.resolve(DATA_DIR, `${normalized}.json`);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function readBooth(id: string): BoothSession | null {
  const filePath = resolveBoothPath(id);
  if (!filePath || !fs.existsSync(filePath)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as BoothSession;
  } catch {
    return null;
  }
}

function writeBooth(session: BoothSession): boolean {
  const filePath = resolveBoothPath(session.id);
  if (!filePath) {
    return false;
  }
  const tempPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(session), 'utf8');
  fs.renameSync(tempPath, filePath);
  return true;
}

function sanitizeText(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return fallback;
  }
  return trimmed.slice(0, maxLen);
}

function validatePhotoArray(photos: unknown, expectedCount: number): string[] | null {
  if (!Array.isArray(photos) || photos.length !== expectedCount) {
    return null;
  }
  const validated: string[] = [];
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

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/booths', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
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

    let id = generateRoomCode();
    while (readBooth(id)) {
      id = generateRoomCode();
    }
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
      createdAt: new Date().toISOString(),
      completedAt: null,
    };

    if (!writeBooth(session)) {
      res.status(500).json({ error: 'Không thể lưu phiên chụp ảnh.' });
      return;
    }

    res.status(201).json({ booth: session });
  });

  app.get('/api/booths/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const booth = readBooth(id);
    if (!booth) {
      res.status(404).json({ error: 'Không tìm thấy phòng chụp hoặc link đã hết hạn.' });
      return;
    }
    res.json({ booth });
  });

  app.post('/api/booths/:id/complete', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const existing = readBooth(id);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy phòng chụp.' });
      return;
    }
    if (existing.status === 'completed') {
      res.status(409).json({ error: 'Phòng chụp này đã hoàn thành ghép đôi rồi.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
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

    const friendName = sanitizeText(body.friendName, 'Bạn B', 32);
    const cityB = sanitizeText(body.cityB, 'Sài Gòn', 32);
    const caption =
      typeof body.caption === 'string' && body.caption.trim()
        ? sanitizeText(body.caption, existing.caption, 80)
        : existing.caption;

    const updated: BoothSession = {
      ...existing,
      friendName,
      cityB,
      filterB,
      photosB,
      caption,
      status: 'completed',
      completedAt: new Date().toISOString(),
    };

    if (!writeBooth(updated)) {
      res.status(500).json({ error: 'Không thể hoàn tất ghép ảnh.' });
      return;
    }

    res.json({ booth: updated });
  });

  app.patch('/api/booths/:id/style', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const existing = readBooth(id);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy phòng chụp.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const nextSeam =
      typeof body.seamStyle === 'string' && VALID_SEAMS.has(body.seamStyle as SeamStyle)
        ? (body.seamStyle as SeamStyle)
        : existing.seamStyle;
    const nextTheme =
      typeof body.frameTheme === 'string' && VALID_THEMES.has(body.frameTheme as FrameTheme)
        ? (body.frameTheme as FrameTheme)
        : existing.frameTheme;
    const nextCaption =
      typeof body.caption === 'string'
        ? sanitizeText(body.caption, existing.caption, 80)
        : existing.caption;
    const nextSongLyric =
      typeof body.songLyric === 'string'
        ? sanitizeText(body.songLyric, existing.songLyric, 90)
        : existing.songLyric;

    const updated: BoothSession = {
      ...existing,
      seamStyle: nextSeam,
      frameTheme: nextTheme,
      caption: nextCaption,
      songLyric: nextSongLyric,
    };

    if (!writeBooth(updated)) {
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

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
