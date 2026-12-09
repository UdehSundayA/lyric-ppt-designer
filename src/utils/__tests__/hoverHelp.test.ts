// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { computeTooltipPosition, resolveHoverHelpTarget } from '@/utils/hoverHelp';

describe('resolveHoverHelpTarget', () => {
  it('prefers data-help + data-help-title over title and aria-label and walks up from nested elements', () => {
    const btn = document.createElement('button');
    btn.setAttribute('data-help-title', 'Projector Mode');
    btn.setAttribute('data-help', 'Boosts contrast for bright church projectors.');
    btn.setAttribute('title', 'Legacy title');
    btn.setAttribute('aria-label', 'Toggle projector mode');

    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const labelSpan = document.createElement('span');
    labelSpan.textContent = 'Projector';
    btn.appendChild(icon);
    btn.appendChild(labelSpan);

    const fromIcon = resolveHoverHelpTarget(icon);
    expect(fromIcon).not.toBeNull();
    expect(fromIcon?.element).toBe(btn);
    expect(fromIcon?.title).toBe('Projector Mode');
    expect(fromIcon?.text).toBe('Boosts contrast for bright church projectors.');

    const fromText = resolveHoverHelpTarget(labelSpan.firstChild);
    expect(fromText?.element).toBe(btn);
  });

  it('falls back to title or stashed native title and interactive aria-label', () => {
    const withTitle = document.createElement('div');
    withTitle.setAttribute('title', 'Drag edge to resize section');
    expect(resolveHoverHelpTarget(withTitle)?.text).toBe('Drag edge to resize section');

    const withStashed = document.createElement('div');
    withStashed.setAttribute('data-lpd-native-title', 'Stashed native hint');
    expect(resolveHoverHelpTarget(withStashed)?.text).toBe('Stashed native hint');

    const buttonAriaOnly = document.createElement('button');
    buttonAriaOnly.setAttribute('aria-label', 'Move slide left');
    expect(resolveHoverHelpTarget(buttonAriaOnly)?.text).toBe('Move slide left');

    const sliderAriaOnly = document.createElement('input');
    sliderAriaOnly.setAttribute('type', 'range');
    sliderAriaOnly.setAttribute('aria-label', 'Lyric font size in points');
    expect(resolveHoverHelpTarget(sliderAriaOnly)?.text).toBe('Lyric font size in points');
  });

  it('ignores non-interactive plain text elements lacking data-help or title', () => {
    const wrapper = document.createElement('div');
    wrapper.setAttribute('aria-label', 'Decorative wrapper');
    const p = document.createElement('p');
    p.textContent = 'Just a paragraph';
    wrapper.appendChild(p);

    expect(resolveHoverHelpTarget(p)).toBeNull();
  });
});

describe('computeTooltipPosition', () => {
  const viewport = { width: 1200, height: 800 };
  const tooltipSize = { width: 220, height: 60 };

  it('centers tooltip above target when enough space exists above', () => {
    const pos = computeTooltipPosition(
      { left: 500, top: 300, right: 600, bottom: 340, width: 100, height: 40 },
      tooltipSize,
      viewport,
    );

    expect(pos.placement).toBe('top');
    expect(pos.top).toBe(230); // 300 - 60 - 10
    expect(pos.left).toBe(440); // 550 - 110
    expect(pos.arrowLeft).toBe(110);
  });

  it('flips below target when near the top of the viewport', () => {
    const pos = computeTooltipPosition(
      { left: 500, top: 10, right: 600, bottom: 50, width: 100, height: 40 },
      tooltipSize,
      viewport,
    );

    expect(pos.placement).toBe('bottom');
    expect(pos.top).toBe(60); // 50 + 10
  });

  it('clamps horizontally inside 12px margins on left and right edges while aligning arrowLeft', () => {
    const leftEdge = computeTooltipPosition(
      { left: 4, top: 300, right: 34, bottom: 340, width: 30, height: 40 },
      tooltipSize,
      viewport,
    );
    expect(leftEdge.left).toBe(12);
    expect(leftEdge.arrowLeft).toBeGreaterThanOrEqual(12);
    expect(leftEdge.arrowLeft).toBeLessThanOrEqual(tooltipSize.width - 12);

    const rightEdge = computeTooltipPosition(
      { left: 1160, top: 300, right: 1196, bottom: 340, width: 36, height: 40 },
      tooltipSize,
      viewport,
    );
    expect(rightEdge.left).toBe(1200 - 220 - 12);
    expect(rightEdge.arrowLeft).toBeGreaterThan(180);
    expect(rightEdge.arrowLeft).toBeLessThanOrEqual(tooltipSize.width - 12);
  });
});
