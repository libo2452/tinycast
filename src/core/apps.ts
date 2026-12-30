/**
 * Pure helpers for custom user-managed applications across Windows and macOS.
 * Zero DOM dependencies — unit tested via `node:test`.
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
