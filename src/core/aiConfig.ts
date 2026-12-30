/**
 * Pure AI model catalog, thinking-level compatibility rules, and system prompt presets.
 * Shared cleanly between the React UI and Express backend (`server.ts`).
 */

export type AIModelId = 'gemini-helium' | 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';

export type AIThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export type AIPresetId = 'assistant' | 'translator' | 'coder' | 'summarizer' | 'custom';

export interface AIModelDefinition {
  id: AIModelId;
  name: string;
  shortName: string;
  description: string;
  supportedThinkingLevels: AIThinkingLevel[];
  defaultThinkingLevel: AIThinkingLevel;
}

export interface AISettings {
  model: AIModelId;
  thinkingLevel: AIThinkingLevel;
  preset: AIPresetId;
  customSystemPrompt: string;
}

export const AI_MODELS: AIModelDefinition[] = [
  {
    id: 'gemini-helium',
    name: 'Gemini Helium',
    shortName: 'Helium',
    description: '均衡主力 · 适合日常问答、写作与综合任务',
    supportedThinkingLevels: ['minimal', 'low', 'medium', 'high'],
    defaultThinkingLevel: 'low',
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    shortName: 'Flash Lite',
    description: '极速轻量 · 低延迟翻译、改写与短文本处理',
    supportedThinkingLevels: ['minimal', 'low', 'medium', 'high'],
    defaultThinkingLevel: 'minimal',
  },
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    shortName: 'Hydrogen',
    description: '强化推理 · 适合代码分析、方案拆解与长文本',
    supportedThinkingLevels: ['low', 'medium', 'high'],
    defaultThinkingLevel: 'medium',
  },
];

export const AI_THINKING_LABELS: Record<AIThinkingLevel, string> = {
  minimal: '极简',
  low: '低',
  medium: '中',
  high: '高',
};

export const AI_PRESETS: { id: AIPresetId; label: string; prompt: string }[] = [
  {
    id: 'assistant',
    label: '通用助手',
    prompt:
      'You are Tinycast Quick AI, a crisp, concise desktop productivity assistant. Reply in the same language as the user (default to Simplified Chinese when prompted in Chinese). Keep answers focused, practical, and cleanly formatted in Markdown.',
  },
  {
    id: 'translator',
    label: '翻译专家',
    prompt:
      'You are a precise bilingual translator (Chinese <-> English). Translate user input naturally and idiomatically. If the input is Chinese, translate to natural English; if English or another language, translate to natural Simplified Chinese. Output only the translation unless clarification is requested.',
  },
  {
    id: 'coder',
    label: '代码助手',
    prompt:
      'You are a senior software engineer specializing in TypeScript, Rust, React, and Windows/Tauri development. Give direct, idiomatic code solutions and brief explanations. Use fenced code blocks with language tags.',
  },
  {
    id: 'summarizer',
    label: '精简总结',
    prompt:
      'You are a concise summarizer. Extract key points from the user text into short bullet points in Simplified Chinese. Skip filler intros and preserve exact commands, numbers, and names.',
  },
  {
    id: 'custom',
    label: '自定义',
    prompt: '',
  },
];

export const DEFAULT_AI_SETTINGS: AISettings = {
  model: 'gemini-helium',
  thinkingLevel: 'low',
  preset: 'assistant',
  customSystemPrompt: '',
};

export function getAIModel(id: string): AIModelDefinition {
  return AI_MODELS.find((m) => m.id === id) ?? AI_MODELS[0];
}

export function isValidAIModelId(id: unknown): id is AIModelId {
  return typeof id === 'string' && AI_MODELS.some((m) => m.id === id);
}

export function sanitizeThinkingLevel(modelId: AIModelId, level: unknown): AIThinkingLevel {
  const model = getAIModel(modelId);
  if (
    typeof level === 'string' &&
    model.supportedThinkingLevels.includes(level as AIThinkingLevel)
  ) {
    return level as AIThinkingLevel;
  }
  return model.defaultThinkingLevel;
}

export function resolveSystemInstruction(settings: Pick<AISettings, 'preset' | 'customSystemPrompt'>): string {
  if (settings.preset === 'custom' && settings.customSystemPrompt.trim()) {
    return settings.customSystemPrompt.trim().slice(0, 2000);
  }
  const found = AI_PRESETS.find((p) => p.id === settings.preset) ?? AI_PRESETS[0];
  return found.prompt || AI_PRESETS[0].prompt;
}
