import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseInlineMarkdown,
  parseMarkdownBlocks,
  sanitizeMarkdownUrl,
  toggleTaskCheckbox,
} from './markdown.ts';

test('parses headings, task lists, code blocks, blockquotes, and tables', () => {
  const md = [
    '# Title',
    '',
    '- [x] Done task',
    '- [ ] Open task',
    '',
    '> Quote line',
    '',
    '```ts',
    'const x = 1;',
    '```',
    '',
    '| Key | Val |',
    '| --- | --- |',
    '| a | 1 |',
  ].join('\n');

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'list');
  if (blocks[1].type === 'list') {
    assert.equal(blocks[1].items[0].kind, 'task');
    assert.equal(blocks[1].items[0].checked, true);
    assert.equal(blocks[1].items[0].lineIndex, 2);
    assert.equal(blocks[1].items[1].checked, false);
    assert.equal(blocks[1].items[1].lineIndex, 3);
  }
  assert.equal(blocks[2].type, 'blockquote');
  assert.equal(blocks[3].type, 'code');
  assert.equal(blocks[4].type, 'table');
});

test('parses inline formatting and blocks unsafe link protocols', () => {
  const tokens = parseInlineMarkdown('**bold** *em* `code` ~~old~~ [ok](https://example.com) [bad](javascript:alert(1))');
  assert.equal(tokens.some((t) => t.type === 'bold'), true);
  assert.equal(tokens.some((t) => t.type === 'italic'), true);
  assert.equal(tokens.some((t) => t.type === 'code'), true);
  assert.equal(tokens.some((t) => t.type === 'strike'), true);
  const links = tokens.filter((t) => t.type === 'link');
  assert.equal(links.length, 1);
  if (links[0].type === 'link') {
    assert.equal(links[0].href, 'https://example.com');
  }
  assert.equal(sanitizeMarkdownUrl('javascript:void(0)'), null);
  assert.equal(sanitizeMarkdownUrl('mailto:test@example.com'), 'mailto:test@example.com');
});

test('toggles task list checkboxes by exact line index', () => {
  const md = '- [ ] First\n- [x] Second';
  assert.equal(toggleTaskCheckbox(md, 0), '- [x] First\n- [x] Second');
  assert.equal(toggleTaskCheckbox(md, 1), '- [ ] First\n- [ ] Second');
  assert.equal(toggleTaskCheckbox(md, 99), md);
});
