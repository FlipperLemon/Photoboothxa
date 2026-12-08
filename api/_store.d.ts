import type {
  BoothLayout,
  BoothSession,
  FilterPreset,
  FrameTheme,
  SeamStyle,
} from '../src/types/booth';

export const ID_REGEX: RegExp;
export const VALID_LAYOUTS: Set<BoothLayout>;
export const VALID_SEAMS: Set<SeamStyle>;
export const VALID_THEMES: Set<FrameTheme>;
export const VALID_FILTERS: Set<FilterPreset>;
export const LAYOUT_COUNTS: Record<BoothLayout, number>;

export function parseBody(req: { body?: unknown } | undefined): Record<string, unknown>;
export function getRoomTtlMs(): number;
export function normalizeRoomCode(raw: unknown): string;
export function generateRoomCode(): string;
export function sanitizeText(value: unknown, fallback: string, maxLen: number): string;
export function validatePhotoArray(photos: unknown, expectedCount: number): string[] | null;

export function isSupabaseConfigured(): boolean;
export function getMissingSupabaseMessage(): string;
export function mapSupabaseError(err: unknown): string;

export function supabaseCreateBooth(input: {
  layout: BoothLayout;
  seamStyle: SeamStyle;
  frameTheme: FrameTheme;
  filterA: FilterPreset;
  creatorName: string;
  cityA: string;
  songLyric: string;
  songId: string;
  caption: string;
  photosA: string[];
}): Promise<BoothSession>;

export function supabaseGetBooth(
  rawId: string
): Promise<{ booth: BoothSession | null; expired: boolean }>;

export function supabaseCompleteBooth(
  rawId: string,
  input: {
    friendName: string;
    cityB: string;
    filterB: FilterPreset;
    photosB: string[];
    caption?: string;
  }
): Promise<{ booth?: BoothSession; errorStatus?: number; errorMessage?: string }>;

export function supabaseUpdateStyle(
  rawId: string,
  patch: {
    seamStyle?: SeamStyle;
    frameTheme?: FrameTheme;
    caption?: string;
    songLyric?: string;
  }
): Promise<{ booth?: BoothSession; errorStatus?: number; errorMessage?: string }>;

export function supabaseDeleteBooth(rawId: string): Promise<boolean>;

export function isKvConfigured(): boolean;
export function kvGetBooth(id: string): Promise<BoothSession | null>;
export function kvSaveBooth(session: BoothSession): Promise<void>;
export function kvDeleteBooth(id: string): Promise<boolean>;
