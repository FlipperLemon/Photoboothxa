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
  generateLocalBoothId,
  packBoothToRoomCode,
  unpackBoothFromRoomCode,
} from './utils/boothCodec';
import {
  loadLocalSessionCache,
  loadRecentBooths,
  removeRecentBooth,
  saveLocalSessionCache,
  saveRecentBooth,
} from './utils/storage';

type ViewState =
  | { kind: 'landing' }
  | { kind: 'creating' }
  | { kind: 'loading'; boothId: string }
  | { kind: 'waiting'; booth: BoothSession; roomCode: string; isServerless: boolean }
  | { kind: 'joining'; booth: BoothSession; isServerless: boolean }
  | { kind: 'completed'; booth: BoothSession; roomCode: string; isServerless: boolean };

function extractRoomInput(raw: string): { id?: string; token?: string } {
  const trimmed = raw.trim();
  const gdMatch = trimmed.match(/GD-([A-Za-z0-9._-]+)/);
  if (gdMatch) {
    return { token: gdMatch[1] };
  }
  if (trimmed.startsWith('z.') || trimmed.startsWith('r.')) {
    return { token: trimmed };
  }
  const hashMatch = trimmed.match(/#(?:join|wait|done|p)=([A-Za-z0-9._-]+)/);
  if (hashMatch) {
    return { token: hashMatch[1] };
  }
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const h = url.hash;
      const m = h.match(/^#(?:join|wait|done|p)=([A-Za-z0-9._-]+)$/);
      if (m) return { token: m[1] };
      const param = url.searchParams.get('booth');
      if (param) {
        const clean = param.trim();
        return { id: clean.length === 6 ? clean.toUpperCase() : clean };
      }
    }
  } catch {
    // Fallback
  }
  const paramMatch = trimmed.match(/booth=([A-Za-z0-9_-]+)/);
  if (paramMatch) {
    const clean = paramMatch[1].trim();
    return { id: clean.length === 6 ? clean.toUpperCase() : clean };
  }
  const normalized = trimmed.length === 6 ? trimmed.toUpperCase() : trimmed;
  return { id: normalized };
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

  const buildServerBoothUrl = useCallback((boothId: string) => {
    const url = new URL(window.location.origin);
    url.searchParams.set('booth', boothId);
    return url.toString();
  }, []);

  const applyLoadedBooth = useCallback(
    async (
      booth: BoothSession,
      options: {
        isServerless: boolean;
        roomCode: string;
        forceFriendMode?: boolean;
      }
    ) => {
      saveLocalSessionCache(booth);
      if (!options.isServerless) {
        replaceBrowserUrl(buildServerBoothUrl(booth.id));
      } else {
        clearUrlParams();
      }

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
        setView({
          kind: 'completed',
          booth,
          roomCode: options.roomCode,
          isServerless: options.isServerless,
        });
        return;
      }

      const currentRecent = loadRecentBooths();
      const isCreatorOnThisBrowser = currentRecent.some(
        (item) => item.id === booth.id && item.role === 'creator'
      );

      if (isCreatorOnThisBrowser && !options.forceFriendMode) {
        setView({
          kind: 'waiting',
          booth,
          roomCode: options.roomCode,
          isServerless: options.isServerless,
        });
      } else {
        setView({
          kind: 'joining',
          booth,
          isServerless: options.isServerless,
        });
      }
    },
    [buildServerBoothUrl, clearUrlParams, replaceBrowserUrl]
  );

  const openBoothByToken = useCallback(
    async (token: string, forceFriendMode: boolean) => {
      setJoinError(null);
      setApiError(null);
      setView({ kind: 'loading', boothId: 'code' });
      const booth = await unpackBoothFromRoomCode(token);
      if (!booth) {
        setJoinError('Mã phòng không hợp lệ hoặc bị thiếu ký tự khi sao chép.');
        clearUrlParams();
        setView({ kind: 'landing' });
        return;
      }

      const roomCode = token.startsWith('GD-') ? token : `GD-${token}`;
      await applyLoadedBooth(booth, {
        isServerless: true,
        roomCode,
        forceFriendMode,
      });
    },
    [applyLoadedBooth, clearUrlParams]
  );

  const openBoothById = useCallback(
    async (rawId: string, forceFriendMode = false) => {
      const boothId = rawId.trim().length === 6 ? rawId.trim().toUpperCase() : rawId.trim();
      setJoinError(null);
      setApiError(null);
      setView({ kind: 'loading', boothId });

      const cached = loadLocalSessionCache(boothId);

      try {
        const res = await fetch(`/api/booths/${encodeURIComponent(boothId)}`);
        const data = await parseJsonSafely<{ booth?: BoothSession; error?: string }>(res);

        if (res.ok && data?.booth) {
          await applyLoadedBooth(data.booth, {
            isServerless: false,
            roomCode: data.booth.id,
            forceFriendMode,
          });
          return;
        }

        if (cached) {
          const roomCode = await packBoothToRoomCode(cached);
          await applyLoadedBooth(cached, {
            isServerless: true,
            roomCode,
            forceFriendMode,
          });
          return;
        }

        setJoinError(
          data?.error || 'Không tìm thấy mã phòng này. Hãy kiểm tra lại mã phòng bạn thân đã gửi nhé.'
        );
        clearUrlParams();
        setView({ kind: 'landing' });
      } catch {
        if (cached) {
          const roomCode = await packBoothToRoomCode(cached);
          await applyLoadedBooth(cached, {
            isServerless: true,
            roomCode,
            forceFriendMode,
          });
          return;
        }
        setJoinError('Không tìm thấy mã phòng này hoặc máy chủ không phản hồi.');
        setView({ kind: 'landing' });
      }
    },
    [applyLoadedBooth, clearUrlParams]
  );

  // Support opening ?booth=CODE or legacy #join= links gracefully if visited directly
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#join=') || hash.startsWith('#p=')) {
      const token = hash.startsWith('#join=') ? hash.slice(6) : hash.slice(3);
      openBoothByToken(token, true);
      return;
    }
    if (hash.startsWith('#done=') || hash.startsWith('#wait=')) {
      openBoothByToken(hash.slice(6), false);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const boothId = params.get('booth');
    const side = params.get('side');
    if (boothId) {
      openBoothById(boothId, side === 'right');
    }
  }, [openBoothById, openBoothByToken]);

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
      const res = await fetch('/api/booths', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const data = await parseJsonSafely<{ booth?: BoothSession; error?: string }>(res);

      if (res.ok && data?.booth) {
        const booth = data.booth;
        saveLocalSessionCache(booth);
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
        replaceBrowserUrl(buildServerBoothUrl(booth.id));
        setView({ kind: 'waiting', booth, roomCode: booth.id, isServerless: false });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setSubmitting(false);
        return;
      }

      if (res.status === 400 && data?.error) {
        setApiError(data.error);
        setSubmitting(false);
        return;
      }
    } catch {
      // Static deploy or KV unconfigured -> fallback below with self-contained Room Code
    }

    try {
      const localBooth: BoothSession = {
        id: generateLocalBoothId(),
        layout: payload.layout,
        seamStyle: payload.seamStyle,
        frameTheme: payload.frameTheme,
        filterA: payload.filter,
        filterB: null,
        creatorName: payload.name,
        friendName: null,
        cityA: payload.city,
        cityB: null,
        songLyric: payload.songLyric,
        songId: payload.songId,
        caption: payload.caption,
        photosA: payload.photos,
        photosB: null,
        status: 'waiting',
        createdAt: new Date().toISOString(),
        completedAt: null,
      };
      saveLocalSessionCache(localBooth);
      setRecentBooths(
        saveRecentBooth({
          id: localBooth.id,
          role: 'creator',
          layout: localBooth.layout,
          creatorName: localBooth.creatorName,
          friendName: null,
          cityA: localBooth.cityA,
          cityB: null,
          status: 'waiting',
          createdAt: localBooth.createdAt,
          thumbnailA: localBooth.photosA[0],
        })
      );
      const roomCode = await packBoothToRoomCode(localBooth);
      clearUrlParams();
      setView({ kind: 'waiting', booth: localBooth, roomCode, isServerless: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setApiError('Không thể tạo mã phòng. Vui lòng thử chụp lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteBooth = async (
    currentBooth: BoothSession,
    isServerless: boolean,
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

    if (!isServerless) {
      try {
        const res = await fetch(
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
            const patchRes = await fetch(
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

          saveLocalSessionCache(finalBooth);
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
          replaceBrowserUrl(buildServerBoothUrl(finalBooth.id));
          setView({
            kind: 'completed',
            booth: finalBooth,
            roomCode: finalBooth.id,
            isServerless: false,
          });
          window.scrollTo({ top: 0, behavior: 'smooth' });
          setSubmitting(false);
          return;
        }
      } catch {
        // Fallback to serverless completion
      }
    }

    try {
      const completedBooth: BoothSession = {
        ...currentBooth,
        friendName: payload.name,
        cityB: payload.city,
        filterB: payload.filter,
        photosB: payload.photos,
        seamStyle: payload.seamStyle,
        frameTheme: payload.frameTheme,
        caption: payload.caption,
        songLyric: payload.songLyric,
        status: 'completed',
        completedAt: new Date().toISOString(),
      };
      saveLocalSessionCache(completedBooth);
      setRecentBooths((prev) => {
        const existing = prev.find((p) => p.id === completedBooth.id);
        return saveRecentBooth({
          id: completedBooth.id,
          role: existing?.role ?? 'friend',
          layout: completedBooth.layout,
          creatorName: completedBooth.creatorName,
          friendName: completedBooth.friendName,
          cityA: completedBooth.cityA,
          cityB: completedBooth.cityB,
          status: 'completed',
          createdAt: completedBooth.createdAt,
          thumbnailA: completedBooth.photosA[0],
        });
      });
      const roomCode = await packBoothToRoomCode(completedBooth);
      clearUrlParams();
      setView({
        kind: 'completed',
        booth: completedBooth,
        roomCode,
        isServerless: true,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setApiError('Không thể hoàn tất ảnh ghép.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshWaiting = useCallback(async () => {
    if (view.kind !== 'waiting' || view.isServerless) return;
    try {
      const res = await fetch(`/api/booths/${encodeURIComponent(view.booth.id)}`);
      const data = await parseJsonSafely<{ booth?: BoothSession }>(res);
      if (res.ok && data?.booth && data.booth.status === 'completed') {
        const completed = data.booth;
        saveLocalSessionCache(completed);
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
        replaceBrowserUrl(buildServerBoothUrl(completed.id));
        setView({
          kind: 'completed',
          booth: completed,
          roomCode: completed.id,
          isServerless: false,
        });
      }
    } catch {
      // Ignore poll errors
    }
  }, [buildServerBoothUrl, replaceBrowserUrl, view]);

  const handleUpdateCompletedStyle = async (
    currentBooth: BoothSession,
    isServerless: boolean,
    patch: {
      seamStyle: SeamStyle;
      frameTheme: FrameTheme;
      caption: string;
      songLyric: string;
    }
  ) => {
    if (!isServerless) {
      try {
        const res = await fetch(
          `/api/booths/${encodeURIComponent(currentBooth.id)}/style`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch),
          }
        );
        const data = await parseJsonSafely<{ booth?: BoothSession }>(res);
        if (res.ok && data?.booth) {
          saveLocalSessionCache(data.booth);
          setView({
            kind: 'completed',
            booth: data.booth,
            roomCode: data.booth.id,
            isServerless: false,
          });
          return;
        }
      } catch {
        // Fallback locally
      }
    }

    const updated: BoothSession = {
      ...currentBooth,
      ...patch,
    };
    saveLocalSessionCache(updated);
    const roomCode = await packBoothToRoomCode(updated);
    setView({
      kind: 'completed',
      booth: updated,
      roomCode,
      isServerless: true,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F3EF] text-[#141413] overflow-x-hidden">
      <Header onNavigate={handleNavigate} onStartCapture={() => startCreating()} />

      <div className="flex-1">
        {view.kind === 'landing' && (
          <LandingShowcase
            recentBooths={recentBooths}
            onStartCustom={startCreating}
            onJoinById={(raw) => {
              const extracted = extractRoomInput(raw);
              if (extracted.token) {
                openBoothByToken(extracted.token, true);
              } else if (extracted.id) {
                openBoothById(extracted.id, true);
              }
            }}
            onOpenRecent={(id) => openBoothById(id, false)}
            onDeleteRecent={(id) => setRecentBooths(removeRecentBooth(id))}
            joinError={joinError}
          />
        )}

        {view.kind === 'loading' && (
          <div className="max-w-xl mx-auto px-6 py-24 text-center">
            <p className="font-poster text-2xl font-extrabold uppercase text-[#141413]">
              Đang tìm phòng chụp...
            </p>
            <p className="text-sm text-[#57534E] mt-2">
              Đang tải dải ảnh từ mã phòng của bạn thân.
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
            roomCode={view.roomCode}
            isServerless={view.isServerless}
            onRefresh={handleRefreshWaiting}
            onTestFriendSide={() => {
              setApiError(null);
              setView({
                kind: 'joining',
                booth: view.booth,
                isServerless: view.isServerless,
              });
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
            onSubmit={(payload) =>
              handleCompleteBooth(view.booth, view.isServerless, payload)
            }
            onCancel={() => handleNavigate('home')}
            submitting={submitting}
            errorMessage={apiError}
          />
        )}

        {view.kind === 'completed' && (
          <CompletedStudio
            booth={view.booth}
            roomCode={view.roomCode}
            onUpdateStyle={(patch) =>
              handleUpdateCompletedStyle(view.booth, view.isServerless, patch)
            }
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
