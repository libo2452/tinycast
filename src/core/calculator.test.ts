import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateQuery } from './calculator';

test('evaluates arithmetic with operator precedence', () => {
  const res = evaluateQuery('125 * 8 + 40');
  assert.ok(res);
  assert.equal(res.kind, 'arithmetic');
  assert.equal(res.result, '1,040');
});

test('evaluates percentage phrase', () => {
  const res = evaluateQuery('15% of 240');
  assert.ok(res);
  assert.equal(res.rawValue, 36);
});

test('converts length, temperature, data, and currency', () => {
  assert.equal(evaluateQuery('100 km to mi')?.result, '62.1371 mi');
  assert.equal(evaluateQuery('32 f to c')?.result, '0 °C');
  assert.equal(evaluateQuery('2 gb to mb')?.result, '2,048 MB');
  assert.equal(evaluateQuery('100 usd to cny')?.result, '724 CNY');
});

test('converts number bases and date offsets', () => {
  assert.equal(evaluateQuery('0xff to dec')?.result, '255');
  assert.equal(evaluateQuery('255 to hex')?.result, '0xFF');
  const fixedNow = new Date(2026, 0, 10);
  const d = evaluateQuery('today + 14 days', fixedNow);
  assert.ok(d);
  assert.equal(d.rawValue, '2026-01-24');
});

test('returns null for normal text queries or division by zero', () => {
  assert.equal(evaluateQuery('clipboard history'), null);
  assert.equal(evaluateQuery('10 / 0'), null);
});
