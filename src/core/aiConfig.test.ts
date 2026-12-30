import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_PRESETS,
  getAIModel,
  isValidAIModelId,
  resolveSystemInstruction,
  sanitizeThinkingLevel,
} from './aiConfig';

test('validates allowlisted model IDs and falls back safely', () => {
  assert.equal(isValidAIModelId('gemini-helium'), true);
  assert.equal(isValidAIModelId('gemini-3.5-flash-lite'), true);
  assert.equal(isValidAIModelId('gemini-4-hydrogen'), true);
  assert.equal(isValidAIModelId('gemini-2.0-flash'), false);
  assert.equal(getAIModel('unknown-model').id, 'gemini-helium');
});

test('sanitizes unsupported thinking_level for gemini-4-hydrogen', () => {
  assert.equal(sanitizeThinkingLevel('gemini-4-hydrogen', 'minimal'), 'medium');
  assert.equal(sanitizeThinkingLevel('gemini-4-hydrogen', 'high'), 'high');
  assert.equal(sanitizeThinkingLevel('gemini-3.5-flash-lite', 'minimal'), 'minimal');
});

test('resolves preset and custom system instructions', () => {
  const translator = resolveSystemInstruction({ preset: 'translator', customSystemPrompt: '' });
  assert.equal(translator, AI_PRESETS.find((p) => p.id === 'translator')?.prompt);

  const custom = resolveSystemInstruction({
    preset: 'custom',
    customSystemPrompt: '  Always answer in 3 words.  ',
  });
  assert.equal(custom, 'Always answer in 3 words.');

  const emptyCustom = resolveSystemInstruction({ preset: 'custom', customSystemPrompt: '   ' });
  assert.equal(emptyCustom, AI_PRESETS[0].prompt);
});
