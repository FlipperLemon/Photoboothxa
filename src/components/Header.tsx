import React from 'react';

interface HeaderProps {
  onNavigate: (target: 'home' | 'studio' | 'find' | 'ideas' | 'recent' | 'how') => void;
  onStartCapture: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onNavigate, onStartCapture }) => {
  return (
    <header className="sticky top-0 z-30 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#E5E4DF]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display text-xl font-bold tracking-tight text-[#141413] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E11D48]"
        >
          Góc Đôi
        </button>

        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]"
        >
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Studio Chụp
          </button>
          <button
            type="button"
            onClick={() => onNavigate('find')}
            className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tìm Phòng
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ideas')}
            className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cảm Hứng Dáng
          </button>
          <button
            type="button"
            onClick={() => onNavigate('recent')}
            className="hover:text-[#141413] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Phòng Đã Lưu
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onStartCapture}
            className="min-h-[40px] px-5 py-2 rounded-lg bg-[#E11D48] text-white text-sm font-semibold hover:bg-[#BE123C] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48]"
          >
            Chụp Ngay
          </button>
        </div>
      </div>
    </header>
  );
};
