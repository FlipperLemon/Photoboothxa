import { useCallback, useEffect, useState } from 'react';
import { CameraBooth } from './components/CameraBooth';
import { CompletedStudio } from './components/CompletedStudio';
import { Header } from './components/Header';
import { LandingShowcase } from './components/LandingShowcase';
import { WaitingRoom } from './components/WaitingRoom';
import type {
  BoothLayout,
  BoothSession,
  FilterPreset,
  FrameTheme,
  LocalBoothSummary,
  SeamStyle,
} from './types/booth';
import {
  loadRecentBooths,
  removeRecentBooth,
  saveRecentBooth,
} from './utils/storage';

type ViewState =
  | { kind: 'landing' }
  | { kind: 'creating' }
  | { kind: 'loading'; boothId: string }
  | { kind: 'waiting'; booth: BoothSession }
  | { kind: 'joining'; booth: BoothSession }
  | { kind: 'completed'; booth: BoothSession };

function extractRoomCode(raw: string): string {
  const trimmed = raw.trim();
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const param = url.searchParams.get('room') || url.searchParams.get('booth');
      if (param) {
        const clean = param.trim();
        return clean.length >= 6 && clean.length <= 12 ? clean.toUpperCase() : clean;
      }
    }
  } catch {
    // Fallback
  }
  const paramMatch = trimmed.match(/(?:room|booth)=([A-Za-z0-9_-]+)/);
  if (paramMatch) {
    const clean = paramMatch[1].trim();
    return clean.length >= 6 && clean.length <= 12 ? clean.toUpperCase() : clean;
  }
  return trimmed.length >= 6 && trimmed.length <= 12 ? trimmed.toUpperCase() : trimmed;
}

async function parseJsonSafely<T>(res: Response): Promise<T | null> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export default function App() {
  const [view, setView] = useState<ViewState>({ kind: 'landing' });
  const [recentBooths, setRecentBooths] = useState<LocalBoothSummary[]>(() =>
    loadRecentBooths()
  );

  const [draftLayout, setDraftLayout] = useState<BoothLayout>('strip-4');
  const [draftSeam, setDraftSeam] = useState<SeamStyle>('clean');
  const [draftTheme, setDraftTheme] = useState<FrameTheme>('cream');
  const [draftFilter, setDraftFilter] = useState<FilterPreset>('noir');
  const [draftSongId] = useState<string>('last-christmas');
  const [draftSongLyric, setDraftSongLyric] = useState<string>(
    'LAST CHRISTMAS / I GAVE U MY / HEART'
  );
  const [draftCaption, setDraftCaption] = useState<string>(
    'other half · 4 poses · 1 song · 2 cities'
  );

  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const replaceBrowserUrl = useCallback((targetUrl: string) => {
    try {
      window.history.replaceState({}, '', targetUrl);
    } catch {
      // Ignore browser history restrictions
    }
  }, []);

  const clearUrlParams = useCallback(() => {
    const url = new URL(window.location.origin);
    replaceBrowserUrl(url.toString());
  }, [replaceBrowserUrl]);

  const buildShareLink = useCallback((boothId: string) => {
    const url = new URL(window.location.origin);
    url.searchParams.set('room', boothId);
    return url.toString();
  }, []);

  const applyLoadedBooth = useCallback(
    (booth: BoothSession, forceFriendMode: boolean) => {
      replaceBrowserUrl(buildShareLink(booth.id));

      if (booth.status === 'completed') {
        setRecentBooths((prev) => {
          const existing = prev.find((p) => p.id === booth.id);
          return saveRecentBooth({
            id: booth.id,
            role: existing?.role ?? 'friend',
            layout: booth.layout,
            creatorName: booth.creatorName,
            friendName: booth.friendName,
            cityA: booth.cityA || 'Hà Nội',
            cityB: booth.cityB,
            status: 'completed',
            createdAt: booth.createdAt,
            expiresAt: booth.expiresAt,
          });
        });
        setView({ kind: 'completed', booth });
        return;
      }

      const currentRecent = loadRecentBooths();
      const isCreatorOnThisBrowser = currentRecent.some(
        (item) => item.id === booth.id && item.role === 'creator'
      );

      if (isCreatorOnThisBrowser && !forceFriendMode) {
        setView({ kind: 'waiting', booth });
      } else {
        setView({ kind: 'joining', booth });
      }
    },
    [buildShareLink, replaceBrowserUrl]
  );

  const openBoothById = useCallback(
    async (rawId: string, forceFriendMode = false) => {
      const boothId = extractRoomCode(rawId);
      if (!boothId) return;

      setJoinError(null);
      setApiError(null);
      setView({ kind: 'loading', boothId });

      try {
        const res = await fetchWithTimeout(`/api/booths/${encodeURIComponent(boothId)}`);
        const data = await parseJsonSafely<{ booth?: BoothSession; error?: string }>(res);

        if (res.ok && data?.booth) {
          applyLoadedBooth(data.booth, forceFriendMode);
          return;
        }

        if (res.status === 404 || res.status === 410) {
          setRecentBooths(removeRecentBooth(boothId));
        }

        setJoinError(
          data?.error ||
            'Không tìm thấy phòng chụp với mã này hoặc phòng đã hết hạn.'
        );
        clearUrlParams();
        setView({ kind: 'landing' });
      } catch {
        setJoinError('Không thể kết nối máy chủ để mở phòng chụp. Vui lòng thử lại.');
        clearUrlParams();
        setView({ kind: 'landing' });
      }
    },
    [applyLoadedBooth, clearUrlParams]
  );

  // Open ?room=CODE or ?booth=CODE share links automatically
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room') || params.get('booth');
    if (roomParam) {
      openBoothById(roomParam, true);
    }
  }, [openBoothById]);

  const startCreating = (preset?: {
    layout: BoothLayout;
    seamStyle: SeamStyle;
    frameTheme: FrameTheme;
    filter: FilterPreset;
    songLyric: string;
    caption: string;
  }) => {
    setApiError(null);
    setJoinError(null);
    clearUrlParams();
    if (preset) {
      setDraftLayout(preset.layout);
      setDraftSeam(preset.seamStyle);
      setDraftTheme(preset.frameTheme);
      setDraftFilter(preset.filter);
      setDraftSongLyric(preset.songLyric);
      setDraftCaption(preset.caption);
    } else {
      setDraftLayout('strip-4');
      setDraftSeam('clean');
      setDraftTheme('cream');
      setDraftFilter('noir');
      setDraftSongLyric('LAST CHRISTMAS / I GAVE U MY / HEART');
      setDraftCaption('other half · 4 poses · 1 song · 2 cities');
    }
    setView({ kind: 'creating' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (target: 'home' | 'studio' | 'find' | 'ideas' | 'recent' | 'how') => {
    if (target === 'studio') {
      startCreating();
      return;
    }
    clearUrlParams();
    setView({ kind: 'landing' });
    if (target === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const idMap: Record<'find' | 'ideas' | 'recent' | 'how', string> = {
      find: 'tim-phong',
      ideas: 'y-tuong',
      how: 'cach-choi',
      recent: 'phong-cua-toi',
    };
    window.setTimeout(() => {
      const el = document.getElementById(idMap[target]);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (target === 'find') {
        const input = document.getElementById('join-booth-input') as HTMLInputElement | null;
        input?.focus();
      }
    }, 60);
  };

  const handleCreateBooth = async (payload: {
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
  }) => {
    setSubmitting(true);
    setApiError(null);

    const requestBody = {
      creatorName: payload.name,
      cityA: payload.city,
      songId: payload.songId,
      songLyric: payload.songLyric,
      caption: payload.caption,
      filterA: payload.filter,
      photosA: payload.photos,
      layout: payload.layout,
      seamStyle: payload.seamStyle,
      frameTheme: payload.frameTheme,
    };

    try {
      const res = await fetchWithTimeout('/api/booths', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const data = await parseJsonSafely<{ booth?: BoothSession; error?: string }>(res);

      if (res.ok && data?.booth) {
        const booth = data.booth;
        setRecentBooths(
          saveRecentBooth({
            id: booth.id,
            role: 'creator',
            layout: booth.layout,
            creatorName: booth.creatorName,
            friendName: null,
            cityA: booth.cityA,
            cityB: null,
            status: 'waiting',
            createdAt: booth.createdAt,
            expiresAt: booth.expiresAt,
          })
        );
        replaceBrowserUrl(buildShareLink(booth.id));
        setView({ kind: 'waiting', booth });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      setApiError(
        data?.error ||
          (res.status === 404
            ? 'Không tìm thấy API /api/booths trên máy chủ (404).'
            : `Máy chủ phản hồi lỗi (${res.status}). Vui lòng kiểm tra cấu hình Supabase trên Vercel.`)
      );
    } catch {
      setApiError('Kết nối máy chủ bị gián đoạn hoặc quá thời gian chờ. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteBooth = async (
    currentBooth: BoothSession,
    payload: {
      name: string;
      city: string;
      songId: string;
      songLyric: string;
      caption: string;
      filter: FilterPreset;
      photos: string[];
      seamStyle: SeamStyle;
      frameTheme: FrameTheme;
    }
  ) => {
    setSubmitting(true);
    setApiError(null);

    try {
      const res = await fetchWithTimeout(
        `/api/booths/${encodeURIComponent(currentBooth.id)}/complete`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            friendName: payload.name,
            cityB: payload.city,
            filterB: payload.filter,
            photosB: payload.photos,
            caption: payload.caption,
          }),
        }
      );
      const data = await parseJsonSafely<{ booth?: BoothSession; error?: string }>(res);

      if (res.ok && data?.booth) {
        let finalBooth = data.booth;
        if (
          payload.seamStyle !== finalBooth.seamStyle ||
          payload.frameTheme !== finalBooth.frameTheme ||
          payload.songLyric !== finalBooth.songLyric
        ) {
          const patchRes = await fetchWithTimeout(
            `/api/booths/${encodeURIComponent(currentBooth.id)}/style`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                seamStyle: payload.seamStyle,
                frameTheme: payload.frameTheme,
                caption: payload.caption,
                songLyric: payload.songLyric,
              }),
            }
          );
          const patchData = await parseJsonSafely<{ booth?: BoothSession }>(patchRes);
          if (patchRes.ok && patchData?.booth) finalBooth = patchData.booth;
        }

        setRecentBooths((prev) => {
          const existing = prev.find((p) => p.id === finalBooth.id);
          return saveRecentBooth({
            id: finalBooth.id,
            role: existing?.role ?? 'friend',
            layout: finalBooth.layout,
            creatorName: finalBooth.creatorName,
            friendName: finalBooth.friendName,
            cityA: finalBooth.cityA,
            cityB: finalBooth.cityB,
            status: 'completed',
            createdAt: finalBooth.createdAt,
            expiresAt: finalBooth.expiresAt,
          });
        });
        replaceBrowserUrl(buildShareLink(finalBooth.id));
        setView({ kind: 'completed', booth: finalBooth });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      setApiError(data?.error || 'Không thể lưu ảnh nửa bên phải. Vui lòng thử lại.');
    } catch {
      setApiError('Kết nối máy chủ bị gián đoạn khi hoàn tất ghép đôi. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshWaiting = useCallback(async () => {
    if (view.kind !== 'waiting') return;
    try {
      const res = await fetchWithTimeout(`/api/booths/${encodeURIComponent(view.booth.id)}`, {}, 8000);
      const data = await parseJsonSafely<{ booth?: BoothSession }>(res);
      if (res.ok && data?.booth && data.booth.status === 'completed') {
        const completed = data.booth;
        setRecentBooths(
          saveRecentBooth({
            id: completed.id,
            role: 'creator',
            layout: completed.layout,
            creatorName: completed.creatorName,
            friendName: completed.friendName,
            cityA: completed.cityA,
            cityB: completed.cityB,
            status: 'completed',
            createdAt: completed.createdAt,
            expiresAt: completed.expiresAt,
          })
        );
        replaceBrowserUrl(buildShareLink(completed.id));
        setView({ kind: 'completed', booth: completed });
      }
    } catch {
      // Ignore poll errors
    }
  }, [buildShareLink, replaceBrowserUrl, view]);

  const handleUpdateCompletedStyle = async (
    currentBooth: BoothSession,
    patch: {
      seamStyle: SeamStyle;
      frameTheme: FrameTheme;
      caption: string;
      songLyric: string;
    }
  ) => {
    try {
      const res = await fetchWithTimeout(
        `/api/booths/${encodeURIComponent(currentBooth.id)}/style`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        }
      );
      const data = await parseJsonSafely<{ booth?: BoothSession }>(res);
      if (res.ok && data?.booth) {
        setView({ kind: 'completed', booth: data.booth });
      }
    } catch {
      // Ignore transient style error
    }
  };

  const handleDeleteBooth = async (boothId: string) => {
    try {
      await fetchWithTimeout(`/api/booths/${encodeURIComponent(boothId)}`, {
        method: 'DELETE',
      });
    } catch {
      // Proceed with local cleanup even if already deleted
    }
    setRecentBooths(removeRecentBooth(boothId));
    clearUrlParams();
    setView({ kind: 'landing' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F3EF] text-[#141413] overflow-x-hidden">
      <Header onNavigate={handleNavigate} onStartCapture={() => startCreating()} />

      <div className="flex-1">
        {view.kind === 'landing' && (
          <LandingShowcase
            recentBooths={recentBooths}
            onStartCustom={startCreating}
            onJoinById={(raw) => openBoothById(raw, true)}
            onOpenRecent={(id) => openBoothById(id, false)}
            onDeleteRecent={(id) => setRecentBooths(removeRecentBooth(id))}
            joinError={joinError}
          />
        )}

        {view.kind === 'loading' && (
          <div className="max-w-xl mx-auto px-6 py-24 text-center">
            <p className="font-poster text-2xl font-extrabold uppercase text-[#141413]">
              Đang tìm phòng {view.boothId}...
            </p>
            <p className="text-sm text-[#57534E] mt-2">
              Đang tải ảnh bảo mật từ máy chủ cho mã phòng của bạn.
            </p>
          </div>
        )}

        {view.kind === 'creating' && (
          <CameraBooth
            mode="creator"
            layout={draftLayout}
            seamStyle={draftSeam}
            frameTheme={draftTheme}
            initialFilter={draftFilter}
            initialName=""
            initialCity="Hà Nội"
            initialSongId={draftSongId}
            initialSongLyric={draftSongLyric}
            initialCaption={draftCaption}
            onChangeLayout={setDraftLayout}
            onChangeSeam={setDraftSeam}
            onChangeTheme={setDraftTheme}
            onSubmit={handleCreateBooth}
            onCancel={() => handleNavigate('home')}
            submitting={submitting}
            errorMessage={apiError}
          />
        )}

        {view.kind === 'waiting' && (
          <WaitingRoom
            booth={view.booth}
            roomCode={view.booth.id}
            shareUrl={buildShareLink(view.booth.id)}
            onRefresh={handleRefreshWaiting}
            onTestFriendSide={() => {
              setApiError(null);
              setView({ kind: 'joining', booth: view.booth });
            }}
            onDeleteRoom={() => handleDeleteBooth(view.booth.id)}
            onCreateNew={() => startCreating()}
          />
        )}

        {view.kind === 'joining' && (
          <CameraBooth
            mode="friend"
            layout={view.booth.layout}
            seamStyle={view.booth.seamStyle}
            frameTheme={view.booth.frameTheme}
            initialFilter={view.booth.filterA}
            initialName=""
            initialCity="Sài Gòn"
            initialSongId={view.booth.songId || 'last-christmas'}
            initialSongLyric={view.booth.songLyric || 'LAST CHRISTMAS / I GAVE U MY / HEART'}
            initialCaption={view.booth.caption}
            partnerName={view.booth.creatorName}
            partnerCity={view.booth.cityA}
            partnerPhotos={view.booth.photosA}
            partnerFilter={view.booth.filterA}
            onChangeSeam={(seam) =>
              setView((prev) =>
                prev.kind === 'joining'
                  ? { ...prev, booth: { ...prev.booth, seamStyle: seam } }
                  : prev
              )
            }
            onChangeTheme={(theme) =>
              setView((prev) =>
                prev.kind === 'joining'
                  ? { ...prev, booth: { ...prev.booth, frameTheme: theme } }
                  : prev
              )
            }
            onSubmit={(payload) => handleCompleteBooth(view.booth, payload)}
            onCancel={() => handleNavigate('home')}
            submitting={submitting}
            errorMessage={apiError}
          />
        )}

        {view.kind === 'completed' && (
          <CompletedStudio
            booth={view.booth}
            roomCode={view.booth.id}
            shareUrl={buildShareLink(view.booth.id)}
            onUpdateStyle={(patch) => handleUpdateCompletedStyle(view.booth, patch)}
            onDeleteRoom={() => handleDeleteBooth(view.booth.id)}
            onCreateNew={() => startCreating()}
          />
        )}
      </div>

      <footer className="border-t border-[#E5E4DF] bg-[#F4F3EF] py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#57534E]">
          <span>Góc Đôi · Other Half Photobooth · 4 Poses · 1 Song · 2 Cities</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => startCreating()}
              className="hover:text-[#141413] cursor-pointer"
            >
              Chụp 4 Poses
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('find')}
              className="hover:text-[#141413] cursor-pointer"
            >
              Tìm Phòng
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('recent')}
              className="hover:text-[#141413] cursor-pointer"
            >
              Phòng đã lưu
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
