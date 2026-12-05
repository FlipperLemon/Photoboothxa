import React, { useEffect, useState } from 'react';
import { Check, Clock, Copy, Download, Plus, Share2, Trash2 } from 'lucide-react';
import {
  LAYOUT_CONFIG,
  SEAM_CONFIG,
  THEME_CONFIG,
  type BoothSession,
  type FrameTheme,
  type SeamStyle,
} from '../types/booth';
import {
  exportBoothBlob,
  renderBoothCanvas,
  type ExportAspect,
} from '../utils/collageRenderer';

interface CompletedStudioProps {
  booth: BoothSession;
  roomCode: string;
  shareUrl: string;
  onUpdateStyle: (patch: {
    seamStyle: SeamStyle;
    frameTheme: FrameTheme;
    caption: string;
    songLyric: string;
  }) => Promise<void>;
  onDeleteRoom: () => Promise<void>;
  onCreateNew: () => void;
}

const ASPECT_OPTIONS: { id: ExportAspect; label: string; ratioHint: string }[] = [
  { id: 'viral-poster', label: 'Poster 4:5', ratioHint: 'Other Half Trend' },
  { id: 'original', label: 'Dải Ảnh Gốc', ratioHint: 'Torn Photostrip' },
  { id: 'instagram-4-5', label: 'Instagram 4:5', ratioHint: 'Khung Dải + Viền' },
  { id: 'story-9-16', label: 'Story 9:16', ratioHint: 'TikTok / IG Story' },
];

function formatExpiry(expiresAt?: string): string | null {
  if (!expiresAt) return null;
  const target = new Date(expiresAt).getTime();
  if (Number.isNaN(target)) return null;
  const diffMs = Math.max(0, target - Date.now());
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  if (days >= 1) return `Tự xóa sau ${days} ngày ${hours} giờ`;
  if (hours >= 1) return `Tự xóa sau ${hours} giờ`;
  return 'Sắp hết hạn lưu trữ';
}

export const CompletedStudio: React.FC<CompletedStudioProps> = ({
  booth,
  roomCode,
  shareUrl,
  onUpdateStyle,
  onDeleteRoom,
  onCreateNew,
}) => {
  const [seamStyle, setSeamStyle] = useState<SeamStyle>(booth.seamStyle);
  const [frameTheme, setFrameTheme] = useState<FrameTheme>(booth.frameTheme);
  const [caption, setCaption] = useState(booth.caption);
  const [songLyric, setSongLyric] = useState(booth.songLyric);
  const [exportAspect, setExportAspect] = useState<ExportAspect>('viral-poster');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [savingStyle, setSavingStyle] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const expiryText = formatExpiry(booth.expiresAt);

  useEffect(() => {
    setSeamStyle(booth.seamStyle);
    setFrameTheme(booth.frameTheme);
    setCaption(booth.caption);
    setSongLyric(booth.songLyric);
  }, [booth.id, booth.seamStyle, booth.frameTheme, booth.caption, booth.songLyric]);

  useEffect(() => {
    let cancelled = false;
    setRendering(true);
    renderBoothCanvas(booth, {
      aspect: exportAspect,
      seamOverride: seamStyle,
      themeOverride: frameTheme,
      captionOverride: caption,
      songLyricOverride: songLyric,
    })
      .then((canvas) => {
        if (!cancelled) {
          setPreviewUrl(canvas.toDataURL('image/png', 0.92));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [booth, exportAspect, seamStyle, frameTheme, caption, songLyric]);

  const handleSaveStyle = async (
    nextSeam: SeamStyle,
    nextTheme: FrameTheme,
    nextCaption: string,
    nextLyric: string
  ) => {
    setSavingStyle(true);
    try {
      await onUpdateStyle({
        seamStyle: nextSeam,
        frameTheme: nextTheme,
        caption: nextCaption,
        songLyric: nextLyric,
      });
    } finally {
      setSavingStyle(false);
    }
  };

  const handleDownload = async () => {
    try {
      const blob = await exportBoothBlob(booth, {
        aspect: exportAspect,
        seamOverride: seamStyle,
        themeOverride: frameTheme,
        captionOverride: caption,
        songLyricOverride: songLyric,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `goc-doi-${roomCode}-${exportAspect}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Ignore
    }
  };

  const handleShareLinkOrImage = async () => {
    try {
      const blob = await exportBoothBlob(booth, {
        aspect: exportAspect,
        seamOverride: seamStyle,
        themeOverride: frameTheme,
        captionOverride: caption,
        songLyricOverride: songLyric,
      });
      const file = new File([blob], `goc-doi-${roomCode}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${booth.creatorName} × ${booth.friendName || 'Bạn thân'} — Góc Đôi`,
          text: `${caption}\nMã phòng: ${roomCode}`,
        });
        return;
      }
      if (navigator.share) {
        await navigator.share({
          title: `${booth.creatorName} × ${booth.friendName || 'Bạn thân'} — Góc Đôi`,
          text: `${caption}\nMã phòng: ${roomCode}`,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Fallback to copying link
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteRoom();
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
            <span>
              Mã phòng: <strong className="font-mono text-[#141413]">{roomCode}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {booth.creatorName} × {booth.friendName || 'Bạn thân'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {booth.cityA} × {booth.cityB || '...'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{LAYOUT_CONFIG[booth.layout].label}</span>
            {expiryText && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {expiryText}
                </span>
              </>
            )}
          </div>
          <h1 className="font-poster text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-[#141413] mt-1">
            Thành phẩm ghép đôi đã hoàn tất
          </h1>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="min-h-[40px] px-4 py-2 rounded-lg border border-[#E5E4DF] bg-white text-sm font-medium text-[#141413] hover:bg-[#F3F1EC] transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Chụp Bộ Mới</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-[#ECEAE4] rounded-2xl border border-[#E5E4DF] p-5 sm:p-8 flex items-center justify-center min-h-[440px]">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`Ảnh ghép đôi ${booth.creatorName} và ${booth.friendName}`}
              referrerPolicy="no-referrer"
              className={`max-h-[680px] w-auto rounded-lg shadow-lg transition-opacity duration-150 ${
                rendering ? 'opacity-70' : 'opacity-100'
              }`}
            />
          ) : (
            <div className="text-sm text-[#57534E]">Đang ghép ảnh độ phân giải cao...</div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E5E4DF] p-6 space-y-5">
          <div>
            <p className="text-xs font-semibold text-[#141413] mb-2">
              Định dạng xuất ảnh
            </p>
            <div className="grid grid-cols-2 gap-2">
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setExportAspect(opt.id)}
                  className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    exportAspect === opt.id
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-[#FAF9F6] text-[#141413] border-[#E5E4DF] hover:bg-[#F1EFE9]'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      exportAspect === opt.id ? 'text-stone-300' : 'text-[#57534E]'
                    }`}
                  >
                    {opt.ratioHint}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#141413] mb-2">
              Hiệu ứng đường ghép giữa hai nửa
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(SEAM_CONFIG) as SeamStyle[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSeamStyle(key);
                    handleSaveStyle(key, frameTheme, caption, songLyric);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                    seamStyle === key
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-[#FAF9F6] text-[#141413] border-[#E5E4DF] hover:bg-[#F1EFE9]'
                  }`}
                >
                  {SEAM_CONFIG[key].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#141413] mb-2">
              Màu giấy khung ảnh
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(THEME_CONFIG) as FrameTheme[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setFrameTheme(key);
                    handleSaveStyle(seamStyle, key, caption, songLyric);
                  }}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    frameTheme === key
                      ? 'border-[#141413] bg-[#FAF9F6] ring-1 ring-[#141413]'
                      : 'border-[#E5E4DF] bg-white hover:bg-[#FAF9F6]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm border border-black/15 shrink-0"
                    style={{ backgroundColor: THEME_CONFIG[key].swatch }}
                  />
                  <span>{THEME_CONFIG[key].label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="final-lyric-input"
                className="block text-xs font-semibold text-[#141413] mb-1"
              >
                Lời bài hát trên poster (dùng / để xuống dòng)
              </label>
              <input
                id="final-lyric-input"
                type="text"
                maxLength={90}
                value={songLyric}
                onChange={(e) => setSongLyric(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-xs font-medium text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div>
              <label
                htmlFor="final-caption-input"
                className="block text-xs font-semibold text-[#141413] mb-1"
              >
                Chú thích dưới dải ảnh
              </label>
              <div className="flex gap-2">
                <input
                  id="final-caption-input"
                  type="text"
                  maxLength={80}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="flex-1 h-10 px-3 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                />
                <button
                  type="button"
                  disabled={savingStyle}
                  onClick={() => handleSaveStyle(seamStyle, frameTheme, caption, songLyric)}
                  className="min-h-[40px] px-3.5 rounded-lg border border-[#E5E4DF] bg-white text-xs font-semibold text-[#141413] hover:bg-[#FAF9F6] cursor-pointer"
                >
                  {savingStyle ? 'Lưu...' : 'Lưu Chữ'}
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={handleDownload}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#E11D48] text-white text-sm font-semibold hover:bg-[#BE123C] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Tải Ảnh PNG Độ Nét Cao</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleShareLinkOrImage}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141413] text-white text-xs font-semibold hover:bg-[#2A2927] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                <span>{copiedLink ? 'Đã Chép Link' : 'Share Link'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyCode}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E5E4DF] bg-white text-[#141413] text-xs font-semibold hover:bg-[#FAF9F6] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedCode ? 'Đã Copy Code' : `Copy Code (${roomCode})`}</span>
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E4DF] flex items-center justify-between gap-3">
            <span className="text-[11px] text-[#57534E]">
              Muốn xóa vĩnh viễn ảnh của phòng này khỏi lưu trữ?
            </span>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] text-xs font-semibold text-[#9F1239] hover:bg-[#FFE4E6] transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa Ảnh</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#E11D48] text-white text-xs font-semibold hover:bg-[#BE123C] disabled:opacity-50 cursor-pointer"
                >
                  {deleting ? 'Đang xóa...' : 'Xác Nhận'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[#E5E4DF] bg-white text-xs text-[#57534E] cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
