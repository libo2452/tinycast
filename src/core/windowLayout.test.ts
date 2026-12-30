import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWindowFrame } from './windowLayout';

const screen = { width: 1440, height: 900, topInset: 0, bottomInset: 48, gap: 12 };

test('left-half and right-half split usable width cleanly with gap', () => {
  const left = computeWindowFrame('left-half', screen);
  const right = computeWindowFrame('right-half', screen);
  assert.equal(left.x, 12);
  assert.equal(left.y, 12);
  assert.equal(left.width, 702);
  assert.equal(right.x, 726);
  assert.equal(right.x + right.width, 1428);
  assert.equal(left.height, 900 - 48 - 24);
});

test('center stays inside screen bounds', () => {
  const frame = computeWindowFrame('center', screen);
  assert.ok(frame.x > 0 && frame.y > 0);
  assert.ok(frame.x + frame.width < screen.width);
  assert.ok(frame.y + frame.height < screen.height - screen.bottomInset);
});

test('restore returns previous frame when provided', () => {
  const prev = { x: 100, y: 80, width: 640, height: 480 };
  assert.deepEqual(computeWindowFrame('restore', screen, prev), prev);
});
