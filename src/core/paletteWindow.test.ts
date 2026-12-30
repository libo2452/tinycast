import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPaletteOffset,
  clampPaletteSize,
  DEFAULT_PALETTE_SIZE,
  partitionPinnedItems,
  sanitizePaletteOffset,
  sanitizePaletteSize,
  sanitizePinnedIds,
  togglePinnedId,
} from './paletteWindow';

test('clampPaletteOffset keeps palette within desktop viewport bounds', () => {
  const clamped = clampPaletteOffset(
    { x: 900, y: -200 },
    {
      viewportWidth: 1440,
      viewportHeight: 900,
      paletteWidth: 740,
      paletteHeight: 500,
      topInset: 28,
      bottomInset: 0,
      baseTop: 80,
      margin: 12,
    }
  );
  // maxAbsX = floor((1440 - 740)/2 - 12) = 338
  assert.equal(clamped.x, 338);
  // minY = 28 + 12 - 80 = -40
  assert.equal(clamped.y, -40);
});

test('clampPaletteOffset handles narrow viewports without negative max range', () => {
  const clamped = clampPaletteOffset(
    { x: 150, y: 1200 },
    {
      viewportWidth: 640,
      viewportHeight: 600,
      paletteWidth: 740,
      paletteHeight: 400,
      topInset: 0,
      bottomInset: 48,
      baseTop: 56,
      margin: 12,
    }
  );
  assert.equal(clamped.x, 0);
  // maxY = 600 - 48 - 12 - 56 - 120 = 364
  assert.equal(clamped.y, 364);
});

test('togglePinnedId adds and removes ids without duplicates', () => {
  assert.deepEqual(togglePinnedId(['cmd-ai'], 'cmd-notes'), ['cmd-ai', 'cmd-notes']);
  assert.deepEqual(togglePinnedId(['cmd-ai', 'cmd-notes'], 'cmd-ai'), ['cmd-notes']);
  assert.deepEqual(togglePinnedId(['cmd-ai'], '   '), ['cmd-ai']);
});

test('partitionPinnedItems preserves pin order and avoids duplicates', () => {
  const items = [
    { id: 'a', title: 'Alpha' },
    { id: 'b', title: 'Beta' },
    { id: 'c', title: 'Gamma' },
  ];
  const { pinned, rest } = partitionPinnedItems(items, ['c', 'missing', 'a', 'c']);
  assert.deepEqual(
    pinned.map((i) => i.id),
    ['c', 'a']
  );
  assert.deepEqual(
    rest.map((i) => i.id),
    ['b']
  );
});

test('sanitizePaletteOffset and sanitizePinnedIds guard against invalid persisted data', () => {
  assert.deepEqual(sanitizePaletteOffset({ x: 42.6, y: Number.NaN }), { x: 43, y: 0 });
  assert.deepEqual(sanitizePaletteOffset({ x: 99999, y: -99999 }), { x: 2000, y: -2000 });
  assert.deepEqual(sanitizePinnedIds(['cmd-ai', 123, 'cmd-ai', '  cmd-notes  ', '']), [
    'cmd-ai',
    'cmd-notes',
  ]);
});

test('clampPaletteSize and sanitizePaletteSize enforce safe min and max bounds', () => {
  assert.deepEqual(clampPaletteSize({ width: 200, height: 100 }, 1440, 900), {
    width: 560,
    height: 380,
  });
  assert.deepEqual(clampPaletteSize({ width: 1500, height: 950 }, 1440, 900), {
    width: 1160,
    height: 792,
  });
  assert.deepEqual(sanitizePaletteSize(null), DEFAULT_PALETTE_SIZE);
  assert.deepEqual(sanitizePaletteSize({ width: 840.4, height: 610.6 }), {
    width: 840,
    height: 611,
  });
});
