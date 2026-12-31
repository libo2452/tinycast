/**
 * Pure keyboard shortcut formatting, matching, and conflict detection utilities.
 * Shared across global system hotkeys and per-app launcher hotkeys.
 */

export interface HotkeyEventLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

export interface ParsedHotkey {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  key: string; // Uppercase normalized key name
}

const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'OS']);

function normalizeKeyName(key: string, code?: string): string {
  if (key === ' ' || code === 'Space') return 'Space';
  if (key === 'Comma' || code === 'Comma') return ',';
  if (key === 'Period' || code === 'Period') return '.';
  if (key === 'Slash' || code === 'Slash') return '/';
  if (key === 'Semicolon' || code === 'Semicolon') return ';';
  if (key === 'Quote' || code === 'Quote') return "'";
  if (key === 'BracketLeft' || code === 'BracketLeft') return '[';
  if (key === 'BracketRight' || code === 'BracketRight') return ']';
  if (key === 'Backslash' || code === 'Backslash') return '\\';
  if (key === 'Backquote' || code === 'Backquote') return '`';
  if (key === 'Minus' || code === 'Minus') return '-';
  if (key === 'Equal' || code === 'Equal') return '=';
  if (key.startsWith('Arrow')) return key.replace('Arrow', '');
  if (code && code.startsWith('Key') && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code && code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  if (key.length === 1) return key.toUpperCase();
  return key;
}

export function formatHotkeyEvent(e: HotkeyEventLike): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  const key = normalizeKeyName(e.key, e.code);
  if (!key) return null;
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  if (e.metaKey) parts.push('Win');
  parts.push(key);
  return parts.join('+');
}

export function parseHotkey(combo: string): ParsedHotkey | null {
  const trimmed = combo.trim();
  if (!trimmed) return null;
  const segments = trimmed.split('+').map((s) => s.trim()).filter(Boolean);
  if (segments.length === 0) return null;

  let ctrl = false;
  let alt = false;
  let shift = false;
  let meta = false;
  let key = '';

  for (const seg of segments) {
    const lower = seg.toLowerCase();
    if (lower === 'ctrl' || lower === 'control') {
      ctrl = true;
    } else if (lower === 'alt' || lower === 'option') {
      alt = true;
    } else if (lower === 'shift') {
      shift = true;
    } else if (lower === 'win' || lower === 'meta' || lower === 'super' || lower === 'cmd' || lower === 'command') {
      meta = true;
    } else {
      key = seg.length === 1 ? seg.toUpperCase() : seg;
    }
  }

  if (!key) return null;
  return { ctrl, alt, shift, meta, key };
}

export function canonicalizeHotkey(combo: string): string {
  const parsed = parseHotkey(combo);
  if (!parsed) return '';
  const parts: string[] = [];
  if (parsed.ctrl) parts.push('Ctrl');
  if (parsed.alt) parts.push('Alt');
  if (parsed.shift) parts.push('Shift');
  if (parsed.meta) parts.push('Win');
  parts.push(parsed.key);
  return parts.join('+');
}

export function matchesHotkey(e: HotkeyEventLike, combo: string | undefined): boolean {
  if (!combo) return false;
  const parsed = parseHotkey(combo);
  if (!parsed) return false;
  if (
    e.ctrlKey !== parsed.ctrl ||
    e.altKey !== parsed.alt ||
    e.shiftKey !== parsed.shift ||
    e.metaKey !== parsed.meta
  ) {
    return false;
  }
  const eventKey = normalizeKeyName(e.key, e.code);
  return eventKey.toLowerCase() === parsed.key.toLowerCase();
}

export function findHotkeyConflict(
  combo: string,
  entries: { id: string; label: string; combo: string }[],
  excludeId?: string
): { id: string; label: string } | null {
  const target = canonicalizeHotkey(combo).toLowerCase();
  if (!target) return null;
  for (const entry of entries) {
    if (excludeId && entry.id === excludeId) continue;
    if (canonicalizeHotkey(entry.combo).toLowerCase() === target) {
      return { id: entry.id, label: entry.label };
    }
  }
  return null;
}
