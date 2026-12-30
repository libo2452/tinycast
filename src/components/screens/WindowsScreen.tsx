import React, { useMemo } from 'react';
import { WINDOW_LAYOUT_META, WindowLayoutAction } from '../../core/windowLayout';
import { KeyCap } from '../KeyCap';

interface WindowsScreenProps {
  query: string;
  activeWindowTitle: string;
  onApply: (action: WindowLayoutAction) => void;
}

function LayoutMiniIcon({ action }: { action: WindowLayoutAction }) {
  const fill = 'fill-slate-700 dark:fill-slate-200';
  let rect = { x: 2, y: 2, w: 16, h: 12 };
  switch (action) {
    case 'left-half':
      rect = { x: 2, y: 2, w: 7.5, h: 12 };
      break;
    case 'right-half':
      rect = { x: 10.5, y: 2, w: 7.5, h: 12 };
      break;
    case 'top-half':
      rect = { x: 2, y: 2, w: 16, h: 5.5 };
      break;
    case 'bottom-half':
      rect = { x: 2, y: 8.5, w: 16, h: 5.5 };
      break;
    case 'top-left':
      rect = { x: 2, y: 2, w: 7.5, h: 5.5 };
      break;
    case 'top-right':
      rect = { x: 10.5, y: 2, w: 7.5, h: 5.5 };
      break;
    case 'bottom-left':
      rect = { x: 2, y: 8.5, w: 7.5, h: 5.5 };
      break;
    case 'bottom-right':
      rect = { x: 10.5, y: 8.5, w: 7.5, h: 5.5 };
      break;
    case 'first-third':
      rect = { x: 2, y: 2, w: 4.8, h: 12 };
      break;
    case 'center-third':
      rect = { x: 7.6, y: 2, w: 4.8, h: 12 };
      break;
    case 'last-third':
      rect = { x: 13.2, y: 2, w: 4.8, h: 12 };
      break;
    case 'first-two-thirds':
      rect = { x: 2, y: 2, w: 10.4, h: 12 };
      break;
    case 'last-two-thirds':
      rect = { x: 7.6, y: 2, w: 10.4, h: 12 };
      break;
    case 'center':
      rect = { x: 5, y: 4, w: 10, h: 8 };
      break;
    case 'maximize':
      rect = { x: 2, y: 2, w: 16, h: 12 };
      break;
    case 'restore':
      rect = { x: 4, y: 3.5, w: 12, h: 9 };
      break;
  }

  return (
    <svg viewBox="0 0 20 16" className="w-6 h-5 shrink-0" aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="18"
        height="14"
        rx="2.5"
        className="fill-slate-200/70 stroke-slate-300 dark:fill-slate-800/80 dark:stroke-slate-700"
        strokeWidth="1"
      />
      <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx="1.2" className={fill} />
    </svg>
  );
}

export function WindowsScreen({ query, activeWindowTitle, onApply }: WindowsScreenProps) {
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WINDOW_LAYOUT_META;
    return WINDOW_LAYOUT_META.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.action.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [query]);

  return (
    <div className="flex flex-col h-[390px]">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
        <span className="truncate">
          目标窗口：<strong className="font-medium text-slate-800 dark:text-slate-200">{activeWindowTitle}</strong>
        </span>
        <span className="hidden sm:inline whitespace-nowrap shrink-0">点击任意布局即可实时调整桌面窗口</span>
      </div>

      <div className="flex-1 overflow-y-auto palette-scroll p-2">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">没有匹配的窗口布局</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
            {filtered.map((item) => (
              <button
                key={item.action}
                type="button"
                onClick={() => onApply(item.action)}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <LayoutMiniIcon action={item.action} />
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                    {item.title}
                  </span>
                </div>
                <KeyCap>{item.shortcut}</KeyCap>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
