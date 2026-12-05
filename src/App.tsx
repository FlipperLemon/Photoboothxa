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

function extractBoothId(raw: string): string {
  const trimmed = raw.trim();
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const param = url.searchParams.get('booth');
      if (param) return param.trim();
    }
  } catch {
    // Fallback
  }
  const match = trimmed.match(/booth=([A-Za-z0-9_-]+)/);
  if (match) return match[1];
  return trimmed;
}

export default function App() {
  const [view, setView] = useState<ViewState>({ kind: 'landing' });
  const [recentBooths, setRecentBooths] = useState<LocalBoothSummary[]>(() =>
    loadRecentBooths()
  );

  // Viral default: 4 poses, crisp B&W noir filter, clean split, Last Christmas lyric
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

  const syncUrlBoothParam = useCallback((boothId: string | null) => {
    const url = new URL(window.location.href);
    if (boothId) {
      url.searchParams.set('booth', boothId);
    } else {
      url.searchParams.delete('booth');
    }
    window.history.replaceState({}, '', url.toString());
  }, []);

  const openBoothById = useCallback(
    async (boothId: string, forceFriendMode = false) => {
      setJoinError(null);
      setApiError(null);
      setView({ kind: 'loading', boothId });
      try {
        const res = await fetch(`/api/booths/${encodeURIComponent(boothId)}`);
        const data = (await res.json()) as { booth?: BoothSession; error?: string };
        if (!res.ok || !data.booth) {
          setJoinError(data.error || 'Không tìm thấy phòng chụp này.');
          syncUrlBoothParam(null);
          setView({ kind: 'landing' });
          return;
        }

        const booth = data.booth;
        syncUrlBoothParam(booth.id);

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
              thumbnailA: booth.photosA[0],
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
      } catch {
        setJoinError('Lỗi kết nối tới máy chủ. Vui lòng thử lại.');
        setView({ kind: 'landing' });
      }
    },
    [syncUrlBoothParam]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const boothId = params.get('booth');
    if (boothId) {
      openBoothById(boothId);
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
    syncUrlBoothParam(null);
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

  const handleNavigate = (target: 'home' | 'studio' | 'ideas' | 'recent' | 'how') => {
    if (target === 'studio') {
      startCreating();
      return;
    }
    syncUrlBoothParam(null);
    setView({ kind: 'landing' });
    if (target === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const idMap: Record<'ideas' | 'recent' | 'how', string> = {
      ideas: 'y-tuong',
      how: 'cach-choi',
      recent: 'phong-cua-toi',
    };
    window.setTimeout(() => {
      const el = document.getElementById(idMap[target]);
      el?.scrollIntoView({ behavior: 'smooth' });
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
    try {
      const res = await fetch('/api/booths', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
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
        }),
      });
      const data = (await res.json()) as { booth?: BoothSession; error?: string };
      if (!res.ok || !data.booth) {
        setApiError(data.error || 'Không thể tạo phòng chụp.');
        return;
      }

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
          thumbnailA: booth.photosA[0],
        })
      );
      syncUrlBoothParam(booth.id);
      setView({ kind: 'waiting', booth });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setApiError('Lỗi mạng khi tạo phòng. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteBooth = async (
    boothId: string,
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
      const res = await fetch(`/api/booths/${encodeURIComponent(boothId)}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          friendName: payload.name,
          cityB: payload.city,
          filterB: payload.filter,
          photosB: payload.photos,
          caption: payload.caption,
        }),
      });
      const data = (await res.json()) as { booth?: BoothSession; error?: string };
      if (!res.ok || !data.booth) {
        setApiError(data.error || 'Không thể hoàn tất ghép đôi.');
        return;
      }

      let finalBooth = data.booth;
      if (
        payload.seamStyle !== finalBooth.seamStyle ||
        payload.frameTheme !== finalBooth.frameTheme ||
        payload.songLyric !== finalBooth.songLyric
      ) {
        const patchRes = await fetch(
          `/api/booths/${encodeURIComponent(boothId)}/style`,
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
        if (patchRes.ok) {
          const patchData = (await patchRes.json()) as { booth?: BoothSession };
          if (patchData.booth) finalBooth = patchData.booth;
        }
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
          thumbnailA: finalBooth.photosA[0],
        });
      });

      syncUrlBoothParam(finalBooth.id);
      setView({ kind: 'completed', booth: finalBooth });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setApiError('Lỗi kết nối khi hoàn tất ảnh ghép.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshWaiting = useCallback(async () => {
    if (view.kind !== 'waiting') return;
    const res = await fetch(`/api/booths/${encodeURIComponent(view.booth.id)}`);
    if (!res.ok) return;
    const data = (await res.json()) as { booth?: BoothSession };
    if (data.booth && data.booth.status === 'completed') {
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
          thumbnailA: completed.photosA[0],
        })
      );
      setView({ kind: 'completed', booth: completed });
    }
  }, [view]);

  const handleUpdateCompletedStyle = async (
    boothId: string,
    patch: {
      seamStyle: SeamStyle;
      frameTheme: FrameTheme;
      caption: string;
      songLyric: string;
    }
  ) => {
    try {
      const res = await fetch(`/api/booths/${encodeURIComponent(boothId)}/style`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { booth?: BoothSession };
      if (data.booth) {
        setView({ kind: 'completed', booth: data.booth });
      }
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F3EF] text-[#141413]">
      <Header onNavigate={handleNavigate} onStartCapture={() => startCreating()} />

      <div className="flex-1">
        {view.kind === 'landing' && (
          <LandingShowcase
            recentBooths={recentBooths}
            onStartCustom={startCreating}
            onJoinById={(raw) => {
              const id = extractBoothId(raw);
              if (id) openBoothById(id, true);
            }}
            onOpenRecent={(id) => openBoothById(id)}
            onDeleteRecent={(id) => setRecentBooths(removeRecentBooth(id))}
            joinError={joinError}
          />
        )}

        {view.kind === 'loading' && (
          <div className="max-w-xl mx-auto px-6 py-24 text-center">
            <p className="font-poster text-2xl font-extrabold uppercase text-[#141413]">
              Đang mở phòng chụp {view.boothId}...
            </p>
            <p className="text-sm text-[#57534E] mt-2">
              Đang tải dải ảnh từ bạn thân của bạn.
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
            onRefresh={handleRefreshWaiting}
            onTestFriendSide={() => {
              setApiError(null);
              setView({ kind: 'joining', booth: view.booth });
            }}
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
            onSubmit={(payload) => handleCompleteBooth(view.booth.id, payload)}
            onCancel={() => handleNavigate('home')}
            submitting={submitting}
            errorMessage={apiError}
          />
        )}

        {view.kind === 'completed' && (
          <CompletedStudio
            booth={view.booth}
            onUpdateStyle={(patch) => handleUpdateCompletedStyle(view.booth.id, patch)}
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
              onClick={() => handleNavigate('ideas')}
              className="hover:text-[#141413] cursor-pointer"
            >
              Gợi ý dáng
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
