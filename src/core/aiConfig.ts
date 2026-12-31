/**
 * Pure generic OpenAI-compatible AI model configuration, URL validation,
 * parameter clamping, and system prompt presets.
 * Shared cleanly between the React UI and Express backend (`server.ts`).
 */

export type AIPresetId = 'assistant' | 'translator' | 'coder' | 'summarizer' | 'custom';

export interface CustomAIModelProfile {
  id: string;
  name: string;
  baseUrl: string;
  modelId: string;
  temperature: number;
  maxTokens: number;
}

export interface CustomAIModelDraft {
  name: string;
  baseUrl: string;
  modelId: string;
  temperature: string | number;
  maxTokens: string | number;
}

export interface GenericProviderTemplate {
  id: string;
  label: string;
  name: string;
  baseUrl: string;
  modelId: string;
}

export interface AISettings {
  activeCustomModelId: string | null;
  customModels: CustomAIModelProfile[];
  preset: AIPresetId;
  customSystemPrompt: string;
}

export interface AIModelStatus {
  hasCustomKey: boolean;
  defaultCustomBaseUrl: string | null;
  defaultCustomModel: string | null;
}

export const MAX_CUSTOM_AI_MODELS = 20;
export const DEFAULT_CUSTOM_TEMPERATURE = 0.7;
export const DEFAULT_CUSTOM_MAX_TOKENS = 2048;

export const GENERIC_PROVIDER_TEMPLATES: GenericProviderTemplate[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    name: 'GPT-4o mini',
    baseUrl: 'https://api.openai.com/v1',
    modelId: 'gpt-4o-mini',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    name: 'DeepSeek Chat',
    baseUrl: 'https://api.deepseek.com/v1',
    modelId: 'deepseek-chat',
  },
  {
    id: 'qwen',
    label: '通义千问',
    name: 'Qwen Plus',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    modelId: 'qwen-plus',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    name: 'OpenRouter GPT-4o mini',
    baseUrl: 'https://openrouter.ai/api/v1',
    modelId: 'openai/gpt-4o-mini',
  },
  {
    id: 'groq',
    label: 'Groq',
    name: 'Llama 3.3 70B',
    baseUrl: 'https://api.groq.com/openai/v1',
    modelId: 'llama-3.3-70b-versatile',
  },
  {
    id: 'siliconflow',
    label: '硅基流动',
    name: 'Qwen2.5 7B',
    baseUrl: 'https://api.siliconflow.cn/v1',
    modelId: 'Qwen/Qwen2.5-7B-Instruct',
  },
];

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
  activeCustomModelId: null,
  customModels: [],
  preset: 'assistant',
  customSystemPrompt: '',
};

export function resolveSystemInstruction(
  settings: Pick<AISettings, 'preset' | 'customSystemPrompt'>
): string {
  if (settings.preset === 'custom' && settings.customSystemPrompt.trim()) {
    return settings.customSystemPrompt.trim().slice(0, 2000);
  }
  const found = AI_PRESETS.find((p) => p.id === settings.preset) ?? AI_PRESETS[0];
  return found.prompt || AI_PRESETS[0].prompt;
}

export function isPrivateOrBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === 'metadata.google.internal' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1'
  ) {
    return true;
  }
  if (/^fc[0-9a-f]{2}:/i.test(host) || /^fd[0-9a-f]{2}:/i.test(host) || /^fe80:/i.test(host)) {
    return true;
  }
  if (/^::ffff:/i.test(host)) {
    return isPrivateOrBlockedHostname(host.slice(7));
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => Number(n));
    if (octets.some((n) => n < 0 || n > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
}

export function buildChatCompletionsUrl(baseUrl: string): string {
  return `${normalizeBaseUrl(baseUrl)}/chat/completions`;
}

export function validateCustomBaseUrl(
  raw: unknown
): { ok: true; url: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, error: '请填写 API Base URL（例如 https://api.openai.com/v1）。' };
  }
  const normalized = normalizeBaseUrl(raw);
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, error: 'Base URL 格式无效，请输入完整的 HTTPS 地址。' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: '出于安全考虑，通用模型接口仅支持 HTTPS 地址。' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Base URL 中不能包含账号或密码信息。' };
  }
  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    return { ok: false, error: '不支持本机、局域网或内网元数据地址，请填写公网 API 域名。' };
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return { ok: true, url: `${parsed.origin}${cleanPath}` };
}

export function clampTemperature(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return DEFAULT_CUSTOM_TEMPERATURE;
  return Math.max(0, Math.min(2, Math.round(num * 100) / 100));
}

export function clampMaxTokens(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return DEFAULT_CUSTOM_MAX_TOKENS;
  return Math.max(128, Math.min(32768, Math.round(num)));
}

export function validateCustomModelDraft(
  draft: CustomAIModelDraft
): { ok: true; value: Omit<CustomAIModelProfile, 'id'> } | { ok: false; error: string } {
  const name = draft.name.trim();
  if (!name) {
    return { ok: false, error: '请输入模型显示名称。' };
  }
  if (name.length > 60) {
    return { ok: false, error: '模型名称请控制在 60 个字符以内。' };
  }
  const urlRes = validateCustomBaseUrl(draft.baseUrl);
  if (!urlRes.ok) {
    return { ok: false, error: urlRes.error };
  }
  const modelId = draft.modelId.trim();
  if (!modelId) {
    return { ok: false, error: '请输入模型 ID（例如 gpt-4o-mini 或 deepseek-chat）。' };
  }
  if (modelId.length > 120 || /\s/.test(modelId)) {
    return { ok: false, error: '模型 ID 不能包含空格，且需在 120 个字符以内。' };
  }
  return {
    ok: true,
    value: {
      name,
      baseUrl: urlRes.url,
      modelId,
      temperature: clampTemperature(draft.temperature),
      maxTokens: clampMaxTokens(draft.maxTokens),
    },
  };
}

export function sanitizeCustomModels(raw: unknown): CustomAIModelProfile[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomAIModelProfile[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : '';
    if (!id || seen.has(id)) continue;
    const validated = validateCustomModelDraft({
      name: typeof obj.name === 'string' ? obj.name : '',
      baseUrl: typeof obj.baseUrl === 'string' ? obj.baseUrl : '',
      modelId: typeof obj.modelId === 'string' ? obj.modelId : '',
      temperature:
        typeof obj.temperature === 'number' || typeof obj.temperature === 'string'
          ? obj.temperature
          : DEFAULT_CUSTOM_TEMPERATURE,
      maxTokens:
        typeof obj.maxTokens === 'number' || typeof obj.maxTokens === 'string'
          ? obj.maxTokens
          : DEFAULT_CUSTOM_MAX_TOKENS,
    });
    if (!validated.ok) continue;
    seen.add(id);
    out.push({ id, ...validated.value });
    if (out.length >= MAX_CUSTOM_AI_MODELS) break;
  }
  return out;
}

export function sanitizeAISettings(
  raw: Partial<AISettings> | Record<string, unknown> | undefined,
  fallback: AISettings = DEFAULT_AI_SETTINGS
): AISettings {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<AISettings>;
  const presetCandidate = input.preset;
  const preset: AIPresetId = AI_PRESETS.some((p) => p.id === presetCandidate)
    ? (presetCandidate as AIPresetId)
    : fallback.preset;
  const customSystemPrompt =
    typeof input.customSystemPrompt === 'string'
      ? input.customSystemPrompt.slice(0, 2000)
      : fallback.customSystemPrompt;
  const customModels =
    input.customModels !== undefined
      ? sanitizeCustomModels(input.customModels)
      : fallback.customModels;

  const candidateCustomId =
    input.activeCustomModelId !== undefined
      ? input.activeCustomModelId
      : fallback.activeCustomModelId;
  const activeCustomModelId =
    candidateCustomId && customModels.some((m) => m.id === candidateCustomId)
      ? candidateCustomId
      : customModels[0]?.id ?? null;

  return {
    activeCustomModelId,
    customModels,
    preset,
    customSystemPrompt,
  };
}

export function getActiveCustomModel(
  settings: Pick<AISettings, 'activeCustomModelId' | 'customModels'>
): CustomAIModelProfile | null {
  if (!settings.customModels.length) return null;
  if (settings.activeCustomModelId) {
    const found = settings.customModels.find((m) => m.id === settings.activeCustomModelId);
    if (found) return found;
  }
  return settings.customModels[0];
}

export function getActiveAIModelLabel(settings: AISettings): {
  name: string;
  shortName: string;
  configured: boolean;
} {
  const custom = getActiveCustomModel(settings);
  if (custom) {
    return {
      name: custom.name,
      shortName: custom.name.slice(0, 18),
      configured: true,
    };
  }
  return {
    name: '未配置模型',
    shortName: '未配置',
    configured: false,
  };
}
