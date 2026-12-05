import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  Link2,
  RefreshCw,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import { LAYOUT_CONFIG, type BoothSession } from '../types/booth';
import { downloadFilteredSinglePhoto } from '../utils/photoDownload';
import { DuoPreviewCard } from './DuoPreviewCard';

interface WaitingRoomProps {
  booth: BoothSession;
  roomCode: string;
  shareUrl: string;
  onRefresh: () => Promise<void>;
  onTestFriendSide: () => void;
  onDeleteRoom: () => Promise<void>;
  onCreateNew: () => void;
}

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

export const WaitingRoom: React.FC<WaitingRoomProps> = ({
  booth,
  roomCode,
  shareUrl,
  onRefresh,
  onTestFriendSide,
  onDeleteRoom,
  onCreateNew,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [checking, setChecking] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const expiryText = formatExpiry(booth.expiresAt);

  const lyricLines = booth.songLyric
    .split(/\n|\//)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  useEffect(() => {
    const id = window.setInterval(() => {
      onRefresh().catch(() => {});
    }, 3500);
    return () => window.clearInterval(id);
  }, [onRefresh]);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const input = document.createElement('input');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
  };

  const handleCopyCode = async () => {
    await copyText(roomCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2200);
  };

  const handleShareLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${booth.creatorName} mời bạn chụp ghép đôi trên Góc Đôi`,
          text: `Mình vừa chụp xong nửa bên trái rồi! Nhập mã phòng ${roomCode} hoặc mở link để chụp tiếp nửa bên phải với mình nhé:`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    await copyText(shareUrl);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleManualCheck = async () => {
    setChecking(true);
    try {
      await onRefresh();
    } finally {
      setChecking(false);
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
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
            <span>
              Mã phòng:{' '}
              <strong className="font-mono text-[#141413]">{roomCode}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>{LAYOUT_CONFIG[booth.layout].label}</span>
            <span aria-hidden="true">·</span>
            <span>{booth.cityA} × đang chờ bạn thân</span>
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
            Đã lưu ảnh — gửi mã phòng cho bạn thân
          </h1>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="min-h-[40px] px-4 py-2 rounded-lg border border-[#E5E4DF] bg-white text-sm font-medium text-[#141413] hover:bg-[#F3F1EC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Tạo Phòng Khác
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 flex flex-col items-center gap-4">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 w-full">
            <div className="hidden sm:flex flex-col items-start shrink-0">
              <span className="text-[11px] font-medium text-[#6D6960] mb-1.5">
                other half
              </span>
              <Star className="w-6 h-6 fill-[#141413] text-[#141413] mb-2" />
              <div className="font-poster text-3xl font-extrabold uppercase tracking-tight leading-[0.95] text-[#141413]">
                <div>{booth.photosA.length} POSES</div>
                <div>1 SONG</div>
                <div>2 CITIES</div>
              </div>
              <div className="mt-4 font-poster text-xl font-bold uppercase text-[#57534E] leading-tight">
                {lyricLines.map((l, i) => (
                  <div key={i}>{l}</div>
                ))}
              </div>
            </div>

            <DuoPreviewCard
              layout={booth.layout}
              seamStyle={booth.seamStyle}
              frameTheme={booth.frameTheme}
              filterA={booth.filterA}
              creatorName={booth.creatorName}
              cityA={booth.cityA}
              caption={booth.caption}
              photosA={booth.photosA}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {booth.photosA.map((src, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  downloadFilteredSinglePhoto(
                    src,
                    booth.filterA,
                    `goc-doi-${roomCode}-anh-${idx + 1}.png`
                  )
                }
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E4DF] bg-white text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Lưu Ảnh {idx + 1}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E5E4DF] p-5 sm:p-6 space-y-6">
          <div>
            <h2 className="font-poster text-2xl font-extrabold uppercase tracking-tight text-[#141413]">
              Mã phòng riêng tư (6 ký tự)
            </h2>
            <p className="text-sm text-[#57534E] mt-1 leading-relaxed">
              Chỉ người có mã phòng này mới xem được ảnh của bạn. Gửi mã cho bạn thân để bạn ấy nhập vào mục{' '}
              <strong className="text-[#141413]">Tìm Phòng</strong> hoặc bấm vào link mời để chụp tiếp nửa bên phải.
            </p>

            <div className="mt-4 p-4 rounded-xl border border-[#E5E4DF] bg-[#FAF9F6] flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-center sm:text-left">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6D6960]">
                  Room Code
                </span>
                <span
                  data-testid="room-code-display"
                  className="block font-mono text-3xl sm:text-4xl font-extrabold tracking-[0.2em] text-[#141413] mt-1 select-all"
                >
                  {roomCode}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141413] text-white text-sm font-semibold hover:bg-[#2A2927] transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedCode ? 'Đã Copy Code' : 'Copy Code'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareLink}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#E11D48] text-white text-sm font-semibold hover:bg-[#BE123C] transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedLink ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                  <span>{copiedLink ? 'Đã Chép Link' : 'Share Link'}</span>
                </button>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-xs text-[#57534E]">
              <Link2 className="w-3.5 h-3.5 shrink-0 text-[#78716C]" />
              <span className="font-mono truncate flex-1 select-all">{shareUrl}</span>
            </div>
          </div>

          <div className="pt-5 border-t border-[#E5E4DF] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#57534E]">
                Trang tự động cập nhật ngay khi bạn thân chụp xong nửa phải.
              </span>
              <button
                type="button"
                onClick={handleManualCheck}
                disabled={checking}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-xs font-semibold text-[#141413] hover:bg-[#F1EFE9] transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                <span>Kiểm Tra Trạng Thái</span>
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-[#E5E4DF] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onTestFriendSide}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-[#141413] text-xs font-semibold text-[#141413] hover:bg-[#141413] hover:text-white transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Tự Chụp Tiếp Nửa Phải Để Thử</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] text-xs font-semibold text-[#9F1239] hover:bg-[#FFE4E6] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa Phòng &amp; Ảnh</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#E11D48] text-white text-xs font-semibold hover:bg-[#BE123C] disabled:opacity-50 cursor-pointer"
                >
                  {deleting ? 'Đang xóa...' : 'Xác Nhận Xóa'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E5E4DF] bg-white text-xs font-medium text-[#57534E] cursor-pointer"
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
