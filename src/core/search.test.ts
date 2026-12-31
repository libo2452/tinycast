import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyClipboardText,
  computeUsageBoost,
  matchInlineQuicklink,
  rankSearchItems,
  recordUsage,
  sanitizeUsageStats,
  scoreTextMatch,
} from './search';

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

test('usage frequency promotes frequently used items without breaking exact matches', () => {
  const now = 1_700_000_000_000;
  let stats = recordUsage({}, 'app-b', now);
  stats = recordUsage(stats, 'app-b', now);
  stats = recordUsage(stats, 'app-b', now);
  assert.equal(stats['app-b'].count, 3);
  assert.ok(computeUsageBoost(stats['app-b'], now) > 0);
  assert.deepEqual(sanitizeUsageStats({ bad: { count: -1 }, ok: { count: 2, lastUsedAt: now } }), {
    ok: { count: 2, lastUsedAt: now },
  });

  const items = [
    { id: 'app-a', title: 'App Alpha', categoryWeight: 10 },
    { id: 'app-b', title: 'App Beta', categoryWeight: 10 },
  ];
  const rankedEmpty = rankSearchItems(items, '', stats, now);
  assert.equal(rankedEmpty[0].item.id, 'app-b');

  const rankedPrefix = rankSearchItems(items, 'app', stats, now);
  assert.equal(rankedPrefix[0].item.id, 'app-b');

  const rankedExact = rankSearchItems(
    [
      { id: 'app-a', title: 'app', categoryWeight: 10 },
      { id: 'app-b', title: 'App Beta', categoryWeight: 10 },
    ],
    'app',
    stats,
    now
  );
  assert.equal(rankedExact[0].item.id, 'app-a');
});

test('matchInlineQuicklink extracts keyword argument for argument quicklinks', () => {
  const links = [
    { id: 'ql-gh', name: 'GitHub', keyword: 'gh', urlTemplate: 'https://github.com/search?q={query}', needsArg: true },
    { id: 'ql-doc', name: 'Docs', keyword: 'doc', urlTemplate: 'https://v2.tauri.app/', needsArg: false },
  ];
  const matched = matchInlineQuicklink('gh react hooks', links);
  assert.ok(matched);
  assert.equal(matched.quicklink.id, 'ql-gh');
  assert.equal(matched.arg, 'react hooks');
  assert.equal(matchInlineQuicklink('doc something', links), null);
  assert.equal(matchInlineQuicklink('gh', links), null);
  assert.equal(matchInlineQuicklink('gh   ', links), null);
});

test('classifyClipboardText identifies links, code, and plain text', () => {
  assert.equal(classifyClipboardText('https://example.com/path'), 'link');
  assert.equal(classifyClipboardText('const x = () => 1;'), 'code');
  assert.equal(classifyClipboardText('明天下午三点开会'), 'text');
});
