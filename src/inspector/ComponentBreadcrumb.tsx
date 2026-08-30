import React from 'react';
import type { SupportedIDE } from './sourceLocator';
import { openInEditor } from './sourceLocator';

export interface BreadcrumbItem {
  id: string;
  name: string;
  isComponent: boolean;
  element?: HTMLElement | null;
  fileName?: string;
  lineNumber?: number;
  columnNumber?: number;
  inferred?: boolean;
}

interface ComponentBreadcrumbProps {
  items: BreadcrumbItem[];
  theme: {
    cardBg: string;
    cardBorder: string;
    cardShadow: string;
    borderSubtle: string;
    text: string;
    muted: string;
    elevatedBg?: string;
    hoverBg?: string;
  };
  preferredIDE: SupportedIDE;
  onHoverItem?: (item: BreadcrumbItem | null) => void;
  onSelectComponent?: (item: BreadcrumbItem) => void;
  flashToast: (msg: string) => void;
}

export const ComponentBreadcrumb: React.FC<ComponentBreadcrumbProps> = ({
  items,
  theme,
  preferredIDE,
  onHoverItem,
  onSelectComponent,
  flashToast,
}) => {
  if (!items || items.length === 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '2px 4px',
        padding: '5px 9px',
        background: 'rgba(0, 0, 0, 0.15)',
        fontSize: 11,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        color: theme.muted,
        pointerEvents: 'auto',
        userSelect: 'none',
        maxWidth: '100%',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        const isComponent = item.isComponent;

        return (
          <React.Fragment key={`${item.name}-${index}`}>
            <span
              role="button"
              tabIndex={0}
              title={
                isComponent
                  ? `Click to open <${item.name} /> in ${preferredIDE} (Alt+Click)\nHover to highlight on page`
                  : `DOM Element: ${item.name}`
              }
              onMouseEnter={() => onHoverItem?.(item)}
              onMouseLeave={() => onHoverItem?.(null)}
              onClick={(e) => {
                e.stopPropagation();
                if (isComponent) {
                  const res = openInEditor(
                    {
                      componentName: item.name,
                      fileName: item.fileName,
                      lineNumber: item.lineNumber || 1,
                      columnNumber: item.columnNumber || 1,
                      inferred: item.inferred,
                    },
                    preferredIDE
                  );
                  flashToast(res.message);
                  onSelectComponent?.(item);
                } else if (item.element) {
                  const tagOrClass = item.name.startsWith('.') ? item.name : `<${item.name}>`;
                  navigator.clipboard.writeText(item.name);
                  flashToast(`Copied ${tagOrClass} to clipboard`);
                }
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 2,
                cursor: 'pointer',
                padding: '1px 5px',
                borderRadius: 4,
                fontWeight: isComponent ? 600 : 400,
                color: isLast
                  ? '#38bdf8'
                  : isComponent
                  ? '#38bdf8'
                  : theme.text,
                background: isLast ? 'rgba(56, 189, 248, 0.12)' : 'transparent',
                transition: 'all 0.15s ease',
              }}
              onMouseOver={(e) => {
                (e.currentTarget as HTMLElement).style.background = 'rgba(56, 189, 248, 0.2)';
                (e.currentTarget as HTMLElement).style.color = '#fff';
              }}
              onMouseOut={(e) => {
                (e.currentTarget as HTMLElement).style.background = isLast
                  ? 'rgba(56, 189, 248, 0.12)'
                  : 'transparent';
                (e.currentTarget as HTMLElement).style.color = isLast
                  ? '#38bdf8'
                  : isComponent
                  ? '#38bdf8'
                  : theme.text;
              }}
            >
              {isComponent ? `<${item.name} />` : item.name}
              {item.lineNumber && (
                <span style={{ fontSize: 9, opacity: 0.65, marginLeft: 2 }}>
                  :{item.lineNumber}
                </span>
              )}
            </span>

            {!isLast && (
              <span
                style={{
                  color: theme.muted,
                  fontSize: 10,
                  opacity: 0.6,
                  padding: '0 1px',
                }}
              >
                ›
              </span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
