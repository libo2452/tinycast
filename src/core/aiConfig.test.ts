import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_PRESETS,
  buildChatCompletionsUrl,
  getActiveAIModelLabel,
  resolveSystemInstruction,
  sanitizeAISettings,
  sanitizeCustomModels,
  validateCustomBaseUrl,
  validateCustomModelDraft,
} from './aiConfig';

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

test('validateCustomBaseUrl allows public HTTPS and blocks unsafe/internal hosts', () => {
  assert.deepEqual(validateCustomBaseUrl('https://api.deepseek.com/v1/'), {
    ok: true,
    url: 'https://api.deepseek.com/v1',
  });
  assert.deepEqual(validateCustomBaseUrl('https://api.openai.com/v1/chat/completions'), {
    ok: true,
    url: 'https://api.openai.com/v1',
  });
  assert.equal(
    buildChatCompletionsUrl('https://api.deepseek.com/v1/'),
    'https://api.deepseek.com/v1/chat/completions'
  );
  assert.equal(
    buildChatCompletionsUrl('https://api.openai.com/v1/chat/completions'),
    'https://api.openai.com/v1/chat/completions'
  );

  for (const blocked of [
    'http://api.openai.com/v1',
    'https://localhost:11434/v1',
    'https://127.0.0.1/v1',
    'https://169.254.169.254/latest/meta-data',
    'https://10.0.0.5/v1',
    'https://172.16.0.1/v1',
    'https://192.168.1.10/v1',
    'https://[::1]/v1',
    'https://user:pass@api.openai.com/v1',
  ]) {
    assert.equal(validateCustomBaseUrl(blocked).ok, false, `Expected blocked: ${blocked}`);
  }
});

test('validateCustomModelDraft validates required fields and clamps numeric params', () => {
  assert.equal(
    validateCustomModelDraft({
      name: '',
      baseUrl: 'https://api.openai.com/v1',
      modelId: 'gpt-4o-mini',
      temperature: 0.7,
      maxTokens: 2048,
    }).ok,
    false
  );
  assert.equal(
    validateCustomModelDraft({
      name: 'Bad Model ID',
      baseUrl: 'https://api.openai.com/v1',
      modelId: 'gpt 4o',
      temperature: 0.7,
      maxTokens: 2048,
    }).ok,
    false
  );
  const ok = validateCustomModelDraft({
    name: '  DeepSeek Chat ',
    baseUrl: 'https://api.deepseek.com/v1/',
    modelId: ' deepseek-chat ',
    temperature: 5,
    maxTokens: 999999,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.name, 'DeepSeek Chat');
    assert.equal(ok.value.baseUrl, 'https://api.deepseek.com/v1');
    assert.equal(ok.value.modelId, 'deepseek-chat');
    assert.equal(ok.value.temperature, 2);
    assert.equal(ok.value.maxTokens, 32768);
  }
});

test('sanitizeCustomModels, sanitizeAISettings, and active label handle generic models and legacy fields', () => {
  const cleaned = sanitizeCustomModels([
    {
      id: 'c1',
      name: 'DeepSeek',
      baseUrl: 'https://api.deepseek.com/v1',
      modelId: 'deepseek-chat',
      temperature: 0.6,
      maxTokens: 4096,
    },
    {
      id: 'c1',
      name: 'Duplicate',
      baseUrl: 'https://api.openai.com/v1',
      modelId: 'gpt-4o-mini',
      temperature: 0.7,
      maxTokens: 2048,
    },
    {
      id: 'c2',
      name: 'Blocked',
      baseUrl: 'http://localhost:8000/v1',
      modelId: 'local',
      temperature: 0.7,
      maxTokens: 2048,
    },
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].id, 'c1');

  // Legacy fields from older backups should be cleanly dropped without crashing
  const settings = sanitizeAISettings({
    provider: 'gemini',
    model: 'gemini-4-hydrogen',
    thinkingLevel: 'high',
    activeCustomModelId: 'missing',
    customModels: cleaned,
  });
  assert.equal(settings.activeCustomModelId, 'c1');
  assert.equal('provider' in settings, false);
  assert.equal('model' in settings, false);
  assert.equal(getActiveAIModelLabel(settings).name, 'DeepSeek');
  assert.equal(getActiveAIModelLabel(settings).configured, true);

  const emptySettings = sanitizeAISettings({ customModels: [] });
  assert.equal(getActiveAIModelLabel(emptySettings).name, '未配置模型');
  assert.equal(getActiveAIModelLabel(emptySettings).configured, false);
});
