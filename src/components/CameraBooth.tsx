import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Play,
  RefreshCw,
  RotateCcw,
  Star,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FILTER_CONFIG,
  LAYOUT_CONFIG,
  SEAM_CONFIG,
  SONG_PRESETS,
  THEME_CONFIG,
  type BoothLayout,
  type FilterPreset,
  type FrameTheme,
  type SeamStyle,
} from '../types/booth';
import { downloadFilteredSinglePhoto } from '../utils/photoDownload';

interface CameraBoothProps {
  mode: 'creator' | 'friend';
  layout: BoothLayout;
  seamStyle: SeamStyle;
  frameTheme: FrameTheme;
  initialFilter: FilterPreset;
  initialName: string;
  initialCity: string;
  initialSongId: string;
  initialSongLyric: string;
  initialCaption: string;
  partnerName?: string;
  partnerCity?: string;
  partnerPhotos?: string[];
  partnerFilter?: FilterPreset;
  onChangeLayout?: (layout: BoothLayout) => void;
  onChangeSeam: (seam: SeamStyle) => void;
  onChangeTheme: (theme: FrameTheme) => void;
  onSubmit: (payload: {
    name: string;
    city: string;
    songId: string;
    songLyric: string;
    caption: string;
    filter: FilterPreset;
    photos: string[];
    layout: BoothLayout;
    seamStyle: SeamStyle;
    frameTheme: FrameTheme;
  }) => Promise<void>;
  onCancel?: () => void;
  submitting: boolean;
  errorMessage: string | null;
}

function playShutterClick() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.075);
  } catch {
    // Ignore audio errors
  }
}

function resizeUploadedFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const targetW = 640;
        const targetH = 800;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas error'));
          return;
        }
        const srcRatio = img.naturalWidth / img.naturalHeight;
        const dstRatio = targetW / targetH;
        let sx = 0;
        let sy = 0;
        let sw = img.naturalWidth;
        let sh = img.naturalHeight;
        if (srcRatio > dstRatio) {
          sw = img.naturalHeight * dstRatio;
          sx = (img.naturalWidth - sw) / 2;
        } else {
          sh = img.naturalWidth / dstRatio;
          sy = (img.naturalHeight - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = () => reject(new Error('Không đọc được ảnh'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Lỗi đọc file'));
    reader.readAsDataURL(file);
  });
}

export const CameraBooth: React.FC<CameraBoothProps> = ({
  mode,
  layout,
  seamStyle,
  frameTheme,
  initialFilter,
  initialName,
  initialCity,
  initialSongId,
  initialSongLyric,
  initialCaption,
  partnerName,
  partnerCity,
  partnerPhotos = [],
  partnerFilter = 'noir',
  onChangeLayout,
  onChangeSeam,
  onChangeTheme,
  onSubmit,
  onCancel,
  submitting,
  errorMessage,
}) => {
  const totalShots = LAYOUT_CONFIG[layout].count;
  const [name, setName] = useState(initialName);
  const [city, setCity] = useState(initialCity);
  const [songId, setSongId] = useState(initialSongId);
  const [songLyric, setSongLyric] = useState(initialSongLyric);
  const [caption, setCaption] = useState(initialCaption);
  const [filter, setFilter] = useState<FilterPreset>(initialFilter);

  const [shots, setShots] = useState<(string | null)[]>(() =>
    Array.from({ length: totalShots }, () => null)
  );
  const [activeSlot, setActiveSlot] = useState(0);
  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const [isAutoSequence, setIsAutoSequence] = useState(false);
  const [mirrored, setMirrored] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [ghostGuide, setGhostGuide] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [flashSlot, setFlashSlot] = useState<number | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoAbortRef = useRef(false);
  const musicIntervalRef = useRef<number | null>(null);

  // Sync slots length when layout changes
  useEffect(() => {
    setShots((prev) =>
      Array.from({ length: totalShots }, (_, idx) => prev[idx] ?? null)
    );
    setActiveSlot((prev) => Math.min(prev, totalShots - 1));
  }, [totalShots]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Trình duyệt chưa hỗ trợ camera trực tiếp. Bạn vẫn có thể tải ảnh từ thiết bị.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraReady(true);
    } catch {
      setCameraError(
        'Chưa mở được camera. Hãy cấp quyền camera rồi bấm Thử Lại, hoặc chọn Tải Ảnh từ thiết bị.'
      );
    }
  }, [facingMode, stopCamera]);

  // Attach stream whenever activeSlot switches so the <video> inside the new strip cell plays seamlessly
  useEffect(() => {
    if (videoRef.current && streamRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  });

  useEffect(() => {
    startCamera();
    return () => {
      autoAbortRef.current = true;
      if (musicIntervalRef.current) window.clearInterval(musicIntervalRef.current);
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  const stopMusicLoop = useCallback(() => {
    if (musicIntervalRef.current) {
      window.clearInterval(musicIntervalRef.current);
      musicIntervalRef.current = null;
    }
  }, []);

  const startMusicLoop = useCallback(() => {
    stopMusicLoop();
    if (!soundOn) return;
    const preset = SONG_PRESETS.find((s) => s.id === songId) ?? SONG_PRESETS[0];
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      let step = 0;
      const intervalMs = Math.round((60 / preset.bpm) * 1000 * 0.75);

      const playNote = () => {
        if (!soundOn) return;
        const freq = preset.notes[step % preset.notes.length];
        step += 1;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.36);
      };

      playNote();
      musicIntervalRef.current = window.setInterval(playNote, intervalMs);
    } catch {
      // Ignore audio errors
    }
  }, [songId, soundOn, stopMusicLoop]);

  const captureSlotFrame = useCallback(
    (slotIndex: number): string | null => {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) return null;

      const targetW = 640;
      const targetH = 800;
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const srcRatio = vw / vh;
      const dstRatio = targetW / targetH;

      let sx = 0;
      let sy = 0;
      let sw = vw;
      let sh = vh;
      if (srcRatio > dstRatio) {
        sw = vh * dstRatio;
        sx = (vw - sw) / 2;
      } else {
        sh = vw / dstRatio;
        sy = (vh - sh) / 2;
      }

      ctx.save();
      if (mirrored) {
        ctx.translate(targetW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);
      ctx.restore();

      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      if (soundOn) playShutterClick();
      setFlashSlot(slotIndex);
      window.setTimeout(() => setFlashSlot(null), 180);

      setShots((prev) => {
        const next = [...prev];
        next[slotIndex] = dataUrl;
        return next;
      });
      return dataUrl;
    },
    [mirrored, soundOn]
  );

  const runCountdownForSlot = (slotIndex: number, seconds = 3): Promise<boolean> => {
    return new Promise((resolve) => {
      setActiveSlot(slotIndex);
      setCountdownLeft(seconds);
      let rem = seconds;
      const id = window.setInterval(() => {
        if (autoAbortRef.current) {
          window.clearInterval(id);
          setCountdownLeft(null);
          resolve(false);
          return;
        }
        rem -= 1;
        if (rem <= 0) {
          window.clearInterval(id);
          setCountdownLeft(null);
          captureSlotFrame(slotIndex);
          resolve(true);
        } else {
          setCountdownLeft(rem);
        }
      }, 1000);
    });
  };

  const handleStartAutoSequence = async () => {
    if (!cameraReady || isAutoSequence || countdownLeft !== null) return;
    autoAbortRef.current = false;
    setIsAutoSequence(true);
    startMusicLoop();

    // Capture all empty slots in order, or if all full, retake from 0
    const hasEmpty = shots.some((s) => s === null);
    const indices = hasEmpty
      ? shots.map((s, idx) => (s === null ? idx : -1)).filter((i) => i !== -1)
      : Array.from({ length: totalShots }, (_, idx) => idx);

    if (!hasEmpty) {
      setShots(Array.from({ length: totalShots }, () => null));
    }

    for (let i = 0; i < indices.length; i++) {
      if (autoAbortRef.current) break;
      const slotIdx = indices[i];
      const ok = await runCountdownForSlot(slotIdx, 3);
      if (!ok) break;
      if (i < indices.length - 1) {
        await new Promise((r) => window.setTimeout(r, 700));
      }
    }

    stopMusicLoop();
    setIsAutoSequence(false);
  };

  const handleSingleCountdown = async () => {
    if (!cameraReady || isAutoSequence || countdownLeft !== null) return;
    autoAbortRef.current = false;
    await runCountdownForSlot(activeSlot, 3);
    // Advance to next empty slot automatically
    setShots((current) => {
      const nextEmpty = current.findIndex((s, i) => s === null && i !== activeSlot);
      if (nextEmpty !== -1) setActiveSlot(nextEmpty);
      return current;
    });
  };

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const uploaded: string[] = [];
      for (let i = 0; i < Math.min(files.length, totalShots); i++) {
        uploaded.push(await resizeUploadedFile(files[i]));
      }
      setShots((prev) => {
        const next = [...prev];
        if (uploaded.length === 1) {
          next[activeSlot] = uploaded[0];
          const nextEmpty = next.findIndex((item) => item === null);
          if (nextEmpty !== -1) setActiveSlot(nextEmpty);
        } else {
          uploaded.forEach((img, idx) => {
            if (idx < totalShots) next[idx] = img;
          });
        }
        return next;
      });
    } catch {
      setCameraError('Không thể xử lý ảnh vừa tải lên. Vui lòng thử JPG hoặc PNG.');
    } finally {
      e.target.value = '';
    }
  };

  const completedCount = shots.filter(Boolean).length;
  const allCaptured = completedCount === totalShots;
  const activeFilterCss = FILTER_CONFIG[filter].cssFilter;
  const partnerFilterCss = FILTER_CONFIG[partnerFilter]?.cssFilter ?? 'none';
  const themeColors = THEME_CONFIG[frameTheme];
  const lyricLines = songLyric
    .split(/\n|\//)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3);

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allCaptured || submitting) return;
    await onSubmit({
      name: name.trim() || (mode === 'creator' ? 'Bạn A' : 'Bạn B'),
      city: city.trim() || (mode === 'creator' ? 'Hà Nội' : 'Sài Gòn'),
      songId,
      songLyric: songLyric.trim() || 'LAST CHRISTMAS / I GAVE U MY HEART',
      caption: caption.trim() || 'other half · 4 poses · 1 song · 2 cities',
      filter,
      photos: shots as string[],
      layout,
      seamStyle,
      frameTheme,
    });
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-12">
      {/* Minimal Top Bar inside Studio */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="text-xs text-[#57534E]">
          <span>
            {mode === 'creator'
              ? 'Nửa Trái · Bạn Khởi Tạo'
              : `Nửa Phải · Ghép Cùng ${partnerName || 'Bạn Thân'}`}
          </span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {completedCount}/{totalShots} POSES
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E4DF] bg-white text-xs font-medium text-[#141413] hover:bg-[#F1EFE9] flex items-center gap-1.5 cursor-pointer"
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{soundOn ? 'Âm Thanh Bật' : 'Tắt Tiếng'}</span>
          </button>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[#E5E4DF] bg-white text-xs font-medium text-[#141413] hover:bg-[#F1EFE9] cursor-pointer"
            >
              Trang Chủ
            </button>
          )}
        </div>
      </div>

      {/* VIRAL 3-COLUMN CENTERPIECE STAGE (Matching Screenshot) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center py-2">
        {/* LEFT WING: "other half ★ 4 POSES 1 SONG 2 CITIES" */}
        <div className="lg:col-span-4 flex flex-col items-start lg:pl-6 order-2 lg:order-1">
          <span className="text-[11px] font-medium text-[#6D6960] mb-2">
            other half
          </span>
          <Star className="w-7 h-7 fill-[#141413] text-[#141413] mb-3" />
          <div className="font-poster text-4xl sm:text-5xl font-extrabold uppercase tracking-tight leading-[0.94] text-[#141413]">
            <div>{totalShots} POSES</div>
            <div>1 SONG</div>
            <div>2 CITIES</div>
          </div>
          <p className="font-mono text-xs text-[#57534E] mt-4">
            {mode === 'creator'
              ? `${city || 'Hà Nội'} × ...`
              : `${partnerCity || 'Hà Nội'} × ${city || 'Sài Gòn'}`}
          </p>
        </div>

        {/* CENTER: TORN-PAPER VERTICAL SPLIT PHOTOSTRIP WITH LIVE IN-FRAME CAMERA */}
        <div className="lg:col-span-4 flex flex-col items-center order-1 lg:order-2">
          <div className="w-full max-w-[330px] torn-strip-paper">
            <div
              className="torn-edge-top"
              style={{ backgroundColor: frameTheme === 'checkered' ? '#FAF9F6' : themeColors.bg }}
            />
            <div
              className="px-3.5 py-2 transition-colors duration-200"
              style={{
                backgroundColor: themeColors.bg,
                color: themeColors.text,
              }}
            >
              <div className="space-y-2">
                {Array.from({ length: totalShots }).map((_, index) => {
                  const capturedShot = shots[index];
                  const isActive = activeSlot === index;
                  const partnerPhoto = partnerPhotos[index] ?? partnerPhotos[0];

                  return (
                    <div
                      key={index}
                      onClick={() => {
                        if (!isAutoSequence && countdownLeft === null) {
                          setActiveSlot(index);
                        }
                      }}
                      className={`relative w-full aspect-[16/10] overflow-hidden bg-[#121211] cursor-pointer transition-all ${
                        isActive ? 'ring-2 ring-[#E11D48] ring-offset-1' : ''
                      }`}
                    >
                      {/* LEFT HALF OF FRAME */}
                      <div className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">
                        {mode === 'creator' ? (
                          capturedShot ? (
                            <img
                              src={capturedShot}
                              alt={`Khung ${index + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                              style={{ filter: activeFilterCss }}
                            />
                          ) : isActive ? (
                            cameraReady ? (
                              <video
                                ref={videoRef}
                                playsInline
                                muted
                                autoPlay
                                className="w-full h-full object-cover"
                                style={{
                                  transform: mirrored ? 'scaleX(-1)' : undefined,
                                  filter: activeFilterCss,
                                }}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-[#181817] text-[10px] text-stone-400 px-2 text-center">
                                {cameraError ? 'Chưa có cam' : 'Đang mở cam...'}
                              </div>
                            )
                          ) : (
                            <div className="w-full h-full bg-[#121211]" />
                          )
                        ) : partnerPhoto ? (
                          <img
                            src={partnerPhoto}
                            alt={`Nửa của ${partnerName || 'bạn thân'} khung ${index + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                            style={{ filter: partnerFilterCss }}
                          />
                        ) : (
                          <div className="w-full h-full bg-[#121211]" />
                        )}
                      </div>

                      {/* RIGHT HALF OF FRAME */}
                      <div className="absolute inset-y-0 right-0 w-1/2 overflow-hidden border-l border-white/20">
                        {mode === 'friend' ? (
                          capturedShot ? (
                            <img
                              src={capturedShot}
                              alt={`Nửa phải khung ${index + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                              style={{ filter: activeFilterCss }}
                            />
                          ) : isActive ? (
                            <>
                              {cameraReady ? (
                                <video
                                  ref={videoRef}
                                  playsInline
                                  muted
                                  autoPlay
                                  className="w-full h-full object-cover"
                                  style={{
                                    transform: mirrored ? 'scaleX(-1)' : undefined,
                                    filter: activeFilterCss,
                                  }}
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center bg-[#181817] text-[10px] text-stone-400 px-2 text-center">
                                  {cameraError ? 'Chưa có cam' : 'Đang mở cam...'}
                                </div>
                              )}
                              {ghostGuide && partnerPhoto && (
                                <img
                                  src={partnerPhoto}
                                  alt=""
                                  aria-hidden="true"
                                  referrerPolicy="no-referrer"
                                  className="absolute inset-0 w-full h-full object-cover pointer-events-none opacity-20"
                                  style={{ transform: 'scaleX(-1)' }}
                                />
                              )}
                            </>
                          ) : (
                            <div className="w-full h-full bg-[#121211] flex items-end justify-center pb-2">
                              <span className="text-[10px] text-white/55">your turn</span>
                            </div>
                          )
                        ) : (
                          <div className="w-full h-full bg-[#121211] flex flex-col justify-between p-1.5">
                            <span className="font-mono text-[10px] text-white/80 text-right tabular-nums">
                              {index + 1}/{totalShots}
                            </span>
                            <span className="text-[10px] text-white/65 text-center pb-1">
                              their half
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Pose Index for Friend Mode */}
                      {mode === 'friend' && (
                        <span className="absolute top-1.5 right-1.5 font-mono text-[10px] text-white/85 bg-black/45 px-1.5 py-0.5 rounded tabular-nums pointer-events-none">
                          {index + 1}/{totalShots}
                        </span>
                      )}

                      {/* Giant Center Countdown Number (Matching Screenshot's "3") */}
                      {isActive && countdownLeft !== null && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-black/25">
                          <span className="font-poster text-7xl font-extrabold text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)] tabular-nums">
                            {countdownLeft}
                          </span>
                        </div>
                      )}

                      {/* Retake & Save hover badges if already snapped */}
                      {capturedShot && isActive && countdownLeft === null && (
                        <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShots((prev) => {
                                const next = [...prev];
                                next[index] = null;
                                return next;
                              });
                            }}
                            className="px-2 py-1 rounded bg-black/75 text-white text-[10px] font-medium flex items-center gap-1 hover:bg-black cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Chụp lại</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadFilteredSinglePhoto(
                                capturedShot,
                                filter,
                                `goc-doi-anh-${index + 1}.png`
                              );
                            }}
                            title={`Lưu ảnh khung ${index + 1}`}
                            className="px-2 py-1 rounded bg-black/75 text-white text-[10px] font-medium flex items-center gap-1 hover:bg-black cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>Lưu</span>
                          </button>
                        </div>
                      )}

                      {/* Shutter Flash */}
                      {flashSlot === index && (
                        <div className="absolute inset-0 bg-white pointer-events-none" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div
              className="torn-edge-bottom"
              style={{ backgroundColor: frameTheme === 'checkered' ? '#FAF9F6' : themeColors.bg }}
            />
          </div>

          {/* Individual Photo Save Bar */}
          {completedCount > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
              {shots.map((shot, idx) =>
                shot ? (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      downloadFilteredSinglePhoto(
                        shot,
                        filter,
                        `goc-doi-anh-${idx + 1}.png`
                      )
                    }
                    className="min-h-[34px] px-3 py-1 rounded-lg border border-[#E5E4DF] bg-white text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Lưu Ảnh {idx + 1}</span>
                  </button>
                ) : null
              )}
            </div>
          )}
        </div>

        {/* RIGHT WING: SONG LYRICS + 4 PROGRESS DASHES */}
        <div className="lg:col-span-4 flex flex-col items-start lg:items-end lg:text-right lg:pr-6 order-3">
          <div className="font-poster text-3xl sm:text-4xl font-extrabold uppercase tracking-tight leading-[0.98] text-[#141413]">
            {lyricLines.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>

          {/* 4 Dash Indicators Matching Screenshot */}
          <div
            className="flex items-center gap-2 mt-4"
            aria-label={`Tiến độ ${completedCount} trên ${totalShots} kiểu dáng`}
          >
            {Array.from({ length: totalShots }).map((_, idx) => {
              const filled = Boolean(shots[idx]);
              const active = idx === activeSlot;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (!isAutoSequence && countdownLeft === null) setActiveSlot(idx);
                  }}
                  aria-label={`Chọn khung ${idx + 1}`}
                  className={`h-[4px] w-7 rounded-full transition-colors cursor-pointer ${
                    filled
                      ? 'bg-[#141413]'
                      : active
                      ? 'bg-[#E11D48]'
                      : 'bg-[#D6D3CD]'
                  }`}
                />
              );
            })}
          </div>

          <p className="text-xs text-[#57534E] mt-3">
            {mode === 'creator'
              ? 'Bấm Bắt Đầu Chụp 4 Tấm để máy tự đếm 3 giây mỗi khung.'
              : `Nhìn nửa trái của ${partnerName || 'bạn thân'} để căn dáng khớp nhau.`}
          </p>

          {/* Primary Capture / Create Link Actions Right Under the Wing */}
          <div className="mt-5 flex flex-wrap lg:justify-end gap-2.5 w-full">
            {allCaptured && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  if (!allCaptured || submitting) return;
                  onSubmit({
                    name: name.trim() || (mode === 'creator' ? 'Bạn A' : 'Bạn B'),
                    city: city.trim() || (mode === 'creator' ? 'Hà Nội' : 'Sài Gòn'),
                    songId,
                    songLyric: songLyric.trim() || 'LAST CHRISTMAS / I GAVE U MY HEART',
                    caption: caption.trim() || 'other half · 4 poses · 1 song · 2 cities',
                    filter,
                    photos: shots as string[],
                    layout,
                    seamStyle,
                    frameTheme,
                  });
                }}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#E11D48] text-white text-sm font-semibold hover:bg-[#BE123C] disabled:opacity-45 flex items-center gap-2 transition-all cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Đang tạo phòng...'
                    : mode === 'creator'
                    ? 'Tạo Phòng & Lấy Mã'
                    : 'Hoàn Thành Ghép Đôi'}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={!cameraReady || isAutoSequence || countdownLeft !== null}
              onClick={handleStartAutoSequence}
              className={`min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-2 transition-all cursor-pointer ${
                allCaptured
                  ? 'border border-[#141413] bg-white text-[#141413] hover:bg-[#141413] hover:text-white'
                  : 'bg-[#E11D48] text-white hover:bg-[#BE123C]'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {isAutoSequence
                  ? `Đang chụp ${activeSlot + 1}/${totalShots}...`
                  : allCaptured
                  ? `Chụp Lại Cả ${totalShots} Tấm`
                  : `Bắt Đầu Chụp ${totalShots} Tấm`}
              </span>
            </button>

            {!shots[activeSlot] && (
              <button
                type="button"
                disabled={!cameraReady || isAutoSequence || countdownLeft !== null}
                onClick={handleSingleCountdown}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#141413] bg-white text-[#141413] text-xs font-semibold hover:bg-[#141413] hover:text-white disabled:opacity-40 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Chụp Khung {activeSlot + 1}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E5E4DF] bg-white text-[#141413] text-xs font-semibold hover:bg-[#F1EFE9] transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Tải Ảnh</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple={totalShots > 1}
              onChange={handleUploadChange}
              className="hidden"
            />
          </div>

          {errorMessage && (
            <div className="mt-3 p-3 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#9F1239] w-full text-left">
              {errorMessage}
            </div>
          )}

          {cameraError && (
            <div className="mt-3 p-3 rounded-lg bg-white border border-[#E5E4DF] text-xs text-[#57534E] flex items-center justify-between gap-3 w-full">
              <span className="text-left">{cameraError}</span>
              <button
                type="button"
                onClick={startCamera}
                className="px-3 py-1.5 rounded bg-[#141413] text-white font-medium shrink-0 cursor-pointer"
              >
                Thử Lại
              </button>
            </div>
          )}
        </div>
      </div>

      {/* STUDIO CUSTOMIZATION & SUBMIT DOCK */}
      <form
        onSubmit={handleConfirmSubmit}
        className="mt-10 bg-white rounded-2xl border border-[#E5E4DF] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5E4DF]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMirrored((m) => !m)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                mirrored
                  ? 'bg-[#141413] text-white border-[#141413]'
                  : 'bg-[#FAF9F6] text-[#141413] border-[#E5E4DF]'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span>Lật Gương</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))
              }
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E5E4DF] bg-[#FAF9F6] text-[#141413] flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Đổi Cam</span>
            </button>

            {mode === 'friend' && (
              <button
                type="button"
                onClick={() => setGhostGuide((g) => !g)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                  ghostGuide
                    ? 'bg-[#141413] text-white border-[#141413]'
                    : 'bg-[#FAF9F6] text-[#141413] border-[#E5E4DF]'
                }`}
              >
                {ghostGuide ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>Bóng Mờ Căn Dáng</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(FILTER_CONFIG) as FilterPreset[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  filter === key
                    ? 'bg-[#141413] text-white'
                    : 'bg-[#FAF9F6] text-[#57534E] hover:text-[#141413]'
                }`}
              >
                {FILTER_CONFIG[key].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="studio-name" className="block text-xs font-semibold text-[#141413] mb-1">
              Tên của bạn
            </label>
            <input
              id="studio-name"
              type="text"
              maxLength={32}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={mode === 'creator' ? 'Ví dụ: Minh' : 'Ví dụ: Linh'}
              className="w-full h-10 px-3 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
            />
          </div>

          <div>
            <label htmlFor="studio-city" className="block text-xs font-semibold text-[#141413] mb-1">
              Thành phố của bạn (2 Cities)
            </label>
            <input
              id="studio-city"
              type="text"
              maxLength={32}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder={mode === 'creator' ? 'Ví dụ: Hà Nội' : 'Ví dụ: Sài Gòn'}
              className="w-full h-10 px-3 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
            />
          </div>

          <div>
            <label htmlFor="studio-song" className="block text-xs font-semibold text-[#141413] mb-1">
              Bài hát &amp; Lời bài hát (1 Song)
            </label>
            <select
              id="studio-song"
              value={songId}
              onChange={(e) => {
                const chosen = SONG_PRESETS.find((s) => s.id === e.target.value);
                setSongId(e.target.value);
                if (chosen) setSongLyric(chosen.lyricLines.join(' / '));
              }}
              className="w-full h-10 px-3 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
            >
              {SONG_PRESETS.map((song) => (
                <option key={song.id} value={song.id}>
                  {song.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="studio-lyric" className="block text-xs font-semibold text-[#141413] mb-1">
              Lời hiển thị bên phải (dùng / để xuống dòng)
            </label>
            <input
              id="studio-lyric"
              type="text"
              maxLength={90}
              value={songLyric}
              onChange={(e) => setSongLyric(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2 border-t border-[#E5E4DF]">
          {mode === 'creator' && onChangeLayout && (
            <div>
              <p className="text-xs font-semibold text-[#141413] mb-2">Số khung (Poses)</p>
              <div className="flex gap-2">
                {(Object.keys(LAYOUT_CONFIG) as BoothLayout[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onChangeLayout(key)}
                    className={`flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      layout === key
                        ? 'bg-[#141413] text-white border-[#141413]'
                        : 'bg-[#FAF9F6] text-[#141413] border-[#E5E4DF]'
                    }`}
                  >
                    {LAYOUT_CONFIG[key].shortLabel}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-[#141413] mb-2">Đường ranh giới ghép</p>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(SEAM_CONFIG) as SeamStyle[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangeSeam(key)}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium border text-left cursor-pointer ${
                    seamStyle === key
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-[#FAF9F6] text-[#141413] border-[#E5E4DF]'
                  }`}
                >
                  {SEAM_CONFIG[key].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#141413] mb-2">Màu giấy khung ảnh</p>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(THEME_CONFIG) as FrameTheme[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangeTheme(key)}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                    frameTheme === key
                      ? 'border-[#141413] bg-[#FAF9F6] ring-1 ring-[#141413]'
                      : 'border-[#E5E4DF] bg-white'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm border border-black/15"
                    style={{ backgroundColor: THEME_CONFIG[key].swatch }}
                  />
                  <span>{THEME_CONFIG[key].label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#E5E4DF]">
          <input
            type="text"
            maxLength={80}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            aria-label="Chú thích chân trang ảnh"
            placeholder="Lời nhắn dưới dải ảnh..."
            className="w-full sm:flex-1 h-11 min-h-[44px] px-3.5 rounded-lg border border-[#E5E4DF] bg-[#FAF9F6] text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
          />

          <button
            type="submit"
            disabled={!allCaptured || submitting}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#E11D48] text-white text-sm font-semibold hover:bg-[#BE123C] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <Check className="w-4 h-4" />
            <span>
              {submitting
                ? 'Đang tạo phòng...'
                : mode === 'creator'
                ? allCaptured
                  ? 'Tạo Phòng & Lấy Mã'
                  : `Cần Chụp Đủ ${completedCount}/${totalShots} Tấm`
                : allCaptured
                ? 'Hoàn Thành Ghép Đôi'
                : `Cần Chụp Đủ ${completedCount}/${totalShots} Tấm`}
            </span>
          </button>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#9F1239]">
            {errorMessage}
          </div>
        )}
      </form>
    </section>
  );
};
