/**
 * Semantic DOM path builder for ViteLens.
 */

export function getElementPath(el: HTMLElement): string {
  const parts: string[] = [];
  let current: HTMLElement | null = el;
  let depth = 0;
  const maxDepth = 5;

  while (current && depth < maxDepth) {
    let identifier = '';

    if (current.dataset.component) {
      identifier = current.dataset.component;
    } else if (current.id) {
      identifier = `#${current.id}`;
    } else {
      const rawClassName =
        typeof current.className === 'string'
          ? current.className
          : current.getAttribute('class') || '';

      if (rawClassName) {
        const meaningfulClasses = rawClassName
          .split(' ')
          .filter(
            (cls) =>
              cls &&
              !cls.startsWith('_') &&
              !cls.includes('__') &&
              !cls.match(
                /^(flex|grid|p-|m-|text-|bg-|rounded|border|shadow|transition|hover:|focus:|active:|opacity-|z-)/
              )
          )
          .slice(0, 2);

        if (meaningfulClasses.length > 0) {
          identifier =
            current.tagName.toLowerCase() +
            '.' +
            meaningfulClasses.join('.');
        }
      }
    }

    if (!identifier && current.getAttribute('aria-label')) {
      identifier = `${current.tagName.toLowerCase()}[aria-label='${current.getAttribute('aria-label')}']`;
    } else if (!identifier && current.getAttribute('role')) {
      identifier = `${current.tagName.toLowerCase()}[role='${current.getAttribute('role')}']`;
    }

    if (
      !identifier &&
      (current.tagName === 'BUTTON' || current.tagName === 'A') &&
      current.textContent
    ) {
      const text = current.textContent.trim().substring(0, 25).replace(/\s+/g, ' ');
      if (text) {
        identifier = `${current.tagName.toLowerCase()}["${text}"]`;
      }
    }

    if (!identifier) {
      identifier = current.tagName.toLowerCase();
    }

    parts.unshift(identifier);

    if (
      current.tagName === 'MAIN' ||
      current.tagName === 'NAV' ||
      current.tagName === 'ASIDE' ||
      current.tagName === 'HEADER' ||
      current.tagName === 'FOOTER' ||
      current.id === 'root'
    ) {
      break;
    }

    current = current.parentElement;
    depth++;
  }

  return parts.join(' > ');
}
