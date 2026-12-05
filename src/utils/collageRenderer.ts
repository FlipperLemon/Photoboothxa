import {
  FILTER_CONFIG,
  THEME_CONFIG,
  type BoothSession,
  type FilterPreset,
  type FrameTheme,
  type SeamStyle,
} from '../types/booth';

export type ExportAspect = 'viral-poster' | 'original' | 'instagram-4-5' | 'story-9-16';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  filterCss: string
) {
  ctx.save();
  ctx.filter = filterCss === 'none' ? 'none' : filterCss;

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const targetRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > targetRatio) {
    sw = img.naturalHeight * targetRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / targetRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();
}

function drawTornEdgeMask(
  ctx: CanvasRenderingContext2D,
  xCenter: number,
  yStart: number,
  height: number,
  seed: number
) {
  const steps = 42;
  const stepH = height / steps;
  ctx.beginPath();
  ctx.moveTo(xCenter + 800, yStart);
  ctx.lineTo(xCenter + 800, yStart + height);

  for (let i = steps; i >= 0; i--) {
    const y = yStart + i * stepH;
    const jitter =
      Math.sin(i * 1.9 + seed * 3.1) * 9 +
      Math.cos(i * 4.3 + seed) * 5;
    ctx.lineTo(xCenter + jitter, y);
  }
  ctx.closePath();
}

function drawSeamDivider(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seamStyle: SeamStyle,
  theme: FrameTheme,
  seed: number
) {
  const themeColors = THEME_CONFIG[theme];
  const centerX = x + w / 2;

  if (seamStyle === 'clean') {
    ctx.save();
    ctx.fillStyle = themeColors.bg;
    ctx.fillRect(centerX - 1.5, y, 3, h);
    ctx.restore();
    return;
  }

  if (seamStyle === 'soft-blend') {
    ctx.save();
    const grad = ctx.createLinearGradient(centerX - 24, y, centerX + 24, y);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.2)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(centerX - 24, y, 48, h);
    ctx.restore();
    return;
  }

  if (seamStyle === 'torn-paper') {
    ctx.save();
    const steps = 42;
    const stepH = h / steps;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const py = y + i * stepH;
      const jitter =
        Math.sin(i * 1.9 + seed * 3.1) * 9 +
        Math.cos(i * 4.3 + seed) * 5;
      if (i === 0) ctx.moveTo(centerX + jitter, py);
      else ctx.lineTo(centerX + jitter, py);
    }
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (seamStyle === 'diagonal') {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(centerX + 40, y);
    ctx.lineTo(centerX - 40, y + h);
    ctx.lineWidth = 4;
    ctx.strokeStyle = themeColors.bg;
    ctx.stroke();
    ctx.restore();
  }
}

function drawCheckeredPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
) {
  const size = 24;
  ctx.save();
  ctx.fillStyle = '#FAF9F6';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#E6E2D8';
  for (let row = 0; row * size < h; row++) {
    for (let col = 0; col * size < w; col++) {
      if ((row + col) % 2 === 0) {
        ctx.fillRect(col * size, row * size, size, size);
      }
    }
  }
  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number,
  fillStyle: string
) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.lineTo(cx, cy - outerRadius);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function buildTornStripClip(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
) {
  const toothCount = 34;
  const stepX = w / toothCount;
  ctx.beginPath();
  ctx.moveTo(0, 10);
  for (let i = 1; i <= toothCount; i++) {
    const x = i * stepX;
    const y = i % 2 === 1 ? 2 : 9;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h - 10);
  for (let i = toothCount - 1; i >= 0; i--) {
    const x = i * stepX;
    const y = i % 2 === 1 ? h - 2 : h - 9;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
}

async function renderStripCanvas(
  booth: BoothSession,
  seamStyle: SeamStyle,
  theme: FrameTheme,
  caption: string
): Promise<HTMLCanvasElement> {
  const themeColors = THEME_CONFIG[theme];
  const count = booth.photosA.length;
  const frameWidth = count === 4 ? 700 : count === 2 ? 780 : 880;
  const padX = 28;
  const padTop = 34;
  const padBottom = 104;
  const slotGap = 16;

  const innerW = frameWidth - padX * 2;
  const slotH = Math.round(innerW * 0.62);
  const frameHeight = padTop + count * slotH + (count - 1) * slotGap + padBottom;

  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = frameWidth;
  frameCanvas.height = frameHeight;
  const ctx = frameCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.save();
  buildTornStripClip(ctx, frameWidth, frameHeight);
  ctx.clip();

  if (theme === 'checkered') {
    drawCheckeredPattern(ctx, frameWidth, frameHeight);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(
      padX - 10,
      padTop - 10,
      innerW + 20,
      count * slotH + (count - 1) * slotGap + padBottom - 16
    );
  } else {
    ctx.fillStyle = themeColors.bg;
    ctx.fillRect(0, 0, frameWidth, frameHeight);
  }

  const imgsA = await Promise.all(booth.photosA.map((src) => loadImage(src)));
  const imgsB = booth.photosB
    ? await Promise.all(booth.photosB.map((src) => loadImage(src)))
    : [];

  const filterACss = FILTER_CONFIG[booth.filterA]?.cssFilter ?? 'none';
  const filterBCss =
    FILTER_CONFIG[(booth.filterB ?? booth.filterA) as FilterPreset]?.cssFilter ?? 'none';

  for (let i = 0; i < count; i++) {
    const sy = padTop + i * (slotH + slotGap);
    const sx = padX;
    const halfW = innerW / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, innerW, slotH);
    ctx.clip();

    if (seamStyle === 'diagonal') {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + halfW + 40, sy);
      ctx.lineTo(sx + halfW - 40, sy + slotH);
      ctx.lineTo(sx, sy + slotH);
      ctx.closePath();
      ctx.clip();
      drawCoverImage(ctx, imgsA[i], sx, sy, halfW + 40, slotH, filterACss);
      ctx.restore();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, sy, halfW + (seamStyle === 'soft-blend' ? 22 : 0), slotH);
      ctx.clip();
      drawCoverImage(
        ctx,
        imgsA[i],
        sx,
        sy,
        halfW + (seamStyle === 'soft-blend' ? 22 : 0),
        slotH,
        filterACss
      );
      ctx.restore();
    }

    if (imgsB[i]) {
      if (seamStyle === 'diagonal') {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(sx + halfW + 40, sy);
        ctx.lineTo(sx + innerW, sy);
        ctx.lineTo(sx + innerW, sy + slotH);
        ctx.lineTo(sx + halfW - 40, sy + slotH);
        ctx.closePath();
        ctx.clip();
        drawCoverImage(ctx, imgsB[i], sx + halfW - 40, sy, halfW + 40, slotH, filterBCss);
        ctx.restore();
      } else if (seamStyle === 'torn-paper') {
        ctx.save();
        drawTornEdgeMask(ctx, sx + halfW, sy, slotH, i + 1);
        ctx.clip();
        drawCoverImage(ctx, imgsB[i], sx + halfW - 18, sy, halfW + 18, slotH, filterBCss);
        ctx.restore();
      } else if (seamStyle === 'soft-blend') {
        const rightCanvas = document.createElement('canvas');
        rightCanvas.width = Math.ceil(halfW + 44);
        rightCanvas.height = slotH;
        const rCtx = rightCanvas.getContext('2d');
        if (rCtx) {
          drawCoverImage(rCtx, imgsB[i], 0, 0, rightCanvas.width, slotH, filterBCss);
          rCtx.globalCompositeOperation = 'destination-in';
          const alphaGrad = rCtx.createLinearGradient(0, 0, 44, 0);
          alphaGrad.addColorStop(0, 'rgba(0,0,0,0)');
          alphaGrad.addColorStop(1, 'rgba(0,0,0,1)');
          rCtx.fillStyle = alphaGrad;
          rCtx.fillRect(0, 0, 44, slotH);
          rCtx.fillStyle = 'rgba(0,0,0,1)';
          rCtx.fillRect(44, 0, rightCanvas.width - 44, slotH);
          ctx.drawImage(rightCanvas, sx + halfW - 22, sy);
        }
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx + halfW, sy, halfW, slotH);
        ctx.clip();
        drawCoverImage(ctx, imgsB[i], sx + halfW, sy, halfW, slotH, filterBCss);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#121211';
      ctx.fillRect(sx + halfW, sy, halfW, slotH);
    }

    drawSeamDivider(ctx, sx, sy, innerW, slotH, seamStyle, theme, i + 1);
    ctx.restore();
  }

  // Strip footer metadata
  const footerY = frameHeight - padBottom + 36;
  const textColor = theme === 'checkered' ? '#141413' : themeColors.text;
  const subColor = theme === 'checkered' ? '#57534E' : themeColors.subtext;

  ctx.fillStyle = textColor;
  ctx.font = '800 28px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  const pairLabel = `${booth.creatorName.toUpperCase()} × ${(booth.friendName || '...').toUpperCase()}`;
  ctx.fillText(pairLabel, padX, footerY);

  ctx.fillStyle = subColor;
  ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(caption, padX, footerY + 26);

  const cityStamp = `${booth.cityA}${booth.cityB ? ' · ' + booth.cityB : ''}`;
  ctx.textAlign = 'right';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText(cityStamp, frameWidth - padX, footerY + 26);

  ctx.restore();
  return frameCanvas;
}

export async function renderBoothCanvas(
  booth: BoothSession,
  options?: {
    aspect?: ExportAspect;
    seamOverride?: SeamStyle;
    themeOverride?: FrameTheme;
    captionOverride?: string;
    songLyricOverride?: string;
  }
): Promise<HTMLCanvasElement> {
  const aspect = options?.aspect ?? 'viral-poster';
  const seamStyle = options?.seamOverride ?? booth.seamStyle;
  const theme = options?.themeOverride ?? booth.frameTheme;
  const caption = options?.captionOverride ?? booth.caption;
  const songLyric = options?.songLyricOverride ?? booth.songLyric;

  const stripCanvas = await renderStripCanvas(booth, seamStyle, theme, caption);

  if (aspect === 'original') {
    return stripCanvas;
  }

  if (aspect === 'viral-poster') {
    const outW = 1440;
    const outH = 1800;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return stripCanvas;

    ctx.fillStyle = '#F4F3EF';
    ctx.fillRect(0, 0, outW, outH);

    // Center photostrip
    const maxStripH = outH - 180;
    const scale = Math.min(540 / stripCanvas.width, maxStripH / stripCanvas.height);
    const drawW = stripCanvas.width * scale;
    const drawH = stripCanvas.height * scale;
    const drawX = (outW - drawW) / 2;
    const drawY = (outH - drawH) / 2;

    ctx.save();
    ctx.shadowColor = 'rgba(20, 20, 19, 0.16)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 14;
    ctx.drawImage(stripCanvas, drawX, drawY, drawW, drawH);
    ctx.restore();

    // Left Wing Editorial Typography ("other half ★ 4 POSES 1 SONG 2 CITIES")
    const leftX = 96;
    const wingY = outH / 2 - 120;
    ctx.fillStyle = '#6D6960';
    ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('other half', leftX, wingY);

    drawStar(ctx, leftX + 26, wingY + 54, 5, 26, 11, '#141413');

    const count = booth.photosA.length;
    ctx.fillStyle = '#141413';
    ctx.font = '800 58px "Barlow Condensed", sans-serif';
    ctx.fillText(`${count} POSES`, leftX, wingY + 138);
    ctx.fillText('1 SONG', leftX, wingY + 194);
    ctx.fillText('2 CITIES', leftX, wingY + 250);

    ctx.fillStyle = '#57534E';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText(
      `${booth.cityA.toUpperCase()} × ${(booth.cityB || '...').toUpperCase()}`,
      leftX,
      wingY + 296
    );

    // Right Wing Song Lyric & 4 dashes
    const rightX = outW - 96;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#141413';
    ctx.font = '800 46px "Barlow Condensed", sans-serif';

    const lyricParts = songLyric
      .split(/\n|\//)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 3);
    lyricParts.forEach((line, idx) => {
      ctx.fillText(line, rightX, wingY + 90 + idx * 48);
    });

    // 4 progress dashes
    const dashW = 36;
    const dashGap = 10;
    const dashY = wingY + 90 + Math.max(lyricParts.length, 1) * 48 + 18;
    for (let i = 0; i < count; i++) {
      const dx = rightX - (count - i) * dashW - (count - 1 - i) * dashGap;
      ctx.fillStyle = '#141413';
      ctx.fillRect(dx, dashY, dashW, 5);
    }

    return outCanvas;
  }

  // Social framing wrapper (Instagram 4:5 or Story 9:16)
  const targetW = 1080;
  const targetH = aspect === 'instagram-4-5' ? 1350 : 1920;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) return stripCanvas;

  oCtx.fillStyle = theme === 'darkroom' ? '#0B0B0A' : '#F4F3EF';
  oCtx.fillRect(0, 0, targetW, targetH);

  const margin = aspect === 'instagram-4-5' ? 88 : 104;
  const availW = targetW - margin * 2;
  const availH = targetH - margin * 2 - 90;
  const scale = Math.min(availW / stripCanvas.width, availH / stripCanvas.height);

  const drawW = stripCanvas.width * scale;
  const drawH = stripCanvas.height * scale;
  const drawX = (targetW - drawW) / 2;
  const drawY = (targetH - drawH) / 2 - 20;

  oCtx.save();
  oCtx.shadowColor = 'rgba(0,0,0,0.18)';
  oCtx.shadowBlur = 38;
  oCtx.shadowOffsetY = 16;
  oCtx.drawImage(stripCanvas, drawX, drawY, drawW, drawH);
  oCtx.restore();

  // Subtle footer tag for Story/IG
  oCtx.fillStyle = theme === 'darkroom' ? '#A19F98' : '#57534E';
  oCtx.font = '700 26px "Barlow Condensed", sans-serif';
  oCtx.textAlign = 'center';
  oCtx.fillText(
    `OTHER HALF ★ ${booth.photosA.length} POSES · 1 SONG · ${booth.cityA.toUpperCase()} × ${(booth.cityB || '...').toUpperCase()}`,
    targetW / 2,
    targetH - 48
  );

  return outCanvas;
}

export async function exportBoothBlob(
  booth: BoothSession,
  options?: {
    aspect?: ExportAspect;
    seamOverride?: SeamStyle;
    themeOverride?: FrameTheme;
    captionOverride?: string;
    songLyricOverride?: string;
  }
): Promise<Blob> {
  const canvas = await renderBoothCanvas(booth, options);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Không thể xuất ảnh PNG'));
        else resolve(blob);
      },
      'image/png',
      0.95
    );
  });
}
