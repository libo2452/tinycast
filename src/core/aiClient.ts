/**
 * Unified AI client for both Web/dev (`/api/ai/*`) and standalone Tauri 2 desktop
 * (`ai_chat_stream` / `ai_test_model` native Rust commands).
 * Never requires or stores API keys inside React UI state.
 */

import { isTauriRuntime, tauriBridge } from '../bridge/tauriBridge';

export interface AIChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface PersistedAIMessage extends AIChatMessageInput {
  id: string;
  createdAt: number;
}

export interface AIChatRequestParams {
  messages: AIChatMessageInput[];
  baseUrl: string;
  modelId: string;
  temperature: number;
  maxTokens: number;
  systemInstruction: string;
}

export const MAX_PERSISTED_AI_MESSAGES = 60;

export function sanitizeAIMessages(raw: unknown): PersistedAIMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: PersistedAIMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const role = obj.role;
    if (role !== 'user' && role !== 'assistant') continue;
    if (typeof obj.content !== 'string' || !obj.content.trim()) continue;
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 80)
        : `ai-${Date.now()}-${out.length}`;
    const createdAt =
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
        ? obj.createdAt
        : Date.now();
    out.push({
      id,
      role,
      content: obj.content.slice(0, 20000),
      createdAt,
    });
  }
  return out.slice(-MAX_PERSISTED_AI_MESSAGES);
}

export function buildNoteFromAIReply(
  assistantContent: string,
  userPrompt?: string
): { title: string; content: string } {
  const cleanContent = assistantContent.trim();
  const cleanPrompt = (userPrompt ?? '').trim().replace(/\s+/g, ' ');
  const firstHeading = cleanContent
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.length > 0 && !line.startsWith('```'));

  let rawTitle = cleanPrompt || firstHeading || 'AI 便签';
  rawTitle = rawTitle.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '').trim();
  const title = rawTitle.length > 28 ? `${rawTitle.slice(0, 28)}…` : rawTitle || 'AI 便签';

  const content = cleanPrompt
    ? `> 提问：${cleanPrompt}\n\n${cleanContent}`
    : cleanContent;

  return { title, content };
}

export function sanitizeMarkdownFilename(title: string): string {
  const base = title
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `${base || 'tinycast-note'}.md`;
}

export async function streamAIChat(
  params: AIChatRequestParams,
  onDelta: (chunk: string) => void,
  signal?: AbortSignal
): Promise<string> {
  if (isTauriRuntime()) {
    const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    let accumulated = '';
    let settled = false;

    return new Promise<string>((resolve, reject) => {
      const cleanup = (unsubscribe: () => void) => {
        if (signal) {
          signal.removeEventListener('abort', onAbort);
        }
        unsubscribe();
      };

      let unsubscribe = () => {};
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup(unsubscribe);
        reject(new DOMException('Aborted', 'AbortError'));
      };

      unsubscribe = tauriBridge.onNativeEvent((event, payload) => {
        if (event !== 'tinycast://ai-stream' || typeof payload !== 'string' || settled) return;
        try {
          const parsed = JSON.parse(payload) as {
            requestId?: string;
            type?: string;
            text?: string;
            error?: string;
          };
          if (parsed.requestId !== requestId) return;
          if (parsed.type === 'delta' && parsed.text) {
            accumulated += parsed.text;
            onDelta(parsed.text);
          } else if (parsed.type === 'error') {
            settled = true;
            cleanup(unsubscribe);
            reject(new Error(parsed.error || 'AI 响应出错'));
          } else if (parsed.type === 'done') {
            settled = true;
            cleanup(unsubscribe);
            resolve(accumulated);
          }
        } catch {
          // Ignore malformed chunk
        }
      });

      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }

      window.__TAURI_INTERNALS__!
        .invoke<void>('ai_chat_stream', {
          requestId,
          messages: params.messages,
          baseUrl: params.baseUrl,
          modelId: params.modelId,
          temperature: params.temperature,
          maxTokens: params.maxTokens,
          systemInstruction: params.systemInstruction,
        })
        .catch((err) => {
          if (settled) return;
          settled = true;
          cleanup(unsubscribe);
          reject(err instanceof Error ? err : new Error(String(err)));
        });
    });
  }

  const response = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: params.messages,
      customModel: {
        baseUrl: params.baseUrl,
        modelId: params.modelId,
        temperature: params.temperature,
        maxTokens: params.maxTokens,
      },
      systemInstruction: params.systemInstruction,
    }),
    signal,
  });

  if (!response.ok) {
    let msg = `请求失败（HTTP ${response.status}）`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) msg = data.error;
    } catch {
      // Keep default HTTP message
    }
    throw new Error(msg);
  }
  if (!response.body) {
    throw new Error('服务端未返回流式响应。');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payloadStr = line.slice(5).trim();
      if (!payloadStr) continue;
      const payload = JSON.parse(payloadStr) as {
        type?: string;
        text?: string;
        error?: string;
      };
      if (payload.type === 'error') {
        throw new Error(payload.error || 'AI 响应出错');
      }
      if (payload.type === 'delta' && payload.text) {
        accumulated += payload.text;
        onDelta(payload.text);
      }
    }
  }

  return accumulated;
}

export async function testAIModelConnection(
  baseUrl: string,
  modelId: string
): Promise<{ ok: boolean; latencyMs?: number; error?: string }> {
  if (isTauriRuntime()) {
    try {
      const res = await window.__TAURI_INTERNALS__!.invoke<{
        ok: boolean;
        latencyMs?: number;
        error?: string | null;
      }>('ai_test_model', { baseUrl, modelId });
      return {
        ok: Boolean(res?.ok),
        latencyMs: res?.latencyMs,
        error: res?.error ?? undefined,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  const response = await fetch('/api/ai/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseUrl, modelId }),
  });
  const data = (await response.json()) as {
    ok?: boolean;
    latencyMs?: number;
    error?: string;
  };
  return {
    ok: Boolean(response.ok && data.ok),
    latencyMs: data.latencyMs,
    error: data.error,
  };
}
