import { useState } from 'react';
import { Menu, X } from 'lucide-react';

export type ActiveView = 'storefront' | 'admin';

interface HeaderProps {
  activeView: ActiveView;
  onNavigateView: (view: ActiveView, sectionId?: string) => void;
  onOpenAssistant: () => void;
}

export function Header({ activeView, onNavigateView, onOpenAssistant }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (view: ActiveView, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigateView(view, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[#FAF9F7]/95 backdrop-blur-sm border-b border-[#E5E2DC]">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('storefront', 'top');
          }}
          className="font-serif text-[26px] font-medium tracking-[0.02em] text-[#181816] whitespace-nowrap shrink-0 leading-none"
        >
          NNStore
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm">
          <button
            type="button"
            onClick={() => handleLinkClick('storefront', 'collection')}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b cursor-pointer ${
              activeView === 'storefront'
                ? 'border-[#181816] text-[#181816] font-medium'
                : 'border-transparent text-[#52504A] hover:text-[#181816] hover:border-[#D8D4CC]'
            }`}
          >
            Collection
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('storefront', 'categories')}
            className="whitespace-nowrap shrink-0 py-1 border-b border-transparent text-[#52504A] hover:text-[#181816] hover:border-[#D8D4CC] transition-colors cursor-pointer"
          >
            Categories
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('storefront', 'process')}
            className="whitespace-nowrap shrink-0 py-1 border-b border-transparent text-[#52504A] hover:text-[#181816] hover:border-[#D8D4CC] transition-colors cursor-pointer"
          >
            Process
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('admin')}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b cursor-pointer ${
              activeView === 'admin'
                ? 'border-[#181816] text-[#181816] font-medium'
                : 'border-transparent text-[#52504A] hover:text-[#181816] hover:border-[#D8D4CC]'
            }`}
          >
            Demand Admin
          </button>
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenAssistant}
            className="hidden sm:inline-flex items-center justify-center bg-[#181816] px-4 py-2 text-xs font-medium tracking-wide text-[#FAF9F7] hover:bg-[#2F2F2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Find a piece
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex md:hidden items-center justify-center h-11 w-11 text-[#181816] hover:bg-[#F2F0EC] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive mobile drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#E5E2DC] bg-[#FAF9F7] px-4 py-4">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => handleLinkClick('storefront', 'collection')}
              className={`min-h-[44px] w-full text-left px-2 text-sm border-b border-[#E5E2DC]/70 cursor-pointer ${
                activeView === 'storefront' ? 'font-medium text-[#181816]' : 'text-[#52504A]'
              }`}
            >
              Collection
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('storefront', 'categories')}
              className="min-h-[44px] w-full text-left px-2 text-sm text-[#52504A] border-b border-[#E5E2DC]/70 cursor-pointer"
            >
              Categories
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('storefront', 'process')}
              className="min-h-[44px] w-full text-left px-2 text-sm text-[#52504A] border-b border-[#E5E2DC]/70 cursor-pointer"
            >
              Process
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('admin')}
              className={`min-h-[44px] w-full text-left px-2 text-sm border-b border-[#E5E2DC]/70 cursor-pointer ${
                activeView === 'admin' ? 'font-medium text-[#181816]' : 'text-[#52504A]'
              }`}
            >
              Demand Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAssistant();
              }}
              className="mt-3 min-h-[44px] w-full bg-[#181816] text-sm font-medium text-[#FAF9F7] cursor-pointer"
            >
              Find a piece
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
