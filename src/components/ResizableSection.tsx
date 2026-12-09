import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useRef,
  useState,
} from 'react';

export interface ResizableSectionProps {
  label: string;
  widthPx?: number;
  heightPx?: number | null;
  horizontalEdge?: 'left' | 'right' | 'none';
  corner?: 'bottom-right' | 'bottom-left' | 'none';
  allowVerticalResize?: boolean;
  onResizeWidthStep?: (stepDx: number) => void;
  onResizeHeight?: (nextHeightPx: number) => void;
  onResetSection?: () => void;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
}

type ActiveHandle = 'edge' | 'bottom' | 'corner';

export function ResizableSection({
  label,
  widthPx,
  heightPx = null,
  horizontalEdge = 'none',
  corner = 'none',
  allowVerticalResize = false,
  onResizeWidthStep,
  onResizeHeight,
  onResetSection,
  className = '',
  contentClassName = '',
  children,
}: ResizableSectionProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    handle: ActiveHandle;
    prevClientX: number;
    startClientY: number;
    startHeight: number;
  } | null>(null);

  const [activeHandle, setActiveHandle] = useState<ActiveHandle | null>(null);
  const [liveReadout, setLiveReadout] = useState<{ w: number; h: number } | null>(
    null,
  );

  const startDrag = (
    e: ReactPointerEvent<HTMLElement>,
    handle: ActiveHandle,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = containerRef.current?.getBoundingClientRect();
    const measuredW = widthPx ?? rect?.width ?? 320;
    const measuredH = heightPx ?? rect?.height ?? 480;

    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      handle,
      prevClientX: e.clientX,
      startClientY: e.clientY,
      startHeight: measuredH,
    };
    setActiveHandle(handle);
    setLiveReadout({
      w: Math.round(measuredW),
      h: Math.round(measuredH),
    });
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;

    const stepDx = e.clientX - drag.prevClientX;
    drag.prevClientX = e.clientX;
    const dy = e.clientY - drag.startClientY;

    if (
      (drag.handle === 'edge' || drag.handle === 'corner') &&
      stepDx !== 0 &&
      onResizeWidthStep
    ) {
      onResizeWidthStep(stepDx);
    }

    if (
      (drag.handle === 'bottom' || drag.handle === 'corner') &&
      onResizeHeight
    ) {
      onResizeHeight(Math.round(drag.startHeight + dy));
    }

    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      setLiveReadout({
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      });
    }
  };

  const handlePointerUp = () => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    setActiveHandle(null);
    setLiveReadout(null);
  };

  const handleEdgeKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (!onResizeWidthStep) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onResizeWidthStep(24);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onResizeWidthStep(-24);
    }
  };

  const handleBottomKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (!onResizeHeight) return;
    const rectH = heightPx ?? containerRef.current?.getBoundingClientRect().height ?? 480;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      onResizeHeight(Math.round(rectH + 24));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onResizeHeight(Math.round(rectH - 24));
    }
  };

  return (
    <div
      ref={containerRef}
      style={
        heightPx !== null
          ? { height: `${heightPx}px` }
          : undefined
      }
      className={`group/resize relative flex flex-col min-w-0 ${className}`}
    >
      {/* Inner scrollable content stays separate from outer resize handles */}
      <div
        className={`flex-1 min-h-0 ${
          heightPx !== null ? 'overflow-y-auto pr-1' : ''
        } ${contentClassName}`}
      >
        {children}
      </div>

      {/* Live dimension readout while resizing */}
      {activeHandle && liveReadout && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute right-2 top-2 z-30 rounded-full bg-indigo-600/95 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-md backdrop-blur-xs"
        >
          {label}: {liveReadout.w} × {liveReadout.h} px
        </div>
      )}

      {/* Horizontal Edge Handle */}
      {horizontalEdge !== 'none' && onResizeWidthStep && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={`Resize ${label} width (drag or use Left/Right arrows; double-click to reset)`}
          title="Drag edge to resize width · Double-click to reset"
          onPointerDown={(e) => startDrag(e, 'edge')}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onResetSection?.();
          }}
          onKeyDown={handleEdgeKeyDown}
          className={`absolute top-2 bottom-4 z-20 w-2.5 cursor-col-resize touch-none flex items-center justify-center transition ${
            horizontalEdge === 'right' ? '-right-2' : '-left-2'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-12 w-1 rounded-full transition-all ${
              activeHandle === 'edge' || activeHandle === 'corner'
                ? 'h-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.65)]'
                : 'bg-slate-300/60 opacity-0 group-hover/resize:opacity-100 hover:bg-indigo-500 dark:bg-slate-700'
            }`}
          />
        </div>
      )}

      {/* Bottom Edge Handle (Vertical Resize) */}
      {allowVerticalResize && onResizeHeight && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="horizontal"
          aria-label={`Resize ${label} height (drag or use Up/Down arrows; double-click to auto-fit)`}
          title="Drag bottom edge to resize height · Double-click for auto height"
          onPointerDown={(e) => startDrag(e, 'bottom')}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onResetSection?.();
          }}
          onKeyDown={handleBottomKeyDown}
          className="absolute inset-x-4 -bottom-2 z-20 h-2.5 cursor-row-resize touch-none flex items-center justify-center"
        >
          <span
            aria-hidden="true"
            className={`w-12 h-1 rounded-full transition-all ${
              activeHandle === 'bottom' || activeHandle === 'corner'
                ? 'w-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.65)]'
                : 'bg-slate-300/60 opacity-0 group-hover/resize:opacity-100 hover:bg-indigo-500 dark:bg-slate-700'
            }`}
          />
        </div>
      )}

      {/* Corner Handle (Simultaneous Width + Height) */}
      {corner !== 'none' && (
        <button
          type="button"
          aria-label={`Drag corner to resize ${label} width and height; double-click to reset`}
          title="Drag corner to resize width & height · Double-click to reset"
          onPointerDown={(e) => startDrag(e, 'corner')}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onResetSection?.();
          }}
          className={`absolute -bottom-1.5 z-30 flex h-5 w-5 items-center justify-center rounded-md touch-none transition ${
            corner === 'bottom-right'
              ? '-right-1.5 cursor-nwse-resize'
              : '-left-1.5 cursor-nesw-resize'
          } ${
            activeHandle === 'corner'
              ? 'bg-indigo-600 text-white scale-110 shadow'
              : 'bg-slate-200/80 text-slate-600 opacity-50 group-hover/resize:opacity-100 hover:bg-indigo-600 hover:text-white dark:bg-slate-800/90 dark:text-slate-300'
          }`}
        >
          <svg
            viewBox="0 0 12 12"
            className={`h-3 w-3 ${corner === 'bottom-left' ? 'scale-x-[-1]' : ''}`}
            aria-hidden="true"
          >
            <path
              d="M3 9L9 3M6.5 9L9 6.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
    </div>
  );
}
