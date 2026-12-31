/**
 * Hybrid Shell IPC Bridge (Option B: Tauri 2 + React).
 *
 * Supports both Windows (`SetWindowPos` / `cmd start`) and macOS (`open` / `osascript` Accessibility).
 * When running inside the standard browser preview, calls execute cleanly against
 * the local adapter so the full UX can be tested immediately.
 */

import { ScanAppsResult, ScannedAppEntry } from '../core/apps';
import { detectHostPlatform, ResolvedPlatform } from '../core/platform';
import { WindowLayoutAction } from '../core/windowLayout';

type TauriInvoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

declare global {
  interface Window {
    __TAURI_INTERNALS__?: {
      invoke: TauriInvoke;
    };
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && typeof window.__TAURI_INTERNALS__?.invoke === 'function';
}

function getRuntimePlatform(): ResolvedPlatform {
  if (typeof navigator === 'undefined') return 'windows';
  return detectHostPlatform(navigator.userAgent, navigator.platform);
}

async function invokeIfTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!isTauriRuntime()) return null;
  return window.__TAURI_INTERNALS__!.invoke<T>(cmd, args);
}

export const tauriBridge = {
  runtimeName(): string {
    if (!isTauriRuntime()) return 'Web Preview Adapter';
    return getRuntimePlatform() === 'macos'
      ? 'Tauri 2 (macOS Native IPC)'
      : 'Tauri 2 (Windows Native IPC)';
  },

  async launchApp(path: string): Promise<{ ok: boolean; via: string }> {
    const res = await invokeIfTauri<boolean>('launch_app', { path });
    if (res !== null) return { ok: res, via: 'tauri-rust' };
    return { ok: true, via: 'preview' };
  },

  async scanInstalledApps(): Promise<ScanAppsResult> {
    if (isTauriRuntime()) {
      try {
        const res = await invokeIfTauri<ScannedAppEntry[]>('scan_installed_apps');
        const apps = Array.isArray(res) ? res : [];
        return {
          ok: true,
          supported: true,
          source: 'tauri',
          hostOs: getRuntimePlatform(),
          apps,
          message:
            apps.length > 0
              ? `已通过 Tauri 2 扫描到 ${apps.length} 个本机应用`
              : '未在系统常见应用目录发现可用程序',
        };
      } catch (err) {
        return {
          ok: false,
          supported: true,
          source: 'tauri',
          hostOs: getRuntimePlatform(),
          apps: [],
          message: err instanceof Error ? err.message : '扫描系统应用失败',
        };
      }
    }

    try {
      const response = await fetch('/api/apps/scan');
      const data = (await response.json()) as ScanAppsResult;
      if (response.ok && data && typeof data === 'object') {
        return {
          ok: Boolean(data.ok),
          supported: Boolean(data.supported),
          source: data.supported ? 'local-server' : 'web-sandbox',
          hostOs: data.hostOs || 'unknown',
          apps: Array.isArray(data.apps) ? data.apps : [],
          message: data.message,
        };
      }
    } catch {
      // Fallback explanation below when no backend route is reachable
    }

    return {
      ok: true,
      supported: false,
      source: 'web-sandbox',
      hostOs: getRuntimePlatform(),
      apps: [],
      message:
        '浏览器预览无法直接读取本机已安装应用。请在 macOS 或 Windows 本机运行 Tauri 2 桌面端（或本机 npm run dev）后点击自动拉取。',
    };
  },

  async applyWindowLayout(action: WindowLayoutAction, gap: number): Promise<{ ok: boolean; via: string }> {
    const res = await invokeIfTauri<boolean>('apply_window_layout', { action, gap });
    if (res !== null) {
      return {
        ok: res,
        via: getRuntimePlatform() === 'macos' ? 'macos-accessibility' : 'win32-setwindowpos',
      };
    }
    return { ok: true, via: 'preview-stage' };
  },

  async copyText(text: string): Promise<boolean> {
    const res = await invokeIfTauri<boolean>('write_clipboard_text', { text });
    if (res !== null) return res;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Clipboard API can be denied in headless or restricted iframes
    }
    return false;
  },

  async pasteText(
    text: string,
    hideBeforePaste = true
  ): Promise<{ copied: boolean; pasted: boolean; fallbackReason?: string; via: string }> {
    if (isTauriRuntime()) {
      try {
        const res = await invokeIfTauri<{
          copied: boolean;
          pasted: boolean;
          fallbackReason?: string | null;
        }>('paste_to_frontmost', { text, hideBeforePaste });
        if (res !== null) {
          return {
            copied: Boolean(res.copied),
            pasted: Boolean(res.pasted),
            fallbackReason: res.fallbackReason ?? undefined,
            via: 'tauri-rust',
          };
        }
      } catch (err) {
        return {
          copied: false,
          pasted: false,
          fallbackReason: err instanceof Error ? err.message : String(err),
          via: 'tauri-rust',
        };
      }
    }
    const copied = await this.copyText(text);
    return { copied, pasted: false, via: 'preview' };
  },

  async setClipboardWatcherEnabled(enabled: boolean): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      await invokeIfTauri<boolean>('set_clipboard_watcher_enabled', { enabled });
    } catch {
      // Ignore watcher toggle failures in restricted environments
    }
  },

  async setClipboardPrivacyConfig(ignoreSecrets: boolean, ignoredApps: string[]): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      await invokeIfTauri<void>('set_clipboard_privacy_config', { ignoreSecrets, ignoredApps });
    } catch {
      // Ignore privacy sync errors in older shells
    }
  },

  async setAutoHideOnBlur(enabled: boolean): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      await invokeIfTauri<void>('set_auto_hide_on_blur', { enabled });
    } catch {
      // Ignore auto-hide sync errors in older shells
    }
  },

  async setAutostartEnabled(enabled: boolean): Promise<{ ok: boolean; error?: string }> {
    if (!isTauriRuntime()) return { ok: true };
    try {
      await invokeIfTauri<boolean>('set_autostart_enabled', { enabled });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  },

  async readSelectedText(): Promise<{ text: string; error?: string; via: string }> {
    if (isTauriRuntime()) {
      try {
        const res = await invokeIfTauri<string>('read_selected_text');
        return { text: typeof res === 'string' ? res : '', via: 'tauri-rust' };
      } catch (err) {
        return {
          text: '',
          error: err instanceof Error ? err.message : String(err),
          via: 'tauri-rust',
        };
      }
    }
    const sel = typeof window !== 'undefined' ? window.getSelection()?.toString().trim() ?? '' : '';
    return { text: sel, via: 'browser-selection' };
  },

  async setTrayTitle(title: string | null, status?: 'idle' | 'running' | 'paused'): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      await invokeIfTauri<void>('set_tray_title', { title, status });
    } catch {
      // Ignore tray title failures on unsupported desktops
    }
  },

  async openExternalUrl(url: string): Promise<{ ok: boolean; via: string; error?: string }> {
    const cleanUrl = url.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      return { ok: false, via: 'validation', error: '仅支持 http:// 或 https:// 链接' };
    }
    if (isTauriRuntime()) {
      try {
        const res = await invokeIfTauri<boolean>('open_url', { url: cleanUrl });
        return { ok: Boolean(res), via: 'tauri-shell' };
      } catch (err) {
        return {
          ok: false,
          via: 'tauri-shell',
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
    try {
      const anchor = document.createElement('a');
      anchor.href = cleanUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return { ok: true, via: 'browser-link' };
    } catch (err) {
      return {
        ok: false,
        via: 'browser-link',
        error: err instanceof Error ? err.message : '浏览器阻止了新标签页跳转',
      };
    }
  },

  async hidePalette(): Promise<void> {
    await invokeIfTauri<void>('hide_palette');
  },

  async setPaletteAlwaysOnTop(pinned: boolean): Promise<{ ok: boolean; via: string }> {
    const res = await invokeIfTauri<boolean>('set_palette_always_on_top', { pinned });
    if (res !== null) return { ok: res, via: 'tauri-rust' };
    return { ok: true, via: 'preview' };
  },

  async startWindowDrag(): Promise<boolean> {
    const res = await invokeIfTauri<boolean>('start_palette_drag');
    return res !== null ? res : false;
  },

  async clearGlobalHotkeys(): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      await invokeIfTauri<void>('clear_global_hotkeys');
    } catch {
      // Ignore transient unregister errors while recording a shortcut
    }
  },

  async syncGlobalHotkeys(
    bindings: { id: string; combo: string; targetPath?: string }[],
    windowGap?: number
  ): Promise<{
    ok: boolean;
    count: number;
    failed: { id: string; combo: string; reason: string }[];
    via: string;
  }> {
    if (!isTauriRuntime()) {
      return { ok: true, count: bindings.length, failed: [], via: 'preview' };
    }
    try {
      const res = await invokeIfTauri<{
        registered: number;
        failed: { id: string; combo: string; reason: string }[];
      }>('sync_global_hotkeys', { bindings, windowGap });
      if (res !== null) {
        return {
          ok: res.failed.length === 0,
          count: res.registered,
          failed: Array.isArray(res.failed) ? res.failed : [],
          via: 'tauri-rust',
        };
      }
    } catch (err) {
      return {
        ok: false,
        count: 0,
        failed: [
          {
            id: 'global',
            combo: '',
            reason: err instanceof Error ? err.message : String(err),
          },
        ],
        via: 'tauri-rust',
      };
    }
    return { ok: true, count: 0, failed: [], via: 'preview' };
  },

  onNativeEvent(listener: (event: string, payload: unknown) => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ event?: string; payload?: unknown }>).detail;
      if (detail && typeof detail.event === 'string') {
        listener(detail.event, detail.payload);
      }
    };
    window.addEventListener('tinycast:ipc', handler);
    return () => window.removeEventListener('tinycast:ipc', handler);
  },
};
