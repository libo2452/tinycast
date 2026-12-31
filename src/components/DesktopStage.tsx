import React, { useEffect, useState } from 'react';
import { Code2, Globe, Monitor, Moon, Pin, Settings, Sun, Terminal, Timer, Zap } from 'lucide-react';
import { ResolvedPlatform } from '../core/platform';
import { SimulatedWindow, ThemeMode } from '../data/defaults';

interface DesktopStageProps {
  windows: SimulatedWindow[];
  activeWindowId: string;
  paletteOpen: boolean;
  themeMode: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  resolvedPlatform: ResolvedPlatform;
  toggleShortcut: string;
  onSelectWindow: (id: string) => void;
  onTogglePalette: () => void;
  onOpenSettings: () => void;
  onCycleTheme: () => void;
  onMoveWindow: (id: string, x: number, y: number) => void;
  onToggleWindowPin: (id: string) => void;
  pomodoroBadge?: string | null;
  onOpenPomodoro?: () => void;
  nativeMode?: boolean;
  children: React.ReactNode;
}

function WindowIcon({ app }: { app: string }) {
  if (app.includes('Code')) return <Code2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />;
  if (app.includes('Terminal')) return <Terminal className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />;
  return <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />;
}

export function DesktopStage({
  windows,
  activeWindowId,
  paletteOpen,
  themeMode,
  resolvedTheme,
  resolvedPlatform,
  toggleShortcut,
  onSelectWindow,
  onTogglePalette,
  onOpenSettings,
  onCycleTheme,
  onMoveWindow,
  onToggleWindowPin,
  pomodoroBadge = null,
  onOpenPomodoro,
  nativeMode = false,
  children,
}: DesktopStageProps) {
  const [now, setNow] = useState(() => new Date());
  const [wallpaperFailed, setWallpaperFailed] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const isMac = resolvedPlatform === 'macos';
  const activeWin = windows.find((w) => w.id === activeWindowId) ?? windows[0];

  const handleDragStart = (e: React.PointerEvent, win: SimulatedWindow) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onSelectWindow(win.id);
    setDraggingId(win.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = win.frame.x;
    const origY = win.frame.y;
    const minY = 8;

    const onMove = (ev: PointerEvent) => {
      const nextX = Math.max(8, Math.min(window.innerWidth - 180, origX + ev.clientX - startX));
      const nextY = Math.max(minY, Math.min(window.innerHeight - 120, origY + ev.clientY - startY));
      onMoveWindow(win.id, Math.round(nextX), Math.round(nextY));
    };
    const onUp = () => {
      setDraggingId(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const timeStr = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  const dateStr = now.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
  const themeAriaLabel =
    themeMode === 'system'
      ? '当前跟随系统主题，点击切换为浅色'
      : themeMode === 'light'
      ? '当前浅色主题，点击切换为深色'
      : '当前深色主题，点击跟随系统';
  const themeIcon =
    themeMode === 'system' ? (
      <Monitor className={isMac ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
    ) : themeMode === 'dark' ? (
      <Moon className={isMac ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
    ) : (
      <Sun className={isMac ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
    );

  if (nativeMode) {
    return (
      <div
        className="relative w-full h-full overflow-hidden bg-transparent select-none"
        data-platform={resolvedPlatform}
        data-shell="tauri-native"
      >
        {children}
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-slate-200 dark:bg-slate-950 select-none"
      data-platform={resolvedPlatform}
    >
      {/* Desktop Wallpaper with CSS fallback */}
      {!wallpaperFailed ? (
        <img
          src="/src/assets/images/desktop_wallpaper_slate_1798595103422.jpg"
          alt="Desktop backdrop"
          referrerPolicy="no-referrer"
          onError={() => setWallpaperFailed(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-90 dark:opacity-75"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-slate-300 via-slate-200 to-slate-400 dark:from-slate-950 dark:via-slate-900 dark:to-slate-800"
        />
      )}

      {/* Subtle luminance scrim so foreground chrome always has clean contrast */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-white/35 dark:bg-slate-950/35 pointer-events-none"
      />

      {/* macOS Menu Bar */}
      {isMac && (
        <header
          data-testid="macos-menubar"
          className="absolute top-0 left-0 right-0 z-40 h-7 px-3.5 flex items-center justify-between gap-3 bg-white/78 dark:bg-slate-950/78 backdrop-blur-xl border-b border-slate-200/75 dark:border-slate-800/75 text-xs"
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onTogglePalette}
              aria-label={paletteOpen ? '隐藏命令面板' : '打开命令面板'}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100 hover:opacity-75 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Tinycast</span>
            </button>
            <span className="hidden sm:inline font-medium text-slate-700 dark:text-slate-300 truncate max-w-[180px]">
              {activeWin?.app}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {pomodoroBadge && (
              <button
                type="button"
                onClick={onOpenPomodoro}
                title="打开番茄计时"
                className="inline-flex items-center gap-1 px-1.5 h-5 rounded text-[11px] font-mono tabular-nums text-slate-900 bg-slate-200/80 hover:bg-slate-300/80 dark:text-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Timer className="w-3 h-3" />
                <span>{pomodoroBadge}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onTogglePalette}
              className="hidden sm:inline-flex items-center px-1.5 h-5 rounded text-[11px] font-mono text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800/80 cursor-pointer whitespace-nowrap shrink-0"
            >
              {toggleShortcut}
            </button>
            <button
              type="button"
              onClick={onCycleTheme}
              title={`主题：${themeMode === 'system' ? `跟随系统 (${resolvedTheme === 'dark' ? '深色' : '浅色'})` : themeMode === 'dark' ? '深色' : '浅色'}`}
              aria-label={themeAriaLabel}
              className="inline-flex items-center justify-center w-6 h-5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {themeIcon}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="打开设置"
              className="inline-flex items-center justify-center w-6 h-5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <span className="pl-1 font-mono tabular-nums text-[11px] font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0">
              {dateStr} {timeStr}
            </span>
          </div>
        </header>
      )}

      {/* Simulated Desktop Windows Layer (desktop viewports only) */}
      <div
        className={`hidden md:block absolute inset-0 overflow-hidden ${isMac ? 'top-7 bottom-0' : 'top-0 bottom-12'}`}
        data-testid="desktop-windows"
      >
        {windows.map((win) => {
          const isActive = win.id === activeWindowId;
          const isPinned = Boolean(win.pinned);
          const isDragging = draggingId === win.id;
          return (
            <div
              key={win.id}
              data-testid={`sim-window-${win.id}`}
              data-active={isActive ? 'true' : 'false'}
              data-pinned={isPinned ? 'true' : 'false'}
              style={{
                transform: `translate(${win.frame.x}px, ${win.frame.y}px)`,
                width: `${win.frame.width}px`,
                height: `${win.frame.height}px`,
                zIndex: isPinned ? (isActive ? 22 : 18) : isActive ? 12 : 5,
              }}
              onPointerDown={() => onSelectWindow(win.id)}
              className={`${isDragging ? '' : 'desktop-window-transition'} absolute top-0 left-0 rounded-xl overflow-hidden flex flex-col border ${
                isActive || isPinned
                  ? 'border-slate-400/70 dark:border-slate-500/60 shadow-xl bg-white/88 dark:bg-slate-900/88 backdrop-blur-md'
                  : 'border-slate-300/60 dark:border-slate-700/50 shadow-md bg-white/70 dark:bg-slate-900/65 backdrop-blur-sm opacity-90'
              }`}
            >
              <div
                onPointerDown={(e) => handleDragStart(e, win)}
                className="flex items-center justify-between gap-3 px-3.5 h-9 border-b border-slate-200/80 dark:border-slate-800/80 cursor-grab active:cursor-grabbing"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isMac ? (
                    <span className="inline-flex items-center gap-1.5 mr-1 shrink-0" aria-hidden="true">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-400/90" />
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400/90" />
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/90" />
                    </span>
                  ) : (
                    <WindowIcon app={win.app} />
                  )}
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {win.title}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {Math.round(win.frame.width)}×{Math.round(win.frame.height)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleWindowPin(win.id)}
                    aria-label={isPinned ? `取消置顶窗口 ${win.app}` : `置顶窗口 ${win.app}`}
                    aria-pressed={isPinned}
                    title={isPinned ? '已置顶（点击取消）' : '置顶此窗口'}
                    className={`w-6 h-6 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                      isPinned
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Pin className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="flex-1 p-4 font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300 overflow-hidden">
                {win.contentLines.map((line, i) => (
                  <div key={i} className="truncate min-h-[1.25rem]">
                    {line || '\u00A0'}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Overlay Slot (Command Palette + Settings Modal) */}
      <div
        className={`relative z-30 w-full flex flex-col items-center justify-start px-3 sm:px-6 pointer-events-none ${
          isMac ? 'h-full pt-12 sm:pt-20' : 'h-[calc(100%-3rem)] pt-4 sm:pt-14'
        }`}
      >
        {children}
      </div>

      {/* Windows-style Bottom Taskbar */}
      {!isMac && (
        <footer
          data-testid="windows-taskbar"
          className="absolute bottom-0 left-0 right-0 z-40 h-12 px-3 sm:px-4 flex items-center justify-between gap-3 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl border-t border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
            <button
              type="button"
              onClick={onTogglePalette}
              aria-label={paletteOpen ? '隐藏命令面板' : '打开命令面板'}
              className={`inline-flex items-center gap-2 h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                paletteOpen
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-200/70 text-slate-800 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Tinycast</span>
              <span className="hidden sm:inline font-mono text-[10px] opacity-75">{toggleShortcut}</span>
            </button>

            <div className="hidden md:flex items-center gap-1 pl-2 border-l border-slate-300/60 dark:border-slate-800">
              {windows.map((win) => {
                const isActive = win.id === activeWindowId;
                return (
                  <button
                    key={win.id}
                    type="button"
                    onClick={() => onSelectWindow(win.id)}
                    className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-slate-200/90 text-slate-900 font-medium dark:bg-slate-800 dark:text-slate-100'
                        : 'text-slate-600 hover:bg-slate-200/50 dark:text-slate-400 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <WindowIcon app={win.app} />
                    <span className="max-w-[130px] truncate">{win.app}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {pomodoroBadge && (
              <button
                type="button"
                onClick={onOpenPomodoro}
                title="打开番茄计时"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[11px] font-mono tabular-nums text-slate-900 bg-slate-200/80 hover:bg-slate-300/80 dark:text-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Timer className="w-3.5 h-3.5" />
                <span>{pomodoroBadge}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCycleTheme}
              title={`主题：${themeMode === 'system' ? `跟随系统 (${resolvedTheme === 'dark' ? '深色' : '浅色'})` : themeMode === 'dark' ? '深色' : '浅色'}`}
              aria-label={themeAriaLabel}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {themeIcon}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="打开设置"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
            <div className="pl-2 text-right leading-tight font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
              <div className="font-medium">{timeStr}</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">{dateStr}</div>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
