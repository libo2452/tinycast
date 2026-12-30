/**
 * Cross-platform resolution and display helpers for Windows and macOS.
 * Pure TypeScript module tested via `node:test`.
 */

import { parseHotkey } from './hotkeys';

export type TargetPlatform = 'auto' | 'windows' | 'macos';
export type ResolvedPlatform = 'windows' | 'macos';

const APP_MACOS_META: Record<string, { name: string; path: string }> = {
  'app-vscode': {
    name: 'Visual Studio Code',
    path: '/Applications/Visual Studio Code.app',
  },
  'app-terminal': {
    name: 'Terminal',
    path: '/System/Applications/Utilities/Terminal.app',
  },
  'app-edge': {
    name: 'Microsoft Edge',
    path: '/Applications/Microsoft Edge.app',
  },
  'app-explorer': {
    name: 'Finder',
    path: '/System/Library/CoreServices/Finder.app',
  },
  'app-notepad': {
    name: 'TextEdit',
    path: '/System/Applications/TextEdit.app',
  },
  'app-calc': {
    name: 'Calculator',
    path: '/System/Applications/Calculator.app',
  },
  'app-settings': {
    name: 'System Settings',
    path: 'x-apple.systempreferences:',
  },
};

export function detectHostPlatform(userAgent = '', platformStr = ''): ResolvedPlatform {
  const combined = `${platformStr} ${userAgent}`.toLowerCase();
  if (
    combined.includes('macintosh') ||
    combined.includes('mac os x') ||
    combined.includes('macintel') ||
    combined.includes('darwin')
  ) {
    return 'macos';
  }
  return 'windows';
}

export function resolvePlatform(mode: TargetPlatform, host: ResolvedPlatform): ResolvedPlatform {
  if (mode === 'macos' || mode === 'windows') return mode;
  return host;
}

const MAC_KEY_GLYPHS: Record<string, string> = {
  space: 'Space',
  enter: '↩',
  return: '↩',
  escape: 'Esc',
  esc: 'Esc',
  backspace: '⌫',
  delete: '⌦',
  tab: '⇥',
  left: '←',
  right: '→',
  up: '↑',
  down: '↓',
};

/**
 * Formats a canonical hotkey string (`Alt+Shift+C`, `Ctrl+,`, `Win+Alt+Left`)
 * using native macOS modifier glyphs (`⌃`, `⌥`, `⇧`, `⌘`) when on macOS,
 * or keeps clean Windows text labels otherwise.
 */
export function formatHotkeyForPlatform(combo: string, platform: ResolvedPlatform): string {
  if (!combo.trim()) return '';
  if (platform === 'windows') return combo;

  const parsed = parseHotkey(combo);
  if (!parsed) return combo;

  const mods: string[] = [];
  if (parsed.ctrl) mods.push('⌃');
  if (parsed.alt) mods.push('⌥');
  if (parsed.shift) mods.push('⇧');
  if (parsed.meta) mods.push('⌘');

  const mappedKey = MAC_KEY_GLYPHS[parsed.key.toLowerCase()] ?? parsed.key;
  return `${mods.join('')}${mappedKey}`;
}

export function getAppPlatformMeta(
  app: { id: string; name: string; path: string },
  platform: ResolvedPlatform
): { name: string; path: string } {
  if (platform === 'macos' && APP_MACOS_META[app.id]) {
    return APP_MACOS_META[app.id];
  }
  return { name: app.name, path: app.path };
}
