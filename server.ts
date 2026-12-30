import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  AI_MODELS,
  isValidAIModelId,
  sanitizeThinkingLevel,
} from './src/core/aiConfig';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const DEFAULT_SYSTEM_INSTRUCTION =
  'You are Tinycast Quick AI, a crisp, concise desktop productivity assistant. Reply in the same language as the user (default to Simplified Chinese when prompted in Chinese). Keep answers focused, practical, and cleanly formatted in Markdown.';

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

function validateMessages(raw: unknown): IncomingMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 30) return null;
  const cleaned: IncomingMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const role = (item as Record<string, unknown>).role;
    const content = (item as Record<string, unknown>).content;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return null;
    const trimmed = content.trim();
    if (!trimmed) continue;
    cleaned.push({ role, content: trimmed.slice(0, 12000) });
  }
  return cleaned.length > 0 ? cleaned : null;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/ai/models', (_req, res) => {
    res.json({ models: AI_MODELS });
  });

  app.post('/api/ai/chat', async (req, res) => {
    const messages = validateMessages(req.body?.messages);
    if (!messages) {
      res.status(400).json({ error: '请提供有效的对话消息内容。' });
      return;
    }

    const modelId = isValidAIModelId(req.body?.model) ? req.body.model : 'gemini-helium';
    const thinkingLevel = sanitizeThinkingLevel(modelId, req.body?.thinkingLevel);

    const customSystem =
      typeof req.body?.systemInstruction === 'string' && req.body.systemInstruction.trim()
        ? req.body.systemInstruction.trim().slice(0, 2000)
        : DEFAULT_SYSTEM_INSTRUCTION;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: '服务端未配置 GEMINI_API_KEY，请在 Settings > Secrets 面板中检查密钥配置。',
      });
      return;
    }

    const inputSteps = messages.map((msg) => {
      if (msg.role === 'assistant') {
        return {
          type: 'model_output' as const,
          content: [{ type: 'text' as const, text: msg.content }],
        };
      }
      return {
        type: 'user_input' as const,
        content: [{ type: 'text' as const, text: msg.content }],
      };
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const stream = await ai.interactions.create({
        model: modelId,
        input: inputSteps,
        system_instruction: customSystem,
        generation_config: { thinking_level: thinkingLevel },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (req.destroyed) break;
        if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
          sendEvent({ type: 'delta', text: event.delta.text });
        }
      }

      sendEvent({ type: 'done', model: modelId, thinkingLevel });
      res.end();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI 服务调用失败，请稍后重试。';
      const statusHint =
        /PERMISSION_DENIED|API_KEY_INVALID|403/i.test(message)
          ? 'API 密钥无效或无权限，请在 Settings > Secrets 中检查。'
          : /RESOURCE_EXHAUSTED|429/i.test(message)
          ? '请求频率超限或配额不足，请稍后重试。'
          : message;
      sendEvent({ type: 'error', error: statusHint });
      res.end();
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tinycast Mini server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
