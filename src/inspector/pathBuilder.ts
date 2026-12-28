/**
 * Semantic DOM path builder for ViteLens.
 * Every segment is valid CSS so exported Cypress/Playwright selectors parse.
 */

function cssEscape(value: string): string {
  const css = (globalThis as any).CSS;
  if (css?.escape) return css.escape(value);
  return value.replace(/([^a-zA-Z0-9_-])/g, '\\$1');
}

function escapeAttr(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function getElementPath(el: HTMLElement): string {
  const parts: string[] = [];
  let current: HTMLElement | null = el;
  let depth = 0;
  const maxDepth = 5;

  while (current && depth < maxDepth) {
    let identifier = '';

    if (current.id) {
      identifier = `#${cssEscape(current.id)}`;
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
            meaningfulClasses.map(cssEscape).join('.');
        }
      }
    }

    if (!identifier && current.getAttribute('aria-label')) {
      identifier = `${current.tagName.toLowerCase()}[aria-label='${escapeAttr(current.getAttribute('aria-label')!)}']`;
    } else if (!identifier && current.getAttribute('role')) {
      identifier = `${current.tagName.toLowerCase()}[role='${escapeAttr(current.getAttribute('role')!)}']`;
    }

    // Form fields: placeholder/name/type give a valid, stable CSS selector.
    if (!identifier && (current.tagName === 'INPUT' || current.tagName === 'TEXTAREA' || current.tagName === 'SELECT')) {
      const ph = current.getAttribute('placeholder');
      const nm = current.getAttribute('name');
      const tp = current.getAttribute('type');
      if (ph) identifier = `${current.tagName.toLowerCase()}[placeholder='${escapeAttr(ph)}']`;
      else if (nm) identifier = `${current.tagName.toLowerCase()}[name='${escapeAttr(nm)}']`;
      else if (tp) identifier = `${current.tagName.toLowerCase()}[type='${escapeAttr(tp)}']`;
    }

    // NOTE: never emit button["text"] — that is not valid CSS and breaks
    // Cypress/Playwright cy.get/page.locator. Text is carried separately
    // on the recorded step and exporters use contains/getByRole for it.
    if (!identifier) {
      identifier = current.tagName.toLowerCase();
    }

    // Disambiguate repeated siblings (table rows, list items, cards).
    if (!identifier.startsWith('#') && current.parentElement) {
      const sameTag = Array.from(current.parentElement.children).filter(
        (c) => c.tagName === current!.tagName
      );
      if (sameTag.length > 1) {
        identifier += `:nth-of-type(${sameTag.indexOf(current) + 1})`;
      }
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
