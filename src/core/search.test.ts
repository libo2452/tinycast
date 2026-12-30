import test from 'node:test';
import assert from 'node:assert/strict';
import { rankSearchItems, scoreTextMatch } from './search';

test('exact match outranks prefix and fuzzy matches', () => {
  const exact = scoreTextMatch('notes', 'Notes');
  const prefix = scoreTextMatch('notes', 'Notes History');
  const fuzzy = scoreTextMatch('notes', 'Notification Settings');
  assert.ok(exact && prefix && fuzzy);
  assert.ok(exact.score > prefix.score);
  assert.ok(prefix.score > fuzzy.score);
});

test('non-matching subsequence returns null', () => {
  assert.equal(scoreTextMatch('xyz', 'Clipboard History'), null);
});

test('rankSearchItems orders by relevance and keeps empty queries intact', () => {
  const items = [
    { id: '1', title: 'Clipboard History', keywords: ['paste', 'copy'] },
    { id: '2', title: 'Calculator', keywords: ['math'] },
    { id: '3', title: 'Copy Path', keywords: ['file'] },
  ];
  assert.equal(rankSearchItems(items, '').length, 3);
  const ranked = rankSearchItems(items, 'paste');
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].item.id, '1');
});
