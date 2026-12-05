import type { BoothSession } from '../types/booth';

interface CompactBoothPayload {
  v: 1;
  id: string;
  l: BoothSession['layout'];
  s: BoothSession['seamStyle'];
  t: BoothSession['frameTheme'];
  fa: BoothSession['filterA'];
  fb: BoothSession['filterB'];
  cn: string;
  fn: string | null;
  ca: string;
  cb: string | null;
  sl: string;
  si: string;
  cp: string;
  pa: string[];
  pb: string[] | null;
  st: BoothSession['status'];
  cr: string;
  co: string | null;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function downscalePhotoForUrl(dataUrl: string, count: number): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const targetW = count === 1 ? 320 : count === 2 ? 230 : 180;
      const targetH = Math.round(targetW * 1.25);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const webp = canvas.toDataURL('image/webp', 0.48);
      if (webp.startsWith('data:image/webp')) {
        resolve(webp);
      } else {
        resolve(canvas.toDataURL('image/jpeg', 0.48));
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function compressText(text: string): Promise<string> {
  const rawBytes = new TextEncoder().encode(text);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate');
      const readPromise = new Response(cs.readable).arrayBuffer();
      const writer = cs.writable.getWriter();
      await writer.write(rawBytes);
      await writer.close();
      const compressedBuffer = await readPromise;
      return 'z.' + bytesToBase64Url(new Uint8Array(compressedBuffer));
    } catch {
      // Fallback to raw base64url
    }
  }
  return 'r.' + bytesToBase64Url(rawBytes);
}

async function decompressText(token: string): Promise<string> {
  if (token.startsWith('z.') && typeof DecompressionStream !== 'undefined') {
    const bytes = base64UrlToBytes(token.slice(2));
    const ds = new DecompressionStream('deflate');
    const readPromise = new Response(ds.readable).text();
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(bytes));
    await writer.close();
    return await readPromise;
  }
  if (token.startsWith('r.')) {
    const bytes = base64UrlToBytes(token.slice(2));
    return new TextDecoder().decode(bytes);
  }
  const bytes = base64UrlToBytes(token);
  return new TextDecoder().decode(bytes);
}

export async function packBoothToToken(booth: BoothSession): Promise<string> {
  const count = booth.photosA.length;
  const compactA = await Promise.all(
    booth.photosA.map((src) => downscalePhotoForUrl(src, count))
  );
  const compactB = booth.photosB
    ? await Promise.all(booth.photosB.map((src) => downscalePhotoForUrl(src, count)))
    : null;

  const payload: CompactBoothPayload = {
    v: 1,
    id: booth.id,
    l: booth.layout,
    s: booth.seamStyle,
    t: booth.frameTheme,
    fa: booth.filterA,
    fb: booth.filterB,
    cn: booth.creatorName,
    fn: booth.friendName,
    ca: booth.cityA,
    cb: booth.cityB,
    sl: booth.songLyric,
    si: booth.songId,
    cp: booth.caption,
    pa: compactA,
    pb: compactB,
    st: booth.status,
    cr: booth.createdAt,
    co: booth.completedAt,
  };

  return compressText(JSON.stringify(payload));
}

export async function unpackBoothFromToken(token: string): Promise<BoothSession | null> {
  try {
    const json = await decompressText(token.trim());
    const p = JSON.parse(json) as CompactBoothPayload;
    if (!p || p.v !== 1 || !Array.isArray(p.pa) || p.pa.length === 0) {
      return null;
    }
    return {
      id: p.id,
      layout: p.l,
      seamStyle: p.s,
      frameTheme: p.t,
      filterA: p.fa,
      filterB: p.fb,
      creatorName: p.cn,
      friendName: p.fn,
      cityA: p.ca,
      cityB: p.cb,
      songLyric: p.sl,
      songId: p.si,
      caption: p.cp,
      photosA: p.pa,
      photosB: p.pb,
      status: p.st,
      createdAt: p.cr,
      completedAt: p.co,
    };
  } catch {
    return null;
  }
}

export function generateLocalBoothId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export async function packBoothToRoomCode(booth: BoothSession): Promise<string> {
  const token = await packBoothToToken(booth);
  return `GD-${token}`;
}

export async function unpackBoothFromRoomCode(code: string): Promise<BoothSession | null> {
  const trimmed = code.trim();
  const token = trimmed.startsWith('GD-') ? trimmed.slice(3) : trimmed;
  return unpackBoothFromToken(token);
}
