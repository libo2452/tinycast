import test from 'node:test';
import assert from 'node:assert/strict';
import { applySnippetAtBufferEnd, expandQuicklinkUrl, expandSnippetTemplate } from './snippets';

test('expands date, time, clipboard, and cursor offset', () => {
  const out = expandSnippetTemplate('Date: {date} {time} — {cursor} ({clipboard})', {
    now: new Date(2026, 11, 29, 9, 5),
    clipboard: 'https://tinycast.dev',
  });
  assert.equal(out.text, 'Date: 2026-12-29 09:05 —  (https://tinycast.dev)');
  assert.equal(out.cursorOffset, 'Date: 2026-12-29 09:05 — '.length);
});

test('applies snippet trigger at end of input buffer', () => {
  const snippets = [
    { id: '1', name: 'Today', keyword: '!date', template: '{date}', category: '通用' },
  ];
  const res = applySnippetAtBufferEnd('截止时间：!date', snippets, {
    now: new Date(2026, 11, 29, 17, 30),
    clipboard: '',
  });
  assert.ok(res);
  assert.equal(res.nextBuffer, '截止时间：2026-12-29');
  assert.equal(res.matched.id, '1');
});

test('expands quicklink url template with URI encoding', () => {
  assert.equal(
    expandQuicklinkUrl('https://github.com/search?q={query}', 'tauri windows'),
    'https://github.com/search?q=tauri%20windows'
  );
});
