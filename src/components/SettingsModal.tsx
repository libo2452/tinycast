import React, { useEffect, useRef, useState } from 'react';
import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import {
  Clipboard,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileJson,
  HelpCircle,
  Keyboard,
  LayoutGrid,
  Loader2,
  Lock,
  Monitor,
  Moon,
  Sliders,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { CustomAppRecord } from '../core/apps';
import { parseIgnoredAppsInput } from '../core/clipboardFilter';
import {
  buildRaycastCompatibleExport,
  buildTinycastExport,
  parseConfigImport,
  ParsedImportBundle,
} from '../core/configIO';
import {
  decodeUnencryptedRayconfig,
  decryptRayconfig,
  detectRayconfigFormat,
  getRayconfigFormatLabel,
  RayconfigFormat,
} from '../core/rayconfig';
import {
  findHotkeyConflict,
  formatHotkeyEvent,
} from '../core/hotkeys';
import { formatHotkeyForPlatform, ResolvedPlatform } from '../core/platform';
import { SnippetRecord } from '../core/snippets';
import {
  AppEntry,
  ClipboardItem,
  HotkeyBindings,
  NoteRecord,
  QuicklinkRecord,
  SettingsTab,
  TinycastSettings,
} from '../data/defaults';
import { isTauriRuntime, tauriBridge } from '../bridge/tauriBridge';
import { AIModelSettingsPanel } from './AIModelSettingsPanel';
import { AppsManagerPanel } from './AppsManagerPanel';
import { KeyCap } from './KeyCap';
import { PlatformGuidePanel } from './PlatformGuidePanel';

interface SettingsModalProps {
  initialTab?: SettingsTab;
  settings: TinycastSettings;
  resolvedTheme: 'light' | 'dark';
  resolvedPlatform: ResolvedPlatform;
  hostPlatform: ResolvedPlatform;
  apps: AppEntry[];
  builtInApps: AppEntry[];
  customApps: CustomAppRecord[];
  clipboard: ClipboardItem[];
  snippets: SnippetRecord[];
  quicklinks: QuicklinkRecord[];
  notes: NoteRecord[];
  onUpdate: (patch: Partial<TinycastSettings>) => void;
  onUpdateHotkey: (key: keyof HotkeyBindings, value: string) => void;
  onUpdateAppHotkey: (appId: string, value: string) => void;
  onAddCustomApp: (record: Omit<CustomAppRecord, 'id'>) => void;
  onAddCustomApps: (records: Omit<CustomAppRecord, 'id'>[]) => void;
  onUpdateCustomApp: (id: string, record: Omit<CustomAppRecord, 'id'>) => void;
  onDeleteCustomApp: (id: string) => void;
  onToggleHideApp: (id: string) => void;
  onMoveAppOrder: (id: string, direction: 'up' | 'down') => void;
  onSetHiddenAppIds: (ids: string[]) => void;
  onClearUsageStats: () => void;
  onImportBundle: (bundle: ParsedImportBundle, mode: 'merge' | 'replace') => void;
  onResetAll: () => void;
  onClose: () => void;
  hotkeySyncErrors?: Record<string, string>;
  onRecordingChange?: (recording: boolean) => void;
}

const NAV_ITEMS: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'general', label: '常规', icon: Sliders },
  { id: 'apps', label: '应用管理', icon: LayoutGrid },
  { id: 'ai', label: 'AI 模型', icon: Sparkles },
  { id: 'hotkeys', label: '快捷键', icon: Keyboard },
  { id: 'clipboard', label: '剪贴板', icon: Clipboard },
  { id: 'data', label: '导入与导出', icon: FileJson },
  { id: 'guide', label: '使用指引', icon: HelpCircle },
  { id: 'tauri', label: 'Tauri 2 构建', icon: Cpu },
];

const HOTKEY_LABELS: { key: keyof HotkeyBindings; label: string; desc: string }[] = [
  { key: 'togglePalette', label: '唤出命令面板', desc: '全局显示或隐藏主搜索框' },
  { key: 'clipboardHistory', label: '剪贴板历史', desc: '直达剪贴板检索界面' },
  { key: 'translateSelection', label: '划词翻译', desc: '读取当前选中文字并调用 AI 翻译' },
  { key: 'openNotes', label: '快速便签', desc: '直达 Markdown 便签进行记录' },
  { key: 'windowLeftHalf', label: '窗口左半屏', desc: '将当前前台窗口贴靠左侧' },
  { key: 'windowRightHalf', label: '窗口右半屏', desc: '将当前前台窗口贴靠右侧' },
  { key: 'windowMaximize', label: '窗口最大化', desc: '铺满可用工作区（保留间距）' },
  { key: 'openSettings', label: '打开设置', desc: '唤起独立设置面板' },
];

type RecordingTarget =
  | { kind: 'system'; key: keyof HotkeyBindings }
  | { kind: 'app'; appId: string }
  | null;

function triggerDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SettingsModal({
  initialTab = 'general',
  settings,
  resolvedTheme,
  resolvedPlatform,
  hostPlatform,
  apps,
  builtInApps,
  customApps,
  clipboard,
  snippets,
  quicklinks,
  notes,
  onUpdate,
  onUpdateHotkey,
  onUpdateAppHotkey,
  onAddCustomApp,
  onAddCustomApps,
  onUpdateCustomApp,
  onDeleteCustomApp,
  onToggleHideApp,
  onMoveAppOrder,
  onSetHiddenAppIds,
  onClearUsageStats,
  onImportBundle,
  onResetAll,
  onClose,
  hotkeySyncErrors = {},
  onRecordingChange,
}: SettingsModalProps) {
  const [updateStatus, setUpdateStatus] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const checkForUpdates = async () => {
    if (!isTauriRuntime() || checkingUpdate) return;
    setCheckingUpdate(true);
    setUpdateStatus('正在检查更新…');
    try {
      const update = await check();
      if (!update) {
        setUpdateStatus('当前已是最新版本');
        return;
      }
      setUpdateStatus(`发现新版本 ${update.version}，正在下载并安装…`);
      await update.downloadAndInstall();
      setUpdateStatus('更新已安装，正在重启…');
      await relaunch();
    } catch (error) {
      setUpdateStatus(`检查或安装更新失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [recordingTarget, setRecordingTarget] = useState<RecordingTarget>(null);
  const [hotkeyWarning, setHotkeyWarning] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [pasteJson, setPasteJson] = useState('');
  const [importPreview, setImportPreview] = useState<ParsedImportBundle | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importDoneMsg, setImportDoneMsg] = useState<string | null>(null);
  const [pendingEncryptedFile, setPendingEncryptedFile] = useState<{
    name: string;
    bytes: Uint8Array;
    format: RayconfigFormat;
  } | null>(null);
  const [rayconfigPassword, setRayconfigPassword] = useState('');
  const [showRayconfigPassword, setShowRayconfigPassword] = useState(false);
  const [decrypting, setDecrypting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    onRecordingChange?.(Boolean(recordingTarget));
    return () => {
      onRecordingChange?.(false);
    };
  }, [onRecordingChange, recordingTarget]);

  const applyRecordedKey = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    if (!recordingTarget) return;
    const onCaptureKeyDown = (e: KeyboardEvent) => {
      applyRecordedKey.current(e);
    };
    window.addEventListener('keydown', onCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', onCaptureKeyDown, true);
  }, [recordingTarget]);

  const clearPendingEncrypted = () => {
    setPendingEncryptedFile(null);
    setRayconfigPassword('');
    setShowRayconfigPassword(false);
    setDecrypting(false);
  };

  const handleParseText = (raw: string, fileName = '') => {
    setImportDoneMsg(null);
    const res = parseConfigImport(raw, fileName);
    if (!res.ok) {
      setImportPreview(null);
      setImportError(res.error);
      return;
    }
    setImportError(null);
    setImportPreview(res.bundle);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportDoneMsg(null);
    setImportPreview(null);
    setImportError(null);
    clearPendingEncrypted();

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const format = detectRayconfigFormat(bytes);

      const decoded = await decodeUnencryptedRayconfig(bytes);
      if (decoded.ok) {
        handleParseText(decoded.text, file.name);
        return;
      }

      if (decoded.code === 'password-required') {
        setPendingEncryptedFile({ name: file.name, bytes, format });
        return;
      }

      setImportError(decoded.error);
    } catch {
      setImportError('读取文件失败，请重试。');
    }
  };

  const handleDecryptPendingFile = async () => {
    if (!pendingEncryptedFile || !rayconfigPassword) return;
    setDecrypting(true);
    setImportError(null);
    try {
      const decoded = await decryptRayconfig(pendingEncryptedFile.bytes, rayconfigPassword);
      if (!decoded.ok) {
        setImportError(decoded.error);
        return;
      }
      const fileName = pendingEncryptedFile.name;
      clearPendingEncrypted();
      handleParseText(decoded.text, fileName);
    } finally {
      setDecrypting(false);
    }
  };

  const handleConfirmImport = () => {
    if (!importPreview) return;
    onImportBundle(importPreview, importMode);
    setImportDoneMsg(`已成功导入「${importPreview.sourceLabel}」（${importMode === 'merge' ? '合并' : '覆盖'}模式）`);
    setImportPreview(null);
    setPasteJson('');
  };

  const dateStamp = new Date().toISOString().slice(0, 10);

  const isNative = isTauriRuntime();

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center pointer-events-auto ${
        isNative ? 'p-0 bg-transparent' : 'p-4 bg-slate-950/45 backdrop-blur-xs'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Tinycast 设置"
    >
      <div
        className={`w-full overflow-hidden flex flex-col sm:flex-row bg-white/97 dark:bg-slate-900/97 backdrop-blur-xl border border-slate-200 dark:border-slate-700/80 ${
          isNative
            ? 'h-full rounded-2xl'
            : 'animate-palette-in max-w-2xl h-[560px] max-h-[90vh] rounded-2xl shadow-2xl'
        }`}
      >
        {/* Sidebar */}
        <aside className="sm:w-48 shrink-0 p-3 border-b sm:border-b-0 sm:border-r border-slate-200/80 dark:border-slate-800/80 flex sm:flex-col gap-1 overflow-x-auto bg-slate-50/70 dark:bg-slate-950/40">
          <div className="hidden sm:flex items-center justify-between px-2.5 pb-2.5 mb-1 border-b border-slate-200/70 dark:border-slate-800/70">
            <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              设置
            </span>
          </div>
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-slate-200/90 text-slate-950 dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:bg-slate-200/50 dark:text-slate-400 dark:hover:bg-slate-800/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </aside>

        {/* Content */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {NAV_ITEMS.find((n) => n.id === tab)?.label}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭设置"
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto palette-scroll p-5 space-y-5">
            {tab === 'general' && (
              <>
                {isTauriRuntime() && (
                  <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                    <div>
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100">软件更新</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5" role="status">
                        {updateStatus || '检查 GitHub Releases 上的最新版本'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={checkForUpdates}
                      disabled={checkingUpdate}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Download className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-pulse' : ''}`} />
                      检查更新
                    </button>
                  </div>
                )}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">外观主题</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {settings.theme === 'system'
                        ? `跟随系统（当前：${resolvedTheme === 'dark' ? '深色' : '浅色'}）`
                        : '手动固定主题模式'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
                    {(
                      [
                        ['system', '跟随系统', Monitor],
                        ['light', '浅色', Sun],
                        ['dark', '深色', Moon],
                      ] as const
                    ).map(([mode, label, Icon]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdate({ theme: mode })}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          settings.theme === mode
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">平台模式</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {settings.platform === 'auto'
                        ? `自动检测（当前：${hostPlatform === 'macos' ? 'macOS' : 'Windows'}）`
                        : '手动切换桌面外壳、应用路径与快捷键符号'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
                    {(
                      [
                        ['auto', '自动'],
                        ['windows', 'Windows'],
                        ['macos', 'macOS'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdate({ platform: mode })}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          settings.platform === mode
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">窗口分屏间距</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      贴靠屏幕边缘与窗口之间的留白（px）
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={28}
                      step={2}
                      value={settings.windowGap}
                      onChange={(e) => onUpdate({ windowGap: Number(e.target.value) })}
                      aria-label="窗口分屏间距"
                      className="w-28 accent-slate-800 dark:accent-slate-200"
                    />
                    <span className="font-mono text-xs tabular-nums w-9 text-right text-slate-700 dark:text-slate-300">
                      {settings.windowGap}px
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">失焦自动隐藏主面板</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      点击其他窗口时自动收起面板（置顶状态下不会收起）
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.autoHideOnBlur}
                    onClick={() => onUpdate({ autoHideOnBlur: !settings.autoHideOnBlur })}
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      settings.autoHideOnBlur
                        ? 'bg-slate-900 dark:bg-slate-100'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white dark:bg-slate-900 shadow-xs transition-transform ${
                        settings.autoHideOnBlur ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">开机自动启动</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      桌面端登录系统后自动在后台启动（macOS LaunchAgent / Windows Run）
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.autostartEnabled}
                    onClick={() => onUpdate({ autostartEnabled: !settings.autostartEnabled })}
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      settings.autostartEnabled
                        ? 'bg-slate-900 dark:bg-slate-100'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white dark:bg-slate-900 shadow-xs transition-transform ${
                        settings.autostartEnabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">持久化 Quick AI 对话历史</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      重启或刷新后保留最近 60 条对话记录（仅存本地）
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.aiPersistHistory}
                    onClick={() => onUpdate({ aiPersistHistory: !settings.aiPersistHistory })}
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      settings.aiPersistHistory
                        ? 'bg-slate-900 dark:bg-slate-100'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white dark:bg-slate-900 shadow-xs transition-transform ${
                        settings.aiPersistHistory ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">当前运行桥接</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {tauriBridge.runtimeName()}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-600 dark:text-slate-400">IPC v2</span>
                </div>

                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">常用排序记录</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      已记录 {Object.keys(settings.usageStats).length} 项使用频率（高频应用与命令自动靠前）
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={Object.keys(settings.usageStats).length === 0}
                    onClick={onClearUsageStats}
                    className="h-8 px-3 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    清除记录
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">重置本地数据</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      恢复默认的剪贴板、片段、快捷链接与便签示例
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onResetAll}
                    className="h-8 px-3 rounded-lg text-xs font-medium text-rose-600 border border-rose-200 hover:bg-rose-50 dark:text-rose-400 dark:border-rose-900/60 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    恢复默认
                  </button>
                </div>
              </>
            )}

            {tab === 'apps' && (
              <AppsManagerPanel
                builtInApps={builtInApps}
                customApps={customApps}
                hiddenAppIds={settings.hiddenAppIds}
                appOrder={settings.appOrder}
                appHotkeys={settings.appHotkeys}
                resolvedPlatform={resolvedPlatform}
                onAddCustomApp={onAddCustomApp}
                onAddCustomApps={onAddCustomApps}
                onUpdateCustomApp={onUpdateCustomApp}
                onDeleteCustomApp={onDeleteCustomApp}
                onToggleHideApp={onToggleHideApp}
                onMoveAppOrder={onMoveAppOrder}
                onSetHiddenAppIds={onSetHiddenAppIds}
                onGoToHotkeys={() => setTab('hotkeys')}
              />
            )}

            {tab === 'ai' && (
              <AIModelSettingsPanel
                aiSettings={settings.ai}
                onUpdateAI={(patch) =>
                  onUpdate({
                    ai: {
                      ...settings.ai,
                      ...patch,
                    },
                  })
                }
              />
            )}

            {tab === 'hotkeys' && (() => {
              const allEntries = [
                ...HOTKEY_LABELS.map((h) => ({
                  id: `sys:${h.key}`,
                  label: h.label,
                  combo: settings.hotkeys[h.key],
                })),
                ...apps
                  .filter((a) => Boolean(settings.appHotkeys[a.id]))
                  .map((a) => ({
                    id: `app:${a.id}`,
                    label: a.name,
                    combo: settings.appHotkeys[a.id],
                  })),
              ];

              const handleRecordEvent = (
                e: KeyboardEvent,
                target: NonNullable<RecordingTarget>
              ) => {
                e.preventDefault();
                e.stopPropagation();
                if (e.key === 'Escape') {
                  setRecordingTarget(null);
                  setHotkeyWarning(null);
                  return;
                }
                if (
                  target.kind === 'app' &&
                  (e.key === 'Backspace' || e.key === 'Delete') &&
                  !e.ctrlKey &&
                  !e.altKey &&
                  !e.shiftKey &&
                  !e.metaKey
                ) {
                  onUpdateAppHotkey(target.appId, '');
                  setRecordingTarget(null);
                  setHotkeyWarning(null);
                  return;
                }
                const combo = formatHotkeyEvent({
                  key: e.key,
                  code: e.code,
                  ctrlKey: e.ctrlKey,
                  altKey: e.altKey,
                  shiftKey: e.shiftKey,
                  metaKey: e.metaKey,
                });
                if (!combo) return;
                const excludeId = target.kind === 'system' ? `sys:${target.key}` : `app:${target.appId}`;
                const conflict = findHotkeyConflict(combo, allEntries, excludeId);
                if (conflict) {
                  setHotkeyWarning(
                    `快捷键「${formatHotkeyForPlatform(combo, resolvedPlatform)}」已被「${conflict.label}」占用，请更换或先清除原绑定。`
                  );
                  return;
                }
                setHotkeyWarning(null);
                if (target.kind === 'system') {
                  onUpdateHotkey(target.key, combo);
                } else {
                  onUpdateAppHotkey(target.appId, combo);
                }
                setRecordingTarget(null);
              };

              applyRecordedKey.current = (ev: KeyboardEvent) => {
                if (recordingTarget) {
                  handleRecordEvent(ev, recordingTarget);
                }
              };

              return (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      点击右侧按键后按下组合键即可更新（Esc 取消，应用快捷键按 Backspace 可清除；Windows / macOS 均通过 tauri-plugin-global-shortcut 同步）。
                    </p>
                    {hotkeyWarning && (
                      <div className="rounded-lg px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60">
                        {hotkeyWarning}
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 pb-1.5">
                      系统快捷键
                    </p>
                    <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60 border-t border-slate-200/70 dark:border-slate-800/70">
                      {HOTKEY_LABELS.map(({ key, label, desc }) => {
                        const isRecording =
                          recordingTarget?.kind === 'system' && recordingTarget.key === key;
                        const syncError = hotkeySyncErrors[`sys:${key}`];
                        return (
                          <div
                            key={key}
                            className="flex items-center justify-between gap-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-900 dark:text-slate-100">{label}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">{desc}</p>
                              {syncError && (
                                <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                                  {syncError}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                data-hotkey-recorder={isRecording ? 'true' : undefined}
                                onClick={() => {
                                  setHotkeyWarning(null);
                                  setRecordingTarget(isRecording ? null : { kind: 'system', key });
                                }}
                                className={`h-7 px-2.5 rounded-lg text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                                  isRecording
                                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                    : syncError
                                    ? 'bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                                }`}
                              >
                                {isRecording
                                  ? '按下组合键…'
                                  : formatHotkeyForPlatform(settings.hotkeys[key], resolvedPlatform)}
                              </button>
                              <span className="w-7 h-7 shrink-0" aria-hidden="true" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 pb-1.5">
                      应用打开快捷键
                    </p>
                    <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60 border-t border-slate-200/70 dark:border-slate-800/70">
                      {apps.map((app) => {
                        const combo = settings.appHotkeys[app.id] || '';
                        const isRecording =
                          recordingTarget?.kind === 'app' && recordingTarget.appId === app.id;
                        const syncError = hotkeySyncErrors[`app:${app.id}`];
                        return (
                          <div
                            key={app.id}
                            className="flex items-center justify-between gap-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                                {app.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {app.category} · {app.path}
                              </p>
                              {syncError && (
                                <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                                  {syncError}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                data-hotkey-recorder={isRecording ? 'true' : undefined}
                                aria-label={`设置 ${app.name} 快捷键`}
                                onClick={() => {
                                  setHotkeyWarning(null);
                                  setRecordingTarget(
                                    isRecording ? null : { kind: 'app', appId: app.id }
                                  );
                                }}
                                className={`h-7 px-2.5 rounded-lg text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                                  isRecording
                                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                    : syncError
                                    ? 'bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                    : combo
                                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                                    : 'border border-dashed border-slate-300 text-slate-500 hover:text-slate-900 hover:border-slate-400 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                                }`}
                              >
                                {isRecording
                                  ? '按下组合键…'
                                  : combo
                                  ? formatHotkeyForPlatform(combo, resolvedPlatform)
                                  : '设置快捷键'}
                              </button>
                              {combo && !isRecording ? (
                                <button
                                  type="button"
                                  aria-label={`清除 ${app.name} 快捷键`}
                                  onClick={() => {
                                    setHotkeyWarning(null);
                                    onUpdateAppHotkey(app.id, '');
                                  }}
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <span className="w-7 h-7 shrink-0" aria-hidden="true" />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            {tab === 'clipboard' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">回车默认动作</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      适用于剪贴板历史、文本片段与 Emoji（macOS 自动粘贴需辅助功能权限）
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
                    {(
                      [
                        ['paste', '粘贴回窗口'],
                        ['copy', '仅复制'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdate({ pasteBehavior: mode })}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          settings.pasteBehavior === mode
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">后台监听系统剪贴板</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      桌面端自动记录新复制的文本、代码与链接（自动去重）
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.clipboardWatcherEnabled}
                    onClick={() =>
                      onUpdate({ clipboardWatcherEnabled: !settings.clipboardWatcherEnabled })
                    }
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      settings.clipboardWatcherEnabled
                        ? 'bg-slate-900 dark:bg-slate-100'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white dark:bg-slate-900 shadow-xs transition-transform ${
                        settings.clipboardWatcherEnabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">忽略敏感密钥内容</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      自动跳过 API Key、私钥和长 Bearer Token，避免明文写入剪贴板历史
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.clipboardIgnoreSecrets}
                    onClick={() =>
                      onUpdate({ clipboardIgnoreSecrets: !settings.clipboardIgnoreSecrets })
                    }
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      settings.clipboardIgnoreSecrets
                        ? 'bg-slate-900 dark:bg-slate-100'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white dark:bg-slate-900 shadow-xs transition-transform ${
                        settings.clipboardIgnoreSecrets ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-1.5 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">忽略的应用列表（隐私保护）</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    来自以下应用的复制内容不会记录（逗号分隔，不区分大小写）
                  </p>
                  <input
                    type="text"
                    value={settings.clipboardIgnoredApps.join(', ')}
                    onChange={(e) =>
                      onUpdate({ clipboardIgnoredApps: parseIgnoredAppsInput(e.target.value) })
                    }
                    aria-label="忽略剪贴板来源应用"
                    placeholder="1password, bitwarden, keepassxc, keychain"
                    className="w-full h-8 px-2.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-400"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">最大保留条数</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      已置顶记录不受上限清理影响
                    </p>
                  </div>
                  <select
                    value={settings.maxClipboardItems}
                    onChange={(e) => onUpdate({ maxClipboardItems: Number(e.target.value) })}
                    aria-label="最大剪贴板条数"
                    className="h-8 px-2.5 rounded-lg text-xs bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700"
                  >
                    <option value={50}>50 条</option>
                    <option value={100}>100 条</option>
                    <option value={250}>250 条</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">执行动作后隐藏面板</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      打开应用、布局窗口或复制结果后自动收起命令面板
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.autoCloseOnRun}
                    onClick={() => onUpdate({ autoCloseOnRun: !settings.autoCloseOnRun })}
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      settings.autoCloseOnRun ? 'bg-slate-900 dark:bg-slate-100' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white dark:bg-slate-900 shadow-xs transition-transform ${
                        settings.autoCloseOnRun ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            )}

            {tab === 'data' && (
              <div className="space-y-4">
                {/* Export section */}
                <div className="pb-4 border-b border-slate-200/70 dark:border-slate-800/70 space-y-2.5">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">导出配置</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      当前包含：{snippets.length} 个片段 · {quicklinks.length} 个快捷链接 · {clipboard.length} 条剪贴板 · {notes.length} 条便签
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const json = buildTinycastExport({
                          settings,
                          clipboard,
                          snippets,
                          quicklinks,
                          notes,
                        });
                        triggerDownload(`tinycast-mini-backup-${dateStamp}.json`, json);
                      }}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>导出 Tinycast JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const json = buildRaycastCompatibleExport({ snippets, quicklinks });
                        triggerDownload(`tinycast-raycast-export-${dateStamp}.json`, json);
                      }}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border border-slate-300 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>导出 Raycast 兼容 JSON</span>
                    </button>
                  </div>
                </div>

                {/* Import section */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        导入配置（支持 Tinycast & Raycast 导出格式）
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        支持加密的 Raycast <code className="font-mono">.rayconfig</code>（本地密码解密，兼容 RAYCFG3 与旧版格式）、未加密 gzip 配置、Snippets/Quicklinks JSON 及本应用备份。
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileRef}
                        type="file"
                        accept=".json,.rayconfig,application/json"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border border-slate-300 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>选择文件导入</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setImportMode('merge')}
                        className={`px-2 py-1 rounded-md font-medium cursor-pointer ${
                          importMode === 'merge'
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        合并
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportMode('replace')}
                        className={`px-2 py-1 rounded-md font-medium cursor-pointer ${
                          importMode === 'replace'
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        覆盖
                      </button>
                    </div>
                  </div>

                  <textarea
                    value={pasteJson}
                    onChange={(e) => setPasteJson(e.target.value)}
                    placeholder='或直接粘贴 Raycast / Tinycast JSON，例如：[{"name":"Google","link":"https://google.com/search?q={argument}"}]'
                    aria-label="粘贴配置 JSON"
                    rows={2}
                    className="w-full rounded-xl p-2.5 text-[11px] font-mono bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 outline-none focus:border-slate-400"
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleParseText(pasteJson)}
                      disabled={!pasteJson.trim()}
                      className="h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-200 text-slate-800 hover:bg-slate-300 disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      解析粘贴内容
                    </button>
                  </div>

                  {pendingEncryptedFile && (
                    <div className="rounded-xl p-3 bg-slate-100/90 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Lock className="w-3.5 h-3.5 shrink-0 text-slate-700 dark:text-slate-300" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {pendingEncryptedFile.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {getRayconfigFormatLabel(pendingEncryptedFile.format)} · 解密完全在本地完成，密码不会保存或上传
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            clearPendingEncrypted();
                            setImportError(null);
                          }}
                          aria-label="取消解锁"
                          className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200 dark:hover:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1 min-w-0">
                          <input
                            type={showRayconfigPassword ? 'text' : 'password'}
                            value={rayconfigPassword}
                            onChange={(e) => setRayconfigPassword(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && rayconfigPassword && !decrypting) {
                                e.preventDefault();
                                void handleDecryptPendingFile();
                              }
                            }}
                            placeholder="输入 Raycast 导出密码"
                            aria-label="Raycast 导出密码"
                            autoFocus
                            className="w-full h-8 pl-2.5 pr-8 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRayconfigPassword((v) => !v)}
                            aria-label={showRayconfigPassword ? '隐藏密码' : '显示密码'}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showRayconfigPassword ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDecryptPendingFile()}
                          disabled={!rayconfigPassword || decrypting}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
                        >
                          {decrypting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{decrypting ? '解密中…' : '解密并预览'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {importError && (
                    <div className="rounded-xl px-3 py-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60">
                      {importError}
                    </div>
                  )}

                  {importDoneMsg && (
                    <div className="rounded-xl px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60">
                      {importDoneMsg}
                    </div>
                  )}

                  {importPreview && (
                    <div className="rounded-xl p-3 bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          已识别：{importPreview.sourceLabel}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          模式：{importMode === 'merge' ? '合并现有数据' : '覆盖对应项'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        {[
                          importPreview.snippets ? `片段 ${importPreview.snippets.length} 条` : null,
                          importPreview.quicklinks ? `快捷链接 ${importPreview.quicklinks.length} 条` : null,
                          importPreview.clipboard ? `剪贴板 ${importPreview.clipboard.length} 条` : null,
                          importPreview.notes ? `便签 ${importPreview.notes.length} 条` : null,
                          importPreview.settings ? '应用设置' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {importPreview.warnings.map((w, i) => (
                        <p key={i} className="text-[11px] text-amber-700 dark:text-amber-300">
                          {w}
                        </p>
                      ))}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleConfirmImport}
                          className="h-7 px-3 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
                        >
                          确认导入
                        </button>
                        <button
                          type="button"
                          onClick={() => setImportPreview(null)}
                          className="h-7 px-2.5 rounded-lg text-xs text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'guide' && (
              <PlatformGuidePanel
                resolvedPlatform={resolvedPlatform}
                hotkeys={settings.hotkeys}
              />
            )}

            {tab === 'tauri' && (
              <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300">
                <p className="leading-relaxed">
                  本项目采用 <strong>Tauri 2 + Rust + React</strong> 跨平台混合轻量壳架构，已同时适配{' '}
                  <strong>Windows</strong> 与 <strong>macOS</strong>（代码位于{' '}
                  <code className="font-mono">src-tauri/</code>）。
                </p>

                <div className="rounded-xl p-3.5 bg-slate-100/80 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 font-mono text-[11px] leading-relaxed space-y-1">
                  <div>src/core/apps.ts — 自定义跨平台应用校验、路径映射与持久化</div>
                  <div>src-tauri/src/lib.rs — 系统托盘菜单、Accessory 模式与窗口置顶</div>
                  <div>src-tauri/src/commands/ai.rs — 原生 HTTPS AI 流式请求与开机自启</div>
                  <div>src-tauri/src/commands/clipboard.rs — 剪贴板监听与密码管理器隐私过滤</div>
                  <div>src-tauri/src/commands/hotkeys.rs — 动态全局热键同步与动作分发</div>
                  <div>src-tauri/src/commands/launcher.rs — 系统应用自动扫描与启动（Win / macOS）</div>
                  <div>src-tauri/src/commands/window_mgr.rs — Win32 DWM / macOS 辅助功能贴靠</div>
                  <div>tauri.conf.json — 输出 .msi / .exe (Win) 与 .dmg / .app (macOS)</div>
                </div>

                <div className="space-y-1.5">
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    Windows / macOS 本机运行与打包（推荐 Node.js 22.14.0 LTS）
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    最低要求 Node.js 20.19.0 或 &gt;=22.12.0；打包前可运行 npm run check:icons 自检全套 PNG / ICNS / ICO 图标资源。独立桌面端使用系统环境变量或应用目录 .env 中的 CUSTOM_AI_API_KEY。
                  </p>
                  <div className="rounded-xl p-3.5 bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto">
                    <div>npm install</div>
                    <div>npm run check:icons</div>
                    <div>npx tauri dev</div>
                    <div>npx tauri build</div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    macOS（12.0+）：打包产物位于 src-tauri/target/release/bundle/dmg/ 与 macos/；窗口分屏需在「系统设置 → 隐私与安全性 → 辅助功能」授予权限。未签名应用若提示无法打开，可执行 xattr -cr &quot;/Applications/Tinycast Mini.app&quot;。
                  </p>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>提示：按</span>
                  <KeyCap>Esc</KeyCap>
                  <span>关闭设置并返回命令面板。</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
