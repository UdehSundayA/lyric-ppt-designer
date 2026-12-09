import { Download, Eye, ListMusic, PencilLine } from 'lucide-react';
import type { MobileTab } from '@/store';
import { useAppStore } from '@/store';

const TABS: Array<{ id: MobileTab; label: string; icon: typeof ListMusic }> = [
  { id: 'songs', label: 'Songs', icon: ListMusic },
  { id: 'edit', label: 'Edit', icon: PencilLine },
  { id: 'preview', label: 'Preview', icon: Eye },
  { id: 'export', label: 'Export', icon: Download },
];

export function MobileBottomNav() {
  const activeMobileTab = useAppStore((s) => s.activeMobileTab);
  const setActiveMobileTab = useAppStore((s) => s.setActiveMobileTab);

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe lg:hidden dark:border-slate-800 dark:bg-slate-950/95"
    >
      <div className="grid grid-cols-4">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeMobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveMobileTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
