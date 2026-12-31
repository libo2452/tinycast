import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNoteFromAIReply,
  MAX_PERSISTED_AI_MESSAGES,
  sanitizeAIMessages,
  sanitizeMarkdownFilename,
} from './aiClient';

test('sanitizeAIMessages filters invalid records and caps history length', () => {
  const many = Array.from({ length: MAX_PERSISTED_AI_MESSAGES + 10 }, (_, idx) => ({
    id: `m-${idx}`,
    role: idx % 2 === 0 ? 'user' : 'assistant',
    content: `msg ${idx}`,
    createdAt: idx,
  }));
  const cleaned = sanitizeAIMessages([
    ...many,
    { id: 'bad-role', role: 'system', content: 'nope' },
    { id: 'empty', role: 'user', content: '   ' },
    null,
  ]);
  assert.equal(cleaned.length, MAX_PERSISTED_AI_MESSAGES);
  assert.equal(cleaned[0].id, 'm-10');
  assert.equal(cleaned[cleaned.length - 1].id, `m-${MAX_PERSISTED_AI_MESSAGES + 9}`);
});

test('buildNoteFromAIReply generates concise title and quotes prompt', () => {
  const shortNote = buildNoteFromAIReply('## 要点\n- 第一条\n- 第二条', '总结今天会议的核心决策与后续行动计划并列出负责人');
  assert.equal(shortNote.title, '总结今天会议的核心决策与后续行动计划并列出负责人');
  assert.ok(shortNote.content.startsWith('> 提问：'));
  assert.ok(shortNote.content.includes('## 要点'));

  const longNote = buildNoteFromAIReply(
    '回复内容',
    '请帮我详细总结今天产品评审会议的所有核心决策、风险点与后续行动计划以及各自负责人'
  );
  assert.ok(longNote.title.length <= 29);
  assert.ok(longNote.title.endsWith('…'));
});

test('sanitizeMarkdownFilename removes invalid path characters', () => {
  assert.equal(sanitizeMarkdownFilename('Tauri 2: 打包/测试?*'), 'Tauri-2-打包-测试.md');
  assert.equal(sanitizeMarkdownFilename('   '), 'tinycast-note.md');
});
