import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  ClipboardList,
  Code2,
  CornerDownLeft,
  FileJson,
  FileText,
  Folder,
  Globe,
  GripHorizontal,
  HelpCircle,
  Languages,
  LayoutGrid,
  Link2,
  Monitor,
  Moon,
  Pin,
  RotateCcw,
  Search,
  Settings,
  Smile,
  Sparkles,
  Sun,
  Terminal,
  Timer,
  Type,
  Zap,
} from 'lucide-react';
import { tauriBridge, isTauriRuntime } from '../bridge/tauriBridge';
import { AISettings, getActiveAIModelLabel } from '../core/aiConfig';
import { evaluateQuery } from '../core/calculator';
import {
  clampPaletteOffset,
  clampPaletteSize,
  DEFAULT_PALETTE_SIZE,
  PaletteOffset,
  PaletteSize,
  partitionPinnedItems,
} from '../core/paletteWindow';
import { formatHotkeyForPlatform, ResolvedPlatform } from '../core/platform';
import { matchInlineQuicklink, rankSearchItems, SearchableItem } from '../core/search';
import { expandQuicklinkUrl, SnippetRecord } from '../core/snippets';
import { WindowLayoutAction } from '../core/windowLayout';
import {
  AIMessage,
  AppEntry,
  ClipboardItem,
  EmojiEntry,
  NoteRecord,
  PaletteScreen,
  QuicklinkRecord,
  SettingsTab,
  TinycastSettings,
} from '../data/defaults';
import {
  formatMenuBarBadge,
  PomodoroConfig,
  PomodoroIntervalType,
  PomodoroSessionRecord,
  PomodoroState,
} from '../core/pomodoro';
import { TranslationRecord } from '../core/translate';
import { KeyCap } from './KeyCap';
import { AIScreen } from './screens/AIScreen';
import { ClipboardScreen } from './screens/ClipboardScreen';
import { EmojiScreen } from './screens/EmojiScreen';
import { NotesScreen } from './screens/NotesScreen';
import { PomodoroScreen } from './screens/PomodoroScreen';
import { QuicklinksScreen } from './screens/QuicklinksScreen';
import { SnippetsScreen } from './screens/SnippetsScreen';
import { TranslateScreen } from './screens/TranslateScreen';
import { WindowsScreen } from './screens/WindowsScreen';

interface RootRow extends SearchableItem {
  group: '核心工具' | '窗口布局' | '应用' | '快捷链接' | '系统';
  hint?: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  screen: PaletteScreen;
  query: string;
  settings: TinycastSettings;
  resolvedTheme: 'light' | 'dark';
  resolvedPlatform: ResolvedPlatform;
  apps: AppEntry[];
  clipboard: ClipboardItem[];
  snippets: SnippetRecord[];
  quicklinks: QuicklinkRecord[];
  notes: NoteRecord[];
  aiMessages: AIMessage[];
  pendingAIPrompt: string | null;
  activeWindowTitle: string;
  toast: string | null;
  onChangeQuery: (q: string) => void;
  onNavigate: (screen: PaletteScreen) => void;
  onAskAIWithQuery: (prompt: string) => void;
  onConsumePendingAIPrompt: () => void;
  onUpdateAIMessages: (updater: (prev: AIMessage[]) => AIMessage[]) => void;
  onUpdateAISettings: (patch: Partial<AISettings>) => void;
  onOpenSettings: (tab?: SettingsTab) => void;
  onCycleTheme: () => void;
  onToggleAlwaysOnTop: () => void;
  onChangePaletteOffset: (offset: PaletteOffset) => void;
  onChangePaletteSize: (size: PaletteSize) => void;
  onResetPaletteOffset: () => void;
  onTogglePinCommand: (id: string) => void;
  onLaunchApp: (app: AppEntry) => void;
  onCopyText: (text: string, label: string) => void;
  onCopyClipboard: (item: ClipboardItem) => void;
  onTogglePinClipboard: (id: string) => void;
  onDeleteClipboard: (id: string) => void;
  onClearClipboardUnpinned: () => void;
  onAddClipboard: (content: string, kind: ClipboardItem['kind']) => void;
  onAddSnippet: (s: Omit<SnippetRecord, 'id'>) => void;
  onDeleteSnippet: (id: string) => void;
  onCopySnippet: (s: SnippetRecord) => void;
  onApplyWindowLayout: (action: WindowLayoutAction) => void;
  onLaunchQuicklink: (url: string, name: string) => void;
  onAddQuicklink: (ql: Omit<QuicklinkRecord, 'id'>) => void;
  onDeleteQuicklink: (id: string) => void;
  onCreateNote: () => void;
  onSaveAINote: (title: string, content: string) => void;
  onUpdateNote: (id: string, patch: Partial<Pick<NoteRecord, 'title' | 'content'>>) => void;
  onTogglePinNote: (id: string) => void;
  onExportNote: (note: NoteRecord) => void;
  onDeleteNote: (id: string) => void;
  onCopyEmoji: (emoji: EmojiEntry) => void;
  onRecordUsage: (id: string) => void;
  // Pomodoro
  pomodoroState: PomodoroState;
  pomodoroHistory: PomodoroSessionRecord[];
  onPomodoroStart: (options?: { type?: PomodoroIntervalType; durationMinutes?: number; label?: string }) => void;
  onPomodoroPause: () => void;
  onPomodoroResume: () => void;
  onPomodoroStop: () => void;
  onPomodoroSkipNext: () => void;
  onPomodoroUpdateLabel: (label: string) => void;
  onPomodoroUpdateConfig: (patch: Partial<PomodoroConfig>) => void;
  onPomodoroClearHistory: () => void;
  // Translate
  pendingTranslateText: string | null;
  translationHistory: TranslationRecord[];
  onConsumePendingTranslateText: () => void;
  onAddTranslationHistory: (record: TranslationRecord) => void;
  onClearTranslationHistory: () => void;
  onOutputTranslatedText: (text: string, label: string, options?: { forcePaste?: boolean }) => void;
  onSaveTranslationAsSnippet: (snippet: Omit<SnippetRecord, 'id'>) => void;
  onTriggerTranslateSelection: () => void;
}

function AppGlyph({ iconKey }: { iconKey: AppEntry['iconKey'] }) {
  const cls = 'w-4 h-4 text-slate-600 dark:text-slate-300';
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

const SCREEN_TITLES: Record<PaletteScreen, { title: string; placeholder: string }> = {
  root: { title: '搜索', placeholder: '搜索应用、命令、布局、输入算式，或按 Tab 问 AI…' },
  ai: { title: 'Quick AI', placeholder: '在下方输入框继续提问或追问…' },
  translate: { title: 'AI 翻译', placeholder: '输入待翻译文本，或用快捷键划词翻译…' },
  pomodoro: { title: '番茄计时', placeholder: '输入本次专注任务名称，回车开始计时…' },
  clipboard: { title: '剪贴板历史', placeholder: '搜索剪贴板内容或来源应用…' },
  snippets: { title: '文本片段', placeholder: '搜索片段名称或触发词…' },
  windows: { title: '窗口管理', placeholder: '搜索分屏布局（如 left / half / max）…' },
  quicklinks: { title: '快捷链接', placeholder: '搜索链接名称或关键词…' },
  notes: { title: 'Markdown 便签', placeholder: '筛选便签标题或正文…' },
  emoji: { title: 'Emoji 与符号', placeholder: '搜索 emoji 名称或关键词…' },
};

export function CommandPalette({
  open,
  screen,
  query,
  settings,
  resolvedTheme,
  resolvedPlatform,
  apps,
  clipboard,
  snippets,
  quicklinks,
  notes,
  aiMessages,
  pendingAIPrompt,
  activeWindowTitle,
  toast,
  onChangeQuery,
  onNavigate,
  onAskAIWithQuery,
  onConsumePendingAIPrompt,
  onUpdateAIMessages,
  onUpdateAISettings,
  onOpenSettings,
  onCycleTheme,
  onToggleAlwaysOnTop,
  onChangePaletteOffset,
  onChangePaletteSize,
  onResetPaletteOffset,
  onTogglePinCommand,
  onLaunchApp,
  onCopyText,
  onCopyClipboard,
  onTogglePinClipboard,
  onDeleteClipboard,
  onClearClipboardUnpinned,
  onAddClipboard,
  onAddSnippet,
  onDeleteSnippet,
  onCopySnippet,
  onApplyWindowLayout,
  onLaunchQuicklink,
  onAddQuicklink,
  onDeleteQuicklink,
  onCreateNote,
  onSaveAINote,
  onUpdateNote,
  onTogglePinNote,
  onExportNote,
  onDeleteNote,
  onCopyEmoji,
  onRecordUsage,
  pomodoroState,
  pomodoroHistory,
  onPomodoroStart,
  onPomodoroPause,
  onPomodoroResume,
  onPomodoroStop,
  onPomodoroSkipNext,
  onPomodoroUpdateLabel,
  onPomodoroUpdateConfig,
  onPomodoroClearHistory,
  pendingTranslateText,
  translationHistory,
  onConsumePendingTranslateText,
  onAddTranslationHistory,
  onClearTranslationHistory,
  onOutputTranslatedText,
  onSaveTranslationAsSnippet,
  onTriggerTranslateSelection,
}: CommandPaletteProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (open && screen !== 'ai') {
      window.requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open, screen]);

  const handlePaletteDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.button !== 0) return;

    if (isTauriRuntime()) {
      void tauriBridge.startWindowDrag();
      return;
    }

    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = settings.paletteOffset.x;
    const origY = settings.paletteOffset.y;
    const rect = panelRef.current?.getBoundingClientRect();
    const paletteWidth = rect?.width ?? 740;
    const paletteHeight = rect?.height ?? 480;
    const isMac = resolvedPlatform === 'macos';
    const baseTop = isMac ? (window.innerWidth >= 640 ? 80 : 48) : window.innerWidth >= 640 ? 56 : 16;

    setIsDragging(true);
    const onMove = (ev: PointerEvent) => {
      const next = clampPaletteOffset(
        {
          x: origX + (ev.clientX - startX),
          y: origY + (ev.clientY - startY),
        },
        {
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          paletteWidth,
          paletteHeight,
          topInset: isMac ? 28 : 0,
          bottomInset: isMac ? 0 : 48,
          baseTop,
          margin: 12,
        }
      );
      onChangePaletteOffset(next);
    };
    const onUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handlePaletteResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = settings.paletteSize.width;
    const origH = settings.paletteSize.height;
    setIsDragging(true);

    const onMove = (ev: PointerEvent) => {
      const next = clampPaletteSize(
        {
          width: origW + (ev.clientX - startX) * 2,
          height: origH + (ev.clientY - startY),
        },
        window.innerWidth,
        window.innerHeight
      );
      onChangePaletteSize(next);
    };
    const onUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const calcResult = useMemo(
    () => (screen === 'root' ? evaluateQuery(query) : null),
    [screen, query]
  );

  const inlineQuicklink = useMemo(
    () => (screen === 'root' ? matchInlineQuicklink(query, quicklinks) : null),
    [screen, query, quicklinks]
  );

  const inlineQuicklinkUrl = useMemo(
    () =>
      inlineQuicklink
        ? expandQuicklinkUrl(inlineQuicklink.quicklink.urlTemplate, inlineQuicklink.arg)
        : '',
    [inlineQuicklink]
  );

  const rootRows = useMemo<RootRow[]>(() => {
    const themeLabel =
      settings.theme === 'system'
        ? `跟随系统 (${resolvedTheme === 'dark' ? '深色' : '浅色'})`
        : settings.theme === 'dark'
        ? '深色'
        : '浅色';

    const base: RootRow[] = [
      {
        id: 'cmd-ai',
        title: 'Quick AI',
        subtitle: `当前模型：${getActiveAIModelLabel(settings.ai).name} · 提问、翻译与代码助手`,
        keywords: ['ai', 'ask', 'chat', 'translate', 'summarize', 'openai', 'deepseek', '问答', '翻译', '总结'],
        group: '核心工具',
        shortcut: 'Tab',
        categoryWeight: 50,
        icon: <Sparkles className="w-4 h-4 text-slate-700 dark:text-slate-200" />,
        run: () => onNavigate('ai'),
      },
      {
        id: 'cmd-translate',
        title: 'AI Translate · 翻译与划词',
        subtitle: '调用当前通用模型进行多语言翻译，支持划词抓取',
        keywords: ['translate', 'translation', 'dictionary', 'selection', '翻译', '划词', '中译英', '英译中'],
        group: '核心工具',
        shortcut: settings.hotkeys.translateSelection,
        categoryWeight: 46,
        icon: <Languages className="w-4 h-4 text-slate-700 dark:text-slate-200" />,
        run: () => onTriggerTranslateSelection(),
      },
      {
        id: 'cmd-pomodoro',
        title: 'Pomodoro · 番茄计时',
        subtitle: formatMenuBarBadge(pomodoroState) || `专注 ${settings.pomodoro.focusMinutes}m · 短休 ${settings.pomodoro.shortBreakMinutes}m · 长休 ${settings.pomodoro.longBreakMinutes}m`,
        keywords: ['pomodoro', 'timer', 'focus', 'break', 'clock', '番茄', '计时', '专注', '倒计时', '休息'],
        group: '核心工具',
        hint: pomodoroState.status === 'running' ? '进行中' : pomodoroState.status === 'paused' ? '已暂停' : '命令',
        categoryWeight: 44,
        icon: <Timer className="w-4 h-4 text-slate-700 dark:text-slate-200" />,
        run: () => onNavigate('pomodoro'),
      },
      {
        id: 'cmd-clipboard',
        title: 'Clipboard History',
        subtitle: `查看并搜索 ${clipboard.length} 条记录`,
        keywords: ['clipboard', 'paste', 'copy', '剪贴板', '历史'],
        group: '核心工具',
        hint: '命令',
        shortcut: settings.hotkeys.clipboardHistory,
        categoryWeight: 40,
        icon: <ClipboardList className="w-4 h-4 text-slate-700 dark:text-slate-200" />,
        run: () => onNavigate('clipboard'),
      },
      {
        id: 'cmd-windows',
        title: 'Window Management',
        subtitle: `调整「${activeWindowTitle}」分屏与大小`,
        keywords: ['window', 'tile', 'snap', 'layout', 'split', '窗口', '分屏'],
        group: '核心工具',
        hint: '命令',
        categoryWeight: 38,
        icon: <LayoutGrid className="w-4 h-4 text-slate-700 dark:text-slate-200" />,
        run: () => onNavigate('windows'),
      },
      {
        id: 'cmd-snippets',
        title: 'Snippets',
        subtitle: `${snippets.length} 个文本展开模板 · 含实时测试区`,
        keywords: ['snippet', 'expand', 'template', '片段', '模板'],
        group: '核心工具',
        hint: '命令',
        categoryWeight: 36,
        icon: <Type className="w-4 h-4 text-slate-700 dark:text-slate-200" />,
        run: () => onNavigate('snippets'),
      },
      {
        id: 'cmd-notes',
        title: 'Quick Notes',
        subtitle: `${notes.length} 条本地 Markdown 便签`,
        keywords: ['note', 'markdown', 'scratchpad', '便签', '笔记'],
        group: '核心工具',
        hint: '命令',
        shortcut: settings.hotkeys.openNotes,
        categoryWeight: 34,
        icon: <FileText className="w-4 h-4 text-slate-700 dark:text-slate-200" />,
        run: () => onNavigate('notes'),
      },
      {
        id: 'cmd-quicklinks',
        title: 'Quicklinks',
        subtitle: `${quicklinks.length} 个带参数快捷链接`,
        keywords: ['link', 'search', 'url', '快捷链接', '搜索'],
        group: '核心工具',
        hint: '命令',
        categoryWeight: 32,
        icon: <Link2 className="w-4 h-4 text-slate-700 dark:text-slate-200" />,
        run: () => onNavigate('quicklinks'),
      },
      {
        id: 'cmd-emoji',
        title: 'Emoji & Symbols',
        subtitle: '检索并复制常用表情与键盘符号',
        keywords: ['emoji', 'symbol', 'icon', '表情', '符号'],
        group: '核心工具',
        hint: '命令',
        categoryWeight: 30,
        icon: <Smile className="w-4 h-4 text-slate-700 dark:text-slate-200" />,
        run: () => onNavigate('emoji'),
      },
      {
        id: 'win-left',
        title: 'Snap Window Left Half',
        subtitle: '快速将当前窗口贴靠左半屏',
        keywords: ['left half', 'snap left', '左半屏', '分屏'],
        group: '窗口布局',
        shortcut: settings.hotkeys.windowLeftHalf,
        categoryWeight: 20,
        icon: <LayoutGrid className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        run: () => onApplyWindowLayout('left-half'),
      },
      {
        id: 'win-right',
        title: 'Snap Window Right Half',
        subtitle: '快速将当前窗口贴靠右半屏',
        keywords: ['right half', 'snap right', '右半屏', '分屏'],
        group: '窗口布局',
        shortcut: settings.hotkeys.windowRightHalf,
        categoryWeight: 19,
        icon: <LayoutGrid className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        run: () => onApplyWindowLayout('right-half'),
      },
      {
        id: 'win-max',
        title: 'Maximize Window',
        subtitle: '铺满桌面可用工作区',
        keywords: ['maximize', 'full screen', '最大化'],
        group: '窗口布局',
        shortcut: settings.hotkeys.windowMaximize,
        categoryWeight: 18,
        icon: <LayoutGrid className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        run: () => onApplyWindowLayout('maximize'),
      },
      {
        id: 'win-center',
        title: 'Center Window',
        subtitle: '居中显示当前窗口',
        keywords: ['center', '居中'],
        group: '窗口布局',
        categoryWeight: 17,
        icon: <LayoutGrid className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        run: () => onApplyWindowLayout('center'),
      },
    ];

    for (const app of apps) {
      const boundHotkey = settings.appHotkeys[app.id];
      base.push({
        id: app.id,
        title: app.name,
        subtitle: app.path,
        keywords: [app.category, app.path, boundHotkey || ''],
        group: '应用',
        hint: '应用',
        shortcut: boundHotkey || undefined,
        categoryWeight: 10,
        icon: <AppGlyph iconKey={app.iconKey} />,
        run: () => {
          onRecordUsage(app.id);
          onLaunchApp(app);
        },
      });
    }

    for (const ql of quicklinks) {
      base.push({
        id: ql.id,
        title: ql.name,
        subtitle: ql.urlTemplate,
        keywords: [ql.keyword, 'quicklink', 'open', '快捷链接', '打开'],
        group: '快捷链接',
        hint: ql.needsArg ? `${ql.keyword} 空格 + 参数` : '直接打开',
        categoryWeight: 8,
        icon: <Link2 className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        run: () => {
          onRecordUsage(ql.id);
          if (!ql.needsArg) {
            onLaunchQuicklink(ql.urlTemplate, ql.name);
          } else {
            onNavigate('quicklinks');
          }
        },
      });
    }

    base.push(
      {
        id: 'sys-ai-settings',
        title: 'AI Model Settings',
        subtitle: '配置通用模型（OpenAI 兼容）、参数与角色预设',
        keywords: ['ai', 'model', 'openai', 'deepseek', 'prompt', '模型', '提示词'],
        group: '系统',
        hint: 'AI',
        categoryWeight: 8,
        icon: <Sparkles className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        run: () => onOpenSettings('ai'),
      },
      {
        id: 'sys-import-export',
        title: 'Import / Export Config',
        subtitle: '导出备份或导入 Raycast JSON 配置',
        keywords: ['import', 'export', 'raycast', 'backup', 'config', 'json', '导入', '导出', '备份'],
        group: '系统',
        hint: '配置',
        categoryWeight: 7,
        icon: <FileJson className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        run: () => onOpenSettings('data'),
      },
      {
        id: 'sys-theme',
        title: 'Cycle Appearance Theme',
        subtitle: `当前：${themeLabel}（点击切换：跟随系统 / 浅色 / 深色）`,
        keywords: ['theme', 'dark', 'light', 'system', 'appearance', '主题', '深色', '浅色', '系统'],
        group: '系统',
        hint: '系统',
        categoryWeight: 5,
        icon:
          settings.theme === 'system' ? (
            <Monitor className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          ) : settings.theme === 'dark' ? (
            <Moon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          ) : (
            <Sun className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          ),
        run: onCycleTheme,
      },
      {
        id: 'sys-apps',
        title: 'Manage Custom Apps · 应用管理',
        subtitle: '新增、编辑或删除自定义 Windows / macOS 启动应用',
        keywords: ['apps', 'custom', 'launch', 'add app', '应用', '自定义', '添加'],
        group: '系统',
        hint: '应用',
        categoryWeight: 7,
        icon: <Code2 className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        run: () => onOpenSettings('apps'),
      },
      {
        id: 'sys-guide',
        title: 'Platform Usage Guide · 使用指引',
        subtitle: '查看 Windows、macOS 与 Web 预览的安装、权限与拖动置顶说明',
        keywords: ['guide', 'help', 'docs', 'usage', 'macos', 'windows', '使用', '指引', '帮助', '教程'],
        group: '系统',
        hint: '指引',
        categoryWeight: 6,
        icon: <HelpCircle className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        run: () => onOpenSettings('guide'),
      },
      {
        id: 'sys-settings',
        title: 'Tinycast Settings',
        subtitle: '配置热键、外观、导入导出与 Tauri 2 构建指南',
        keywords: ['settings', 'preferences', 'hotkey', 'tauri', '设置', '快捷键'],
        group: '系统',
        shortcut: settings.hotkeys.openSettings,
        categoryWeight: 4,
        icon: <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        run: () => onOpenSettings('general'),
      }
    );

    return base;
  }, [
    activeWindowTitle,
    apps,
    clipboard.length,
    notes.length,
    onApplyWindowLayout,
    onCycleTheme,
    onLaunchApp,
    onLaunchQuicklink,
    onNavigate,
    onOpenSettings,
    onRecordUsage,
    onTriggerTranslateSelection,
    pomodoroState,
    quicklinks,
    resolvedTheme,
    settings.hotkeys.clipboardHistory,
    settings.hotkeys.openNotes,
    settings.hotkeys.openSettings,
    settings.hotkeys.translateSelection,
    settings.hotkeys.windowLeftHalf,
    settings.hotkeys.windowMaximize,
    settings.hotkeys.windowRightHalf,
    settings.appHotkeys,
    settings.ai,
    settings.pomodoro.focusMinutes,
    settings.pomodoro.longBreakMinutes,
    settings.pomodoro.shortBreakMinutes,
    settings.theme,
    snippets.length,
  ]);

  const rankedRows = useMemo(
    () => rankSearchItems(rootRows, query, settings.usageStats),
    [rootRows, query, settings.usageStats]
  );
  const pinnedSet = useMemo(() => new Set(settings.pinnedIds), [settings.pinnedIds]);

  const grouped = useMemo(() => {
    const items = rankedRows.map((m) => m.item);
    if (query.trim()) {
      return items.length > 0 ? [{ label: '最佳匹配', rows: items }] : [];
    }
    const { pinned, rest } = partitionPinnedItems(items, settings.pinnedIds);
    const sections: { label: string; rows: RootRow[] }[] = [];
    if (pinned.length > 0) {
      sections.push({ label: '已置顶', rows: pinned });
    }
    for (const label of ['核心工具', '窗口布局', '应用', '快捷链接', '系统'] as const) {
      const rows = rest.filter((r) => r.group === label);
      if (rows.length > 0) {
        sections.push({ label, rows });
      }
    }
    return sections;
  }, [query, rankedRows, settings.pinnedIds]);

  const flatRows = useMemo(() => grouped.flatMap((g) => g.rows), [grouped]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, screen]);

  useEffect(() => {
    if (screen !== 'root') return;
    const row = flatRows[selectedIndex];
    if (row) {
      rowRefs.current[row.id]?.scrollIntoView({ block: 'nearest' });
    }
  }, [flatRows, screen, selectedIndex]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (screen !== 'root') return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (query.trim()) {
        onAskAIWithQuery(query.trim());
      } else {
        onNavigate('ai');
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatRows.length === 0) return;
      setSelectedIndex((i) => (i + 1) % flatRows.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatRows.length === 0) return;
      setSelectedIndex((i) => (i - 1 + flatRows.length) % flatRows.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (inlineQuicklink) {
        onRecordUsage(inlineQuicklink.quicklink.id);
        onLaunchQuicklink(inlineQuicklinkUrl, inlineQuicklink.quicklink.name);
        return;
      }
      if (calcResult) {
        onCopyText(String(calcResult.result), `已复制计算结果：${calcResult.result}`);
        return;
      }
      const target = flatRows[selectedIndex];
      if (target) {
        onRecordUsage(target.id);
        target.run();
      }
    }
  };

  if (!open) return null;

  const isNative = isTauriRuntime();
  const isMoved = !isNative && (settings.paletteOffset.x !== 0 || settings.paletteOffset.y !== 0);
  const isResized =
    !isNative &&
    (settings.paletteSize.width !== DEFAULT_PALETTE_SIZE.width ||
      settings.paletteSize.height !== DEFAULT_PALETTE_SIZE.height);
  const useFixedHeight = screen === 'root' && !(calcResult && grouped.length === 0);
  let runningIndex = -1;

  return (
    <section
      ref={panelRef}
      aria-label="Tinycast 命令面板"
      data-testid="command-palette"
      data-pinned={settings.paletteAlwaysOnTop ? 'true' : 'false'}
      style={
        isNative
          ? { width: '100%', height: '100%' }
          : {
              transform: `translate3d(${settings.paletteOffset.x}px, ${settings.paletteOffset.y}px, 0)`,
              width: `min(${settings.paletteSize.width}px, 100%)`,
              height: useFixedHeight ? `${settings.paletteSize.height}px` : undefined,
            }
      }
      className={`${
        isDragging || isNative ? '' : 'animate-palette-in'
      } relative pointer-events-auto rounded-2xl overflow-hidden flex flex-col bg-white/95 dark:bg-slate-900/94 backdrop-blur-2xl border border-slate-300/80 dark:border-slate-700/80 ${
        isNative ? '' : 'shadow-[0_24px_60px_-16px_rgba(15,23,42,0.38)]'
      }`}
    >
      {/* Window Drag & Pin Chrome Strip */}
      <div
        data-testid="palette-drag-handle"
        onPointerDown={handlePaletteDragStart}
        onDoubleClick={() => {
          if (!isNative) onResetPaletteOffset();
        }}
        title={isNative ? '按住拖动窗口位置' : '按住拖动面板位置，双击回到居中位置'}
        className="flex items-center justify-between gap-3 px-3.5 h-8 border-b border-slate-200/70 dark:border-slate-800/70 bg-slate-50/75 dark:bg-slate-950/55 cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-slate-500 dark:text-slate-400">
          <GripHorizontal className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
          <span className="font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
            Tinycast Mini
          </span>
          <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500 truncate">
            {isNative ? '拖动移动' : '拖动移动 · 双击居中'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(isMoved || isResized) && (
            <button
              type="button"
              onClick={onResetPaletteOffset}
              aria-label="重置面板位置与尺寸"
              title="回到默认居中位置与尺寸"
              className="inline-flex items-center gap-1 h-5 px-1.5 rounded-md text-[11px] text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>复位</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleAlwaysOnTop}
            aria-label={settings.paletteAlwaysOnTop ? '取消置顶面板' : '置顶面板'}
            aria-pressed={settings.paletteAlwaysOnTop}
            title={
              settings.paletteAlwaysOnTop
                ? '已置顶：不会随失焦或执行动作自动收起（点击取消）'
                : '置顶面板：保持悬浮，不随失焦或执行动作收起'
            }
            className={`inline-flex items-center gap-1 h-5 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              settings.paletteAlwaysOnTop
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Pin className="w-3 h-3" />
            <span>{settings.paletteAlwaysOnTop ? '已置顶' : '置顶'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSettings('guide')}
            aria-label="打开使用指引"
            title="跨平台使用指引（Windows / macOS / Web）"
            className="w-5 h-5 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center gap-3 px-4 h-14 border-b border-slate-200/80 dark:border-slate-800/80">
        {screen !== 'root' ? (
          <button
            type="button"
            onClick={() => onNavigate('root')}
            aria-label="返回主搜索"
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        ) : (
          <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        )}

        <input
          ref={inputRef}
          data-palette-search="true"
          type="text"
          value={query}
          onChange={(e) => onChangeQuery(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder={SCREEN_TITLES[screen].placeholder}
          aria-label={SCREEN_TITLES[screen].title}
          autoComplete="off"
          spellCheck={false}
          className="flex-1 bg-transparent text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none min-w-0"
        />

        {screen === 'root' && (
          <button
            type="button"
            onClick={() => (query.trim() ? onAskAIWithQuery(query.trim()) : onNavigate('ai'))}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{query.trim() ? '问 AI' : 'AI 模式'}</span>
          </button>
        )}

        {screen !== 'root' && (
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            {SCREEN_TITLES[screen].title}
          </span>
        )}

        {query && screen === 'root' && (
          <button
            type="button"
            onClick={() => {
              onChangeQuery('');
              inputRef.current?.focus();
            }}
            className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 px-1.5 py-0.5 rounded cursor-pointer whitespace-nowrap shrink-0"
          >
            清空
          </button>
        )}
      </div>

      {/* Inline Quicklink Argument Runner */}
      {screen === 'root' && inlineQuicklink && (
        <button
          type="button"
          data-testid="inline-quicklink-result"
          onClick={() => {
            onRecordUsage(inlineQuicklink.quicklink.id);
            onLaunchQuicklink(inlineQuicklinkUrl, inlineQuicklink.quicklink.name);
          }}
          className="w-full text-left px-4 py-3 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-100/90 dark:bg-slate-800/75 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shrink-0">
                <Link2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-slate-950 dark:text-white truncate">
                  在 {inlineQuicklink.quicklink.name} 中打开「{inlineQuicklink.arg}」
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {inlineQuicklinkUrl}
                </div>
              </div>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 shrink-0 whitespace-nowrap">
              <CornerDownLeft className="w-3 h-3" />
              <span>立即打开</span>
            </div>
          </div>
        </button>
      )}

      {/* Inline Instant Calculator Panel */}
      {screen === 'root' && calcResult && !inlineQuicklink && (
        <button
          type="button"
          data-testid="calculator-result"
          onClick={() => onCopyText(String(calcResult.result), `已复制计算结果：${calcResult.result}`)}
          className="w-full text-left px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/90 dark:bg-slate-950/60 hover:bg-slate-100/90 dark:hover:bg-slate-950/80 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                {calcResult.expression}
              </div>
              <div className="text-2xl font-display font-semibold tracking-tight text-slate-950 dark:text-white tabular-nums mt-0.5">
                {calcResult.result}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{calcResult.note}</div>
              <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                <CornerDownLeft className="w-3 h-3" />
                <span>复制</span>
              </div>
            </div>
          </div>
        </button>
      )}

      {/* Active View Body */}
      {screen === 'root' && (
        <div
          className={`${calcResult && grouped.length === 0 ? 'h-auto py-3' : 'flex-1 min-h-0'} overflow-y-auto palette-scroll p-2`}
          role="listbox"
          aria-label="命令结果"
        >
          {grouped.length === 0 && calcResult ? (
            <div className="px-2.5 space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                更多计算示例（点击填入）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['100 km to mi', '32 f to c', '200 usd to cny', '2 gb to mb', '0xff to dec', 'today + 14 days'].map(
                  (expr) => (
                    <button
                      key={expr}
                      type="button"
                      onClick={() => onChangeQuery(expr)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      {expr}
                    </button>
                  )
                )}
              </div>
            </div>
          ) : grouped.length === 0 && !calcResult ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 gap-3">
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  未找到与“{query}”匹配的命令
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  可直接按 <span className="font-mono">Tab</span> 或点击下方按钮向 Quick AI 提问
                </p>
              </div>
              <button
                type="button"
                onClick={() => onAskAIWithQuery(query.trim())}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>向 AI 提问：{query.trim().slice(0, 24)}</span>
              </button>
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.label} className="mb-2 last:mb-0">
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.rows.map((row) => {
                    runningIndex += 1;
                    const idx = runningIndex;
                    const isSelected = !calcResult && idx === selectedIndex;
                    const isPinned = pinnedSet.has(row.id);
                    return (
                      <div
                        key={`${group.label}-${row.id}`}
                        ref={(node) => {
                          rowRefs.current[row.id] = node;
                        }}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`group flex items-center gap-1 pr-1.5 rounded-xl transition-colors ${
                          isSelected && !inlineQuicklink
                            ? 'bg-slate-200/85 text-slate-950 dark:bg-slate-800/95 dark:text-white'
                            : 'text-slate-800 hover:bg-slate-100/90 dark:text-slate-200 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onRecordUsage(row.id);
                            row.run();
                          }}
                          className="flex-1 min-w-0 flex items-center justify-between gap-3 pl-2.5 pr-1 h-11 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/60 shrink-0">
                              {row.icon}
                            </div>
                            <div className="min-w-0 flex items-baseline gap-2">
                              <span className="text-[13px] font-medium truncate">{row.title}</span>
                              {row.subtitle && (
                                <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[280px]">
                                  {row.subtitle}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {row.shortcut ? (
                              <KeyCap>{formatHotkeyForPlatform(row.shortcut, resolvedPlatform)}</KeyCap>
                            ) : row.hint ? (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {row.hint}
                              </span>
                            ) : null}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onTogglePinCommand(row.id)}
                          aria-label={isPinned ? `取消置顶 ${row.title}` : `置顶 ${row.title}`}
                          aria-pressed={isPinned}
                          title={isPinned ? '从「已置顶」移除' : '置顶到顶部'}
                          className={`w-7 h-7 inline-flex items-center justify-center rounded-lg shrink-0 transition-opacity cursor-pointer ${
                            isPinned
                              ? 'text-slate-700 hover:bg-slate-300/60 dark:text-slate-200 dark:hover:bg-slate-700/80 opacity-100'
                              : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200/80 dark:hover:text-slate-100 dark:hover:bg-slate-700/80 opacity-0 group-hover:opacity-100 focus:opacity-100'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {screen === 'ai' && (
        <AIScreen
          query={query}
          messages={aiMessages}
          aiSettings={settings.ai}
          latestClipboard={clipboard[0]?.content ?? ''}
          pendingPrompt={pendingAIPrompt}
          onConsumePendingPrompt={onConsumePendingAIPrompt}
          onUpdateMessages={onUpdateAIMessages}
          onUpdateAISettings={onUpdateAISettings}
          onOpenAISettings={() => onOpenSettings('ai')}
          onCopyText={onCopyText}
          onSaveAsNote={onSaveAINote}
          onSaveAsSnippet={onSaveTranslationAsSnippet}
        />
      )}

      {screen === 'translate' && (
        <TranslateScreen
          query={query}
          aiSettings={settings.ai}
          latestClipboard={clipboard[0]?.content ?? ''}
          resolvedPlatform={resolvedPlatform}
          translateHotkey={settings.hotkeys.translateSelection}
          pasteBehavior={settings.pasteBehavior}
          pendingText={pendingTranslateText}
          history={translationHistory}
          onConsumePendingText={onConsumePendingTranslateText}
          onAddHistory={onAddTranslationHistory}
          onClearHistory={onClearTranslationHistory}
          onOpenAISettings={() => onOpenSettings('ai')}
          onOutputText={onOutputTranslatedText}
          onSaveAsSnippet={onSaveTranslationAsSnippet}
        />
      )}

      {screen === 'pomodoro' && (
        <PomodoroScreen
          query={query}
          config={settings.pomodoro}
          state={pomodoroState}
          history={pomodoroHistory}
          onStart={onPomodoroStart}
          onPause={onPomodoroPause}
          onResume={onPomodoroResume}
          onStop={onPomodoroStop}
          onSkipNext={onPomodoroSkipNext}
          onUpdateLabel={onPomodoroUpdateLabel}
          onUpdateConfig={onPomodoroUpdateConfig}
          onClearHistory={onPomodoroClearHistory}
        />
      )}

      {screen === 'clipboard' && (
        <ClipboardScreen
          query={query}
          items={clipboard}
          pasteBehavior={settings.pasteBehavior}
          onCopy={onCopyClipboard}
          onTogglePin={onTogglePinClipboard}
          onDelete={onDeleteClipboard}
          onClearUnpinned={onClearClipboardUnpinned}
          onAdd={onAddClipboard}
        />
      )}

      {screen === 'snippets' && (
        <SnippetsScreen
          query={query}
          snippets={snippets}
          latestClipboard={clipboard[0]?.content ?? ''}
          pasteBehavior={settings.pasteBehavior}
          onAdd={onAddSnippet}
          onDelete={onDeleteSnippet}
          onCopyExpanded={onCopySnippet}
        />
      )}

      {screen === 'windows' && (
        <WindowsScreen
          query={query}
          activeWindowTitle={activeWindowTitle}
          onApply={onApplyWindowLayout}
        />
      )}

      {screen === 'quicklinks' && (
        <QuicklinksScreen
          query={query}
          quicklinks={quicklinks}
          onLaunch={onLaunchQuicklink}
          onAdd={onAddQuicklink}
          onDelete={onDeleteQuicklink}
        />
      )}

      {screen === 'notes' && (
        <NotesScreen
          query={query}
          notes={notes}
          onCreate={onCreateNote}
          onUpdate={onUpdateNote}
          onTogglePin={onTogglePinNote}
          onExport={onExportNote}
          onDelete={onDeleteNote}
        />
      )}

      {screen === 'emoji' && <EmojiScreen query={query} onCopyEmoji={onCopyEmoji} />}

      {/* Footer Bar */}
      <div className="relative flex items-center justify-between gap-3 px-4 pr-6 h-10 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/75 dark:bg-slate-950/50 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
        <div className="flex items-center gap-2 min-w-0 truncate">
          <Zap className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
          <span className="truncate font-medium text-slate-700 dark:text-slate-300" data-testid="palette-toast">
            {toast || `Tinycast Mini · ${resolvedPlatform === 'macos' ? 'macOS' : 'Windows'} 混合轻量壳`}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>问 AI</span>
            <KeyCap>Tab</KeyCap>
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>{screen === 'root' ? '隐藏' : '返回'}</span>
            <KeyCap>Esc</KeyCap>
          </span>
          <button
            type="button"
            onClick={() => onOpenSettings('general')}
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
          >
            <span>设置</span>
            <KeyCap>{formatHotkeyForPlatform(settings.hotkeys.openSettings, resolvedPlatform)}</KeyCap>
          </button>
        </div>

        {/* Bottom-right resize grip (Web preview only) */}
        {!isNative && (
          <div
            data-testid="palette-resize-handle"
            role="separator"
            aria-orientation="horizontal"
            aria-label="拖动右下角调整面板大小"
            title="拖动调整窗口大小（双击恢复默认尺寸）"
            onPointerDown={handlePaletteResizeStart}
            onDoubleClick={onResetPaletteOffset}
            className="hidden sm:flex absolute right-1 bottom-1 w-4 h-4 items-end justify-end cursor-nwse-resize text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
            </svg>
          </div>
        )}
      </div>
    </section>
  );
}
