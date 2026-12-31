import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { expandQuicklinkUrl } from '../../core/snippets';
import { QuicklinkRecord } from '../../data/defaults';

interface QuicklinksScreenProps {
  query: string;
  quicklinks: QuicklinkRecord[];
  onLaunch: (url: string, name: string) => void;
  onAdd: (ql: Omit<QuicklinkRecord, 'id'>) => void;
  onDelete: (id: string) => void;
}

export function QuicklinksScreen({
  query,
  quicklinks,
  onLaunch,
  onAdd,
  onDelete,
}: QuicklinksScreenProps) {
  const [argsById, setArgsById] = useState<Record<string, string>>({});
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [keyword, setKeyword] = useState('');
  const [urlTemplate, setUrlTemplate] = useState('');
  const [error, setError] = useState('');
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const argInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return quicklinks;
    return quicklinks.filter(
      (ql) =>
        ql.name.toLowerCase().includes(q) ||
        ql.keyword.toLowerCase().includes(q) ||
        ql.urlTemplate.toLowerCase().includes(q)
    );
  }, [quicklinks, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const active = filtered[Math.min(selectedIndex, Math.max(0, filtered.length - 1))] ?? null;

  useEffect(() => {
    if (active) {
      rowRefs.current[active.id]?.scrollIntoView({ block: 'nearest' });
    }
  }, [active]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (adding) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest('[role="dialog"]')) return;
      if (el && el.tagName === 'TEXTAREA') return;
      if (el && el.tagName === 'INPUT' && el.getAttribute('data-palette-search') !== 'true') return;
      if (filtered.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % filtered.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + filtered.length) % filtered.length);
      } else if (e.key === 'Enter' && active) {
        e.preventDefault();
        const arg = argsById[active.id] ?? '';
        if (active.needsArg && !arg.trim()) {
          argInputRefs.current[active.id]?.focus();
        } else {
          onLaunch(expandQuicklinkUrl(active.urlTemplate, arg), active.name);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, adding, argsById, filtered, onLaunch]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !urlTemplate.trim()) {
      setError('请填写名称和链接模板');
      return;
    }
    const cleanUrl = urlTemplate.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      setError('链接须以 https:// 或 http:// 开头');
      return;
    }
    onAdd({
      name: name.trim(),
      keyword: keyword.trim() || name.trim().toLowerCase().slice(0, 6),
      urlTemplate: cleanUrl,
      needsArg: cleanUrl.includes('{query}') || cleanUrl.includes('{argument}'),
    });
    setName('');
    setKeyword('');
    setUrlTemplate('');
    setError('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col h-[390px]">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800/80">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          使用 <span className="font-mono">{'{query}'}</span> 定义带参数的快捷链接
        </span>
        <button
          type="button"
          onClick={() => {
            setAdding((v) => !v);
            setError('');
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{adding ? '收起' : '添加链接'}</span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleCreate}
          className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-900/60 space-y-2"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="名称"
              aria-label="链接名称"
              className="h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="关键词（如 doc）"
              aria-label="链接关键词"
              className="h-8 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={urlTemplate}
              onChange={(e) => setUrlTemplate(e.target.value)}
              placeholder="https://example.com/?q={query}"
              aria-label="链接模板"
              className="h-8 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-rose-600 dark:text-rose-400">{error}</span>
            <button
              type="submit"
              className="h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
            >
              保存链接
            </button>
          </div>
        </form>
      )}

      <div className="flex-1 overflow-y-auto palette-scroll p-2 space-y-1.5">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">没有匹配的快捷链接</div>
        ) : (
          filtered.map((ql, idx) => {
            const arg = argsById[ql.id] ?? '';
            const resolved = expandQuicklinkUrl(ql.urlTemplate, arg);
            const isSelected = active?.id === ql.id;
            return (
              <div
                key={ql.id}
                ref={(node) => {
                  rowRefs.current[ql.id] = node;
                }}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 rounded-lg transition-colors ${
                  isSelected
                    ? 'bg-slate-200/80 dark:bg-slate-800/90'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-medium text-slate-900 dark:text-slate-100">{ql.name}</span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{ql.keyword}</span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {ql.urlTemplate}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {ql.needsArg && (
                    <input
                      ref={(node) => {
                        argInputRefs.current[ql.id] = node;
                      }}
                      type="text"
                      value={arg}
                      onFocus={() => setSelectedIndex(idx)}
                      onChange={(e) => setArgsById((prev) => ({ ...prev, [ql.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          onLaunch(resolved, ql.name);
                        }
                      }}
                      placeholder="输入参数并回车…"
                      aria-label={`${ql.name} 参数`}
                      className="w-28 sm:w-36 h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onLaunch(resolved, ql.name)}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>打开</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(ql.id)}
                    aria-label={`删除 ${ql.name}`}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
