/**
 * Pure helpers for custom user-managed applications and auto-discovered OS apps
 * across Windows and macOS. Zero DOM dependencies — unit tested via `node:test`.
 */

import { ResolvedPlatform } from './platform';

export type AppIconKey =
  | 'code'
  | 'terminal'
  | 'globe'
  | 'folder'
  | 'settings'
  | 'file'
  | 'calculator'
  | 'sparkles';

export const APP_ICON_KEYS: AppIconKey[] = [
  'code',
  'terminal',
  'globe',
  'folder',
  'settings',
  'file',
  'calculator',
  'sparkles',
];

export interface CustomAppRecord {
  id: string;
  name: string;
  category: string;
  windowsPath: string;
  macosPath: string;
  iconKey: AppIconKey;
}

export interface CustomAppDraft {
  name: string;
  category: string;
  windowsPath: string;
  macosPath: string;
  iconKey: AppIconKey;
}

export interface ScannedAppEntry {
  name: string;
  path: string;
  category: string;
  platform: ResolvedPlatform | 'linux';
  iconKey: AppIconKey;
}

export interface ScanAppsResult {
  ok: boolean;
  supported: boolean;
  source: 'tauri' | 'local-server' | 'web-sandbox';
  hostOs: string;
  apps: ScannedAppEntry[];
  message?: string;
}

export type ValidateCustomAppResult =
  | { ok: true; record: Omit<CustomAppRecord, 'id'> }
  | { ok: false; error: string };

export function validateCustomAppDraft(draft: CustomAppDraft): ValidateCustomAppResult {
  const name = draft.name.trim();
  const category = draft.category.trim() || '自定义应用';
  const windowsPath = draft.windowsPath.trim();
  const macosPath = draft.macosPath.trim();

  if (!name) {
    return { ok: false, error: '请输入应用名称。' };
  }
  if (!windowsPath && !macosPath) {
    return { ok: false, error: '请至少填写 Windows 或 macOS 的应用路径。' };
  }

  const iconKey: AppIconKey = APP_ICON_KEYS.includes(draft.iconKey) ? draft.iconKey : 'file';

  return {
    ok: true,
    record: {
      name: name.slice(0, 60),
      category: category.slice(0, 24),
      windowsPath: windowsPath.slice(0, 260),
      macosPath: macosPath.slice(0, 260),
      iconKey,
    },
  };
}

export function resolveCustomAppPath(app: CustomAppRecord, platform: ResolvedPlatform): string {
  if (platform === 'macos') {
    return app.macosPath.trim() || app.windowsPath.trim();
  }
  return app.windowsPath.trim() || app.macosPath.trim();
}

export function sanitizeCustomApps(raw: unknown): CustomAppRecord[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomAppRecord[] = [];
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `custom-app-${i + 1}`;
    if (seen.has(id)) continue;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    const windowsPath = typeof obj.windowsPath === 'string' ? obj.windowsPath.trim() : '';
    const macosPath = typeof obj.macosPath === 'string' ? obj.macosPath.trim() : '';
    if (!name || (!windowsPath && !macosPath)) continue;
    const category =
      typeof obj.category === 'string' && obj.category.trim() ? obj.category.trim() : '自定义应用';
    const iconKey: AppIconKey =
      typeof obj.iconKey === 'string' && APP_ICON_KEYS.includes(obj.iconKey as AppIconKey)
        ? (obj.iconKey as AppIconKey)
        : 'file';
    seen.add(id);
    out.push({
      id,
      name: name.slice(0, 60),
      category: category.slice(0, 24),
      windowsPath: windowsPath.slice(0, 260),
      macosPath: macosPath.slice(0, 260),
      iconKey,
    });
  }
  return out;
}

export function inferAppMeta(name: string, path = ''): { iconKey: AppIconKey; category: string } {
  const haystack = `${name} ${path}`.toLowerCase();
  if (/(code|cursor|xcode|intellij|webstorm|pycharm|goland|clion|rider|zed|sublime|vim|neovim|android studio)/.test(haystack)) {
    return { iconKey: 'code', category: '开发工具' };
  }
  if (/(terminal|iterm|warp|alacritty|kitty|wezterm|powershell|cmd|console|bash|zsh)/.test(haystack)) {
    return { iconKey: 'terminal', category: '终端' };
  }
  if (/(chrome|safari|edge|firefox|arc|brave|opera|vivaldi|browser|浏览器)/.test(haystack)) {
    return { iconKey: 'globe', category: '浏览器' };
  }
  if (/(chatgpt|claude|gemini|ollama|lm studio|copilot|perplexity|ai|raycast|notion)/.test(haystack)) {
    return { iconKey: 'sparkles', category: '效率工具' };
  }
  if (/(calculator|calc|计算器)/.test(haystack)) {
    return { iconKey: 'calculator', category: '系统工具' };
  }
  if (/(finder|explorer|files|访达|资源管理器)/.test(haystack)) {
    return { iconKey: 'folder', category: '系统工具' };
  }
  if (/(settings|preferences|系统设置|控制面板|system settings)/.test(haystack)) {
    return { iconKey: 'settings', category: '系统工具' };
  }
  return { iconKey: 'file', category: '系统应用' };
}

export function normalizeAppKey(value: string): string {
  return value.trim().toLowerCase().replace(/\\/g, '/').replace(/\/+$/, '');
}

export function markExistingScannedApps(
  scanned: ScannedAppEntry[],
  existing: { name: string; path: string }[]
): (ScannedAppEntry & { exists: boolean })[] {
  const existingNames = new Set(existing.map((e) => normalizeAppKey(e.name)));
  const existingPaths = new Set(existing.map((e) => normalizeAppKey(e.path)));
  const seenKeys = new Set<string>();
  const out: (ScannedAppEntry & { exists: boolean })[] = [];

  for (const item of scanned) {
    const pathKey = normalizeAppKey(item.path);
    const nameKey = normalizeAppKey(item.name);
    if (!nameKey || !pathKey || seenKeys.has(pathKey)) continue;
    seenKeys.add(pathKey);
    const exists = existingPaths.has(pathKey) || existingNames.has(nameKey);
    out.push({ ...item, exists });
  }
  return out;
}

export function scannedToCustomAppRecord(entry: ScannedAppEntry): Omit<CustomAppRecord, 'id'> {
  return {
    name: entry.name.trim().slice(0, 60),
    category: (entry.category.trim() || '系统应用').slice(0, 24),
    windowsPath: entry.platform === 'windows' ? entry.path.trim().slice(0, 260) : '',
    macosPath: entry.platform === 'macos' ? entry.path.trim().slice(0, 260) : entry.platform === 'linux' ? entry.path.trim().slice(0, 260) : '',
    iconKey: APP_ICON_KEYS.includes(entry.iconKey) ? entry.iconKey : 'file',
  };
}
