import { AISettings, DEFAULT_AI_SETTINGS } from '../core/aiConfig';
import { CustomAppRecord } from '../core/apps';
import { DEFAULT_IGNORED_CLIPBOARD_APPS } from '../core/clipboardFilter';
import { DEFAULT_PALETTE_SIZE } from '../core/paletteWindow';
import { TargetPlatform } from '../core/platform';
import { DEFAULT_POMODORO_CONFIG, PomodoroConfig } from '../core/pomodoro';
import { UsageStatsMap } from '../core/search';
import { SnippetRecord } from '../core/snippets';
import { Rect } from '../core/windowLayout';

export type PaletteScreen =
  | 'root'
  | 'ai'
  | 'translate'
  | 'pomodoro'
  | 'clipboard'
  | 'snippets'
  | 'windows'
  | 'quicklinks'
  | 'notes'
  | 'emoji';

export type SettingsTab = 'general' | 'apps' | 'ai' | 'hotkeys' | 'clipboard' | 'data' | 'guide' | 'tauri';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

export interface AppEntry {
  id: string;
  name: string;
  category: string;
  path: string;
  shortcut?: string;
  iconKey: 'code' | 'terminal' | 'globe' | 'folder' | 'settings' | 'file' | 'calculator' | 'sparkles';
}

export interface ClipboardItem {
  id: string;
  content: string;
  kind: 'text' | 'code' | 'link';
  sourceApp: string;
  pinned: boolean;
  createdAt: number;
}

export interface QuicklinkRecord {
  id: string;
  name: string;
  keyword: string;
  urlTemplate: string;
  needsArg: boolean;
}

export interface NoteRecord {
  id: string;
  title: string;
  content: string;
  pinned?: boolean;
  updatedAt: number;
}

export interface SimulatedWindow {
  id: string;
  title: string;
  app: string;
  frame: Rect;
  previousFrame?: Rect;
  pinned?: boolean;
  contentLines: string[];
}

export interface HotkeyBindings {
  togglePalette: string;
  clipboardHistory: string;
  translateSelection: string;
  openNotes: string;
  windowLeftHalf: string;
  windowRightHalf: string;
  windowMaximize: string;
  openSettings: string;
}

export interface TinycastSettings {
  theme: ThemeMode;
  platform: TargetPlatform;
  windowGap: number;
  maxClipboardItems: number;
  autoCloseOnRun: boolean;
  autoHideOnBlur: boolean;
  autostartEnabled: boolean;
  pasteBehavior: 'paste' | 'copy';
  clipboardWatcherEnabled: boolean;
  clipboardIgnoreSecrets: boolean;
  clipboardIgnoredApps: string[];
  paletteAlwaysOnTop: boolean;
  paletteOffset: { x: number; y: number };
  paletteSize: { width: number; height: number };
  pinnedIds: string[];
  hiddenAppIds: string[];
  appOrder: string[];
  usageStats: UsageStatsMap;
  customApps: CustomAppRecord[];
  hotkeys: HotkeyBindings;
  appHotkeys: Record<string, string>;
  ai: AISettings;
  aiPersistHistory: boolean;
  pomodoro: PomodoroConfig;
}

export interface EmojiEntry {
  char: string;
  name: string;
  category: '常用' | '表情' | '物体' | '符号';
  keywords: string[];
}

export const DEFAULT_SETTINGS: TinycastSettings = {
  theme: 'system',
  platform: 'auto',
  windowGap: 12,
  maxClipboardItems: 100,
  autoCloseOnRun: false,
  autoHideOnBlur: true,
  autostartEnabled: false,
  pasteBehavior: 'paste',
  clipboardWatcherEnabled: true,
  clipboardIgnoreSecrets: true,
  clipboardIgnoredApps: [...DEFAULT_IGNORED_CLIPBOARD_APPS],
  paletteAlwaysOnTop: false,
  paletteOffset: { x: 0, y: 0 },
  paletteSize: { ...DEFAULT_PALETTE_SIZE },
  pinnedIds: ['cmd-ai', 'cmd-clipboard'],
  hiddenAppIds: [],
  appOrder: [],
  usageStats: {},
  customApps: [],
  hotkeys: {
    togglePalette: 'Alt+Space',
    clipboardHistory: 'Alt+V',
    translateSelection: 'Alt+Shift+D',
    openNotes: 'Alt+Shift+N',
    windowLeftHalf: 'Win+Alt+Left',
    windowRightHalf: 'Win+Alt+Right',
    windowMaximize: 'Win+Alt+Enter',
    openSettings: 'Ctrl+,',
  },
  appHotkeys: {
    'app-vscode': 'Alt+Shift+C',
    'app-terminal': 'Alt+Shift+T',
    'app-edge': 'Alt+Shift+B',
  },
  ai: DEFAULT_AI_SETTINGS,
  aiPersistHistory: true,
  pomodoro: DEFAULT_POMODORO_CONFIG,
};

export const SEED_APPS: AppEntry[] = [
  { id: 'app-vscode', name: 'Visual Studio Code', category: '开发工具', path: 'C:\\Program Files\\Microsoft VS Code\\Code.exe', iconKey: 'code' },
  { id: 'app-terminal', name: 'Windows Terminal', category: '开发工具', path: 'wt.exe', iconKey: 'terminal' },
  { id: 'app-edge', name: 'Microsoft Edge', category: '浏览器', path: 'msedge.exe', iconKey: 'globe' },
  { id: 'app-explorer', name: 'File Explorer', category: '系统应用', path: 'explorer.exe', iconKey: 'folder' },
  { id: 'app-notepad', name: 'Notepad', category: '系统应用', path: 'notepad.exe', iconKey: 'file' },
  { id: 'app-calc', name: 'Calculator', category: '系统应用', path: 'calc.exe', iconKey: 'calculator' },
  { id: 'app-settings', name: 'Windows Settings', category: '系统应用', path: 'ms-settings:', iconKey: 'settings' },
];

export const SEED_CLIPBOARD: ClipboardItem[] = [
  {
    id: 'clip-1',
    content: 'cargo tauri build --target x86_64-pc-windows-msvc',
    kind: 'code',
    sourceApp: 'Windows Terminal',
    pinned: true,
    createdAt: Date.now() - 1000 * 60 * 12,
  },
  {
    id: 'clip-2',
    content: 'https://github.com/abue-ammar/tinycast',
    kind: 'link',
    sourceApp: 'Microsoft Edge',
    pinned: false,
    createdAt: Date.now() - 1000 * 60 * 35,
  },
  {
    id: 'clip-3',
    content: '混合轻量壳方案：Tauri 2 (Rust Win32 后端) + React 前端，兼顾体积、响应速度与 Windows API 调用能力。',
    kind: 'text',
    sourceApp: 'Notes',
    pinned: false,
    createdAt: Date.now() - 1000 * 60 * 80,
  },
  {
    id: 'clip-4',
    content: 'DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, &rect, size_of::<RECT>() as u32)',
    kind: 'code',
    sourceApp: 'Visual Studio Code',
    pinned: false,
    createdAt: Date.now() - 1000 * 60 * 140,
  },
];

export const SEED_SNIPPETS: SnippetRecord[] = [
  {
    id: 'snip-date',
    name: '当前日期',
    keyword: '!date',
    template: '{date}',
    category: '通用',
  },
  {
    id: 'snip-now',
    name: '时间戳',
    keyword: '!now',
    template: '{date} {time}',
    category: '通用',
  },
  {
    id: 'snip-log',
    name: '会议纪要模板',
    keyword: '!meeting',
    template: '## 会议纪要 ({date})\n- 参会人：{cursor}\n- 关键结论：\n- 后续待办：',
    category: '工作',
  },
  {
    id: 'snip-link',
    name: 'Markdown 链接（读取剪贴板）',
    keyword: '!mdlink',
    template: '[{cursor}]({clipboard})',
    category: '开发',
  },
  {
    id: 'snip-sign',
    name: '邮件署名',
    keyword: '!sig',
    template: 'Best regards,\nTinycast User · {date}',
    category: '工作',
  },
];

export const SEED_QUICKLINKS: QuicklinkRecord[] = [
  {
    id: 'ql-gh',
    name: 'GitHub Search',
    keyword: 'gh',
    urlTemplate: 'https://github.com/search?q={query}',
    needsArg: true,
  },
  {
    id: 'ql-mdn',
    name: 'MDN Web Docs',
    keyword: 'mdn',
    urlTemplate: 'https://developer.mozilla.org/zh-CN/search?q={query}',
    needsArg: true,
  },
  {
    id: 'ql-tauri',
    name: 'Tauri 2 Documentation',
    keyword: 'tauri',
    urlTemplate: 'https://v2.tauri.app/',
    needsArg: false,
  },
  {
    id: 'ql-crates',
    name: 'crates.io Search',
    keyword: 'crate',
    urlTemplate: 'https://crates.io/search?q={query}',
    needsArg: true,
  },
];

export const SEED_NOTES: NoteRecord[] = [
  {
    id: 'note-1',
    title: 'Windows 混合壳 MVP 清单',
    content:
      '# Tinycast Mini 待办\n\n- [x] 命令面板与模糊搜索\n- [x] 即时计算器与单位换算\n- [x] 剪贴板历史（置顶/筛选/复制）\n- [x] 窗口分屏几何引擎\n- [x] Snippets 占位符展开\n- [ ] 在 Windows 打包 Tauri 2 安装包',
    updatedAt: Date.now() - 1000 * 60 * 18,
  },
  {
    id: 'note-2',
    title: 'Tauri 2 常用热键规划',
    content:
      '## 默认快捷键\n\n| 功能 | 快捷键 |\n| --- | --- |\n| 唤出/隐藏命令面板 | `Alt+Space` |\n| 打开剪贴板历史 | `Alt+V` |\n| Visual Studio Code | `Alt+Shift+C` |\n| Windows Terminal | `Alt+Shift+T` |\n\n> 在「设置 → 快捷键」中可随时录制更新或清除任意应用快捷键。\n\n```bash\nnpx tauri dev\n```',
    updatedAt: Date.now() - 1000 * 60 * 95,
  },
];

export const SEED_WINDOWS: SimulatedWindow[] = [
  {
    id: 'win-editor',
    title: 'window_mgr.rs — tinycast-mini',
    app: 'Visual Studio Code',
    frame: { x: 48, y: 42, width: 640, height: 420 },
    contentLines: [
      'use windows::Win32::Graphics::Dwm::*;',
      'use windows::Win32::UI::WindowsAndMessaging::*;',
      '',
      'pub fn apply_layout(hwnd: HWND, rect: TargetRect) {',
      '    // Compensate invisible DWM resize borders on Win10/11',
      '    let inset = frame_inset(hwnd);',
      '    SetWindowPos(hwnd, None, rect.x - inset.left, rect.y,',
      '        rect.w + inset.w, rect.h + inset.h, SWP_NOZORDER);',
      '}',
    ],
  },
  {
    id: 'win-terminal',
    title: 'PowerShell — tinycast-mini',
    app: 'Windows Terminal',
    frame: { x: 730, y: 310, width: 620, height: 370 },
    contentLines: [
      'PS C:\\Projects\\tinycast-mini> npm run build',
      'dist/index.html   0.92 kB',
      'PS C:\\Projects\\tinycast-mini> npx tauri dev',
      'Running DevCommand (`cargo run --no-default-features`)',
      'Compiling tinycast-mini v0.1.0',
      'Finished `dev` profile in 4.2s',
    ],
  },
  {
    id: 'win-notes',
    title: 'Quick Reference — Microsoft Edge',
    app: 'Microsoft Edge',
    frame: { x: 780, y: 54, width: 580, height: 320 },
    contentLines: [
      'Tinycast Mini (Hybrid Shell Architecture)',
      'UI Layer: React 19 + TypeScript + Tailwind CSS v4',
      'Host Layer: Tauri 2 + Rust (Win32 API / Global Shortcut)',
      'IPC Contract: src/bridge/tauriBridge.ts -> src-tauri/src/lib.rs',
    ],
  },
];

export const EMOJI_CATALOG: EmojiEntry[] = [
  { char: '⚡', name: 'Lightning', category: '常用', keywords: ['fast', 'tinycast', 'zap', '闪电'] },
  { char: '🚀', name: 'Rocket', category: '常用', keywords: ['launch', 'ship', 'rocket', '火箭'] },
  { char: '✅', name: 'Check Mark', category: '常用', keywords: ['done', 'ok', 'check', '完成'] },
  { char: '📌', name: 'Pushpin', category: '常用', keywords: ['pin', 'clipboard', '置顶'] },
  { char: '🔥', name: 'Fire', category: '常用', keywords: ['hot', 'lit', '火'] },
  { char: '💡', name: 'Light Bulb', category: '常用', keywords: ['idea', 'tip', '灵感'] },
  { char: '📋', name: 'Clipboard', category: '物体', keywords: ['copy', 'paste', '剪贴板'] },
  { char: '🪟', name: 'Window', category: '物体', keywords: ['windows', 'layout', '窗口'] },
  { char: '⌨️', name: 'Keyboard', category: '物体', keywords: ['hotkey', 'shortcut', '键盘'] },
  { char: '📝', name: 'Memo', category: '物体', keywords: ['note', 'write', '笔记'] },
  { char: '📁', name: 'Folder', category: '物体', keywords: ['file', 'dir', '文件夹'] },
  { char: '🧮', name: 'Abacus', category: '物体', keywords: ['calc', 'math', '计算器'] },
  { char: '😀', name: 'Grinning Face', category: '表情', keywords: ['smile', 'happy', '笑'] },
  { char: '🤔', name: 'Thinking Face', category: '表情', keywords: ['think', 'hmm', '思考'] },
  { char: '😎', name: 'Smiling Sunglasses', category: '表情', keywords: ['cool', '酷'] },
  { char: '👍', name: 'Thumbs Up', category: '表情', keywords: ['good', 'like', '赞'] },
  { char: '🙏', name: 'Folded Hands', category: '表情', keywords: ['thanks', 'please', '谢谢'] },
  { char: '🎯', name: 'Direct Hit', category: '符号', keywords: ['target', 'focus', '目标'] },
  { char: '🔒', name: 'Locked', category: '符号', keywords: ['secure', 'privacy', '隐私'] },
  { char: '⚙️', name: 'Gear', category: '符号', keywords: ['settings', 'config', '设置'] },
  { char: '⌘', name: 'Command', category: '符号', keywords: ['cmd', 'key', 'mac'] },
  { char: '↵', name: 'Return', category: '符号', keywords: ['enter', 'submit', '回车'] },
  { char: '⇄', name: 'Arrows', category: '符号', keywords: ['swap', 'sync', '同步'] },
  { char: '⭐', name: 'Star', category: '符号', keywords: ['favorite', 'star', '收藏'] },
];
