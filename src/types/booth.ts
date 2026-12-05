export type BoothLayout = 'duo-1' | 'duo-2' | 'strip-4';

export type SeamStyle = 'clean' | 'soft-blend' | 'torn-paper' | 'diagonal';

export type FrameTheme = 'cream' | 'darkroom' | 'cherry' | 'cobalt' | 'checkered';

export type FilterPreset = 'noir' | 'natural' | 'kodak' | 'pastel' | 'ccd';

export type BoothStatus = 'waiting' | 'completed';

export interface SongPreset {
  id: string;
  title: string;
  lyricLines: string[];
  bpm: number;
  notes: number[];
}

export interface BoothSession {
  id: string;
  layout: BoothLayout;
  seamStyle: SeamStyle;
  frameTheme: FrameTheme;
  filterA: FilterPreset;
  filterB: FilterPreset | null;
  creatorName: string;
  friendName: string | null;
  cityA: string;
  cityB: string | null;
  songLyric: string;
  songId: string;
  caption: string;
  photosA: string[];
  photosB: string[] | null;
  status: BoothStatus;
  createdAt: string;
  completedAt: string | null;
  expiresAt?: string;
  storageMode?: 'supabase' | 'kv' | 'local';
}

export interface LocalBoothSummary {
  id: string;
  role: 'creator' | 'friend';
  layout: BoothLayout;
  creatorName: string;
  friendName: string | null;
  cityA: string;
  cityB: string | null;
  status: BoothStatus;
  createdAt: string;
  expiresAt?: string;
}

export const SONG_PRESETS: SongPreset[] = [
  {
    id: 'last-christmas',
    title: 'Last Christmas',
    lyricLines: ['LAST CHRISTMAS', 'I GAVE U MY', 'HEART'],
    bpm: 108,
    notes: [329.63, 329.63, 293.66, 246.94, 293.66, 329.63, 293.66, 220.0],
  },
  {
    id: 'best-friend',
    title: 'Bestie Miles',
    lyricLines: ['SAME SKY', 'DIFFERENT', 'CITIES'],
    bpm: 96,
    notes: [261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 261.63],
  },
  {
    id: 'dong-bang',
    title: 'Đóng Băng',
    lyricLines: ['MÌNH CÙNG NHAU', 'ĐÓNG BĂNG', 'KHOẢNH KHẮC'],
    bpm: 92,
    notes: [293.66, 349.23, 392.0, 440.0, 392.0, 349.23, 329.63, 293.66],
  },
  {
    id: 'golden-hour',
    title: 'Golden Hour',
    lyricLines: ['TWO HALVES', 'ONE PHOTO', 'FOREVER'],
    bpm: 100,
    notes: [349.23, 440.0, 523.25, 493.88, 440.0, 392.0, 349.23, 329.63],
  },
];

export const LAYOUT_CONFIG: Record<
  BoothLayout,
  {
    label: string;
    shortLabel: string;
    count: number;
    description: string;
  }
> = {
  'strip-4': {
    label: '4 Poses Strip',
    shortLabel: '4 Tấm',
    count: 4,
    description: 'Dải photobooth 4 khung dọc kinh điển theo trend Other Half.',
  },
  'duo-2': {
    label: '2 Poses Duo',
    shortLabel: '2 Tấm',
    count: 2,
    description: 'Hai biểu cảm nối tiếp nhau theo chiều dọc, gọn nhẹ.',
  },
  'duo-1': {
    label: '1 Pose Wide',
    shortLabel: '1 Tấm',
    count: 1,
    description: 'Một khung hình ghép đôi lớn để căn dáng tay chạm nhau.',
  },
};

export const SEAM_CONFIG: Record<
  SeamStyle,
  { label: string; description: string }
> = {
  clean: {
    label: 'Đường Cắt Chuẩn',
    description: 'Chia đôi rành mạch như khung film trong trend.',
  },
  'soft-blend': {
    label: 'Hòa Trộn Mờ',
    description: 'Chuyển mượt ở giữa như hai bạn đang đứng cạnh nhau.',
  },
  'torn-paper': {
    label: 'Giấy Xé Răng Cưa',
    description: 'Mép giấy xé thủ công ở chính giữa hai nửa ảnh.',
  },
  diagonal: {
    label: 'Đường Chéo',
    description: 'Cắt chéo góc tạo chuyển động năng động giữa hai nửa.',
  },
};

export const THEME_CONFIG: Record<
  FrameTheme,
  {
    label: string;
    bg: string;
    text: string;
    subtext: string;
    border: string;
    swatch: string;
  }
> = {
  cream: {
    label: 'Giấy Trắng',
    bg: '#FFFFFF',
    text: '#141413',
    subtext: '#6D6960',
    border: '#E5E4DF',
    swatch: '#FFFFFF',
  },
  darkroom: {
    label: 'Đen Studio',
    bg: '#141413',
    text: '#FAF9F6',
    subtext: '#A19F98',
    border: '#2D2C29',
    swatch: '#141413',
  },
  cherry: {
    label: 'Đỏ Anh Đào',
    bg: '#9F1239',
    text: '#FFF1F2',
    subtext: '#FECDD3',
    border: '#BE123C',
    swatch: '#9F1239',
  },
  cobalt: {
    label: 'Xanh Denim',
    bg: '#1E3A8A',
    text: '#EFF6FF',
    subtext: '#BFDBFE',
    border: '#1D4ED8',
    swatch: '#1E3A8A',
  },
  checkered: {
    label: 'Caro Cổ Điển',
    bg: '#FAF9F6',
    text: '#141413',
    subtext: '#57534E',
    border: '#141413',
    swatch: '#D6D3CD',
  },
};

export const FILTER_CONFIG: Record<
  FilterPreset,
  { label: string; cssFilter: string }
> = {
  noir: {
    label: 'Đen Trắng B&W',
    cssFilter: 'grayscale(1) contrast(1.16) brightness(1.03)',
  },
  natural: {
    label: 'Màu Tự Nhiên',
    cssFilter: 'none',
  },
  kodak: {
    label: 'Phim Ấm',
    cssFilter: 'contrast(1.06) saturate(1.18) sepia(0.14) brightness(1.02)',
  },
  pastel: {
    label: 'Sáng Pastel',
    cssFilter: 'brightness(1.08) contrast(0.94) saturate(1.08)',
  },
  ccd: {
    label: 'CCD 2000s',
    cssFilter: 'contrast(1.14) saturate(1.22) hue-rotate(-4deg) brightness(0.98)',
  },
};
