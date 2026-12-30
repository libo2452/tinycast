import React, { useState } from 'react';
import {
  Calculator,
  Code2,
  FileText,
  Folder,
  Globe,
  Pencil,
  Plus,
  Settings,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  APP_ICON_KEYS,
  AppIconKey,
  CustomAppDraft,
  CustomAppRecord,
  resolveCustomAppPath,
  validateCustomAppDraft,
} from '../core/apps';
import { formatHotkeyForPlatform, ResolvedPlatform } from '../core/platform';
import { AppEntry } from '../data/defaults';

interface AppsManagerPanelProps {
  builtInApps: AppEntry[];
  customApps: CustomAppRecord[];
  appHotkeys: Record<string, string>;
  resolvedPlatform: ResolvedPlatform;
  onAddCustomApp: (record: Omit<CustomAppRecord, 'id'>) => void;
  onUpdateCustomApp: (id: string, record: Omit<CustomAppRecord, 'id'>) => void;
  onDeleteCustomApp: (id: string) => void;
  onGoToHotkeys: () => void;
}

const EMPTY_DRAFT: CustomAppDraft = {
  name: '',
  category: '效率工具',
  windowsPath: '',
  macosPath: '',
  iconKey: 'code',
};

const ICON_LABELS: Record<AppIconKey, string> = {
  code: '代码',
  terminal: '终端',
  globe: '网页',
  folder: '文件夹',
  settings: '设置',
  file: '文档',
  calculator: '计算',
  sparkles: 'AI',
};

function SmallAppIcon({ iconKey }: { iconKey: AppIconKey }) {
  const cls = 'w-3.5 h-3.5 text-slate-600 dark:text-slate-300';
  switch (iconKey) {
    case 'code':
      return <Code2 className={cls} />;
    case 'terminal':
      return <Terminal className={cls} />;
    case 'globe':
      return <Globe className={cls} />;
    case 'folder':
      return <Folder className={cls} />;
    case 'settings':
      return <Settings className={cls} />;
    case 'calculator':
      return <Calculator className={cls} />;
    case 'sparkles':
      return <Sparkles className={cls} />;
    default:
      return <FileText className={cls} />;
  }
}

export function AppsManagerPanel({
  builtInApps,
  customApps,
  appHotkeys,
  resolvedPlatform,
  onAddCustomApp,
  onUpdateCustomApp,
  onDeleteCustomApp,
  onGoToHotkeys,
}: AppsManagerPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CustomAppDraft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);

  const openAdd = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (app: CustomAppRecord) => {
    setEditingId(app.id);
    setDraft({
      name: app.name,
      category: app.category,
      windowsPath: app.windowsPath,
      macosPath: app.macosPath,
      iconKey: app.iconKey,
    });
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateCustomAppDraft(draft);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    if (editingId) {
      onUpdateCustomApp(editingId, res.record);
    } else {
      onAddCustomApp(res.record);
    }
    setFormOpen(false);
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
  };

  return (
    <div className="space-y-4">
      {/* Header action row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800/70">
        <div>
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
            应用启动列表（内置 {builtInApps.length} · 自定义 {customApps.length}）
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            新增的自定义应用会同步出现在主搜索面板、置顶列表与「快捷键」绑定页面。
          </p>
        </div>
        <button
          type="button"
          onClick={formOpen ? () => setFormOpen(false) : openAdd}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
        >
          {formOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{formOpen ? '收起表单' : '新增应用'}</span>
        </button>
      </div>

      {/* Inline Add / Edit Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl p-3.5 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {editingId ? '编辑自定义应用' : '添加自定义应用'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                应用名称 *
              </span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="例如：Notion"
                className="w-full h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-400"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                分类
              </span>
              <input
                type="text"
                value={draft.category}
                onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
                placeholder="例如：效率工具"
                className="w-full h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-400"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Windows 路径 / 命令
              </span>
              <input
                type="text"
                value={draft.windowsPath}
                onChange={(e) => setDraft((d) => ({ ...d, windowsPath: e.target.value }))}
                placeholder="例如：C:\Apps\Notion.exe 或 notion.exe"
                className="w-full h-8 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-400"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                macOS 路径 / 应用名
              </span>
              <input
                type="text"
                value={draft.macosPath}
                onChange={(e) => setDraft((d) => ({ ...d, macosPath: e.target.value }))}
                placeholder="例如：/Applications/Notion.app"
                className="w-full h-8 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-400"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">图标</span>
              {APP_ICON_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, iconKey: key }))}
                  title={ICON_LABELS[key]}
                  aria-label={`选择图标 ${ICON_LABELS[key]}`}
                  className={`w-7 h-7 inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                    draft.iconKey === key
                      ? 'bg-slate-200 border-slate-400 dark:bg-slate-800 dark:border-slate-500'
                      : 'bg-white border-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:hover:bg-slate-800'
                  }`}
                >
                  <SmallAppIcon iconKey={key} />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingId(null);
                  setError(null);
                }}
                className="h-8 px-3 rounded-lg text-xs text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="h-8 px-3.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
              >
                {editingId ? '保存修改' : '确认添加'}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400">{error}</p>
          )}
        </form>
      )}

      {/* Custom Apps Section */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            自定义应用（{customApps.length}）
          </p>
          <button
            type="button"
            onClick={onGoToHotkeys}
            className="text-[11px] text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
          >
            前往绑定快捷键 →
          </button>
        </div>

        {customApps.length === 0 ? (
          <div className="rounded-xl px-4 py-4 text-center text-[11px] text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800">
            暂无自定义应用，点击右上角「新增应用」添加常用软件或 `.app` / `.exe` 路径。
          </div>
        ) : (
          <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            {customApps.map((app) => {
              const hotkey = appHotkeys[app.id];
              const resolvedPath = resolveCustomAppPath(app, resolvedPlatform);
              return (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 bg-white/70 dark:bg-slate-900/50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 inline-flex items-center justify-center shrink-0">
                      <SmallAppIcon iconKey={app.iconKey} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {app.name}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {app.category}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {resolvedPath}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {hotkey && (
                      <span className="px-1.5 h-5 inline-flex items-center rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-300 mr-1">
                        {formatHotkeyForPlatform(hotkey, resolvedPlatform)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(app)}
                      aria-label={`编辑应用 ${app.name}`}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomApp(app.id)}
                      aria-label={`删除应用 ${app.name}`}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Built-in Apps Summary */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          内置系统应用（随当前平台自动切换路径）
        </p>
        <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60 border-t border-slate-200/70 dark:border-slate-800/70">
          {builtInApps.map((app) => (
            <div key={app.id} className="flex items-center justify-between gap-3 py-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <SmallAppIcon iconKey={app.iconKey} />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {app.name}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {app.path}
                  </p>
                </div>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                {appHotkeys[app.id]
                  ? formatHotkeyForPlatform(appHotkeys[app.id], resolvedPlatform)
                  : app.category}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
