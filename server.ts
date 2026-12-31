import 'dotenv/config';
import dns from 'dns/promises';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildChatCompletionsUrl,
  clampMaxTokens,
  clampTemperature,
  isPrivateOrBlockedHostname,
  validateCustomBaseUrl,
} from './src/core/aiConfig';
import { inferAppMeta, ScannedAppEntry } from './src/core/apps';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const DEFAULT_SYSTEM_INSTRUCTION =
  'You are Tinycast Quick AI, a crisp, concise desktop productivity assistant. Reply in the same language as the user (default to Simplified Chinese when prompted in Chinese). Keep answers focused, practical, and cleanly formatted in Markdown.';

const MAX_SCANNED_APPS = 150;
const IGNORED_WINDOWS_LINK_PATTERN = /(uninstall|卸载|readme|help|release notes|documentation|manual|update|更新|website|license)/i;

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

async function resolveSafeCustomEndpoint(
  rawBaseUrl: unknown
): Promise<{ ok: true; endpoint: string; baseUrl: string } | { ok: false; error: string }> {
  const checked = validateCustomBaseUrl(rawBaseUrl);
  if (!checked.ok) return checked;

  const parsed = new URL(checked.url);
  try {
    const records = await dns.lookup(parsed.hostname, { all: true });
    if (!records.length || records.some((rec) => isPrivateOrBlockedHostname(rec.address))) {
      return { ok: false, error: '目标域名解析到了受限的内网或回环地址，已阻止请求。' };
    }
  } catch {
    return { ok: false, error: '无法解析目标 API 域名，请检查 Base URL 是否正确。' };
  }

  return {
    ok: true,
    baseUrl: checked.url,
    endpoint: buildChatCompletionsUrl(checked.url),
  };
}

function extractOpenAIError(status: number, bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed.error === 'string' && parsed.error.trim()) return parsed.error;
    if (parsed.error && typeof parsed.error === 'object' && parsed.error.message) {
      return parsed.error.message;
    }
    if (parsed.message) return parsed.message;
  } catch {
    // Fallback to HTTP status message below
  }
  if (status === 401 || status === 403) {
    return '通用模型 API 密钥无效或无权限，请在 Settings > Secrets 中检查 CUSTOM_AI_API_KEY。';
  }
  if (status === 429) {
    return '请求频率超限或配额不足，请稍后重试。';
  }
  return `通用模型接口请求失败（HTTP ${status}）。`;
}

function scanMacApplications(): ScannedAppEntry[] {
  const roots = [
    '/Applications',
    '/System/Applications',
    '/System/Applications/Utilities',
    path.join(os.homedir(), 'Applications'),
  ];
  const seen = new Set<string>();
  const results: ScannedAppEntry[] = [];

  const visit = (dir: string, depth: number) => {
    if (depth > 1 || results.length >= MAX_SCANNED_APPS) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= MAX_SCANNED_APPS) break;
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.name.endsWith('.app')) {
        const displayName = entry.name.slice(0, -4).trim();
        const dedupeKey = fullPath.toLowerCase();
        if (!displayName || seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        const meta = inferAppMeta(displayName, fullPath);
        results.push({
          name: displayName,
          path: fullPath,
          category: meta.category,
          platform: 'macos',
          iconKey: meta.iconKey,
        });
      } else if (entry.isDirectory() && depth === 0) {
        visit(fullPath, depth + 1);
      }
    }
  };

  for (const root of roots) {
    visit(root, 0);
  }
  return results.sort((a, b) => a.name.localeCompare(b.name));
}

function scanWindowsStartMenuApps(): ScannedAppEntry[] {
  const roots = [
    process.env.ProgramData
      ? path.join(process.env.ProgramData, 'Microsoft', 'Windows', 'Start Menu', 'Programs')
      : '',
    process.env.APPDATA
      ? path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs')
      : '',
  ].filter(Boolean);

  const seen = new Set<string>();
  const results: ScannedAppEntry[] = [];

  const visit = (dir: string, depth: number) => {
    if (depth > 4 || results.length >= MAX_SCANNED_APPS) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= MAX_SCANNED_APPS) break;
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath, depth + 1);
        continue;
      }
      const lower = entry.name.toLowerCase();
      if (!lower.endsWith('.lnk') && !lower.endsWith('.exe')) continue;
      const displayName = entry.name.slice(0, -4).trim();
      if (!displayName || IGNORED_WINDOWS_LINK_PATTERN.test(displayName)) continue;
      const dedupeKey = displayName.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const meta = inferAppMeta(displayName, fullPath);
      results.push({
        name: displayName,
        path: fullPath,
        category: meta.category,
        platform: 'windows',
        iconKey: meta.iconKey,
      });
    }
  };

  for (const root of roots) {
    visit(root, 0);
  }
  return results.sort((a, b) => a.name.localeCompare(b.name));
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/apps/scan', (_req, res) => {
    if (process.platform === 'darwin') {
      const apps = scanMacApplications();
      res.json({
        ok: true,
        supported: true,
        source: 'local-server',
        hostOs: 'macos',
        apps,
        message:
          apps.length > 0
            ? `已从本机 macOS 应用目录读取到 ${apps.length} 个应用`
            : '未在 /Applications 目录发现可用 .app 应用',
      });
      return;
    }

    if (process.platform === 'win32') {
      const apps = scanWindowsStartMenuApps();
      res.json({
        ok: true,
        supported: true,
        source: 'local-server',
        hostOs: 'windows',
        apps,
        message:
          apps.length > 0
            ? `已从 Windows 开始菜单读取到 ${apps.length} 个应用`
            : '未在 Windows 开始菜单目录发现可用快捷方式',
      });
      return;
    }

    res.json({
      ok: true,
      supported: false,
      source: 'web-sandbox',
      hostOs: process.platform,
      apps: [],
      message:
        '当前预览运行在非桌面环境（Linux/云端沙盒），无法直接读取你的本机应用目录。请在 macOS 或 Windows 本机运行 Tauri 2 桌面端（或本机 npm run dev）后自动拉取。',
    });
  });

  app.get('/api/ai/models', (_req, res) => {
    const defaultCustomBaseUrl =
      typeof process.env.CUSTOM_AI_BASE_URL === 'string' && process.env.CUSTOM_AI_BASE_URL.trim()
        ? validateCustomBaseUrl(process.env.CUSTOM_AI_BASE_URL).ok
          ? process.env.CUSTOM_AI_BASE_URL.trim()
          : null
        : null;
    const defaultCustomModel =
      typeof process.env.CUSTOM_AI_MODEL === 'string' && process.env.CUSTOM_AI_MODEL.trim()
        ? process.env.CUSTOM_AI_MODEL.trim().slice(0, 120)
        : null;

    res.json({
      status: {
        hasCustomKey: Boolean(process.env.CUSTOM_AI_API_KEY?.trim()),
        defaultCustomBaseUrl,
        defaultCustomModel,
      },
    });
  });

  app.post('/api/ai/test', async (req, res) => {
    const baseUrlInput = req.body?.baseUrl ?? process.env.CUSTOM_AI_BASE_URL;
    const modelIdInput =
      typeof req.body?.modelId === 'string' && req.body.modelId.trim()
        ? req.body.modelId.trim()
        : process.env.CUSTOM_AI_MODEL?.trim() ?? '';

    if (!modelIdInput || modelIdInput.length > 120 || /\s/.test(modelIdInput)) {
      res.status(400).json({ ok: false, error: '请填写有效的模型 ID。' });
      return;
    }

    const resolved = await resolveSafeCustomEndpoint(baseUrlInput);
    if (!resolved.ok) {
      res.status(400).json({ ok: false, error: resolved.error });
      return;
    }

    if (!process.env.CUSTOM_AI_API_KEY?.trim()) {
      res.status(503).json({
        ok: false,
        error: '服务端未配置 CUSTOM_AI_API_KEY，请在 Settings > Secrets 面板中添加后再测试。',
      });
      return;
    }

    const startedAt = Date.now();
    try {
      const upstream = await fetch(resolved.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.CUSTOM_AI_API_KEY.trim()}`,
        },
        body: JSON.stringify({
          model: modelIdInput,
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 8,
          temperature: 0,
          stream: false,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      });

      if (!upstream.ok) {
        const errText = await upstream.text();
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          ok: false,
          error: extractOpenAIError(upstream.status, errText),
        });
        return;
      }

      res.json({
        ok: true,
        model: modelIdInput,
        baseUrl: resolved.baseUrl,
        latencyMs: Date.now() - startedAt,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.name === 'TimeoutError'
          ? '连接超时（15s），请检查 Base URL 或网络状态。'
          : '无法连接到目标通用模型接口，请确认地址正确且支持 OpenAI 兼容协议。';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.post('/api/ai/chat', async (req, res) => {
    const messages = validateMessages(req.body?.messages);
    if (!messages) {
      res.status(400).json({ error: '请提供有效的对话消息内容。' });
      return;
    }

    const customSystem =
      typeof req.body?.systemInstruction === 'string' && req.body.systemInstruction.trim()
        ? req.body.systemInstruction.trim().slice(0, 2000)
        : DEFAULT_SYSTEM_INSTRUCTION;

    const customCfg =
      req.body?.customModel && typeof req.body.customModel === 'object'
        ? (req.body.customModel as Record<string, unknown>)
        : {};
    const modelId =
      typeof customCfg.modelId === 'string' && customCfg.modelId.trim()
        ? customCfg.modelId.trim()
        : process.env.CUSTOM_AI_MODEL?.trim() ?? '';

    if (!modelId || modelId.length > 120 || /\s/.test(modelId)) {
      res.status(400).json({ error: '请先在「设置 → AI 模型」中添加并选择有效的通用模型。' });
      return;
    }

    const resolved = await resolveSafeCustomEndpoint(
      customCfg.baseUrl ?? process.env.CUSTOM_AI_BASE_URL
    );
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error });
      return;
    }

    if (!process.env.CUSTOM_AI_API_KEY?.trim()) {
      res.status(503).json({
        error: '服务端未配置 CUSTOM_AI_API_KEY，请在 Settings > Secrets 中添加密钥后再使用通用模型。',
      });
      return;
    }

    const temperature = clampTemperature(customCfg.temperature);
    const maxTokens = clampMaxTokens(customCfg.maxTokens);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const abortController = new AbortController();
    const timeout = setTimeout(() => abortController.abort(), 45_000);
    res.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });

    try {
      const upstream = await fetch(resolved.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.CUSTOM_AI_API_KEY.trim()}`,
        },
        body: JSON.stringify({
          model: modelId,
          messages: [
            { role: 'system', content: customSystem },
            ...messages.map((m) => ({ role: m.role, content: m.content })),
          ],
          temperature,
          max_tokens: maxTokens,
          stream: true,
        }),
        redirect: 'error',
        signal: abortController.signal,
      });

      if (!upstream.ok) {
        const errText = await upstream.text();
        sendEvent({ type: 'error', error: extractOpenAIError(upstream.status, errText) });
        res.end();
        return;
      }

      if (!upstream.body) {
        sendEvent({ type: 'error', error: '通用模型接口未返回流式响应。' });
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done || abortController.signal.aborted) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (!dataStr) continue;
          if (dataStr === '[DONE]') break;
          try {
            const parsed = JSON.parse(dataStr) as {
              choices?: { delta?: { content?: string; reasoning_content?: string } }[];
              error?: { message?: string };
            };
            if (parsed.error?.message) {
              sendEvent({ type: 'error', error: parsed.error.message });
              res.end();
              return;
            }
            const deltaText = parsed.choices?.[0]?.delta?.content;
            if (typeof deltaText === 'string' && deltaText.length > 0) {
              sendEvent({ type: 'delta', text: deltaText });
            }
          } catch {
            // Ignore partial or non-JSON keep-alive chunks
          }
        }
      }

      sendEvent({ type: 'done', model: modelId });
      res.end();
    } catch (err: unknown) {
      if (!res.writableEnded) {
        const message =
          err instanceof Error && err.name === 'AbortError'
            ? '通用模型响应超时（45s），请稍后重试。'
            : '调用通用模型接口失败，请检查 Base URL、模型 ID 与网络状态。';
        sendEvent({ type: 'error', error: message });
        res.end();
      }
    } finally {
      clearTimeout(timeout);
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
