import React from 'react';
import {
  FILTER_CONFIG,
  THEME_CONFIG,
  type BoothLayout,
  type FilterPreset,
  type FrameTheme,
  type SeamStyle,
} from '../types/booth';

interface DuoPreviewCardProps {
  layout: BoothLayout;
  seamStyle: SeamStyle;
  frameTheme: FrameTheme;
  filterA: FilterPreset;
  filterB?: FilterPreset | null;
  creatorName: string;
  friendName?: string | null;
  cityA: string;
  cityB?: string | null;
  caption: string;
  photosA: string[];
  photosB?: string[] | null;
}

export const DuoPreviewCard: React.FC<DuoPreviewCardProps> = ({
  layout,
  seamStyle,
  frameTheme,
  filterA,
  filterB,
  creatorName,
  friendName,
  cityA,
  cityB,
  caption,
  photosA,
  photosB,
}) => {
  const theme = THEME_CONFIG[frameTheme];
  const count = layout === 'duo-1' ? 1 : layout === 'duo-2' ? 2 : 4;
  const isCheckered = frameTheme === 'checkered';
  const cssFilterA = FILTER_CONFIG[filterA]?.cssFilter ?? 'none';
  const cssFilterB =
    FILTER_CONFIG[(filterB ?? filterA) as FilterPreset]?.cssFilter ?? 'none';

  return (
    <div className="w-full max-w-[340px] mx-auto torn-strip-paper">
      <div
        className="torn-edge-top"
        style={{ backgroundColor: isCheckered ? '#FAF9F6' : theme.bg }}
      />
      <div
        className="px-3.5 py-2 transition-colors duration-200"
        style={{
          backgroundColor: theme.bg,
          color: theme.text,
          backgroundImage: isCheckered
            ? 'linear-gradient(45deg, #E6E2D8 25%, transparent 25%), linear-gradient(-45deg, #E6E2D8 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E6E2D8 75%), linear-gradient(-45deg, transparent 75%, #E6E2D8 75%)'
            : undefined,
          backgroundSize: isCheckered ? '20px 20px' : undefined,
        }}
      >
        <div className={isCheckered ? 'p-2 bg-white rounded-sm' : ''}>
          <div className="space-y-2">
            {Array.from({ length: count }).map((_, index) => {
              const imgA = photosA[index];
              const imgB = photosB?.[index];

              return (
                <div
                  key={index}
                  className="relative w-full aspect-[16/10] overflow-hidden bg-[#121211]"
                >
                  {/* Left Half: Person A */}
                  <div
                    className="absolute inset-y-0 left-0 overflow-hidden"
                    style={{
                      width:
                        seamStyle === 'soft-blend'
                          ? '53%'
                          : seamStyle === 'diagonal'
                          ? '58%'
                          : '50%',
                      clipPath:
                        seamStyle === 'diagonal'
                          ? 'polygon(0 0, 100% 0, 84% 100%, 0 100%)'
                          : undefined,
                    }}
                  >
                    {imgA && (
                      <img
                        src={imgA}
                        alt={`Nửa trái khung ${index + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        style={{ filter: cssFilterA }}
                      />
                    )}
                  </div>

                  {/* Right Half: Person B */}
                  <div
                    className="absolute inset-y-0 right-0 overflow-hidden"
                    style={{
                      width:
                        seamStyle === 'soft-blend'
                          ? '53%'
                          : seamStyle === 'diagonal'
                          ? '58%'
                          : seamStyle === 'torn-paper'
                          ? '52%'
                          : '50%',
                      clipPath:
                        seamStyle === 'diagonal'
                          ? 'polygon(16% 0, 100% 0, 100% 100%, 0 100%)'
                          : seamStyle === 'torn-paper'
                          ? 'polygon(6% 0%, 2% 8%, 7% 17%, 1% 27%, 6% 36%, 2% 45%, 7% 55%, 1% 65%, 6% 74%, 2% 84%, 6% 93%, 3% 100%, 100% 100%, 100% 0%)'
                          : undefined,
                      maskImage:
                        seamStyle === 'soft-blend'
                          ? 'linear-gradient(to right, transparent 0%, black 18%, black 100%)'
                          : undefined,
                      WebkitMaskImage:
                        seamStyle === 'soft-blend'
                          ? 'linear-gradient(to right, transparent 0%, black 18%, black 100%)'
                          : undefined,
                    }}
                  >
                    {imgB ? (
                      <img
                        src={imgB}
                        alt={`Nửa phải khung ${index + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        style={{ filter: cssFilterB }}
                      />
                    ) : (
                      <div className="w-full h-full bg-[#121211] flex flex-col justify-between p-2">
                        <span className="text-[10px] font-mono text-white/75 text-right">
                          {index + 1}/{count}
                        </span>
                        <span className="text-[11px] text-white/65 text-center pb-1">
                          their half
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Center Divider */}
                  {seamStyle === 'clean' && (
                    <div
                      className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[1.5px]"
                      style={{ backgroundColor: theme.bg }}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-3 pb-1.5 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <p
                className="font-poster text-base font-extrabold uppercase tracking-tight truncate"
                style={{ color: isCheckered ? '#141413' : theme.text }}
              >
                {creatorName || 'Bạn A'} × {friendName || '...'}
              </p>
              <p
                className="text-[11px] truncate"
                style={{ color: isCheckered ? '#57534E' : theme.subtext }}
              >
                {caption}
              </p>
            </div>
            <span
              className="font-mono text-[10px] tabular-nums shrink-0"
              style={{ color: isCheckered ? '#57534E' : theme.subtext }}
            >
              {cityA}
              {cityB ? ` · ${cityB}` : ''}
            </span>
          </div>
        </div>
      </div>
      <div
        className="torn-edge-bottom"
        style={{ backgroundColor: isCheckered ? '#FAF9F6' : theme.bg }}
      />
    </div>
  );
};
