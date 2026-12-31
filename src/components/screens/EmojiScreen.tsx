import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EMOJI_CATALOG, EmojiEntry } from '../../data/defaults';

interface EmojiScreenProps {
  query: string;
  onCopyEmoji: (emoji: EmojiEntry) => void;
}

const CATEGORIES: ('全部' | EmojiEntry['category'])[] = ['全部', '常用', '表情', '物体', '符号'];

export function EmojiScreen({ query, onCopyEmoji }: EmojiScreenProps) {
  const [category, setCategory] = useState<'全部' | EmojiEntry['category']>('全部');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EMOJI_CATALOG.filter((e) => {
      if (category !== '全部' && e.category !== category) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.keywords.some((k) => k.toLowerCase().includes(q)) ||
        e.char.includes(q)
      );
    });
  }, [query, category]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, category]);

  const safeIndex = Math.min(selectedIndex, Math.max(0, filtered.length - 1));

  useEffect(() => {
    btnRefs.current[safeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [safeIndex, filtered.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('[role="dialog"]')) return;
      if (el && el.tagName === 'TEXTAREA') return;
      if (el && el.tagName === 'INPUT' && el.getAttribute('data-palette-search') !== 'true') return;
      if (filtered.length === 0) return;

      const cols = window.innerWidth >= 640 ? 6 : 4;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % filtered.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + filtered.length) % filtered.length);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(filtered.length - 1, i + cols));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(0, i - cols));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const target = filtered[safeIndex];
        if (target) onCopyEmoji(target);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filtered, onCopyEmoji, safeIndex]);

  return (
    <div className="flex flex-col h-[390px]">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200/80 dark:border-slate-800/80 overflow-x-auto">
        <div className="flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/70 p-0.5 rounded-lg shrink-0">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <span className="hidden sm:inline text-[11px] text-slate-400 whitespace-nowrap shrink-0">
          方向键选择 · ↵ 插入
        </span>
      </div>

      <div className="flex-1 overflow-y-auto palette-scroll p-3">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">没有匹配的符号</div>
        ) : (
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {filtered.map((emoji, idx) => {
              const isSelected = idx === safeIndex;
              return (
                <button
                  key={`${emoji.char}-${emoji.name}`}
                  ref={(node) => {
                    btnRefs.current[idx] = node;
                  }}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => onCopyEmoji(emoji)}
                  aria-label={`选择 ${emoji.name}`}
                  aria-selected={isSelected}
                  className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-200/90 ring-1 ring-slate-400/70 dark:bg-slate-800 dark:ring-slate-600'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <span className="text-2xl leading-none">{emoji.char}</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-full">
                    {emoji.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
