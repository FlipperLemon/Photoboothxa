import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  RefreshCw,
  Share2,
  Star,
} from 'lucide-react';
import { LAYOUT_CONFIG, type BoothSession } from '../types/booth';
import { downloadFilteredSinglePhoto } from '../utils/photoDownload';
import { DuoPreviewCard } from './DuoPreviewCard';

interface WaitingRoomProps {
  booth: BoothSession;
  roomCode: string;
  isServerless: boolean;
  onRefresh: () => Promise<void>;
  onTestFriendSide: () => void;
  onCreateNew: () => void;
}

export const WaitingRoom: React.FC<WaitingRoomProps> = ({
  booth,
  roomCode,
  isServerless,
  onRefresh,
  onTestFriendSide,
  onCreateNew,
}) => {
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);

  const isShortCode = !isServerless && roomCode.length <= 12;

  const lyricLines = booth.songLyric
    .split(/\n|\//)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  useEffect(() => {
    if (isServerless) return;
    const id = window.setInterval(() => {
      onRefresh().catch(() => {});
    }, 3500);
    return () => window.clearInterval(id);
  }, [isServerless, onRefresh]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const input = document.createElement('input');
      input.value = roomCode;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Mã phòng Góc Đôi của ${booth.creatorName}`,
          text: `Mình vừa chụp xong nửa bên trái trên Góc Đôi rồi! Vào mục Tìm Phòng và nhập mã phòng này để chụp nối tiếp nửa bên phải với mình nhé:\n\n${roomCode}`,
        });
        return;
      } catch {
        // Cancelled or unsupported
      }
    }
    await handleCopy();
  };

  const handleManualCheck = async () => {
    if (isServerless) return;
    setChecking(true);
    try {
      await onRefresh();
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <div className="text-xs text-[#57534E]">
            <span>
              Mã phòng:{' '}
              <strong className="font-mono text-[#141413]">{booth.id}</strong>
            </span>
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            <span>{LAYOUT_CONFIG[booth.layout].label}</span>
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            <span>{booth.cityA} × đang chờ bạn thân</span>
          </div>
          <h1 className="font-poster text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-[#141413] mt-1">
            Đã tạo phòng — gửi mã phòng cho bạn thân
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
                    `goc-doi-${booth.id}-anh-${idx + 1}.png`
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
              Mã phòng để bạn thân tìm phòng
            </h2>
            <p className="text-sm text-[#57534E] mt-1 leading-relaxed">
              Sao chép mã phòng bên dưới gửi qua Messenger hoặc Zalo cho bạn thân. Khi bạn ấy vào mục{' '}
              <strong className="text-[#141413]">Tìm Phòng</strong> trên trang chủ và dán mã này vào, cả{' '}
              {booth.photosA.length} ảnh bạn vừa chụp sẽ hiện ra sẵn bên trái để bạn ấy chụp tiếp nửa bên phải.
            </p>

            {isShortCode ? (
              <div className="mt-4 p-4 rounded-xl border border-[#E5E4DF] bg-[#FAF9F6] flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-center sm:text-left">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6D6960]">
                    Mã Phòng (6 Ký Tự)
                  </span>
                  <span
                    data-testid="room-code-display"
                    className="block font-mono text-3xl sm:text-4xl font-extrabold tracking-[0.2em] text-[#141413] mt-1 select-all"
                  >
                    {roomCode}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141413] text-white text-sm font-semibold hover:bg-[#2A2927] transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Đã Sao Chép Mã' : 'Sao Chép Mã Phòng'}</span>
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={roomCode}
                    aria-label="Mã phòng ghép đôi"
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="w-full sm:flex-1 h-11 min-h-[44px] px-3.5 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] font-mono text-xs text-[#141413] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="min-h-[44px] px-5 py-2 rounded-lg bg-[#141413] text-white text-sm font-semibold hover:bg-[#2A2927] transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? 'Đã Sao Chép Mã' : 'Sao Chép Mã Phòng'}</span>
                  </button>
                </div>
                <p className="text-xs text-[#57534E]">
                  Mã phòng đã đóng gói sẵn {booth.photosA.length} ảnh của bạn để gửi qua tin nhắn và tìm lại chính xác trên mọi thiết bị mà không cần tạo link.
                </p>
              </div>
            )}
          </div>

          <div className="pt-5 border-t border-[#E5E4DF] space-y-3">
            <h3 className="text-sm font-semibold text-[#141413]">
              Hướng dẫn nhanh cho bạn thân
            </h3>
            <ol className="text-xs text-[#57534E] space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>Bấm <strong className="text-[#141413]">Sao Chép Mã Phòng</strong> và gửi mã cho bạn thân.</li>
              <li>Bạn thân mở trang web này, dán mã vào ô <strong className="text-[#141413]">Tìm Phòng</strong>.</li>
              <li>Phòng của bạn mở ra ngay với ảnh bạn ở nửa trái để bạn ấy chụp nửa bên phải.</li>
            </ol>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={handleNativeShare}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#E11D48] text-white text-xs font-semibold hover:bg-[#BE123C] transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Gửi Mã Cho Bạn Thân</span>
              </button>

              {!isServerless && (
                <button
                  type="button"
                  onClick={handleManualCheck}
                  disabled={checking}
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-xs font-semibold text-[#141413] hover:bg-[#F1EFE9] transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                  <span>Kiểm Tra Bạn Đã Chụp Chưa</span>
                </button>
              )}
            </div>
          </div>

          <div className="pt-5 border-t border-[#E5E4DF] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#57534E]">
              Muốn tự chụp tiếp nửa bên phải ngay trên máy này?
            </span>

            <button
              type="button"
              onClick={onTestFriendSide}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-[#141413] text-xs font-semibold text-[#141413] hover:bg-[#141413] hover:text-white transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Tự Chụp Tiếp Nửa Phải Để Thử</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
