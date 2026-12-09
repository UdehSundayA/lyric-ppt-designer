import { describe, expect, it } from 'vitest';
import { computeResizedBoxRect } from '@/backgrounds';
import {
  DEFAULT_WORKSPACE_LAYOUT,
  WORKSPACE_LIMITS,
  clampWorkspaceLayout,
} from '@/hooks/useWorkspaceLayout';

describe('clampWorkspaceLayout', () => {
  it('enforces min/max widths and optional heights while preserving null auto-height', () => {
    const clamped = clampWorkspaceLayout(
      {
        leftWidthPx: 100,
        rightWidthPx: 1400,
        leftHeightPx: 120,
        centerHeightPx: 3000,
        rightHeightPx: null,
      },
      1800,
    );

    expect(clamped.leftWidthPx).toBe(WORKSPACE_LIMITS.minLeftWidth);
    expect(clamped.rightWidthPx).toBe(WORKSPACE_LIMITS.maxRightWidth);
    expect(clamped.leftHeightPx).toBe(WORKSPACE_LIMITS.minLeftHeight);
    expect(clamped.centerHeightPx).toBe(WORKSPACE_LIMITS.maxCenterHeight);
    expect(clamped.rightHeightPx).toBeNull();
  });

  it('shrinks side columns smoothly on narrow viewports so >= 320px remains for center editor', () => {
    const narrowViewport = 1040;
    const clamped = clampWorkspaceLayout(
      {
        leftWidthPx: 420,
        rightWidthPx: 720,
      },
      narrowViewport,
    );

    const remainingCenter =
      narrowViewport -
      WORKSPACE_LIMITS.gridOverheadPx -
      clamped.leftWidthPx -
      clamped.rightWidthPx;
    expect(remainingCenter).toBeGreaterThanOrEqual(WORKSPACE_LIMITS.minCenterWidth);
  });

  it('returns default dimensions cleanly when viewport is wide', () => {
    const res = clampWorkspaceLayout(DEFAULT_WORKSPACE_LAYOUT, 1440);
    expect(res).toEqual(DEFAULT_WORKSPACE_LAYOUT);
  });
});

describe('computeResizedBoxRect (8-point corner & edge resizing)', () => {
  const orig = { xIn: 4, yIn: 2, wIn: 4, hIn: 2 };

  it('resizes nw corner while keeping bottom-right edge anchored', () => {
    const next = computeResizedBoxRect(orig, 'nw', -1.5, -0.5);
    expect(next.xIn).toBe(2.5);
    expect(next.yIn).toBe(1.5);
    expect(next.xIn + next.wIn).toBeCloseTo(orig.xIn + orig.wIn, 2);
    expect(next.yIn + next.hIn).toBeCloseTo(orig.yIn + orig.hIn, 2);
  });

  it('resizes ne corner while keeping bottom-left edge anchored', () => {
    const next = computeResizedBoxRect(orig, 'ne', 1.25, -0.5);
    expect(next.xIn).toBe(4);
    expect(next.yIn).toBe(1.5);
    expect(next.wIn).toBe(5.25);
    expect(next.hIn).toBe(2.5);
  });

  it('resizes se and sw corners accurately', () => {
    const se = computeResizedBoxRect(orig, 'se', 1, 1);
    expect(se).toEqual({ xIn: 4, yIn: 2, wIn: 5, hIn: 3 });

    const sw = computeResizedBoxRect(orig, 'sw', -1, 1);
    expect(sw).toEqual({ xIn: 3, yIn: 2, wIn: 5, hIn: 3 });
  });

  it('resizes individual side handles (n, s, e, w) without moving perpendicular axis', () => {
    expect(computeResizedBoxRect(orig, 'n', 3, -0.5)).toEqual({
      xIn: 4,
      yIn: 1.5,
      wIn: 4,
      hIn: 2.5,
    });
    expect(computeResizedBoxRect(orig, 's', 3, 1.25)).toEqual({
      xIn: 4,
      yIn: 2,
      wIn: 4,
      hIn: 3.25,
    });
    expect(computeResizedBoxRect(orig, 'e', 2, 3)).toEqual({
      xIn: 4,
      yIn: 2,
      wIn: 6,
      hIn: 2,
    });
    expect(computeResizedBoxRect(orig, 'w', -1.5, 3)).toEqual({
      xIn: 2.5,
      yIn: 2,
      wIn: 5.5,
      hIn: 2,
    });
  });

  it('locks aspect ratio on corner drags for overlay images and clamps inside 16:9 slide bounds', () => {
    const locked = computeResizedBoxRect(orig, 'nw', -2, 0, {
      lockAspectRatio: true,
      aspectRatio: 2,
      minW: 0.5,
      minH: 0.35,
    });
    expect(locked.wIn / locked.hIn).toBeCloseTo(2, 1);
    expect(locked.xIn + locked.wIn).toBeCloseTo(8, 2);
    expect(locked.yIn + locked.hIn).toBeCloseTo(4, 2);

    const clamped = computeResizedBoxRect(orig, 'nw', -20, -20, {
      minW: 1,
      minH: 1,
    });
    expect(clamped.xIn).toBeGreaterThanOrEqual(0);
    expect(clamped.yIn).toBeGreaterThanOrEqual(0);
    expect(clamped.xIn + clamped.wIn).toBeLessThanOrEqual(13.333);
    expect(clamped.yIn + clamped.hIn).toBeLessThanOrEqual(7.5);
  });

  it('enforces minimum width and height floor when dragged inward past zero', () => {
    const min = computeResizedBoxRect(orig, 'se', -10, -10, {
      minW: 1.5,
      minH: 0.75,
    });
    expect(min.wIn).toBe(1.5);
    expect(min.hIn).toBe(0.75);
  });
});
