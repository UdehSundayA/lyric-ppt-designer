import { useCallback, useEffect, useMemo, useState } from 'react';

export interface WorkspaceLayoutDimensions {
  leftWidthPx: number;
  rightWidthPx: number;
  leftHeightPx: number | null;
  centerHeightPx: number | null;
  rightHeightPx: number | null;
}

export const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayoutDimensions = {
  leftWidthPx: 300,
  rightWidthPx: 500,
  leftHeightPx: null,
  centerHeightPx: null,
  rightHeightPx: null,
};

export const WORKSPACE_LIMITS = {
  minLeftWidth: 220,
  maxLeftWidth: 480,
  minRightWidth: 340,
  maxRightWidth: 840,
  minCenterWidth: 320,
  gridOverheadPx: 56,
  minLeftHeight: 320,
  maxLeftHeight: 1400,
  minCenterHeight: 360,
  maxCenterHeight: 1600,
  minRightHeight: 320,
  maxRightHeight: 1400,
} as const;

const STORAGE_KEY = 'lpd-workspace-layout-v1';

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.round(Math.min(max, Math.max(min, value)));
}

function clampOptionalHeight(
  value: number | null | undefined,
  min: number,
  max: number,
): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value)) return null;
  return clampNumber(value, min, max);
}

/**
 * Clamps desktop 3-column workspace widths & optional heights within safe bounds
 * and guarantees at least 320 px remains for the center editor/bank column.
 */
export function clampWorkspaceLayout(
  raw: Partial<WorkspaceLayoutDimensions>,
  viewportWidth?: number,
): WorkspaceLayoutDimensions {
  let leftWidthPx = clampNumber(
    raw.leftWidthPx ?? DEFAULT_WORKSPACE_LAYOUT.leftWidthPx,
    WORKSPACE_LIMITS.minLeftWidth,
    WORKSPACE_LIMITS.maxLeftWidth,
  );
  let rightWidthPx = clampNumber(
    raw.rightWidthPx ?? DEFAULT_WORKSPACE_LAYOUT.rightWidthPx,
    WORKSPACE_LIMITS.minRightWidth,
    WORKSPACE_LIMITS.maxRightWidth,
  );

  if (typeof viewportWidth === 'number' && Number.isFinite(viewportWidth) && viewportWidth > 0) {
    const availableForSides = Math.max(
      0,
      viewportWidth - WORKSPACE_LIMITS.gridOverheadPx - WORKSPACE_LIMITS.minCenterWidth,
    );

    if (leftWidthPx + rightWidthPx > availableForSides) {
      let excess = leftWidthPx + rightWidthPx - availableForSides;

      const rightShrinkable = Math.max(0, rightWidthPx - WORKSPACE_LIMITS.minRightWidth);
      const shrinkRight = Math.min(excess, rightShrinkable);
      rightWidthPx -= shrinkRight;
      excess -= shrinkRight;

      if (excess > 0) {
        const leftShrinkable = Math.max(0, leftWidthPx - WORKSPACE_LIMITS.minLeftWidth);
        const shrinkLeft = Math.min(excess, leftShrinkable);
        leftWidthPx -= shrinkLeft;
        excess -= shrinkLeft;
      }

      if (excess > 0 && leftWidthPx + rightWidthPx > 0) {
        const ratio = availableForSides / (leftWidthPx + rightWidthPx);
        leftWidthPx = Math.floor(leftWidthPx * ratio);
        rightWidthPx = Math.floor(rightWidthPx * ratio);
      }
    }
  }

  return {
    leftWidthPx,
    rightWidthPx,
    leftHeightPx: clampOptionalHeight(
      raw.leftHeightPx,
      WORKSPACE_LIMITS.minLeftHeight,
      WORKSPACE_LIMITS.maxLeftHeight,
    ),
    centerHeightPx: clampOptionalHeight(
      raw.centerHeightPx,
      WORKSPACE_LIMITS.minCenterHeight,
      WORKSPACE_LIMITS.maxCenterHeight,
    ),
    rightHeightPx: clampOptionalHeight(
      raw.rightHeightPx,
      WORKSPACE_LIMITS.minRightHeight,
      WORKSPACE_LIMITS.maxRightHeight,
    ),
  };
}

function readPersistedLayout(): WorkspaceLayoutDimensions {
  if (typeof window === 'undefined') return DEFAULT_WORKSPACE_LAYOUT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return clampWorkspaceLayout(DEFAULT_WORKSPACE_LAYOUT, window.innerWidth);
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceLayoutDimensions>;
    return clampWorkspaceLayout(parsed, window.innerWidth);
  } catch {
    return clampWorkspaceLayout(DEFAULT_WORKSPACE_LAYOUT, window.innerWidth);
  }
}

function writePersistedLayout(next: WorkspaceLayoutDimensions): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

export function useWorkspaceLayout() {
  const [layout, setLayout] = useState<WorkspaceLayoutDimensions>(() =>
    readPersistedLayout(),
  );

  useEffect(() => {
    const onResize = () => {
      setLayout((curr) => clampWorkspaceLayout(curr, window.innerWidth));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const updateLayout = useCallback(
    (
      updater:
        | Partial<WorkspaceLayoutDimensions>
        | ((curr: WorkspaceLayoutDimensions) => Partial<WorkspaceLayoutDimensions>),
    ) => {
      setLayout((curr) => {
        const patch = typeof updater === 'function' ? updater(curr) : updater;
        const viewport = typeof window !== 'undefined' ? window.innerWidth : undefined;
        const next = clampWorkspaceLayout({ ...curr, ...patch }, viewport);
        writePersistedLayout(next);
        return next;
      });
    },
    [],
  );

  const resetLayout = useCallback(() => {
    const viewport = typeof window !== 'undefined' ? window.innerWidth : undefined;
    const fresh = clampWorkspaceLayout(DEFAULT_WORKSPACE_LAYOUT, viewport);
    setLayout(fresh);
    writePersistedLayout(fresh);
  }, []);

  const isCustomized = useMemo(() => {
    return (
      layout.leftWidthPx !== DEFAULT_WORKSPACE_LAYOUT.leftWidthPx ||
      layout.rightWidthPx !== DEFAULT_WORKSPACE_LAYOUT.rightWidthPx ||
      layout.leftHeightPx !== null ||
      layout.centerHeightPx !== null ||
      layout.rightHeightPx !== null
    );
  }, [layout]);

  return {
    layout,
    isCustomized,
    updateLayout,
    resetLayout,
  };
}
