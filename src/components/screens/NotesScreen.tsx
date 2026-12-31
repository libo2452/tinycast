import React, { useEffect, useMemo, useState } from 'react';
import { Columns2, Download, Eye, Pencil, Pin, Plus, Trash2 } from 'lucide-react';
import { NoteRecord } from '../../data/defaults';
import { MarkdownView } from '../MarkdownView';

type NoteViewMode = 'edit' | 'split' | 'preview';

interface NotesScreenProps {
  query: string;
  notes: NoteRecord[];
  onCreate: () => void;
  onUpdate: (id: string, patch: Partial<Pick<NoteRecord, 'title' | 'content'>>) => void;
  onTogglePin: (id: string) => void;
  onExport: (note: NoteRecord) => void;
  onDelete: (id: string) => void;
}

const VIEW_MODES: { id: NoteViewMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'edit', label: '编辑', icon: Pencil },
  { id: 'split', label: '分栏', icon: Columns2 },
  { id: 'preview', label: '预览', icon: Eye },
];

export function NotesScreen({
  query,
  notes,
  onCreate,
  onUpdate,
  onTogglePin,
  onExport,
  onDelete,
}: NotesScreenProps) {
  const [selectedId, setSelectedId] = useState(notes[0]?.id ?? '');
  const [viewMode, setViewMode] = useState<NoteViewMode>('preview');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (!q) return true;
        return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt);
  }, [notes, query]);

  const active = filtered.find((n) => n.id === selectedId) ?? filtered[0] ?? null;

  const handleCreate = () => {
    onCreate();
    setViewMode('edit');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        onCreate();
        setViewMode('edit');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCreate]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 h-[390px]">
      <div className="sm:col-span-4 flex flex-col min-h-0 sm:border-r border-slate-200/80 dark:border-slate-800/80">
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200/80 dark:border-slate-800/80">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
            共 {filtered.length} 条便签
          </span>
          <button
            type="button"
            onClick={handleCreate}
            aria-label="新建便签"
            className="inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto palette-scroll p-2 space-y-1">
          {filtered.map((note) => {
            const isSelected = active?.id === note.id;
            return (
              <button
                key={note.id}
                type="button"
                onClick={() => {
                  setSelectedId(note.id);
                  if (!note.content.trim()) setViewMode('edit');
                }}
                className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-slate-200/85 text-slate-950 dark:bg-slate-800 dark:text-slate-50'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-xs font-medium truncate">{note.title || '无标题便签'}</p>
                  {note.pinned && <Pin className="w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0" />}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {note.content.replace(/[#\-*`>\[\]|]/g, ' ').replace(/\s+/g, ' ').trim() || '空白内容'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="sm:col-span-8 flex flex-col min-h-0 p-3 gap-2">
        {active ? (
          <>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-800/70">
              <input
                type="text"
                value={active.title}
                onChange={(e) => onUpdate(active.id, { title: e.target.value })}
                aria-label="便签标题"
                placeholder="便签标题…"
                className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-slate-900 dark:text-slate-100 outline-none"
              />
              <div
                className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0"
                role="tablist"
                aria-label="便签视图模式"
              >
                {VIEW_MODES.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={viewMode === id}
                    onClick={() => setViewMode(id)}
                    className={`inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      viewMode === id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onTogglePin(active.id)}
                aria-label={active.pinned ? `取消置顶 ${active.title}` : `置顶便签 ${active.title}`}
                title={active.pinned ? '取消置顶' : '置顶便签'}
                className={`w-7 h-7 inline-flex items-center justify-center rounded-md cursor-pointer shrink-0 ${
                  active.pinned
                    ? 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onExport(active)}
                aria-label={`导出 Markdown ${active.title}`}
                title="导出为 .md 文件"
                className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(active.id)}
                aria-label={`删除便签 ${active.title}`}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {viewMode === 'edit' && (
              <textarea
                value={active.content}
                onChange={(e) => onUpdate(active.id, { content: e.target.value })}
                aria-label="便签正文"
                placeholder="支持 Markdown 语法（标题、列表、任务清单、代码块、表格、引用、链接），自动保存到本地…"
                className="flex-1 w-full resize-none bg-transparent text-xs leading-relaxed font-mono text-slate-800 dark:text-slate-200 outline-none palette-scroll"
              />
            )}

            {viewMode === 'preview' && (
              <div className="flex-1 min-h-0 overflow-y-auto palette-scroll pr-1">
                <MarkdownView
                  content={active.content}
                  onChangeContent={(next) => onUpdate(active.id, { content: next })}
                />
              </div>
            )}

            {viewMode === 'split' && (
              <div className="flex-1 min-h-0 flex flex-col gap-2">
                <textarea
                  value={active.content}
                  onChange={(e) => onUpdate(active.id, { content: e.target.value })}
                  aria-label="便签正文"
                  placeholder="输入 Markdown 内容…"
                  className="h-[42%] shrink-0 w-full resize-none bg-slate-50/70 dark:bg-slate-950/40 rounded-lg p-2 border border-slate-200/70 dark:border-slate-800/80 text-xs leading-relaxed font-mono text-slate-800 dark:text-slate-200 outline-none focus:border-slate-400 palette-scroll"
                />
                <div className="flex-1 min-h-0 overflow-y-auto palette-scroll px-1">
                  <MarkdownView
                    content={active.content}
                    onChangeContent={(next) => onUpdate(active.id, { content: next })}
                  />
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-xs text-slate-500 gap-2">
            <span>暂无便签</span>
            <button
              type="button"
              onClick={handleCreate}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
            >
              创建第一条便签
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
