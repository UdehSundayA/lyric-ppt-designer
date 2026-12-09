import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  Loader2,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import type { BackgroundAsset } from '@/types';
import { generateSetlistPptx } from '@/pptx';
import { saveBlobToFile, saveTextAsJsonFile } from '@/platform/fileSave';
import { generateExportFileName, useAppStore } from '@/store';

export interface ExportPanelProps {
  onClose?: () => void;
}

export function ExportPanel({ onClose }: ExportPanelProps) {
  const service = useAppStore((s) => s.service);
  const backgrounds = useAppStore((s) => s.backgrounds);
  const exportBundleJson = useAppStore((s) => s.exportBundleJson);
  const importBundle = useAppStore((s) => s.importBundle);

  const defaultName = useMemo(
    () => generateExportFileName(service.date, service.label),
    [service.date, service.label],
  );
  const [customFileName, setCustomFileName] = useState('');
  const [includeTitleSlide, setIncludeTitleSlide] = useState(true);
  const [embedTheme, setEmbedTheme] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [exportWarnings, setExportWarnings] = useState<string[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);

  const importRef = useRef<HTMLInputElement | null>(null);

  const totalSlides = useMemo(() => {
    const songSlides = service.songs.reduce(
      (sum, song) => sum + Math.max(song.slides.length, song.rawLyrics.trim() ? 1 : 0),
      0,
    );
    return (includeTitleSlide ? 1 : 0) + songSlides;
  }, [service.songs, includeTitleSlide]);

  const handleExportPptx = async () => {
    setErrorText(null);
    setResultMessage(null);
    setExportWarnings([]);
    setExporting(true);

    try {
      const backgroundsById: Record<string, BackgroundAsset> = {};
      for (const bg of backgrounds) {
        backgroundsById[bg.id] = bg;
      }

      const fileName = customFileName.trim() || defaultName;
      const res = await generateSetlistPptx({
        service,
        backgroundsById,
        options: {
          fileName: fileName.endsWith('.pptx') ? fileName : `${fileName}.pptx`,
          includeServiceTitleSlide: includeTitleSlide,
          embedThemePalette: embedTheme,
        },
      });

      const saved = await saveBlobToFile(res.blob, res.fileName);
      setExportWarnings(res.warnings);
      if (saved.cancelled) {
        setResultMessage('Save cancelled — no file written.');
      } else {
        setResultMessage(
          saved.savedPath
            ? `Saved ${res.slideCount} slides to ${saved.savedPath}`
            : `Exported ${res.fileName} (${res.slideCount} slides, ${res.songCount} songs).`,
        );
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Failed to build PowerPoint presentation.',
      );
    } finally {
      setExporting(false);
    }
  };

  const handleShareJson = async () => {
    setErrorText(null);
    try {
      const json = await exportBundleJson();
      const jsonName = defaultName.replace(/\.pptx$/i, '.json');
      const saved = await saveTextAsJsonFile(json, jsonName);
      if (!saved.cancelled) {
        setResultMessage(
          saved.savedPath
            ? `Saved ${saved.savedPath} — ready to send via WhatsApp.`
            : `Saved ${jsonName} (with embedded backgrounds) — ready to send via WhatsApp.`,
        );
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Unable to export JSON setlist bundle.',
      );
    }
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    setErrorText(null);
    setResultMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const imported = await importBundle(parsed);
      setResultMessage(
        `Imported "${imported.title}" (${imported.songs.length} songs).`,
      );
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Invalid JSON setlist file.',
      );
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Export PowerPoint (.pptx)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Editable text, 16:9 widescreen masters, full-bleed backgrounds, and embedded theme palette.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center dark:bg-slate-950">
        <div>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white">
            {service.songs.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Songs</p>
        </div>
        <div>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white">
            {totalSlides}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Slides</p>
        </div>
        <div>
          <p className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
            16:9
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Widescreen</p>
        </div>
      </div>

      {/* Options */}
      <div className="space-y-3">
        <div>
          <label
            htmlFor="export-filename"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Output File Name
          </label>
          <input
            id="export-filename"
            type="text"
            value={customFileName}
            onChange={(e) => setCustomFileName(e.target.value)}
            placeholder={defaultName}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-800 dark:border-slate-800 dark:text-slate-200 cursor-pointer">
          <span>Include opening Service Title Slide</span>
          <input
            type="checkbox"
            checked={includeTitleSlide}
            onChange={(e) => setIncludeTitleSlide(e.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
        </label>

        <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-800 dark:border-slate-800 dark:text-slate-200 cursor-pointer">
          <span>Embed OKLCH palette in PowerPoint Theme Colors</span>
          <input
            type="checkbox"
            checked={embedTheme}
            onChange={(e) => setEmbedTheme(e.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
        </label>
      </div>

      {/* Primary PPTX Export Action */}
      <button
        type="button"
        disabled={exporting || service.songs.length === 0}
        onClick={() => void handleExportPptx()}
        data-help="Downloads or saves the finished 16:9 PowerPoint deck ready for Youth Service projection."
        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 disabled:opacity-45"
      >
        {exporting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Generating .pptx...
          </>
        ) : (
          <>
            <Download className="h-4 w-4" aria-hidden="true" />
            Export {customFileName.trim() || defaultName}
          </>
        )}
      </button>

      {/* WhatsApp JSON Setlist Sharing */}
      <div className="border-t border-slate-200 pt-4 space-y-2.5 dark:border-slate-800">
        <p className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Share2 className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
          Share Setlist with Media Team (JSON + Images)
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void handleShareJson()}
            data-help="Exports the setlist plus background images as a single .json bundle for sharing via WhatsApp."
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileJson className="h-4 w-4" aria-hidden="true" />
            Export Setlist JSON
          </button>

          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              void handleImportJson(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Import Setlist JSON
          </button>
        </div>
      </div>

      {/* Feedback & Warnings */}
      {resultMessage && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{resultMessage}</span>
        </div>
      )}

      {exportWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 space-y-1">
          {exportWarnings.map((w, i) => (
            <p
              key={i}
              className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{w}</span>
            </p>
          ))}
        </div>
      )}

      {errorText && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorText}
        </div>
      )}
    </div>
  );
}
