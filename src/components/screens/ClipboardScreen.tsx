import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Copy, FileText, Link2, Pin, Plus, Trash2 } from 'lucide-react';
import { ClipboardItem } from '../../data/defaults';

interface ClipboardScreenProps {
  query: string;
  items: ClipboardItem[];
  pasteBehavior?: 'paste' | 'copy';
  onCopy: (item: ClipboardItem) => void;
  onTogglePin: (id: string) => void;
  onDelete: (id: string) => void;
  onClearUnpinned: () => void;
  onAdd: (content: string, kind: ClipboardItem['kind']) => void;
}

type ClipFilter = 'all' | 'pinned' | 'code' | 'link' | 'text';

function formatRelative(ts: number): string {
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} 小时前`;
  return `${Math.round(diffHr / 24)} 天前`;
}

function KindIcon({ kind }: { kind: ClipboardItem['kind'] }) {
  if (kind === 'code') return <Code2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />;
  if (kind === 'link') return <Link2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />;
  return <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />;
}

export function ClipboardScreen({
  query,
  items,
  pasteBehavior = 'paste',
  onCopy,
  onTogglePin,
  onDelete,
  onClearUnpinned,
  onAdd,
}: ClipboardScreenProps) {
  const [filter, setFilter] = useState<ClipFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(items[0]?.id ?? '');
  const [adding, setAdding] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [draft, setDraft] = useState('');
  const [draftKind, setDraftKind] = useState<ClipboardItem['kind']>('text');
  const [formError, setFormError] = useState('');
  const unpinnedCount = useMemo(() => items.filter((i) => !i.pinned).length, [items]);

  useEffect(() => {
    if (!confirmClear) return;
    const t = window.setTimeout(() => setConfirmClear(false), 3000);
    return () => window.clearTimeout(t);
  }, [confirmClear]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...items]
      .filter((item) => {
        if (filter === 'pinned' && !item.pinned) return false;
        if (filter !== 'all' && filter !== 'pinned' && item.kind !== filter) return false;
        if (!q) return true;
        return item.content.toLowerCase().includes(q) || item.sourceApp.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);
  }, [items, filter, query]);

  const active = filtered.find((i) => i.id === selectedId) ?? filtered[0] ?? null;

  useEffect(() => {
    if (active) {
      itemRefs.current[active.id]?.scrollIntoView({ block: 'nearest' });
    }
  }, [active]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (adding) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest('[role="dialog"]')) return;
      if (el && el.tagName === 'SELECT') return;
      if (el && el.tagName === 'TEXTAREA') return;
      if (el && el.tagName === 'INPUT' && el.getAttribute('data-palette-search') !== 'true') return;
      if (filtered.length === 0) return;

      const curIdx = Math.max(
        0,
        filtered.findIndex((i) => i.id === active?.id)
      );
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedId(filtered[(curIdx + 1) % filtered.length].id);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedId(filtered[(curIdx - 1 + filtered.length) % filtered.length].id);
      } else if (e.key === 'Enter' && active) {
        e.preventDefault();
        onCopy(active);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, adding, filtered, onCopy]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) {
      setFormError('请输入剪贴板内容');
      return;
    }
    onAdd(draft.trim(), draftKind);
    setDraft('');
    setFormError('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col h-[390px]">
      {/* Filter toolbar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200/80 dark:border-slate-800/80 overflow-x-auto">
        <div className="flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/70 p-0.5 rounded-lg shrink-0">
          {(
            [
              ['all', '全部'],
              ['pinned', '已置顶'],
              ['code', '代码'],
              ['link', '链接'],
              ['text', '文本'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filter === id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {unpinnedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                if (!confirmClear) {
                  setConfirmClear(true);
                  return;
                }
                onClearUnpinned();
                setConfirmClear(false);
              }}
              title="保留已置顶记录，清空其他历史"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                confirmClear
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                  : 'text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/30'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{confirmClear ? '确认清空' : '清空'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAdding((v) => !v);
              setFormError('');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{adding ? '收起' : '新增记录'}</span>
          </button>
        </div>
      </div>

      {adding && (
        <form
          onSubmit={handleSubmit}
          className="px-3 py-2.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-900/60 flex flex-col gap-2"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="输入要保存到剪贴板历史的文本或命令…"
              aria-label="新剪贴板内容"
              className="flex-1 h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500"
            />
            <select
              value={draftKind}
              onChange={(e) => setDraftKind(e.target.value as ClipboardItem['kind'])}
              aria-label="剪贴板类型"
              className="h-8 px-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300/80 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              <option value="text">文本</option>
              <option value="code">代码</option>
              <option value="link">链接</option>
            </select>
            <button
              type="submit"
              className="h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
            >
              保存
            </button>
          </div>
          {formError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{formError}</p>}
        </form>
      )}

      {/* Split view */}
      <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 min-h-0">
        <div className="sm:col-span-6 overflow-y-auto palette-scroll p-2 space-y-1 sm:border-r border-slate-200/80 dark:border-slate-800/80">
          {filtered.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">未找到匹配的剪贴板记录</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                尝试清除筛选条件，或点击右上角“新增记录”。
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const isSelected = active?.id === item.id;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    itemRefs.current[item.id] = node;
                  }}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  onDoubleClick={() => onCopy(item)}
                  className={`w-full text-left flex items-start gap-2.5 px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-200/85 text-slate-950 dark:bg-slate-800 dark:text-slate-50'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="mt-0.5">
                    <KindIcon kind={item.kind} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs truncate ${item.kind === 'code' ? 'font-mono' : 'font-medium'}`}>
                      {item.content}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {item.sourceApp} · {formatRelative(item.createdAt)}
                      {item.pinned ? ' · 已置顶' : ''}
                    </p>
                  </div>
                  {item.pinned && <Pin className="w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0 mt-1" />}
                </button>
              );
            })
          )}
        </div>

        <div className="hidden sm:flex sm:col-span-6 flex-col min-h-0 p-3">
          {active ? (
            <>
              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200/70 dark:border-slate-800/70 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="truncate">
                  {active.sourceApp} · {active.content.length} 字符
                </span>
                <span className="tabular-nums whitespace-nowrap shrink-0">
                  {formatRelative(active.createdAt)}
                </span>
              </div>
              <div
                className={`flex-1 overflow-y-auto palette-scroll text-xs leading-relaxed whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200 ${
                  active.kind === 'code' ? 'font-mono' : ''
                }`}
              >
                {active.content}
              </div>
              <div className="pt-3 mt-2 border-t border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onTogglePin(active.id)}
                    aria-label={active.pinned ? `取消置顶` : `置顶此记录`}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>{active.pinned ? '取消置顶' : '置顶'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(active.id)}
                    aria-label="删除此剪贴板记录"
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>删除</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onCopy(active)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{pasteBehavior === 'paste' ? '粘贴回窗口' : '复制内容'}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
              选择左侧记录以预览
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
