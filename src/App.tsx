/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { tauriBridge } from './bridge/tauriBridge';
import {
  AISettings,
  DEFAULT_AI_SETTINGS,
  getActiveAIModelLabel,
  sanitizeAISettings,
} from './core/aiConfig';
import { CustomAppRecord, resolveCustomAppPath, sanitizeCustomApps } from './core/apps';
import { ParsedImportBundle } from './core/configIO';
import { matchesHotkey } from './core/hotkeys';
import {
  DEFAULT_PALETTE_SIZE,
  PaletteOffset,
  PaletteSize,
  sanitizePaletteOffset,
  sanitizePaletteSize,
  sanitizePinnedIds,
  togglePinnedId,
} from './core/paletteWindow';
import {
  detectHostPlatform,
  formatHotkeyForPlatform,
  getAppPlatformMeta,
  ResolvedPlatform,
  resolvePlatform,
  TargetPlatform,
} from './core/platform';
import { expandSnippetTemplate, SnippetRecord } from './core/snippets';
import { computeWindowFrame, WindowLayoutAction } from './core/windowLayout';
import {
  AIMessage,
  AppEntry,
  ClipboardItem,
  DEFAULT_SETTINGS,
  EmojiEntry,
  HotkeyBindings,
  NoteRecord,
  PaletteScreen,
  QuicklinkRecord,
  SEED_APPS,
  SEED_CLIPBOARD,
  SEED_NOTES,
  SEED_QUICKLINKS,
  SEED_SNIPPETS,
  SEED_WINDOWS,
  SettingsTab,
  SimulatedWindow,
  ThemeMode,
  TinycastSettings,
} from './data/defaults';
import { CommandPalette } from './components/CommandPalette';
import { DesktopStage } from './components/DesktopStage';
import { SettingsModal } from './components/SettingsModal';

const STORAGE_KEY = 'tinycast_mini_state_v1';

interface PersistedState {
  settings: TinycastSettings;
  clipboard: ClipboardItem[];
  snippets: SnippetRecord[];
  quicklinks: QuicklinkRecord[];
  notes: NoteRecord[];
}

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function loadState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) throw new Error('empty');
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const themeCandidate = parsed.settings?.theme;
    const theme: ThemeMode =
      themeCandidate === 'light' || themeCandidate === 'dark' || themeCandidate === 'system'
        ? themeCandidate
        : DEFAULT_SETTINGS.theme;
    const platformCandidate = parsed.settings?.platform;
    const platform: TargetPlatform =
      platformCandidate === 'auto' || platformCandidate === 'windows' || platformCandidate === 'macos'
        ? platformCandidate
        : DEFAULT_SETTINGS.platform;
    return {
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        theme,
        platform,
        paletteAlwaysOnTop: Boolean(parsed.settings?.paletteAlwaysOnTop),
        paletteOffset: sanitizePaletteOffset(parsed.settings?.paletteOffset),
        paletteSize: sanitizePaletteSize(parsed.settings?.paletteSize),
        pinnedIds:
          parsed.settings?.pinnedIds !== undefined
            ? sanitizePinnedIds(parsed.settings.pinnedIds)
            : DEFAULT_SETTINGS.pinnedIds,
        customApps: sanitizeCustomApps(parsed.settings?.customApps),
        ai: sanitizeAISettings(parsed.settings?.ai, DEFAULT_AI_SETTINGS),
        hotkeys: {
          ...DEFAULT_SETTINGS.hotkeys,
          ...(parsed.settings?.hotkeys ?? {}),
        },
        appHotkeys:
          parsed.settings?.appHotkeys && typeof parsed.settings.appHotkeys === 'object'
            ? { ...parsed.settings.appHotkeys }
            : { ...DEFAULT_SETTINGS.appHotkeys },
      },
      clipboard: Array.isArray(parsed.clipboard) ? parsed.clipboard : SEED_CLIPBOARD,
      snippets: Array.isArray(parsed.snippets) ? parsed.snippets : SEED_SNIPPETS,
      quicklinks: Array.isArray(parsed.quicklinks) ? parsed.quicklinks : SEED_QUICKLINKS,
      notes: Array.isArray(parsed.notes) ? parsed.notes : SEED_NOTES,
    };
  } catch {
    return {
      settings: DEFAULT_SETTINGS,
      clipboard: SEED_CLIPBOARD,
      snippets: SEED_SNIPPETS,
      quicklinks: SEED_QUICKLINKS,
      notes: SEED_NOTES,
    };
  }
}

export default function App() {
  const [initial] = useState<PersistedState>(() => loadState());
  const [settings, setSettings] = useState<TinycastSettings>(initial.settings);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => getSystemDark());
  const [clipboard, setClipboard] = useState<ClipboardItem[]>(initial.clipboard);
  const [snippets, setSnippets] = useState<SnippetRecord[]>(initial.snippets);
  const [quicklinks, setQuicklinks] = useState<QuicklinkRecord[]>(initial.quicklinks);
  const [notes, setNotes] = useState<NoteRecord[]>(initial.notes);
  const [aiMessages, setAIMessages] = useState<AIMessage[]>([]);
  const [pendingAIPrompt, setPendingAIPrompt] = useState<string | null>(null);
  const [windows, setWindows] = useState<SimulatedWindow[]>(SEED_WINDOWS);
  const [activeWindowId, setActiveWindowId] = useState<string>(SEED_WINDOWS[0].id);

  const [paletteOpen, setPaletteOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [screen, setScreen] = useState<PaletteScreen>('root');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const [hostPlatform] = useState<ResolvedPlatform>(() =>
    typeof navigator !== 'undefined'
      ? detectHostPlatform(navigator.userAgent, navigator.platform)
      : 'windows'
  );
  const resolvedPlatform: ResolvedPlatform = resolvePlatform(settings.platform, hostPlatform);
  const builtInLocalizedApps: AppEntry[] = useMemo(
    () =>
      SEED_APPS.map((app) => {
        const meta = getAppPlatformMeta(app, resolvedPlatform);
        return { ...app, name: meta.name, path: meta.path };
      }),
    [resolvedPlatform]
  );
  const customLocalizedApps: AppEntry[] = useMemo(
    () =>
      settings.customApps.map((app) => ({
        id: app.id,
        name: app.name,
        category: app.category,
        path: resolveCustomAppPath(app, resolvedPlatform),
        iconKey: app.iconKey,
      })),
    [resolvedPlatform, settings.customApps]
  );
  const localizedApps: AppEntry[] = useMemo(
    () => [...builtInLocalizedApps, ...customLocalizedApps],
    [builtInLocalizedApps, customLocalizedApps]
  );

  const resolvedTheme: 'light' | 'dark' =
    settings.theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : settings.theme;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Listen to OS prefers-color-scheme changes live
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  // Persist user data & preferences locally
  useEffect(() => {
    try {
      const payload: PersistedState = { settings, clipboard, snippets, quicklinks, notes };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings, clipboard, snippets, quicklinks, notes]);

  // Sync dynamic system & app hotkeys to the Tauri 2 Rust backend whenever bindings or paths change
  useEffect(() => {
    const bindings: { id: string; combo: string; targetPath?: string }[] = [
      { id: 'sys:togglePalette', combo: settings.hotkeys.togglePalette },
      { id: 'sys:clipboardHistory', combo: settings.hotkeys.clipboardHistory },
      { id: 'sys:windowLeftHalf', combo: settings.hotkeys.windowLeftHalf },
      { id: 'sys:windowRightHalf', combo: settings.hotkeys.windowRightHalf },
      { id: 'sys:windowMaximize', combo: settings.hotkeys.windowMaximize },
      { id: 'sys:openSettings', combo: settings.hotkeys.openSettings },
    ];
    for (const app of localizedApps) {
      const combo = settings.appHotkeys[app.id];
      if (combo) {
        bindings.push({ id: `app:${app.id}`, combo, targetPath: app.path });
      }
    }
    void tauriBridge.syncGlobalHotkeys(bindings);
  }, [settings.appHotkeys, settings.hotkeys, localizedApps]);

  const handleLaunchApp = useCallback(
    async (app: AppEntry, viaHotkey?: string) => {
      const res = await tauriBridge.launchApp(app.path);
      const matched = windows.find((w) => w.app === app.name || w.app === SEED_APPS.find((s) => s.id === app.id)?.name);
      if (matched) setActiveWindowId(matched.id);
      const formattedHotkey = viaHotkey ? formatHotkeyForPlatform(viaHotkey, resolvedPlatform) : '';
      const prefix = formattedHotkey ? `快捷键 ${formattedHotkey}：` : '';
      showToast(
        res.via === 'tauri-rust'
          ? `${prefix}已启动 ${app.name}`
          : `${prefix}预览模式：已聚焦/模拟启动 ${app.name}`
      );
      if (settings.autoCloseOnRun && !settings.paletteAlwaysOnTop) setPaletteOpen(false);
    },
    [resolvedPlatform, settings.autoCloseOnRun, settings.paletteAlwaysOnTop, showToast, windows]
  );

  // Global keyboard shortcuts inside the shell preview (dynamic system + per-app hotkeys)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.getAttribute?.('data-hotkey-recorder') === 'true') {
        return;
      }

      if (matchesHotkey(e, settings.hotkeys.togglePalette)) {
        e.preventDefault();
        setSettingsOpen(false);
        setPaletteOpen((v) => !v);
        return;
      }
      if (matchesHotkey(e, settings.hotkeys.clipboardHistory)) {
        e.preventDefault();
        setSettingsOpen(false);
        setPaletteOpen(true);
        setScreen('clipboard');
        setQuery('');
        return;
      }
      if (matchesHotkey(e, settings.hotkeys.openSettings)) {
        e.preventDefault();
        setSettingsTab('general');
        setSettingsOpen((v) => !v);
        return;
      }
      if (matchesHotkey(e, settings.hotkeys.windowLeftHalf)) {
        e.preventDefault();
        void handleApplyWindowLayout('left-half');
        return;
      }
      if (matchesHotkey(e, settings.hotkeys.windowRightHalf)) {
        e.preventDefault();
        void handleApplyWindowLayout('right-half');
        return;
      }
      if (matchesHotkey(e, settings.hotkeys.windowMaximize)) {
        e.preventDefault();
        void handleApplyWindowLayout('maximize');
        return;
      }

      for (const app of localizedApps) {
        const combo = settings.appHotkeys[app.id];
        if (combo && matchesHotkey(e, combo)) {
          e.preventDefault();
          void handleLaunchApp(app, combo);
          return;
        }
      }

      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (paletteOpen) {
          if (screen !== 'root') {
            setScreen('root');
            setQuery('');
          } else {
            setPaletteOpen(false);
            void tauriBridge.hidePalette();
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleLaunchApp, paletteOpen, screen, settings.appHotkeys, settings.hotkeys, settingsOpen]);

  const activeWindow = windows.find((w) => w.id === activeWindowId) ?? windows[0];

  const handleNavigate = (next: PaletteScreen) => {
    setScreen(next);
    setQuery('');
  };

  const handleAskAIWithQuery = (prompt: string) => {
    setScreen('ai');
    setQuery('');
    setPendingAIPrompt(prompt);
  };

  const handleOpenSettings = (tab: SettingsTab = 'general') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const handleCycleTheme = () => {
    setSettings((prev) => {
      const next: ThemeMode =
        prev.theme === 'system' ? 'light' : prev.theme === 'light' ? 'dark' : 'system';
      showToast(
        next === 'system' ? '已切换为跟随系统主题' : next === 'light' ? '已切换为浅色主题' : '已切换为深色主题'
      );
      return { ...prev, theme: next };
    });
  };

  const handleCopyText = async (text: string, label: string) => {
    await tauriBridge.copyText(text);
    showToast(label);
    if (settings.autoCloseOnRun && !settings.paletteAlwaysOnTop) {
      setPaletteOpen(false);
    }
  };

  const handleAddClipboard = (content: string, kind: ClipboardItem['kind']) => {
    const next: ClipboardItem = {
      id: `clip-${Date.now()}`,
      content,
      kind,
      sourceApp: 'Tinycast Mini',
      pinned: false,
      createdAt: Date.now(),
    };
    setClipboard((prev) => {
      const pinned = prev.filter((i) => i.pinned);
      const unpinned = [next, ...prev.filter((i) => !i.pinned)].slice(
        0,
        settings.maxClipboardItems
      );
      return [...pinned, ...unpinned];
    });
    showToast('已保存到剪贴板历史');
  };

  const handleCopyClipboard = async (item: ClipboardItem) => {
    await tauriBridge.copyText(item.content);
    showToast(`已复制：${item.content.slice(0, 28)}${item.content.length > 28 ? '…' : ''}`);
    if (settings.autoCloseOnRun && !settings.paletteAlwaysOnTop) setPaletteOpen(false);
  };

  const handleTogglePinClipboard = (id: string) => {
    setClipboard((prev) => prev.map((i) => (i.id === id ? { ...i, pinned: !i.pinned } : i)));
  };

  const handleDeleteClipboard = (id: string) => {
    setClipboard((prev) => prev.filter((i) => i.id !== id));
    showToast('已删除剪贴板记录');
  };

  const handleAddSnippet = (snip: Omit<SnippetRecord, 'id'>) => {
    setSnippets((prev) => [{ ...snip, id: `snip-${Date.now()}` }, ...prev]);
    showToast(`已创建片段 ${snip.keyword}`);
  };

  const handleDeleteSnippet = (id: string) => {
    setSnippets((prev) => prev.filter((s) => s.id !== id));
    showToast('已删除文本片段');
  };

  const handleCopySnippet = async (snip: SnippetRecord) => {
    const expanded = expandSnippetTemplate(snip.template, {
      now: new Date(),
      clipboard: clipboard[0]?.content ?? '',
    }).text;
    await tauriBridge.copyText(expanded);
    showToast(`已复制展开后的 ${snip.name}`);
  };

  const handleApplyWindowLayout = async (action: WindowLayoutAction) => {
    const screenBounds = {
      width: window.innerWidth,
      height: window.innerHeight,
      topInset: resolvedPlatform === 'macos' ? 28 : 0,
      bottomInset: resolvedPlatform === 'macos' ? 0 : 48,
      gap: settings.windowGap,
    };
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== activeWindowId) return w;
        const nextFrame = computeWindowFrame(action, screenBounds, w.previousFrame);
        return {
          ...w,
          previousFrame: action === 'restore' ? w.previousFrame : w.frame,
          frame: nextFrame,
        };
      })
    );
    const res = await tauriBridge.applyWindowLayout(action, settings.windowGap);
    showToast(
      res.via === 'win32-setwindowpos'
        ? `已通过 Win32 API 布局窗口 (${action})`
        : res.via === 'macos-accessibility'
        ? `已通过 macOS 辅助功能布局窗口 (${action})`
        : `已将「${activeWindow.app}」布局为 ${action}`
    );
    if (settings.autoCloseOnRun && !settings.paletteAlwaysOnTop) setPaletteOpen(false);
  };

  const handleLaunchQuicklink = async (url: string, name: string) => {
    const res = await tauriBridge.openExternalUrl(url);
    showToast(res.via === 'tauri-shell' ? `已打开 ${name}` : `预览模式已生成链接：${url}`);
  };

  const handleAddQuicklink = (ql: Omit<QuicklinkRecord, 'id'>) => {
    setQuicklinks((prev) => [{ ...ql, id: `ql-${Date.now()}` }, ...prev]);
    showToast(`已添加快捷链接：${ql.name}`);
  };

  const handleDeleteQuicklink = (id: string) => {
    setQuicklinks((prev) => prev.filter((ql) => ql.id !== id));
    showToast('已删除快捷链接');
  };

  const handleCreateNote = () => {
    const created: NoteRecord = {
      id: `note-${Date.now()}`,
      title: '新便签',
      content: '',
      updatedAt: Date.now(),
    };
    setNotes((prev) => [created, ...prev]);
    showToast('已新建便签');
  };

  const handleUpdateNote = (id: string, patch: Partial<Pick<NoteRecord, 'title' | 'content'>>) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n))
    );
  };

  const handleDeleteNote = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    showToast('已删除便签');
  };

  const handleCopyEmoji = async (emoji: EmojiEntry) => {
    await tauriBridge.copyText(emoji.char);
    showToast(`已复制 ${emoji.char} ${emoji.name}`);
  };

  const handleUpdateSettings = (patch: Partial<TinycastSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      ai: patch.ai ? sanitizeAISettings(patch.ai, prev.ai) : prev.ai,
    }));
  };

  const handleUpdateAISettings = (patch: Partial<AISettings>) => {
    setSettings((prev) => {
      const nextAI = sanitizeAISettings({ ...prev.ai, ...patch }, prev.ai);
      const prevLabel = getActiveAIModelLabel(prev.ai);
      const nextLabel = getActiveAIModelLabel(nextAI);
      if (
        nextAI.activeCustomModelId !== prev.ai.activeCustomModelId &&
        nextLabel.name !== prevLabel.name
      ) {
        showToast(
          nextLabel.configured ? `已切换 AI 模型：${nextLabel.name}` : '当前未配置通用模型'
        );
      }
      return { ...prev, ai: nextAI };
    });
  };

  const handleUpdateHotkey = (key: keyof HotkeyBindings, value: string) => {
    setSettings((prev) => ({
      ...prev,
      hotkeys: { ...prev.hotkeys, [key]: value },
    }));
    showToast(`已更新系统快捷键：${formatHotkeyForPlatform(value, resolvedPlatform)}`);
  };

  const handleUpdateAppHotkey = (appId: string, value: string) => {
    const appName = localizedApps.find((a) => a.id === appId)?.name ?? appId;
    setSettings((prev) => {
      const next = { ...prev.appHotkeys };
      if (value.trim()) {
        next[appId] = value.trim();
      } else {
        delete next[appId];
      }
      return { ...prev, appHotkeys: next };
    });
    showToast(
      value.trim()
        ? `已更新 ${appName} 快捷键：${formatHotkeyForPlatform(value, resolvedPlatform)}`
        : `已清除 ${appName} 快捷键`
    );
  };

  const handleImportBundle = (bundle: ParsedImportBundle, mode: 'merge' | 'replace') => {
    if (bundle.settings) {
      setSettings((prev) => ({
        ...prev,
        ...bundle.settings,
        ai: bundle.settings?.ai ? sanitizeAISettings(bundle.settings.ai, prev.ai) : prev.ai,
        hotkeys: {
          ...prev.hotkeys,
          ...(bundle.settings?.hotkeys ?? {}),
        },
        appHotkeys: bundle.settings?.appHotkeys
          ? {
              ...(mode === 'replace' ? {} : prev.appHotkeys),
              ...bundle.settings.appHotkeys,
            }
          : prev.appHotkeys,
      }));
    }
    if (bundle.snippets) {
      setSnippets((prev) => {
        if (mode === 'replace') return bundle.snippets!;
        const existingKeys = new Set(prev.map((s) => `${s.keyword}:${s.template}`));
        const additions = bundle.snippets!.filter((s) => !existingKeys.has(`${s.keyword}:${s.template}`));
        return [...additions, ...prev];
      });
    }
    if (bundle.quicklinks) {
      setQuicklinks((prev) => {
        if (mode === 'replace') return bundle.quicklinks!;
        const existingUrls = new Set(prev.map((q) => q.urlTemplate));
        const additions = bundle.quicklinks!.filter((q) => !existingUrls.has(q.urlTemplate));
        return [...additions, ...prev];
      });
    }
    if (bundle.clipboard) {
      setClipboard((prev) => {
        if (mode === 'replace') return bundle.clipboard!;
        const existing = new Set(prev.map((c) => c.content));
        const additions = bundle.clipboard!.filter((c) => !existing.has(c.content));
        return [...additions, ...prev];
      });
    }
    if (bundle.notes) {
      setNotes((prev) => {
        if (mode === 'replace') return bundle.notes!;
        const existing = new Set(prev.map((n) => `${n.title}:${n.content}`));
        const additions = bundle.notes!.filter((n) => !existing.has(`${n.title}:${n.content}`));
        return [...additions, ...prev];
      });
    }
    showToast(`已导入「${bundle.sourceLabel}」`);
  };

  const handleResetAll = () => {
    setSettings(DEFAULT_SETTINGS);
    setClipboard(SEED_CLIPBOARD);
    setSnippets(SEED_SNIPPETS);
    setQuicklinks(SEED_QUICKLINKS);
    setNotes(SEED_NOTES);
    setAIMessages([]);
    setWindows(SEED_WINDOWS);
    setActiveWindowId(SEED_WINDOWS[0].id);
    window.localStorage.removeItem(STORAGE_KEY);
    showToast('已恢复默认示例数据');
  };

  const handleMoveWindow = (id: string, x: number, y: number) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, frame: { ...w.frame, x, y } } : w)));
  };

  const handleToggleWindowPin = (id: string) => {
    setWindows((prev) => {
      const target = prev.find((w) => w.id === id);
      const nextPinned = !target?.pinned;
      if (target) {
        showToast(nextPinned ? `已置顶窗口「${target.app}」` : `已取消置顶窗口「${target.app}」`);
      }
      return prev.map((w) => (w.id === id ? { ...w, pinned: nextPinned } : w));
    });
  };

  const handleToggleAlwaysOnTop = () => {
    setSettings((prev) => {
      const next = !prev.paletteAlwaysOnTop;
      void tauriBridge.setPaletteAlwaysOnTop(next);
      showToast(next ? '已置顶命令面板（失焦或执行动作不自动收起）' : '已取消面板置顶');
      return { ...prev, paletteAlwaysOnTop: next };
    });
  };

  const handleChangePaletteOffset = (offset: PaletteOffset) => {
    setSettings((prev) => ({ ...prev, paletteOffset: offset }));
  };

  const handleChangePaletteSize = (size: PaletteSize) => {
    setSettings((prev) => ({ ...prev, paletteSize: size }));
  };

  const handleResetPaletteOffset = () => {
    setSettings((prev) => ({
      ...prev,
      paletteOffset: { x: 0, y: 0 },
      paletteSize: { ...DEFAULT_PALETTE_SIZE },
    }));
    showToast('已恢复默认居中位置与尺寸');
  };

  const handleAddCustomApp = (record: Omit<CustomAppRecord, 'id'>) => {
    const id = `app-custom-${Date.now()}`;
    setSettings((prev) => ({
      ...prev,
      customApps: [...prev.customApps, { ...record, id }],
    }));
    showToast(`已添加自定义应用：${record.name}`);
  };

  const handleAddCustomApps = (records: Omit<CustomAppRecord, 'id'>[]) => {
    if (!records.length) return;
    const base = Date.now();
    const additions: CustomAppRecord[] = records.map((record, idx) => ({
      ...record,
      id: `app-custom-${base}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    }));
    setSettings((prev) => ({
      ...prev,
      customApps: [...prev.customApps, ...additions],
    }));
    showToast(`已导入 ${additions.length} 个系统应用`);
  };

  const handleUpdateCustomApp = (id: string, record: Omit<CustomAppRecord, 'id'>) => {
    setSettings((prev) => ({
      ...prev,
      customApps: prev.customApps.map((a) => (a.id === id ? { ...record, id } : a)),
    }));
    showToast(`已更新应用：${record.name}`);
  };

  const handleDeleteCustomApp = (id: string) => {
    const target = settings.customApps.find((a) => a.id === id);
    setSettings((prev) => {
      const nextHotkeys = { ...prev.appHotkeys };
      delete nextHotkeys[id];
      return {
        ...prev,
        customApps: prev.customApps.filter((a) => a.id !== id),
        pinnedIds: prev.pinnedIds.filter((pid) => pid !== id),
        appHotkeys: nextHotkeys,
      };
    });
    showToast(target ? `已删除应用：${target.name}` : '已删除自定义应用');
  };

  const handleTogglePinCommand = (id: string) => {
    setSettings((prev) => {
      const wasPinned = prev.pinnedIds.includes(id);
      const nextIds = togglePinnedId(prev.pinnedIds, id);
      showToast(wasPinned ? '已从「已置顶」移除' : '已置顶到「已置顶」分组');
      return { ...prev, pinnedIds: nextIds };
    });
  };

  return (
    <DesktopStage
      windows={windows}
      activeWindowId={activeWindowId}
      paletteOpen={paletteOpen}
      themeMode={settings.theme}
      resolvedTheme={resolvedTheme}
      resolvedPlatform={resolvedPlatform}
      toggleShortcut={formatHotkeyForPlatform(settings.hotkeys.togglePalette, resolvedPlatform)}
      onSelectWindow={setActiveWindowId}
      onTogglePalette={() => {
        setSettingsOpen(false);
        setPaletteOpen((v) => !v);
      }}
      onOpenSettings={() => handleOpenSettings('general')}
      onCycleTheme={handleCycleTheme}
      onMoveWindow={handleMoveWindow}
      onToggleWindowPin={handleToggleWindowPin}
    >
      <CommandPalette
        open={paletteOpen}
        screen={screen}
        query={query}
        settings={settings}
        resolvedTheme={resolvedTheme}
        resolvedPlatform={resolvedPlatform}
        apps={localizedApps}
        clipboard={clipboard}
        snippets={snippets}
        quicklinks={quicklinks}
        notes={notes}
        aiMessages={aiMessages}
        pendingAIPrompt={pendingAIPrompt}
        activeWindowTitle={activeWindow.title}
        toast={toast}
        onChangeQuery={setQuery}
        onNavigate={handleNavigate}
        onAskAIWithQuery={handleAskAIWithQuery}
        onConsumePendingAIPrompt={() => setPendingAIPrompt(null)}
        onUpdateAIMessages={setAIMessages}
        onUpdateAISettings={handleUpdateAISettings}
        onOpenSettings={handleOpenSettings}
        onCycleTheme={handleCycleTheme}
        onToggleAlwaysOnTop={handleToggleAlwaysOnTop}
        onChangePaletteOffset={handleChangePaletteOffset}
        onChangePaletteSize={handleChangePaletteSize}
        onResetPaletteOffset={handleResetPaletteOffset}
        onTogglePinCommand={handleTogglePinCommand}
        onLaunchApp={handleLaunchApp}
        onCopyText={handleCopyText}
        onCopyClipboard={handleCopyClipboard}
        onTogglePinClipboard={handleTogglePinClipboard}
        onDeleteClipboard={handleDeleteClipboard}
        onAddClipboard={handleAddClipboard}
        onAddSnippet={handleAddSnippet}
        onDeleteSnippet={handleDeleteSnippet}
        onCopySnippet={handleCopySnippet}
        onApplyWindowLayout={handleApplyWindowLayout}
        onLaunchQuicklink={handleLaunchQuicklink}
        onAddQuicklink={handleAddQuicklink}
        onDeleteQuicklink={handleDeleteQuicklink}
        onCreateNote={handleCreateNote}
        onUpdateNote={handleUpdateNote}
        onDeleteNote={handleDeleteNote}
        onCopyEmoji={handleCopyEmoji}
      />

      {settingsOpen && (
        <SettingsModal
          initialTab={settingsTab}
          settings={settings}
          resolvedTheme={resolvedTheme}
          resolvedPlatform={resolvedPlatform}
          hostPlatform={hostPlatform}
          apps={localizedApps}
          builtInApps={builtInLocalizedApps}
          customApps={settings.customApps}
          clipboard={clipboard}
          snippets={snippets}
          quicklinks={quicklinks}
          notes={notes}
          onUpdate={handleUpdateSettings}
          onUpdateHotkey={handleUpdateHotkey}
          onUpdateAppHotkey={handleUpdateAppHotkey}
          onAddCustomApp={handleAddCustomApp}
          onAddCustomApps={handleAddCustomApps}
          onUpdateCustomApp={handleUpdateCustomApp}
          onDeleteCustomApp={handleDeleteCustomApp}
          onImportBundle={handleImportBundle}
          onResetAll={handleResetAll}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </DesktopStage>
  );
}
