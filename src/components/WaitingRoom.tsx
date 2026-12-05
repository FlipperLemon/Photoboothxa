import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Share2,
  Star,
} from 'lucide-react';
import { LAYOUT_CONFIG, type BoothSession } from '../types/booth';
import { downloadFilteredSinglePhoto } from '../utils/photoDownload';
import { DuoPreviewCard } from './DuoPreviewCard';

interface WaitingRoomProps {
  booth: BoothSession;
  inviteUrl: string;
  isServerless: boolean;
  onRefresh: () => Promise<void>;
  onTestFriendSide: () => void;
  onCreateNew: () => void;
}

export const WaitingRoom: React.FC<WaitingRoomProps> = ({
  booth,
  inviteUrl,
  isServerless,
  onRefresh,
  onTestFriendSide,
  onCreateNew,
}) => {
  const [copied, setCopied] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [checking, setChecking] = useState(false);

  const canRenderQr = !isServerless && inviteUrl.length <= 2000;

  const lyricLines = booth.songLyric
    .split(/\n|\//)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  useEffect(() => {
    if (!canRenderQr) {
      setQrUrl('');
      return;
    }
    QRCode.toDataURL(inviteUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#141413',
        light: '#FAF9F6',
      },
    })
      .then((url) => setQrUrl(url))
      .catch(() => setQrUrl(''));
  }, [canRenderQr, inviteUrl]);

  useEffect(() => {
    if (isServerless) return;
    const id = window.setInterval(() => {
      onRefresh().catch(() => {});
    }, 3500);
    return () => window.clearInterval(id);
  }, [isServerless, onRefresh]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = inviteUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${booth.creatorName} mời bạn chụp ghép đôi trên Góc Đôi`,
          text: 'Mình vừa chụp xong nửa bên trái rồi, vào chụp tiếp nửa bên phải với mình nhé!',
          url: inviteUrl,
        });
      } catch {
        // Cancelled
      }
    } else {
      await handleCopy();
    }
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
            <span>Mã phòng: <strong className="font-mono text-[#141413]">{booth.id}</strong></span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{LAYOUT_CONFIG[booth.layout].label}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{booth.cityA} × đang chờ bạn thân</span>
          </div>
          <h1 className="font-poster text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-[#141413] mt-1">
            Đã xong nửa trái — gửi link cho bạn thân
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
              <span className="text-[11px] font-medium text-[#6D6960] mb-1.5">other half</span>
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
              Link mời chụp nửa còn lại
            </h2>
            <p className="text-sm text-[#57534E] mt-1">
              Khi bạn thân mở link này, cả {booth.photosA.length} khung ảnh của bạn sẽ nằm sẵn bên trái để bạn ấy căn dáng chụp nối tiếp bên phải.
            </p>

            <div className="mt-3 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={inviteUrl}
                aria-label="Link mời ghép đôi"
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="w-full sm:flex-1 h-11 min-h-[44px] px-3.5 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] font-mono text-xs text-[#141413] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#141413] text-white text-sm font-semibold hover:bg-[#2A2927] transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Đã Sao Chép' : 'Sao Chép Link'}</span>
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-[#E5E4DF] flex flex-col sm:flex-row items-center gap-5">
            {canRenderQr && qrUrl && (
              <div className="p-2.5 rounded-xl border border-[#E5E4DF] bg-[#FAF9F6] shrink-0">
                <img
                  src={qrUrl}
                  alt="Mã QR mời bạn chụp ghép đôi"
                  className="w-32 h-32 block"
                />
              </div>
            )}

            <div className="space-y-3 flex-1 w-full">
              <div>
                <h3 className="text-sm font-semibold text-[#141413]">
                  {canRenderQr ? 'Quét mã QR hoặc gửi link' : 'Gửi link trực tiếp cho bạn thân'}
                </h3>
                <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                  {canRenderQr
                    ? 'Gửi qua Messenger, Zalo hoặc Instagram. Trang này tự cập nhật ngay khi bạn ấy hoàn thành nửa phải.'
                    : 'Ảnh bạn vừa chụp đã được đóng gói sẵn trong link này để chạy mượt trên Vercel mà không cần server. Mở link này sẽ thấy ảnh của bạn nằm bên trái sẵn sàng cho bạn thân chụp tiếp.'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#E11D48] text-white text-xs font-semibold hover:bg-[#BE123C] transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Gửi Link Ngay</span>
                </button>

                <a
                  href={inviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-4 py-2 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-xs font-semibold text-[#141413] hover:bg-[#F1EFE9] transition-colors flex items-center gap-2"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Mở Thử Link Mới</span>
                </a>

                {!isServerless && (
                  <button
                    type="button"
                    onClick={handleManualCheck}
                    disabled={checking}
                    className="min-h-[40px] px-4 py-2 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-xs font-semibold text-[#141413] hover:bg-[#F1EFE9] transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                    <span>Kiểm Tra Trạng Thái</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-[#E5E4DF] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#57534E]">
              Muốn tự chụp tiếp nửa bên phải ngay trên máy này?
            </span>

            <button
              type="button"
              onClick={onTestFriendSide}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-[#141413] text-xs font-semibold text-[#141413] hover:bg-[#141413] hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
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
