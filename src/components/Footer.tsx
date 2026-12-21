import type { ActiveView } from './Header.tsx';

interface FooterProps {
  onNavigateView: (view: ActiveView, sectionId?: string) => void;
  onOpenAssistant: () => void;
}

export function Footer({ onNavigateView, onOpenAssistant }: FooterProps) {
  return (
    <footer className="border-t border-[#E5E2DC] bg-[#F2F0EC]/60 mt-20">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <p className="font-serif text-3xl text-[#181816] tracking-[0.02em]">NNStore</p>
            <p className="max-w-sm text-sm leading-relaxed text-[#52504A]">
              An independent menswear house releasing our inaugural ten-piece capsule based on real
              demand. Register interest before our first mill order goes into production.
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-medium tracking-wider uppercase text-[#6C6962]">
              Explore
            </h3>
            <ul className="space-y-2 text-sm text-[#52504A]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateView('storefront', 'collection')}
                  className="hover:text-[#181816] transition-colors cursor-pointer"
                >
                  Full Collection
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateView('storefront', 'process')}
                  className="hover:text-[#181816] transition-colors cursor-pointer"
                >
                  Pre-Launch Process
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenAssistant}
                  className="hover:text-[#181816] transition-colors cursor-pointer"
                >
                  AI Product Finder
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateView('admin')}
                  className="hover:text-[#181816] transition-colors cursor-pointer"
                >
                  Demand Admin Dashboard
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-medium tracking-wider uppercase text-[#6C6962]">
              Prototype Note
            </h3>
            <p className="text-sm leading-relaxed text-[#52504A]">
              All prices are listed in Indian Rupees (INR, ₹). No payments are collected during the
              pre-launch interest phase; every Notify me action records one unique signal per
              shopper and product.
            </p>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#E5E2DC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#6C6962]">
          <span>© 2026 NNStore Menswear. Prototype Edition.</span>
          <span>Pre-launch demand study · Prices in INR (₹)</span>
        </div>
      </div>
    </footer>
  );
}
