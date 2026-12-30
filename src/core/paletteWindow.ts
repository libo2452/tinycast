/**
 * Pure helpers for command palette dragging bounds and feature pinning.
 * Zero DOM dependencies — unit tested via `node:test`.
 */

export interface PaletteOffset {
  x: number;
  y: number;
}

export interface PaletteBoundsInput {
  viewportWidth: number;
  viewportHeight: number;
  paletteWidth: number;
  paletteHeight: number;
  /** Top edge reserved for host menu bar when centered (e.g., macOS 28px). */
  topInset?: number;
  /** Bottom edge reserved for host taskbar (e.g., Windows 48px). */
  bottomInset?: number;
  /** Baseline top offset when offset.y === 0 (e.g., pt-14 / pt-20). */
  baseTop?: number;
  margin?: number;
}

/**
 * Clamps a relative palette offset `{ x, y }` so the palette header and drag
 * handle remain comfortably inside the visible viewport on resize or drag.
 */
export function clampPaletteOffset(
  offset: PaletteOffset,
  bounds: PaletteBoundsInput
): PaletteOffset {
  const margin = bounds.margin ?? 12;
  const topInset = bounds.topInset ?? 0;
  const bottomInset = bounds.bottomInset ?? 0;
  const baseTop = bounds.baseTop ?? 56;

  const maxAbsX = Math.max(0, Math.floor((bounds.viewportWidth - bounds.paletteWidth) / 2 - margin));
  const minX = -maxAbsX;
  const maxX = maxAbsX;

  const minY = Math.round(topInset + margin - baseTop);
  const minVisibleHeight = Math.min(bounds.paletteHeight, 120);
  const maxY = Math.max(
    minY,
    Math.round(bounds.viewportHeight - bottomInset - margin - baseTop - minVisibleHeight)
  );

  const clampedX = Math.min(maxX, Math.max(minX, Number.isFinite(offset.x) ? offset.x : 0));
  const clampedY = Math.min(maxY, Math.max(minY, Number.isFinite(offset.y) ? offset.y : 0));

  return {
    x: Math.round(clampedX),
    y: Math.round(clampedY),
  };
}

/**
 * Toggles an item id in the ordered pinned list without duplicates.
 * Newly pinned items are appended to preserve existing pinned order.
 */
export function togglePinnedId(pinnedIds: string[], id: string): string[] {
  const normalized = id.trim();
  if (!normalized) return pinnedIds;
  if (pinnedIds.includes(normalized)) {
    return pinnedIds.filter((item) => item !== normalized);
  }
  return [...pinnedIds, normalized];
}

/**
 * Separates items into user-ordered pinned items and remaining items.
 * Guarantees no item appears in both arrays.
 */
export function partitionPinnedItems<T extends { id: string }>(
  items: T[],
  pinnedIds: string[]
): { pinned: T[]; rest: T[] } {
  if (pinnedIds.length === 0) {
    return { pinned: [], rest: items };
  }
  const byId = new Map(items.map((item) => [item.id, item]));
  const pinnedSet = new Set<string>();
  const pinned: T[] = [];

  for (const id of pinnedIds) {
    const found = byId.get(id);
    if (found && !pinnedSet.has(id)) {
      pinned.push(found);
      pinnedSet.add(id);
    }
  }

  const rest = items.filter((item) => !pinnedSet.has(item.id));
  return { pinned, rest };
}

export function sanitizePaletteOffset(raw: unknown): PaletteOffset {
  if (!raw || typeof raw !== 'object') return { x: 0, y: 0 };
  const obj = raw as Record<string, unknown>;
  const x = typeof obj.x === 'number' && Number.isFinite(obj.x) ? Math.round(obj.x) : 0;
  const y = typeof obj.y === 'number' && Number.isFinite(obj.y) ? Math.round(obj.y) : 0;
  return {
    x: Math.max(-2000, Math.min(2000, x)),
    y: Math.max(-2000, Math.min(2000, y)),
  };
}

export function sanitizePinnedIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string') {
      const id = entry.trim();
      if (id && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

export interface PaletteSize {
  width: number;
  height: number;
}

export const DEFAULT_PALETTE_SIZE: PaletteSize = {
  width: 740,
  height: 492,
};

export const MIN_PALETTE_WIDTH = 560;
export const MIN_PALETTE_HEIGHT = 380;

export function clampPaletteSize(
  size: PaletteSize,
  viewportWidth: number,
  viewportHeight: number,
  margin = 24
): PaletteSize {
  const maxW = Math.max(MIN_PALETTE_WIDTH, Math.min(1160, Math.floor(viewportWidth - margin)));
  const maxH = Math.max(MIN_PALETTE_HEIGHT, Math.min(820, Math.floor(viewportHeight - 108)));
  const w = Number.isFinite(size.width) ? size.width : DEFAULT_PALETTE_SIZE.width;
  const h = Number.isFinite(size.height) ? size.height : DEFAULT_PALETTE_SIZE.height;
  return {
    width: Math.round(Math.min(maxW, Math.max(MIN_PALETTE_WIDTH, w))),
    height: Math.round(Math.min(maxH, Math.max(MIN_PALETTE_HEIGHT, h))),
  };
}

export function sanitizePaletteSize(raw: unknown): PaletteSize {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PALETTE_SIZE };
  const obj = raw as Record<string, unknown>;
  const width =
    typeof obj.width === 'number' && Number.isFinite(obj.width)
      ? Math.round(obj.width)
      : DEFAULT_PALETTE_SIZE.width;
  const height =
    typeof obj.height === 'number' && Number.isFinite(obj.height)
      ? Math.round(obj.height)
      : DEFAULT_PALETTE_SIZE.height;
  return {
    width: Math.min(1160, Math.max(MIN_PALETTE_WIDTH, width)),
    height: Math.min(820, Math.max(MIN_PALETTE_HEIGHT, height)),
  };
}
