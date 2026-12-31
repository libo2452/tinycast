/**
 * Pure configuration import/export & Raycast format adapter.
 * Supports:
 * 1) Tinycast Mini native backup JSON (round-trip)
 * 2) Raycast unencrypted JSON exports:
 *    - Snippets JSON array: [{ name, text, keyword? }]
 *    - Quicklinks JSON array: [{ name, link, openWith? }]
 *    - Combined object: { snippets?, quicklinks?, notes?, clipboardHistory?, clipboard?, settings? }
 * 3) Clear error detection for password-encrypted binary `.rayconfig` exports.
 */

import {
  AISettings,
  sanitizeAISettings,
} from './aiConfig';
import { CustomAppRecord, sanitizeCustomApps } from './apps';
import { sanitizeIgnoredApps } from './clipboardFilter';
import { sanitizePaletteOffset, sanitizePaletteSize, sanitizePinnedIds } from './paletteWindow';
import { SnippetRecord } from './snippets';

export interface ExportableSettings {
  theme: 'system' | 'light' | 'dark';
  platform?: 'auto' | 'windows' | 'macos';
  windowGap: number;
  maxClipboardItems: number;
  autoCloseOnRun: boolean;
  autoHideOnBlur?: boolean;
  clipboardIgnoreSecrets?: boolean;
  clipboardIgnoredApps?: string[];
  aiPersistHistory?: boolean;
  paletteAlwaysOnTop?: boolean;
  paletteOffset?: { x: number; y: number };
  paletteSize?: { width: number; height: number };
  pinnedIds?: string[];
  customApps?: CustomAppRecord[];
  hotkeys: {
    togglePalette: string;
    clipboardHistory: string;
    translateSelection?: string;
    openNotes?: string;
    windowLeftHalf: string;
    windowRightHalf: string;
    windowMaximize: string;
    openSettings: string;
  };
  appHotkeys?: Record<string, string>;
  ai?: AISettings;
}

export interface ExportableClipboardItem {
  id: string;
  content: string;
  kind: 'text' | 'code' | 'link';
  sourceApp: string;
  pinned: boolean;
  createdAt: number;
}

export interface ExportableQuicklink {
  id: string;
  name: string;
  keyword: string;
  urlTemplate: string;
  needsArg: boolean;
}

export interface ExportableNote {
  id: string;
  title: string;
  content: string;
  pinned?: boolean;
  updatedAt: number;
}

export interface TinycastConfigPayload {
  format: 'tinycast-mini';
  version: 1;
  exportedAt: string;
  settings: ExportableSettings;
  clipboard: ExportableClipboardItem[];
  snippets: SnippetRecord[];
  quicklinks: ExportableQuicklink[];
  notes: ExportableNote[];
}

export interface ParsedImportBundle {
  sourceFormat: 'tinycast-mini' | 'raycast-snippets' | 'raycast-quicklinks' | 'raycast-combined';
  sourceLabel: string;
  settings?: Partial<ExportableSettings>;
  clipboard?: ExportableClipboardItem[];
  snippets?: SnippetRecord[];
  quicklinks?: ExportableQuicklink[];
  notes?: ExportableNote[];
  warnings: string[];
}

export type ParseImportResult =
  | { ok: true; bundle: ParsedImportBundle }
  | { ok: false; error: string };

function makeId(prefix: string, idx: number): string {
  return `${prefix}-imp-${idx}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Normalize Raycast dynamic placeholders (`{argument}`, `{argument name="..."}`,
 * `{argument name="..." default="..."}`) to Tinycast `{query}` for quicklinks.
 */
export function normalizeRaycastQuicklinkUrl(rawUrl: string): { url: string; needsArg: boolean } {
  const replaced = rawUrl.replace(/\{argument(?:\s+[^}]*)?\}/gi, '{query}');
  const needsArg = replaced.includes('{query}');
  return { url: replaced, needsArg };
}

/**
 * Normalize Raycast snippet text placeholders (`{clipboard}`, `{cursor}`, `{date}`, `{time}`, `{uuid}`).
 */
export function normalizeRaycastSnippetText(rawText: string): string {
  return rawText
    .replace(/\{clipboard(?:\s+[^}]*)?\}/gi, '{clipboard}')
    .replace(/\{date(?:\s+[^}]*)?\}/gi, '{date}')
    .replace(/\{time(?:\s+[^}]*)?\}/gi, '{time}')
    .replace(/\{uuid\}/gi, '{uuid}')
    .replace(/\{cursor\}/gi, '{cursor}');
}

export function buildTinycastExport(data: {
  settings: ExportableSettings;
  clipboard: ExportableClipboardItem[];
  snippets: SnippetRecord[];
  quicklinks: ExportableQuicklink[];
  notes: ExportableNote[];
}): string {
  const payload: TinycastConfigPayload = {
    format: 'tinycast-mini',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: data.settings,
    clipboard: data.clipboard,
    snippets: data.snippets,
    quicklinks: data.quicklinks,
    notes: data.notes,
  };
  return JSON.stringify(payload, null, 2);
}

export function buildRaycastCompatibleExport(data: {
  snippets: SnippetRecord[];
  quicklinks: ExportableQuicklink[];
}): string {
  const payload = {
    snippets: data.snippets.map((s) => ({
      name: s.name,
      keyword: s.keyword,
      text: s.template,
    })),
    quicklinks: data.quicklinks.map((q) => ({
      name: q.name,
      link: q.urlTemplate.replaceAll('{query}', '{argument}'),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

function extractArray(source: unknown): unknown[] | undefined {
  if (Array.isArray(source)) return source;
  if (source && typeof source === 'object' && Array.isArray((source as Record<string, unknown>).items)) {
    return (source as Record<string, unknown>).items as unknown[];
  }
  return undefined;
}

function parseSnippetList(raw: unknown[]): SnippetRecord[] {
  const result: SnippetRecord[] = [];
  raw.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : typeof obj.title === 'string' ? obj.title.trim() : '';
    const templateRaw =
      typeof obj.template === 'string'
        ? obj.template
        : typeof obj.text === 'string'
        ? obj.text
        : typeof obj.snippet === 'string'
        ? obj.snippet
        : typeof obj.content === 'string'
        ? obj.content
        : '';
    if (!templateRaw.trim()) return;
    const keyword =
      typeof obj.keyword === 'string' && obj.keyword.trim()
        ? obj.keyword.trim()
        : name
        ? `!${name.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '').slice(0, 8)}`
        : `!snip${i + 1}`;
    result.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : makeId('snip', i),
      name: name || `导入片段 ${i + 1}`,
      keyword,
      template: normalizeRaycastSnippetText(templateRaw),
      category: typeof obj.category === 'string' && obj.category.trim() ? obj.category : 'Raycast 导入',
    });
  });
  return result;
}

function parseQuicklinkList(raw: unknown[]): ExportableQuicklink[] {
  const result: ExportableQuicklink[] = [];
  raw.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    const linkRaw =
      typeof obj.urlTemplate === 'string'
        ? obj.urlTemplate
        : typeof obj.link === 'string'
        ? obj.link
        : typeof obj.url === 'string'
        ? obj.url
        : '';
    if (!linkRaw.trim()) return;
    const { url, needsArg } = normalizeRaycastQuicklinkUrl(linkRaw.trim());
    const keyword =
      typeof obj.keyword === 'string' && obj.keyword.trim()
        ? obj.keyword.trim()
        : typeof obj.alias === 'string' && obj.alias.trim()
        ? obj.alias.trim()
        : name
        ? name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 8) || `ql${i + 1}`
        : `ql${i + 1}`;
    result.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : makeId('ql', i),
      name: name || `导入链接 ${i + 1}`,
      keyword,
      urlTemplate: url,
      needsArg,
    });
  });
  return result;
}

function parseTimestamp(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    if (!Number.isNaN(ms)) return ms;
  }
  return fallback;
}

function parseClipboardList(raw: unknown[]): ExportableClipboardItem[] {
  const result: ExportableClipboardItem[] = [];
  raw.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Record<string, unknown>;
    const content =
      typeof obj.content === 'string'
        ? obj.content
        : typeof obj.text === 'string'
        ? obj.text
        : typeof obj.value === 'string'
        ? obj.value
        : typeof obj.title === 'string'
        ? obj.title
        : '';
    if (!content.trim()) return;
    const trimmed = content.trim();
    const rawKind = typeof obj.kind === 'string' ? obj.kind : typeof obj.type === 'string' ? obj.type : '';
    const kind: 'text' | 'code' | 'link' =
      rawKind === 'code' || rawKind === 'link' || rawKind === 'text'
        ? rawKind
        : /^https?:\/\//i.test(trimmed)
        ? 'link'
        : 'text';
    const sourceApp =
      typeof obj.sourceApp === 'string' && obj.sourceApp.trim()
        ? obj.sourceApp.trim()
        : typeof obj.sourceAppName === 'string' && obj.sourceAppName.trim()
        ? obj.sourceAppName.trim()
        : typeof obj.app === 'string' && obj.app.trim()
        ? obj.app.trim()
        : '导入';
    result.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : makeId('clip', i),
      content,
      kind,
      sourceApp,
      pinned: Boolean(obj.pinned),
      createdAt: parseTimestamp(obj.createdAt ?? obj.date ?? obj.timestamp, Date.now() - i * 60000),
    });
  });
  return result;
}

function parseNotesList(raw: unknown[]): ExportableNote[] {
  const result: ExportableNote[] = [];
  raw.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Record<string, unknown>;
    const title =
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim()
        : `导入便签 ${i + 1}`;
    const content =
      typeof obj.content === 'string'
        ? obj.content
        : typeof obj.text === 'string'
        ? obj.text
        : typeof obj.body === 'string'
        ? obj.body
        : typeof obj.markdown === 'string'
        ? obj.markdown
        : '';
    result.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : makeId('note', i),
      title,
      content,
      pinned: Boolean(obj.pinned),
      updatedAt: parseTimestamp(obj.updatedAt ?? obj.modifiedAt ?? obj.date, Date.now()),
    });
  });
  return result;
}

function parseSettings(raw: unknown): Partial<ExportableSettings> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const out: Partial<ExportableSettings> = {};
  if (obj.theme === 'system' || obj.theme === 'light' || obj.theme === 'dark') {
    out.theme = obj.theme;
  }
  if (obj.platform === 'auto' || obj.platform === 'windows' || obj.platform === 'macos') {
    out.platform = obj.platform;
  }
  if (typeof obj.windowGap === 'number' && Number.isFinite(obj.windowGap)) {
    out.windowGap = Math.max(0, Math.min(48, Math.round(obj.windowGap)));
  }
  if (typeof obj.maxClipboardItems === 'number' && Number.isFinite(obj.maxClipboardItems)) {
    out.maxClipboardItems = Math.max(20, Math.min(500, Math.round(obj.maxClipboardItems)));
  }
  if (typeof obj.autoCloseOnRun === 'boolean') {
    out.autoCloseOnRun = obj.autoCloseOnRun;
  }
  if (typeof obj.autoHideOnBlur === 'boolean') {
    out.autoHideOnBlur = obj.autoHideOnBlur;
  }
  if (typeof obj.clipboardIgnoreSecrets === 'boolean') {
    out.clipboardIgnoreSecrets = obj.clipboardIgnoreSecrets;
  }
  if (Array.isArray(obj.clipboardIgnoredApps)) {
    out.clipboardIgnoredApps = sanitizeIgnoredApps(obj.clipboardIgnoredApps);
  }
  if (typeof obj.aiPersistHistory === 'boolean') {
    out.aiPersistHistory = obj.aiPersistHistory;
  }
  if (typeof obj.paletteAlwaysOnTop === 'boolean') {
    out.paletteAlwaysOnTop = obj.paletteAlwaysOnTop;
  }
  if (obj.paletteOffset && typeof obj.paletteOffset === 'object') {
    out.paletteOffset = sanitizePaletteOffset(obj.paletteOffset);
  }
  if (obj.paletteSize && typeof obj.paletteSize === 'object') {
    out.paletteSize = sanitizePaletteSize(obj.paletteSize);
  }
  if (Array.isArray(obj.pinnedIds)) {
    out.pinnedIds = sanitizePinnedIds(obj.pinnedIds);
  }
  if (Array.isArray(obj.customApps)) {
    out.customApps = sanitizeCustomApps(obj.customApps);
  }
  if (obj.hotkeys && typeof obj.hotkeys === 'object') {
    const hk = obj.hotkeys as Record<string, unknown>;
    const nextHk: Partial<ExportableSettings['hotkeys']> = {};
    for (const k of [
      'togglePalette',
      'clipboardHistory',
      'translateSelection',
      'openNotes',
      'windowLeftHalf',
      'windowRightHalf',
      'windowMaximize',
      'openSettings',
    ] as const) {
      if (typeof hk[k] === 'string' && hk[k].trim()) {
        nextHk[k] = (hk[k] as string).trim();
      }
    }
    if (Object.keys(nextHk).length > 0) {
      out.hotkeys = nextHk as ExportableSettings['hotkeys'];
    }
  }
  if (obj.appHotkeys && typeof obj.appHotkeys === 'object' && !Array.isArray(obj.appHotkeys)) {
    const rawAppHk = obj.appHotkeys as Record<string, unknown>;
    const parsedAppHk: Record<string, string> = {};
    for (const [id, combo] of Object.entries(rawAppHk)) {
      if (id.trim() && typeof combo === 'string' && combo.trim()) {
        parsedAppHk[id.trim()] = combo.trim();
      }
    }
    out.appHotkeys = parsedAppHk;
  }
  if (obj.ai && typeof obj.ai === 'object') {
    out.ai = sanitizeAISettings(obj.ai as Partial<AISettings>);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function parseConfigImport(rawText: string, fileName = ''): ParseImportResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: '文件内容为空，请选择有效的 JSON 配置文件。' };
  }

  // Heuristic check for password-encrypted binary `.rayconfig` exports
  const looksBinary = /[\x00-\x08\x0E-\x1F]/.test(trimmed.slice(0, 64));
  if (looksBinary || (fileName.toLowerCase().endsWith('.rayconfig') && !trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return {
      ok: false,
      error:
        '检测到加密的 Raycast `.rayconfig` 二进制文件，请通过「选择文件导入」上传并在弹出的密码框中输入导出密码解锁（本地解密）。',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'JSON 解析失败，请检查文件格式是否完整。' };
  }

  // Case 1: Raycast Snippets array or Quicklinks array
  if (Array.isArray(parsed)) {
    const hasLink = parsed.some(
      (x) => x && typeof x === 'object' && ('link' in x || 'urlTemplate' in x)
    );
    const hasSnippet = parsed.some(
      (x) => x && typeof x === 'object' && ('text' in x || 'template' in x)
    );
    if (hasLink) {
      const quicklinks = parseQuicklinkList(parsed);
      if (quicklinks.length === 0) return { ok: false, error: '未识别到有效的快捷链接条目。' };
      return {
        ok: true,
        bundle: {
          sourceFormat: 'raycast-quicklinks',
          sourceLabel: 'Raycast Quicklinks JSON',
          quicklinks,
          warnings: [],
        },
      };
    }
    if (hasSnippet) {
      const snippets = parseSnippetList(parsed);
      if (snippets.length === 0) return { ok: false, error: '未识别到有效的文本片段条目。' };
      return {
        ok: true,
        bundle: {
          sourceFormat: 'raycast-snippets',
          sourceLabel: 'Raycast Snippets JSON',
          snippets,
          warnings: [],
        },
      };
    }
    return { ok: false, error: '无法识别该 JSON 数组，请确认为 Raycast Snippets 或 Quicklinks 导出格式。' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: '不支持的配置结构，根节点需为 JSON 对象或数组。' };
  }

  const obj = parsed as Record<string, unknown>;
  const warnings: string[] = [];

  // Case 2: Tinycast Mini native backup
  if (obj.format === 'tinycast-mini') {
    return {
      ok: true,
      bundle: {
        sourceFormat: 'tinycast-mini',
        sourceLabel: 'Tinycast Mini 配置文件',
        settings: parseSettings(obj.settings),
        clipboard: Array.isArray(obj.clipboard) ? parseClipboardList(obj.clipboard) : undefined,
        snippets: Array.isArray(obj.snippets) ? parseSnippetList(obj.snippets) : undefined,
        quicklinks: Array.isArray(obj.quicklinks) ? parseQuicklinkList(obj.quicklinks) : undefined,
        notes: Array.isArray(obj.notes) ? parseNotesList(obj.notes) : undefined,
        warnings,
      },
    };
  }

  // Case 3: Combined Raycast JSON backup/export object (supports nested `data` / `categories` wrappers)
  const nestedData =
    obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : obj.categories && typeof obj.categories === 'object' && !Array.isArray(obj.categories)
      ? (obj.categories as Record<string, unknown>)
      : null;

  const rawSnippets =
    extractArray(obj.snippets) ?? extractArray(nestedData?.snippets);
  const rawQuicklinks =
    extractArray(obj.quicklinks) ??
    extractArray(obj.links) ??
    extractArray(nestedData?.quicklinks) ??
    extractArray(nestedData?.links);
  const rawNotes =
    extractArray(obj.notes) ??
    extractArray(obj.raycastNotes) ??
    extractArray(nestedData?.notes) ??
    extractArray(nestedData?.raycastNotes);
  const rawClip =
    extractArray(obj.clipboardHistory) ??
    extractArray(obj.clipboard) ??
    extractArray(nestedData?.clipboardHistory) ??
    extractArray(nestedData?.clipboard);

  const snippets = rawSnippets ? parseSnippetList(rawSnippets) : undefined;
  const quicklinks = rawQuicklinks ? parseQuicklinkList(rawQuicklinks) : undefined;
  const notes = rawNotes ? parseNotesList(rawNotes) : undefined;
  const clipboard = rawClip ? parseClipboardList(rawClip) : undefined;
  const settings = parseSettings(obj.settings ?? nestedData?.settings);

  const hasContent =
    Boolean(snippets?.length) ||
    Boolean(quicklinks?.length) ||
    Boolean(notes?.length) ||
    Boolean(clipboard?.length) ||
    Boolean(settings);

  if (obj.extensions || nestedData?.extensions) {
    warnings.push('已跳过 Raycast 扩展字段（当前混合壳 MVP 不运行 Raycast JS 扩展）。');
  }
  if (obj.windowManagement || nestedData?.windowManagement) {
    warnings.push('已跳过 Raycast 窗口管理预设字段。');
  }

  if (!hasContent && !snippets && !quicklinks && !notes && !clipboard && !settings) {
    return {
      ok: false,
      error: '未在文件中找到可导入的 snippets、quicklinks、notes、clipboard 或 settings 字段。',
    };
  }

  return {
    ok: true,
    bundle: {
      sourceFormat: 'raycast-combined',
      sourceLabel: fileName.toLowerCase().endsWith('.rayconfig')
        ? 'Raycast .rayconfig 备份'
        : 'Raycast JSON 配置',
      snippets: snippets && snippets.length > 0 ? snippets : undefined,
      quicklinks: quicklinks && quicklinks.length > 0 ? quicklinks : undefined,
      notes: notes && notes.length > 0 ? notes : undefined,
      clipboard: clipboard && clipboard.length > 0 ? clipboard : undefined,
      settings,
      warnings,
    },
  };
}
