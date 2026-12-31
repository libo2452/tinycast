import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import {
  applySnippetAtBufferEnd,
  expandSnippetTemplate,
  SnippetRecord,
} from '../../core/snippets';

interface SnippetsScreenProps {
  query: string;
  snippets: SnippetRecord[];
  latestClipboard: string;
  pasteBehavior?: 'paste' | 'copy';
  onAdd: (snippet: Omit<SnippetRecord, 'id'>) => void;
  onDelete: (id: string) => void;
  onCopyExpanded: (snippet: SnippetRecord) => void;
}

export function SnippetsScreen({
  query,
  snippets,
  latestClipboard,
  pasteBehavior = 'paste',
  onAdd,
  onDelete,
  onCopyExpanded,
}: SnippetsScreenProps) {
  const [testText, setTestText] = useState('');
  const [lastExpanded, setLastExpanded] = useState<string>('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [keyword, setKeyword] = useState('');
  const [template, setTemplate] = useState('');
  const [error, setError] = useState('');
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return snippets;
    return snippets.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.keyword.toLowerCase().includes(q) ||
        s.template.toLowerCase().includes(q)
    );
  }, [snippets, query]);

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
        onCopyExpanded(active);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, adding, filtered, onCopyExpanded]);

  const handleTestChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const match = applySnippetAtBufferEnd(val, snippets, {
      now: new Date(),
      clipboard: latestClipboard || 'https://tinycast.dev',
    });
    if (match) {
      setTestText(match.nextBuffer);
      setLastExpanded(`已展开 ${match.matched.keyword}`);
      if (match.cursorOffset !== null) {
        const pos = match.cursorOffset;
        window.requestAnimationFrame(() => {
          areaRef.current?.setSelectionRange(pos, pos);
        });
      }
      return;
    }
    setTestText(val);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !keyword.trim() || !template.trim()) {
      setError('请完整填写名称、触发关键词和展开模板');
      return;
    }
    onAdd({
      name: name.trim(),
      keyword: keyword.trim(),
      template: template.trim(),
      category: '自定义',
    });
    setName('');
    setKeyword('');
    setTemplate('');
    setError('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col h-[390px]">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200/80 dark:border-slate-800/80">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          支持变量：<span className="font-mono">{'{date}'}</span> · <span className="font-mono">{'{time}'}</span> ·{' '}
          <span className="font-mono">{'{clipboard}'}</span> · <span className="font-mono">{'{cursor}'}</span>
        </p>
        <button
          type="button"
          onClick={() => {
            setAdding((v) => !v);
            setError('');
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{adding ? '收起' : '新建片段'}</span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleCreate}
          className="px-3 py-2.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-900/60 space-y-2"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="片段名称（例如：周报模板）"
              aria-label="片段名称"
              className="h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="触发词（例如：!weekly）"
              aria-label="触发词"
              className="h-8 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              placeholder="展开内容，如：周报 ({date}) - {cursor}"
              aria-label="展开模板"
              className="flex-1 h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
            >
              添加
            </button>
          </div>
          {error && <p className="text-[11px] text-rose-600 dark:text-rose-400">{error}</p>}
        </form>
      )}

      <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 min-h-0">
        <div className="sm:col-span-7 overflow-y-auto palette-scroll p-2 space-y-1 sm:border-r border-slate-200/80 dark:border-slate-800/80">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">没有匹配的文本片段</div>
          ) : (
            filtered.map((snip, idx) => {
              const preview = expandSnippetTemplate(snip.template, {
                now: new Date(),
                clipboard: latestClipboard || 'https://tinycast.dev',
              }).text;
              const isSelected = active?.id === snip.id;
              return (
                <div
                  key={snip.id}
                  ref={(node) => {
                    rowRefs.current[snip.id] = node;
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => setSelectedIndex(idx)}
                  onDoubleClick={() => onCopyExpanded(snip)}
                  className={`flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-200/85 dark:bg-slate-800/95'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {snip.name}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0">
                        {snip.keyword}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                      {preview.replace(/\n/g, ' ↵ ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyExpanded(snip);
                      }}
                      title={pasteBehavior === 'paste' ? '展开并粘贴回窗口' : '复制展开内容'}
                      aria-label={`${pasteBehavior === 'paste' ? '粘贴' : '复制'} ${snip.name}`}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(snip.id);
                      }}
                      aria-label={`删除 ${snip.name}`}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Live expansion test area */}
        <div className="hidden sm:flex sm:col-span-5 flex-col p-3 gap-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="snippet-test-pad" className="font-medium text-slate-800 dark:text-slate-200">
              实时展开测试区
            </label>
            {lastExpanded && (
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400">{lastExpanded}</span>
            )}
          </div>
          <textarea
            id="snippet-test-pad"
            ref={areaRef}
            value={testText}
            onChange={handleTestChange}
            placeholder="在此输入关键词体验实时展开，例如 !date 或 !sig 或 !meeting"
            className="flex-1 w-full resize-none rounded-lg p-2.5 text-xs leading-relaxed bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 outline-none focus:border-slate-400 dark:focus:border-slate-600"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{pasteBehavior === 'paste' ? '↑↓ 选择 · ↵ 粘贴回窗口' : '↑↓ 选择 · ↵ 复制内容'}</span>
            {testText && (
              <button
                type="button"
                onClick={() => {
                  setTestText('');
                  setLastExpanded('');
                }}
                className="text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
              >
                清空
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
