/**
 * Hybrid Shell IPC Bridge (Option B: Tauri 2 + React).
 *
 * Supports both Windows (`SetWindowPos` / `cmd start`) and macOS (`open` / `osascript` Accessibility).
 * When running inside the standard browser preview, calls execute cleanly against
 * the local adapter so the full UX can be tested immediately.
 */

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

  async openExternalUrl(url: string): Promise<{ ok: boolean; via: string }> {
    const res = await invokeIfTauri<boolean>('open_url', { url });
    if (res !== null) return { ok: res, via: 'tauri-shell' };
    return { ok: true, via: 'preview' };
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

  async syncGlobalHotkeys(
    bindings: { id: string; combo: string; targetPath?: string }[]
  ): Promise<{ ok: boolean; count: number; via: string }> {
    const res = await invokeIfTauri<number>('sync_global_hotkeys', { bindings });
    if (res !== null) return { ok: true, count: res, via: 'tauri-rust' };
    return { ok: true, count: bindings.length, via: 'preview' };
  },
};
