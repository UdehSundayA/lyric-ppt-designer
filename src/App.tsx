import { useEffect, useState } from 'react';
import { Image, Library, Palette, PencilLine, Sliders, Sparkles, X } from 'lucide-react';
import { type DesktopInspectorTab, useAppStore } from '@/store';
import { useCustomFonts } from '@/hooks/useCustomFonts';
import {
  DEFAULT_WORKSPACE_LAYOUT,
  useWorkspaceLayout,
} from '@/hooks/useWorkspaceLayout';
import { TopBar } from '@/components/TopBar';
import { HoverHelpTooltip } from '@/components/HoverHelpTooltip';
import { ResizableSection } from '@/components/ResizableSection';
import { SetlistPanel } from '@/components/SetlistPanel';
import { PasteFirstEmpty } from '@/components/PasteFirstEmpty';
import { LyricsEditorPanel } from '@/components/LyricsEditorPanel';
import { SongBankPanel } from '@/components/SongBankPanel';
import { QuickPullBar } from '@/components/QuickPullBar';
import type { VoiceListenMode } from '@/hooks/useVoiceRecognition';
import { ColorsPanel } from '@/components/ColorsPanel';
import { FormatPanel } from '@/components/FormatPanel';
import { BackgroundsPanel } from '@/components/BackgroundsPanel';
import { LayoutPanel } from '@/components/LayoutPanel';
import { SlidePreviewStage } from '@/components/SlidePreviewStage';
import { SlideStrip } from '@/components/SlideStrip';
import { ExportPanel } from '@/components/ExportPanel';
import { MobileBottomNav } from '@/components/MobileBottomNav';

const HOVER_HELP_STORAGE_KEY = 'lpd-hover-help-enabled';

function readInitialHoverHelp(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(HOVER_HELP_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

const EDITOR_TABS: Array<{
  id: DesktopInspectorTab;
  label: string;
  help: string;
  icon: typeof PencilLine;
}> = [
  {
    id: 'lyrics',
    label: 'Lyrics',
    help: 'Edit song title, artist, mood category, and slide lyrics with instant splitting.',
    icon: PencilLine,
  },
  {
    id: 'bank',
    label: 'Bank',
    help: 'Search, manage, and pull stored English, Nigerian, and African songs into slides.',
    icon: Library,
  },
  {
    id: 'colors',
    label: 'Colors',
    help: 'Design OKLCH color harmonies, check projector contrast, and test color-blind safety.',
    icon: Palette,
  },
  {
    id: 'format',
    label: 'Format',
    help: 'Customize PowerPoint-style Shape Options (backdrop cards, blurs) and Text effects.',
    icon: Sparkles,
  },
  {
    id: 'backgrounds',
    label: 'Backgrounds',
    help: 'Upload widescreen background photos or insert foreground logos/pictures on top.',
    icon: Image,
  },
  {
    id: 'layout',
    label: 'Layout',
    help: 'Choose fonts, slide text sizes, lines per slide, margins, and box positions.',
    icon: Sliders,
  },
];

export default function App() {
  const hydrated = useAppStore((s) => s.hydrated);
  const service = useAppStore((s) => s.service);
  const fonts = useAppStore((s) => s.fonts);
  const selectedSongId = useAppStore((s) => s.selectedSongId);
  const selectedSlideId = useAppStore((s) => s.selectedSlideId);
  const activeMobileTab = useAppStore((s) => s.activeMobileTab);
  const activeDesktopTab = useAppStore((s) => s.activeDesktopTab);
  const uiTheme = useAppStore((s) => s.uiTheme);
  const errorMessage = useAppStore((s) => s.errorMessage);

  const hydrate = useAppStore((s) => s.hydrate);
  const selectSlide = useAppStore((s) => s.selectSlide);
  const setActiveMobileTab = useAppStore((s) => s.setActiveMobileTab);
  const setActiveDesktopTab = useAppStore((s) => s.setActiveDesktopTab);
  const clearError = useAppStore((s) => s.clearError);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [quickPullOpen, setQuickPullOpen] = useState(false);
  const [quickPullVoiceMode, setQuickPullVoiceMode] = useState<VoiceListenMode | null>(null);
  const [hoverHelpEnabled, setHoverHelpEnabled] = useState<boolean>(() => readInitialHoverHelp());

  const toggleHoverHelp = () => {
    setHoverHelpEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(HOVER_HELP_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const {
    layout: workspaceLayout,
    isCustomized: isWorkspaceCustomized,
    updateLayout: updateWorkspaceLayout,
    resetLayout: resetWorkspaceLayout,
  } = useWorkspaceLayout();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useCustomFonts(fonts);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', uiTheme === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', uiTheme === 'dark' ? '#070b14' : '#f4f6fb');
    }
  }, [uiTheme]);

  const activeSongIndex = service.songs.findIndex((s) => s.id === selectedSongId);
  const activeSong =
    activeSongIndex >= 0 ? service.songs[activeSongIndex] : (service.songs[0] ?? null);
  const resolvedSongIndex = activeSongIndex >= 0 ? activeSongIndex : 0;

  const activeSlide =
    activeSong?.slides.find((sl) => sl.id === selectedSlideId) ??
    activeSong?.slides[0] ??
    null;

  // ArrowLeft / ArrowRight slide stepping when focus is outside text inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!activeSong || activeSong.slides.length === 0) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const idx = activeSong.slides.findIndex((sl) => sl.id === activeSlide?.id);
      if (e.key === 'ArrowRight' && idx < activeSong.slides.length - 1) {
        e.preventDefault();
        selectSlide(activeSong.slides[idx + 1].id);
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        e.preventDefault();
        selectSlide(activeSong.slides[idx - 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSong, activeSlide?.id, selectSlide]);

  // Ctrl+K / Cmd+K opens Typing + Voice Quick-Pull; Escape closes open modals
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickPullVoiceMode(null);
        setQuickPullOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (quickPullOpen) {
          setQuickPullOpen(false);
          setQuickPullVoiceMode(null);
        } else if (exportModalOpen) {
          setExportModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [quickPullOpen, exportModalOpen]);

  const handleOpenExport = () => {
    if (window.innerWidth < 1024) {
      setActiveMobileTab('export');
    } else {
      setExportModalOpen(true);
    }
  };

  const handleOpenBank = () => {
    setActiveDesktopTab('bank');
    if (window.innerWidth < 1024) {
      setActiveMobileTab('bank');
    }
  };

  const handleOpenQuickPull = (startVoice?: VoiceListenMode) => {
    setQuickPullVoiceMode(startVoice ?? null);
    setQuickPullOpen(true);
  };

  const renderCenterEditor = () => (
    <div className="space-y-4">
      {/* Sub-navigation: Lyrics | Bank | Colors | Format | Backgrounds | Layout */}
      <div
        role="tablist"
        aria-label="Editor sections"
        className="grid grid-cols-3 sm:grid-cols-6 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900/90"
      >
        {EDITOR_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeDesktopTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-help-title={`${tab.label} Section`}
              data-help={tab.help}
              onClick={() => setActiveDesktopTab(tab.id)}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeDesktopTab === 'lyrics' &&
        (activeSong ? (
          <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <LyricsEditorPanel song={activeSong} />
          </div>
        ) : (
          <PasteFirstEmpty onOpenQuickPull={() => handleOpenQuickPull()} />
        ))}

      {activeDesktopTab === 'bank' && <SongBankPanel />}

      {activeDesktopTab === 'colors' && <ColorsPanel activeSong={activeSong} />}

      {activeDesktopTab === 'format' && <FormatPanel />}

      {activeDesktopTab === 'backgrounds' && (
        <BackgroundsPanel activeSong={activeSong} activeSlide={activeSlide} />
      )}

      {activeDesktopTab === 'layout' && <LayoutPanel />}
    </div>
  );

  if (!hydrated) {
    return (
      <div className="studio-shell min-h-screen text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
        <div className="animate-fade-slide-up rounded-2xl border border-slate-200 bg-white/95 px-6 py-5 text-center shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-bold">Loading Lyric PPT Designer…</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Restoring your last youth service, Song Bank, and backgrounds from offline storage.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="studio-shell min-h-screen text-slate-900 transition-colors dark:text-slate-100">
      <TopBar
        onOpenExport={handleOpenExport}
        onOpenBank={handleOpenBank}
        onOpenQuickPull={handleOpenQuickPull}
        isLayoutCustomized={isWorkspaceCustomized}
        onResetLayout={resetWorkspaceLayout}
        hoverHelpEnabled={hoverHelpEnabled}
        onToggleHoverHelp={toggleHoverHelp}
      />

      <HoverHelpTooltip enabled={hoverHelpEnabled} />

      {errorMessage && (
        <div
          role="alert"
          className="mx-auto mt-3 max-w-[1600px] px-4"
        >
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss error"
              className="rounded-lg p-1 hover:bg-rose-500/20"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Main Responsive Workspace: 3-panel desktop, tabbed mobile */}
      <main className="mx-auto max-w-[1600px] px-4 pt-4 pb-24 lg:pb-8">
        {/* Desktop Resizable 3-column layout */}
        <div
          style={{
            gridTemplateColumns: `${workspaceLayout.leftWidthPx}px minmax(320px, 1fr) ${workspaceLayout.rightWidthPx}px`,
          }}
          className="hidden lg:grid lg:items-start lg:gap-4"
        >
          <ResizableSection
            label="Setlist"
            widthPx={workspaceLayout.leftWidthPx}
            heightPx={workspaceLayout.leftHeightPx}
            horizontalEdge="right"
            corner="bottom-right"
            allowVerticalResize
            onResizeWidthStep={(dx) =>
              updateWorkspaceLayout((curr) => ({ leftWidthPx: curr.leftWidthPx + dx }))
            }
            onResizeHeight={(h) => updateWorkspaceLayout({ leftHeightPx: h })}
            onResetSection={() =>
              updateWorkspaceLayout({
                leftWidthPx: DEFAULT_WORKSPACE_LAYOUT.leftWidthPx,
                leftHeightPx: null,
              })
            }
            className="sticky top-20"
            contentClassName={
              workspaceLayout.leftHeightPx === null
                ? 'max-h-[calc(100vh-6rem)] overflow-y-auto pr-1'
                : ''
            }
          >
            <SetlistPanel />
          </ResizableSection>

          <ResizableSection
            label="Editor"
            heightPx={workspaceLayout.centerHeightPx}
            horizontalEdge="right"
            corner="bottom-right"
            allowVerticalResize
            onResizeWidthStep={(dx) =>
              updateWorkspaceLayout((curr) => ({ rightWidthPx: curr.rightWidthPx - dx }))
            }
            onResizeHeight={(h) => updateWorkspaceLayout({ centerHeightPx: h })}
            onResetSection={() =>
              updateWorkspaceLayout({
                centerHeightPx: null,
                rightWidthPx: DEFAULT_WORKSPACE_LAYOUT.rightWidthPx,
              })
            }
          >
            {renderCenterEditor()}
          </ResizableSection>

          <ResizableSection
            label="Slide Preview"
            widthPx={workspaceLayout.rightWidthPx}
            heightPx={workspaceLayout.rightHeightPx}
            horizontalEdge="left"
            corner="bottom-left"
            allowVerticalResize
            onResizeWidthStep={(dx) =>
              updateWorkspaceLayout((curr) => ({ rightWidthPx: curr.rightWidthPx - dx }))
            }
            onResizeHeight={(h) => updateWorkspaceLayout({ rightHeightPx: h })}
            onResetSection={() =>
              updateWorkspaceLayout({
                rightWidthPx: DEFAULT_WORKSPACE_LAYOUT.rightWidthPx,
                rightHeightPx: null,
              })
            }
            className="sticky top-20 rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
            contentClassName="space-y-4"
          >
            <SlidePreviewStage
              song={activeSong}
              songIndex={resolvedSongIndex}
              slide={activeSlide}
            />
            <SlideStrip song={activeSong} selectedSlide={activeSlide} />
          </ResizableSection>
        </div>

        {/* Mobile / Tablet Single-Pane View */}
        <div className="lg:hidden space-y-4">
          {activeMobileTab === 'songs' && (
            <SetlistPanel onSongChosen={() => setActiveMobileTab('edit')} />
          )}

          {activeMobileTab === 'bank' && <SongBankPanel />}

          {activeMobileTab === 'edit' && renderCenterEditor()}

          {activeMobileTab === 'preview' && (
            <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
              <SlidePreviewStage
                song={activeSong}
                songIndex={resolvedSongIndex}
                slide={activeSlide}
              />
              <SlideStrip song={activeSong} selectedSlide={activeSlide} />
            </div>
          )}

          {activeMobileTab === 'export' && <ExportPanel />}
        </div>
      </main>

      {/* Typing + Voice Quick-Pull Modal */}
      {quickPullOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick Pull Song by Typing or Voice"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setQuickPullOpen(false);
              setQuickPullVoiceMode(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4 pt-14 backdrop-blur-sm sm:pt-20"
        >
          <div className="animate-fade-slide-up w-full max-w-2xl">
            <QuickPullBar
              variant="modal"
              autoFocus
              initialVoiceMode={quickPullVoiceMode}
              onClose={() => {
                setQuickPullOpen(false);
                setQuickPullVoiceMode(null);
              }}
            />
          </div>
        </div>
      )}

      {/* Desktop Export Modal */}
      {exportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Export PowerPoint"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setExportModalOpen(false);
            }
          }}
          className="fixed inset-0 z-50 hidden lg:flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <div className="animate-fade-slide-up w-full max-w-lg">
            <ExportPanel onClose={() => setExportModalOpen(false)} />
          </div>
        </div>
      )}

      <MobileBottomNav />
    </div>
  );
}
