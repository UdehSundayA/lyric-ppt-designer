import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  computeTooltipPosition,
  resolveHoverHelpTarget,
  type HoverHelpMatch,
  type TooltipPlacementResult,
} from '@/utils/hoverHelp';

export interface HoverHelpTooltipProps {
  enabled: boolean;
}

const OPEN_DELAY_MS = 220;
const WARM_WINDOW_MS = 350;

function stashNativeTitle(el: Element): void {
  const nativeTitle = el.getAttribute('title');
  if (nativeTitle) {
    el.setAttribute('data-lpd-native-title', nativeTitle);
    el.removeAttribute('title');
  }
}

function restoreNativeTitle(el: Element | null): void {
  if (!el) return;
  const stashed = el.getAttribute('data-lpd-native-title');
  if (stashed !== null) {
    el.setAttribute('title', stashed);
    el.removeAttribute('data-lpd-native-title');
  }
}

export function HoverHelpTooltip({ enabled }: HoverHelpTooltipProps) {
  const [activeMatch, setActiveMatch] = useState<HoverHelpMatch | null>(null);
  const [coords, setCoords] = useState<TooltipPlacementResult | null>(null);

  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const stashedElRef = useRef<Element | null>(null);
  const currentTargetElRef = useRef<Element | null>(null);
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastClosedAtRef = useRef<number>(0);

  const clearTimer = () => {
    if (showTimerRef.current) {
      clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
  };

  const restoreCurrentStash = () => {
    restoreNativeTitle(stashedElRef.current);
    stashedElRef.current = null;
  };

  useEffect(() => {
    if (!enabled) {
      clearTimer();
      restoreCurrentStash();
      currentTargetElRef.current = null;
      setActiveMatch(null);
      setCoords(null);
      return;
    }

    const hideImmediately = () => {
      clearTimer();
      if (currentTargetElRef.current) {
        lastClosedAtRef.current = Date.now();
      }
      restoreCurrentStash();
      currentTargetElRef.current = null;
      setActiveMatch(null);
      setCoords(null);
    };

    const activateForMatch = (match: HoverHelpMatch) => {
      if (currentTargetElRef.current === match.element) return;

      clearTimer();
      restoreCurrentStash();
      stashNativeTitle(match.element);
      stashedElRef.current = match.element;
      currentTargetElRef.current = match.element;

      const isWarm = Date.now() - lastClosedAtRef.current < WARM_WINDOW_MS;
      if (isWarm) {
        setActiveMatch(match);
      } else {
        setActiveMatch(null);
        showTimerRef.current = setTimeout(() => {
          if (currentTargetElRef.current === match.element) {
            setActiveMatch(match);
          }
        }, OPEN_DELAY_MS);
      }
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const match = resolveHoverHelpTarget(e.target);
      if (!match) {
        hideImmediately();
        return;
      }
      activateForMatch(match);
    };

    const onPointerOut = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const cur = currentTargetElRef.current;
      if (!cur) return;
      const next = e.relatedTarget as Node | null;
      if (next && cur.contains(next)) return;
      const nextMatch = resolveHoverHelpTarget(next);
      if (nextMatch && nextMatch.element === cur) return;
      hideImmediately();
    };

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Element | null;
      if (!target || !target.matches?.(':focus-visible')) return;
      const match = resolveHoverHelpTarget(target);
      if (match) activateForMatch(match);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        hideImmediately();
      }
    };

    document.addEventListener('pointerover', onPointerOver);
    document.addEventListener('pointerout', onPointerOut);
    document.addEventListener('pointerdown', hideImmediately);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', hideImmediately);
    document.addEventListener('scroll', hideImmediately, true);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimer();
      restoreCurrentStash();
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('pointerdown', hideImmediately);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', hideImmediately);
      document.removeEventListener('scroll', hideImmediately, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled]);

  useLayoutEffect(() => {
    if (!activeMatch || !tooltipRef.current) {
      setCoords(null);
      return;
    }

    const targetRect = activeMatch.element.getBoundingClientRect();
    const tipRect = tooltipRef.current.getBoundingClientRect();

    setCoords(
      computeTooltipPosition(
        targetRect,
        {
          width: Math.max(80, tipRect.width || 220),
          height: Math.max(32, tipRect.height || 52),
        },
        {
          width: window.innerWidth,
          height: window.innerHeight,
        },
      ),
    );
  }, [activeMatch]);

  if (!enabled || !activeMatch) return null;

  return (
    <div
      ref={tooltipRef}
      role="tooltip"
      style={
        coords
          ? { left: `${coords.left}px`, top: `${coords.top}px` }
          : { left: '-9999px', top: '-9999px' }
      }
      className="pointer-events-none fixed z-[100] max-w-[280px] rounded-xl border border-slate-700/90 bg-slate-950/95 px-3 py-2 text-xs text-slate-100 shadow-2xl shadow-slate-950/50 backdrop-blur-md animate-fade-slide-up dark:border-indigo-500/40 dark:bg-slate-900/95"
    >
      {activeMatch.title && (
        <p className="mb-0.5 text-[11px] font-extrabold tracking-tight text-amber-300">
          {activeMatch.title}
        </p>
      )}
      <p className="leading-snug text-slate-100">{activeMatch.text}</p>

      {coords && (
        <span
          aria-hidden="true"
          style={{ left: `${coords.arrowLeft - 5}px` }}
          className={`absolute h-2.5 w-2.5 rotate-45 border-slate-700/90 bg-slate-950/95 dark:border-indigo-500/40 dark:bg-slate-900/95 ${
            coords.placement === 'top'
              ? '-bottom-1.5 border-b border-r'
              : '-top-1.5 border-t border-l'
          }`}
        />
      )}
    </div>
  );
}
