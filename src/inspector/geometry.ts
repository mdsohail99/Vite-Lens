/**
 * Dynamic layout & spatial geometry engine for ViteLens.
 *
 * Replaces hardcoded pixel numbers with dynamic computed style introspection,
 * HTML5 semantic landmarks, and proportional spatial navigation algorithms.
 */

export const LENS_ATTR = 'data-vite-lens';

/**
 * Returns true if an element is visible, non-zero area, and intersects viewport.
 */
export function isElementVisible(el: HTMLElement): boolean {
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }

  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;

  const vh = window.innerHeight || document.documentElement.clientHeight;
  const vw = window.innerWidth || document.documentElement.clientWidth;

  return (
    rect.bottom > 0 &&
    rect.top < vh &&
    rect.right > 0 &&
    rect.left < vw
  );
}

/**
 * Returns true if an element represents meaningful UI content or interaction.
 */
export function isMeaningfulElement(el: HTMLElement): boolean {

  if (
    el === document.body ||
    el === document.documentElement ||
    el.tagName === 'HTML' ||
    el.id === 'root' ||
    el.id === '__next' ||
    el.id === 'app'
  ) {
    return false;
  }

  // Skip SVG children
  const svgChildTags = [
    'path', 'circle', 'line', 'rect', 'polygon', 'polyline',
    'g', 'defs', 'clipPath', 'use', 'text',
  ];
  if (svgChildTags.includes(el.tagName.toLowerCase())) return false;
  if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') return false;

  // Skip plain text spans unless interactive or role-bearing
  if (el.tagName.toLowerCase() === 'span' && !el.getAttribute('role') && !el.onclick) {
    return false;
  }

  // Always include interactive elements
  const interactiveTags = ['button', 'a', 'input', 'select', 'textarea', 'details', 'summary'];
  if (interactiveTags.includes(el.tagName.toLowerCase())) return true;
  if (el.getAttribute('role')?.match(/^(button|link|checkbox|switch|tab|menuitem|option)$/)) {
    return true;
  }

  // Always include semantic landmarks & headings
  const semanticTags = ['nav', 'main', 'section', 'article', 'header', 'footer', 'aside', 'form', 'table'];
  if (semanticTags.includes(el.tagName.toLowerCase())) return true;
  if (/^h[1-6]$/i.test(el.tagName)) return true;

  // Dynamic layout check: inspect computed CSS display
  const style = getComputedStyle(el);
  const isLayoutContainer =
    style.display === 'grid' ||
    style.display === 'inline-grid' ||
    style.display === 'flex' ||
    style.display === 'inline-flex';

  const rect = el.getBoundingClientRect();
  const hasInteractiveChildren = el.querySelector(
    'button, a, input, select, textarea, [role="button"]'
  );

  if (isLayoutContainer && hasInteractiveChildren) {
    // Dynamic minimum threshold: 5% of viewport width or height
    const minW = Math.max(40, window.innerWidth * 0.04);
    const minH = Math.max(25, window.innerHeight * 0.03);
    return rect.width >= minW && rect.height >= minH;
  }

  // Cards / Containers with meaningful class patterns
  const className = typeof el.className === 'string' ? el.className : '';
  const hasContainerClass =
    /(card|container|section|panel|box|wrapper|content|button|btn|nav|menu|sidebar|header|footer|tab|modal|dialog|dropdown|stat|widget|chart|metric|summary|row|col)/i.test(
      className
    );

  if (hasContainerClass) {
    return rect.width >= 40 && rect.height >= 24;
  }

  return rect.width >= 20 && rect.height >= 20;
}

/**
 * Returns all navigable elements on the page, excluding ViteLens UI nodes.
 */
export function getAllNavigableElements(): HTMLElement[] {
  const all = Array.from(document.querySelectorAll('*')) as HTMLElement[];
  return all.filter(
    (el) =>
      !el.closest(`[${LENS_ATTR}]`) &&
      el.offsetParent !== null &&
      isElementVisible(el) &&
      isMeaningfulElement(el)
  );
}

/**
 * Returns navigable elements sorted in visual reading order (top-to-bottom, left-to-right).
 */
export function getElementsInReadingOrder(): HTMLElement[] {
  const elements = getAllNavigableElements();
  const withRect = elements.map((el) => {
    const rect = el.getBoundingClientRect();
    return { el, top: rect.top, left: rect.left, height: rect.height };
  });

  withRect.sort((a, b) => {
    // Proportional row tolerance based on element height
    const tolerance = Math.max(6, Math.min(a.height, b.height) * 0.3);
    const dy = a.top - b.top;
    if (Math.abs(dy) > tolerance) {
      return dy;
    }
    return a.left - b.left;
  });

  return withRect.map((item) => item.el);
}

/**
 * Returns the deepest semantic container element containing target el.
 */
export function getParentContainer(el: HTMLElement): HTMLElement | null {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const viewportArea = vw * vh;

  const elRect = el.getBoundingClientRect();
  const elCenterX = elRect.left + elRect.width / 2;
  const elCenterY = elRect.top + elRect.height / 2;

  let node: HTMLElement | null = el.parentElement;

  while (node && node !== document.body && node !== document.documentElement) {
    if (node.closest(`[${LENS_ATTR}]`)) {
      node = node.parentElement;
      continue;
    }

    const rect = node.getBoundingClientRect();
    const area = rect.width * rect.height;

    // Minimum area: at least 3% of viewport area
    const minArea = viewportArea * 0.02;
    // Max area: not an outermost layout wrapper (> 80% viewport)
    const isTooLarge = area > viewportArea * 0.8;

    if (area >= minArea && rect.width > 0 && rect.height > 0) {
      if (
        elCenterX >= rect.left &&
        elCenterX <= rect.right &&
        elCenterY >= rect.top &&
        elCenterY <= rect.bottom
      ) {
        const style = getComputedStyle(node);
        const isGridOrFlex = style.display.includes('grid') || style.display.includes('flex');
        const isSemantic = ['nav', 'main', 'section', 'article', 'header', 'footer', 'aside', 'form'].includes(
          node.tagName.toLowerCase()
        );
        const hasSemanticRole = node.getAttribute('role')?.match(/^(region|group|tabpanel|dialog|list|menu|grid)$/);

        if ((isGridOrFlex || isSemantic || hasSemanticRole) && !isTooLarge) {
          return node;
        }
      }
    }

    node = node.parentElement;
  }

  return null;
}

/**
 * Finds elements inside a container sorted in reading order.
 */
export function getElementsInContainer(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const all = getAllNavigableElements();
  const inContainer = all.filter((el) => container.contains(el) && el !== container);

  inContainer.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const tolerance = Math.max(6, Math.min(ra.height, rb.height) * 0.3);
    const dy = ra.top - rb.top;
    if (Math.abs(dy) > tolerance) return dy;
    return ra.left - rb.left;
  });

  return inContainer;
}

/**
 * Spatial navigation: finds the element visually below the current element.
 */
export function getElementBelow(currentEl: HTMLElement): HTMLElement | null {
  const cur = currentEl.getBoundingClientRect();
  const candidates = getAllNavigableElements().filter((el) => {
    if (el === currentEl) return false;
    const r = el.getBoundingClientRect();
    // Dynamic overlap check
    const xOverlap = r.right > cur.left && r.left < cur.right;
    const isBelow = r.top >= cur.bottom - 4;
    return xOverlap && isBelow;
  });

  if (candidates.length === 0) return null;

  let best: HTMLElement | null = null;
  let bestDist = Infinity;
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    const vertDist = r.top - cur.bottom;
    const horizDist = Math.abs((r.left + r.right) / 2 - (cur.left + cur.right) / 2);
    const dist = vertDist * 1000 + horizDist;
    if (dist < bestDist) {
      bestDist = dist;
      best = el;
    }
  }
  return best;
}

/**
 * Spatial navigation: finds the element visually above the current element.
 */
export function getElementAbove(currentEl: HTMLElement): HTMLElement | null {
  const cur = currentEl.getBoundingClientRect();
  const candidates = getAllNavigableElements().filter((el) => {
    if (el === currentEl) return false;
    const r = el.getBoundingClientRect();
    const xOverlap = r.right > cur.left && r.left < cur.right;
    const isAbove = r.bottom <= cur.top + 4;
    return xOverlap && isAbove;
  });

  if (candidates.length === 0) return null;

  let best: HTMLElement | null = null;
  let bestDist = Infinity;
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    const vertDist = cur.top - r.bottom;
    const horizDist = Math.abs((r.left + r.right) / 2 - (cur.left + cur.right) / 2);
    const dist = vertDist * 1000 + horizDist;
    if (dist < bestDist) {
      bestDist = dist;
      best = el;
    }
  }
  return best;
}

export const isRecordableElement = isMeaningfulElement;
