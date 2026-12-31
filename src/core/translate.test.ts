import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTranslatePrompts,
  detectIsMostlyChinese,
  resolveEffectiveTargetLang,
  sanitizeTranslationHistory,
} from './translate';

test('detectIsMostlyChinese and resolveEffectiveTargetLang choose opposite language automatically', () => {
  assert.equal(detectIsMostlyChinese('你好世界'), true);
  assert.equal(detectIsMostlyChinese('Hello world from Tinycast'), false);
  assert.equal(resolveEffectiveTargetLang('请帮我总结', 'auto', 'auto'), 'en');
  assert.equal(resolveEffectiveTargetLang('Summarize this release note', 'auto', 'auto'), 'zh-CN');
  assert.equal(resolveEffectiveTargetLang('Hello', 'en', 'ja'), 'ja');
});

test('buildTranslatePrompts formats style and preserves target instructions', () => {
  const built = buildTranslatePrompts('Ship it today', 'auto', 'auto', 'formal');
  assert.equal(built.effectiveTarget, 'zh-CN');
  assert.match(built.systemInstruction, /Simplified Chinese/);
  assert.match(built.systemInstruction, /formal/i);
  assert.match(built.userPrompt, /Ship it today/);

  const explained = buildTranslatePrompts('idempotent', 'en', 'zh-CN', 'explain');
  assert.match(explained.systemInstruction, /vocabulary or nuance/i);
});

test('sanitizeTranslationHistory drops invalid items and clamps defaults', () => {
  const cleaned = sanitizeTranslationHistory([
    { id: 't1', sourceText: 'hi', translatedText: '你好', sourceLang: 'invalid', targetLang: 'zh-CN', style: 'bad', createdAt: 100 },
    { id: '', sourceText: 'skip', translatedText: 'skip' },
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].sourceLang, 'auto');
  assert.equal(cleaned[0].style, 'natural');
});
