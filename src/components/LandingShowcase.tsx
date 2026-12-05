import React, { useState } from 'react';
import { Camera, Search, Star, Trash2 } from 'lucide-react';
import {
  LAYOUT_CONFIG,
  type BoothLayout,
  type FilterPreset,
  type FrameTheme,
  type LocalBoothSummary,
  type SeamStyle,
} from '../types/booth';

interface PresetIdea {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  layout: BoothLayout;
  seamStyle: SeamStyle;
  frameTheme: FrameTheme;
  filter: FilterPreset;
  songLyric: string;
  caption: string;
}

const POSE_IDEAS: PresetIdea[] = [
  {
    id: 'other-half',
    title: 'Other Half Đen Trắng 4 Poses',
    subtitle: '4 Tấm · Đen Trắng B&W · Đường Cắt Chuẩn',
    image: '/src/assets/images/duo_split_peace_1796447721341.jpg',
    layout: 'strip-4',
    seamStyle: 'clean',
    frameTheme: 'cream',
    filter: 'noir',
    songLyric: 'LAST CHRISTMAS / I GAVE U MY / HEART',
    caption: 'other half · 4 poses · 1 song · 2 cities',
  },
  {
    id: 'hearts',
    title: 'Ghép Nửa Trái Tim Phim Ấm',
    subtitle: '1 Tấm · Đường Cắt Chuẩn · Phim Ấm',
    image: '/src/assets/images/duo_split_hearts_1796447722324.jpg',
    layout: 'duo-1',
    seamStyle: 'clean',
    frameTheme: 'cream',
    filter: 'kodak',
    songLyric: 'TWO HALVES / ONE PHOTO / FOREVER',
    caption: 'Mỗi đứa một nửa trái tim qua màn hình',
  },
  {
    id: 'coffee',
    title: 'Cụng Ly Qua Hai Thành Phố',
    subtitle: '2 Tấm · Hòa Trộn Mờ · Đen Studio',
    image: '/src/assets/images/duo_split_coffee_1796447721603.jpg',
    layout: 'duo-2',
    seamStyle: 'soft-blend',
    frameTheme: 'darkroom',
    filter: 'kodak',
    songLyric: 'SAME SKY / DIFFERENT / CITIES',
    caption: 'Cách nhau cả thành phố vẫn cụng ly được',
  },
];

interface LandingShowcaseProps {
  recentBooths: LocalBoothSummary[];
  onStartCustom: (preset?: {
    layout: BoothLayout;
    seamStyle: SeamStyle;
    frameTheme: FrameTheme;
    filter: FilterPreset;
    songLyric: string;
    caption: string;
  }) => void;
  onJoinById: (idOrUrl: string) => void;
  onOpenRecent: (id: string) => void;
  onDeleteRecent: (id: string) => void;
  joinError: string | null;
}

export const LandingShowcase: React.FC<LandingShowcaseProps> = ({
  recentBooths,
  onStartCustom,
  onJoinById,
  onOpenRecent,
  onDeleteRecent,
  joinError,
}) => {
  const [joinInput, setJoinInput] = useState('');

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinInput.trim()) return;
    onJoinById(joinInput.trim());
  };

  return (
    <main>
      {/* VIRAL "OTHER HALF" 3-COLUMN HERO STAGE */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Wing */}
          <div className="lg:col-span-4 flex flex-col items-start">
            <span className="text-xs font-medium text-[#6D6960] mb-2">
              other half
            </span>
            <Star className="w-8 h-8 fill-[#141413] text-[#141413] mb-3" />
            <h1 className="font-poster text-5xl sm:text-6xl font-extrabold uppercase tracking-tight leading-[0.92] text-[#141413]">
              <div>4 POSES</div>
              <div>1 SONG</div>
              <div>2 CITIES</div>
            </h1>
            <p className="text-sm sm:text-base text-[#57534E] leading-relaxed mt-5 max-w-sm">
              Chụp 4 kiểu dáng nửa khung hình bên trái cùng 1 giai điệu, tạo mã phòng và gửi cho bạn thân vào mục Tìm Phòng để chụp tiếp nửa còn lại.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onStartCustom()}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#E11D48] text-white text-sm font-semibold hover:bg-[#BE123C] active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Chụp 4 Poses Ngay</span>
              </button>
            </div>
          </div>

          {/* Center Torn-Paper Mock Strip Preview */}
          <div className="lg:col-span-4 flex justify-center">
            <div
              onClick={() => onStartCustom()}
              className="w-full max-w-[300px] torn-strip-paper cursor-pointer group"
              title="Bấm để mở phòng chụp 4 Poses"
            >
              <div className="torn-edge-top" />
              <div className="px-3 py-2 bg-white space-y-2">
                {[1, 2, 3, 4].map((slot) => (
                  <div
                    key={slot}
                    className="relative w-full aspect-[16/10] bg-[#121211] overflow-hidden"
                  >
                    {slot === 1 ? (
                      <>
                        <img
                          src="/src/assets/images/duo_split_hearts_1796447722324.jpg"
                          alt="Mẫu chụp ghép đôi nửa trái và nửa phải"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover grayscale contrast-125 group-hover:scale-[1.03] transition-transform duration-300"
                        />
                        <div className="absolute inset-y-0 right-0 w-1/2 bg-[#121211]/88 border-l border-white/30 flex flex-col justify-between p-2">
                          <span className="font-mono text-[10px] text-white/80 text-right">
                            1/4
                          </span>
                          <span className="text-[10px] text-white/75 text-center pb-0.5">
                            their half
                          </span>
                        </div>
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <span className="font-poster text-6xl font-extrabold text-white drop-shadow-md">
                            3
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="w-full h-full flex">
                        <div className="w-1/2 h-full bg-[#121211]" />
                        <div className="w-1/2 h-full bg-[#121211] border-l border-white/15 flex items-start justify-end p-1.5">
                          <span className="font-mono text-[10px] text-white/45">
                            {slot}/4
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="torn-edge-bottom" />
            </div>
          </div>

          {/* Right Wing: Song Lyric + 4 Dashes + Join by Code */}
          <div className="lg:col-span-4 flex flex-col items-start lg:items-end lg:text-right">
            <div className="font-poster text-4xl sm:text-5xl font-extrabold uppercase tracking-tight leading-[0.95] text-[#141413]">
              <div>LAST CHRISTMAS</div>
              <div>I GAVE U MY</div>
              <div>HEART</div>
            </div>

            <div className="flex items-center gap-2 mt-4">
              <span className="h-[4px] w-7 rounded-full bg-[#141413]" />
              <span className="h-[4px] w-7 rounded-full bg-[#D6D3CD]" />
              <span className="h-[4px] w-7 rounded-full bg-[#D6D3CD]" />
              <span className="h-[4px] w-7 rounded-full bg-[#D6D3CD]" />
            </div>

            <form
              id="tim-phong"
              onSubmit={handleJoinSubmit}
              className="mt-8 pt-6 border-t border-[#E5E4DF] w-full text-left"
            >
              <label
                htmlFor="join-booth-input"
                className="block text-xs font-semibold uppercase tracking-wide text-[#141413] mb-2"
              >
                Tìm Phòng — Nhập mã phòng của bạn thân
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="join-booth-input"
                    type="text"
                    value={joinInput}
                    onChange={(e) => setJoinInput(e.target.value)}
                    placeholder="Nhập mã phòng (vd: 7K9P2M) hoặc link mời..."
                    className="w-full h-11 min-h-[44px] pl-9 pr-3 rounded-lg border border-[#E5E4DF] bg-white text-sm font-mono text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold hover:bg-[#2A2927] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Tìm Phòng
                </button>
              </div>
              <p className="text-[11px] text-[#57534E] mt-2">
                Dán mã phòng bạn thân vừa gửi để mở ngay dải ảnh bên trái của bạn ấy và chụp nối tiếp nửa bên phải.
              </p>
              {joinError && (
                <p className="text-xs text-[#E11D48] mt-2">{joinError}</p>
              )}
            </form>
          </div>
        </div>
      </section>

      {/* Pose Inspiration Gallery */}
      <section id="y-tuong" className="border-t border-[#E5E4DF] bg-white py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="mb-8">
            <h2 className="font-poster text-3xl font-extrabold uppercase tracking-tight text-[#141413]">
              Gợi ý kiểu chụp ghép đôi
            </h2>
            <p className="text-sm text-[#57534E] mt-1">
              Chọn một phong cách để mở ngay phòng chụp với bộ lọc và hiệu ứng tương ứng.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {POSE_IDEAS.map((idea) => (
              <article
                key={idea.id}
                className="rounded-2xl border border-[#E5E4DF] bg-[#FAF9F6] overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-[#EFECE4] overflow-hidden">
                  <img
                    src={idea.image}
                    alt={idea.title}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300 ${
                      idea.filter === 'noir' ? 'grayscale contrast-115' : ''
                    }`}
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <h3 className="font-poster text-xl font-extrabold uppercase tracking-tight text-[#141413]">
                      {idea.title}
                    </h3>
                    <p className="text-xs text-[#57534E] mt-1">{idea.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onStartCustom({
                        layout: idea.layout,
                        seamStyle: idea.seamStyle,
                        frameTheme: idea.frameTheme,
                        filter: idea.filter,
                        songLyric: idea.songLyric,
                        caption: idea.caption,
                      })
                    }
                    className="w-full min-h-[42px] px-4 py-2 rounded-lg border border-[#141413] text-xs font-semibold text-[#141413] hover:bg-[#141413] hover:text-white transition-colors cursor-pointer"
                  >
                    Thử Kiểu Này
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="cach-choi" className="border-t border-[#E5E4DF] py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="font-poster text-3xl font-extrabold uppercase tracking-tight text-[#141413] mb-8">
            Cách ghép ảnh 2 thành phố
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="pt-4 border-t border-[#141413]">
              <p className="font-mono text-xs text-[#E11D48] font-semibold">01</p>
              <h3 className="font-poster text-xl font-extrabold uppercase text-[#141413] mt-2">
                Chụp 4 poses bên trái
              </h3>
              <p className="text-sm text-[#57534E] mt-2 leading-relaxed">
                Chọn bài hát và bấm Bắt Đầu Chụp 4 Tấm. Camera chạy trực tiếp ngay trong từng ô của dải ảnh với đồng hồ đếm ngược 3 giây.
              </p>
            </div>

            <div className="pt-4 border-t border-[#141413]">
              <p className="font-mono text-xs text-[#E11D48] font-semibold">02</p>
              <h3 className="font-poster text-xl font-extrabold uppercase text-[#141413] mt-2">
                Tạo phòng &amp; gửi mã
              </h3>
              <p className="text-sm text-[#57534E] mt-2 leading-relaxed">
                Bấm Tạo Phòng &amp; Lấy Mã rồi gửi mã đó cho bạn thân. Bạn ấy nhập mã vào mục Tìm Phòng sẽ thấy ngay 4 ảnh của bạn bên trái để chụp nửa bên phải.
              </p>
            </div>

            <div className="pt-4 border-t border-[#141413]">
              <p className="font-mono text-xs text-[#E11D48] font-semibold">03</p>
              <h3 className="font-poster text-xl font-extrabold uppercase text-[#141413] mt-2">
                Xuất poster hoặc story 9:16
              </h3>
              <p className="text-sm text-[#57534E] mt-2 leading-relaxed">
                Tải về ảnh Poster đầy đủ dòng chữ 4 Poses · 1 Song · 2 Cities hoặc dải giấy xé rìa để đăng Instagram, TikTok, Threads.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Local Booths */}
      <section id="phong-cua-toi" className="border-t border-[#E5E4DF] bg-white py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="mb-6">
            <h2 className="font-poster text-3xl font-extrabold uppercase tracking-tight text-[#141413]">
              Phòng chụp đã lưu
            </h2>
            <p className="text-sm text-[#57534E] mt-1">
              Mở lại mã phòng hoặc tải lại dải ảnh ghép đôi của bạn.
            </p>
          </div>

          {recentBooths.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D6D3CD] bg-[#FAF9F6] p-8 text-center">
              <p className="text-sm text-[#57534E]">
                Chưa có phòng nào được lưu trên trình duyệt này.
              </p>
              <button
                type="button"
                onClick={() => onStartCustom()}
                className="mt-4 min-h-[42px] px-5 py-2 rounded-lg bg-[#141413] text-white text-xs font-semibold hover:bg-[#2A2927] transition-colors cursor-pointer"
              >
                Chụp Dải 4 Poses Đầu Tiên
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {recentBooths.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#E5E4DF] bg-[#FAF9F6] p-4 flex items-center gap-4"
                >
                  <div className="w-16 h-20 rounded-lg border border-[#E5E4DF] bg-white flex flex-col items-center justify-center shrink-0">
                    <span className="text-[10px] uppercase tracking-wider text-[#6D6960]">Mã</span>
                    <span className="font-mono text-xs font-bold text-[#141413] tracking-wider">
                      {item.id}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-poster text-base font-extrabold uppercase text-[#141413] truncate">
                      {item.creatorName} × {item.friendName || '...'}
                    </p>
                    <p className="text-xs text-[#57534E] mt-0.5 truncate">
                      {item.cityA}{item.cityB ? ` · ${item.cityB}` : ''} ·{' '}
                      {LAYOUT_CONFIG[item.layout]?.shortLabel || '4 Tấm'} ·{' '}
                      {item.status === 'completed' ? 'Đã ghép xong' : 'Đang chờ bạn'}
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenRecent(item.id)}
                        className="min-h-[34px] px-3 py-1 rounded-md bg-[#141413] text-white text-xs font-semibold hover:bg-[#2A2927] cursor-pointer"
                      >
                        Mở Phòng
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRecent(item.id)}
                        aria-label={`Xóa phòng ${item.id}`}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md border border-[#E5E4DF] bg-white text-[#57534E] hover:text-[#E11D48] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
};
