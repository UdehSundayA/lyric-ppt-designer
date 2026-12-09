export const INTERACTIVE_TAGS = new Set([
  'BUTTON',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'A',
]);

export const INTERACTIVE_ROLES = new Set([
  'button',
  'tab',
  'option',
  'separator',
  'switch',
  'checkbox',
  'slider',
]);

export interface HoverHelpMatch {
  element: Element;
  text: string;
  title?: string;
}

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SizeLike {
  width: number;
  height: number;
}

export interface TooltipPlacementResult {
  left: number;
  top: number;
  placement: 'top' | 'bottom';
  arrowLeft: number;
}

/**
 * Walks up from a pointer/focus target to find the nearest element with a
 * plain-language explanation (`data-help` > `title` > interactive `aria-label`).
 */
export function resolveHoverHelpTarget(
  startNode: EventTarget | null,
  maxDepth = 6,
): HoverHelpMatch | null {
  if (!startNode || typeof startNode !== 'object') return null;

  const maybeNode = startNode as { nodeType?: number; parentElement?: Element | null };
  let cur: Element | null =
    typeof (startNode as Element).getAttribute === 'function'
      ? (startNode as Element)
      : maybeNode.parentElement ?? null;

  for (let depth = 0; cur && depth <= maxDepth; depth++) {
    if (cur.getAttribute('data-help-disabled') === 'true') {
      return null;
    }

    const helpText = cur.getAttribute('data-help')?.trim();
    if (helpText) {
      const title = cur.getAttribute('data-help-title')?.trim() || undefined;
      return { element: cur, text: helpText, title };
    }

    const nativeTitle =
      cur.getAttribute('title')?.trim() ||
      cur.getAttribute('data-lpd-native-title')?.trim();
    if (nativeTitle) {
      return { element: cur, text: nativeTitle };
    }

    const tagName = cur.tagName?.toUpperCase() ?? '';
    const role = cur.getAttribute('role')?.toLowerCase() ?? '';
    if (INTERACTIVE_TAGS.has(tagName) || INTERACTIVE_ROLES.has(role)) {
      const ariaLabel = cur.getAttribute('aria-label')?.trim();
      if (ariaLabel) {
        return { element: cur, text: ariaLabel };
      }
    }

    cur = cur.parentElement ?? null;
  }

  return null;
}

/**
 * Positions a floating hover-help card centered above (or flipped below) the target
 * element, safely clamped inside the viewport with an aligned directional arrow.
 */
export function computeTooltipPosition(
  targetRect: RectLike,
  tooltipSize: SizeLike,
  viewport: SizeLike,
): TooltipPlacementResult {
  const margin = 12;
  const gap = 10;

  const targetCenterX = targetRect.left + targetRect.width / 2;
  const maxLeft = Math.max(margin, viewport.width - tooltipSize.width - margin);
  const rawLeft = targetCenterX - tooltipSize.width / 2;
  const left = Math.round(Math.max(margin, Math.min(maxLeft, rawLeft)));

  const topCandidate = targetRect.top - tooltipSize.height - gap;
  const bottomCandidate = targetRect.bottom + gap;
  const fitsTop = topCandidate >= 8;
  const fitsBottom = bottomCandidate + tooltipSize.height <= viewport.height - 8;

  let placement: 'top' | 'bottom' = 'top';
  let top = topCandidate;

  if (!fitsTop && (fitsBottom || viewport.height - targetRect.bottom > targetRect.top)) {
    placement = 'bottom';
    top = Math.min(
      Math.max(8, viewport.height - tooltipSize.height - 8),
      bottomCandidate,
    );
  } else {
    placement = 'top';
    top = Math.max(8, topCandidate);
  }

  const maxArrow = Math.max(12, tooltipSize.width - 12);
  const arrowLeft = Math.round(
    Math.max(12, Math.min(maxArrow, targetCenterX - left)),
  );

  return {
    left,
    top: Math.round(top),
    placement,
    arrowLeft,
  };
}
