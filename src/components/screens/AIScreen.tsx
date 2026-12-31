import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  CornerDownLeft,
  FilePlus2,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { buildNoteFromAIReply, streamAIChat } from '../../core/aiClient';
import {
  AI_PRESETS,
  AIPresetId,
  AISettings,
  getActiveCustomModel,
  resolveSystemInstruction,
} from '../../core/aiConfig';
import { AIMessage } from '../../data/defaults';

interface AIScreenProps {
  query: string;
  messages: AIMessage[];
  aiSettings: AISettings;
  latestClipboard: string;
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onUpdateMessages: (updater: (prev: AIMessage[]) => AIMessage[]) => void;
  onUpdateAISettings: (patch: Partial<AISettings>) => void;
  onOpenAISettings: () => void;
  onCopyText: (text: string, label: string) => void;
  onSaveAsNote: (title: string, content: string) => void;
  onSaveAsSnippet: (snippet: { name: string; keyword: string; template: string; category: string }) => void;
}

/**
 * Lightweight safe Markdown block renderer (no dangerouslySetInnerHTML).
 */
function FormattedMessage({ content }: { content: string }) {
  const blocks = content.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2 text-xs leading-relaxed break-words">
      {blocks.map((block, idx) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
          return (
            <pre
              key={idx}
              className="p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed"
            >
              <code>{inner}</code>
            </pre>
          );
        }
        return (
          <div key={idx} className="whitespace-pre-wrap">
            {block.split('\n').map((line, li) => {
              const trimmed = line.trim();
              if (trimmed.startsWith('### ')) {
                return (
                  <p key={li} className="font-semibold text-slate-900 dark:text-slate-100 mt-1.5">
                    {trimmed.slice(4)}
                  </p>
                );
              }
              if (trimmed.startsWith('## ')) {
                return (
                  <p
                    key={li}
                    className="font-semibold text-[13px] text-slate-900 dark:text-slate-100 mt-2"
                  >
                    {trimmed.slice(3)}
                  </p>
                );
              }
              if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                return (
                  <p key={li} className="pl-3">
                    • {trimmed.slice(2)}
                  </p>
                );
              }
              return (
                <React.Fragment key={li}>
                  {li > 0 ? '\n' : ''}
                  {line}
                </React.Fragment>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export function AIScreen({
  query,
  messages,
  aiSettings,
  latestClipboard,
  pendingPrompt,
  onConsumePendingPrompt,
  onUpdateMessages,
  onUpdateAISettings,
  onOpenAISettings,
  onCopyText,
  onSaveAsNote,
  onSaveAsSnippet,
}: AIScreenProps) {
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingPrompt, setEditingPrompt] = useState(false);
  const [snippetTargetId, setSnippetTargetId] = useState<string | null>(null);
  const [snippetKeyword, setSnippetKeyword] = useState('!ai');
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const snippetInputRef = useRef<HTMLInputElement>(null);
  const activeCustomModel = getActiveCustomModel(aiSettings);

  useEffect(() => {
    if (snippetTargetId) {
      window.requestAnimationFrame(() => snippetInputRef.current?.focus());
    }
  }, [snippetTargetId]);

  const sendPrompt = async (rawPrompt: string) => {
    const prompt = rawPrompt.trim();
    if (!prompt || streaming) return;

    if (!activeCustomModel) {
      setError('尚未配置通用模型，请点击右上角设置按钮添加模型。');
      return;
    }

    setError(null);
    setDraft('');
    const userMsg: AIMessage = {
      id: `ai-u-${Date.now()}`,
      role: 'user',
      content: prompt,
      createdAt: Date.now(),
    };
    const assistantId = `ai-a-${Date.now() + 1}`;
    const placeholderMsg: AIMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
    };

    const historyForApi = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    onUpdateMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let accumulated = '';
      await streamAIChat(
        {
          messages: historyForApi,
          baseUrl: activeCustomModel.baseUrl,
          modelId: activeCustomModel.modelId,
          temperature: activeCustomModel.temperature,
          maxTokens: activeCustomModel.maxTokens,
          systemInstruction: resolveSystemInstruction(aiSettings),
        },
        (chunk) => {
          accumulated += chunk;
          const snapshot = accumulated;
          onUpdateMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m))
          );
        },
        controller.signal
      );
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const message = err instanceof Error ? err.message : 'AI 调用失败，请稍后重试。';
      setError(message);
      onUpdateMessages((prev) => prev.filter((m) => !(m.id === assistantId && !m.content)));
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  useEffect(() => {
    if (pendingPrompt && pendingPrompt.trim()) {
      const prompt = pendingPrompt;
      onConsumePendingPrompt();
      void sendPrompt(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleStop = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = draft.trim() || query.trim();
    if (!candidate) return;
    void sendPrompt(candidate);
  };

  const presets = [
    { label: '解释 Tauri 2 进程模型', prompt: '用简洁的要点解释 Tauri 2 的主进程与 WebView2 进程通信原理' },
    {
      label: '总结最新剪贴板',
      prompt: latestClipboard
        ? `请简短总结下面这段剪贴板内容的核心含义：\n\n${latestClipboard}`
        : '如何高效使用剪贴板历史和文本片段提升 Windows 办公效率？',
    },
    { label: '翻译为英文', prompt: '把“请确认本周五前完成发布前回归测试”翻译成自然专业的英文' },
    { label: 'PowerShell 常用命令', prompt: '列出 5 个最实用的 Windows PowerShell 文件查找与端口查看命令' },
  ];

  return (
    <div className="flex flex-col h-[390px]">
      {/* Header strip */}
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-200/80 dark:border-slate-800/80 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-slate-300" />
          {aiSettings.customModels.length > 0 ? (
            <select
              value={activeCustomModel?.id ?? ''}
              onChange={(e) =>
                onUpdateAISettings({
                  activeCustomModelId: e.target.value,
                })
              }
              aria-label="选择 AI 模型"
              className="h-7 px-2 rounded-md text-xs font-medium bg-slate-100 text-slate-900 border border-slate-200/80 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700/80 dark:hover:bg-slate-700/80 outline-none cursor-pointer shrink-0 max-w-[160px]"
            >
              {aiSettings.customModels.map((cm) => (
                <option key={cm.id} value={cm.id}>
                  {cm.name}
                </option>
              ))}
            </select>
          ) : (
            <button
              type="button"
              onClick={onOpenAISettings}
              className="h-7 px-2.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border border-dashed border-slate-300 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600 dark:hover:bg-slate-700 cursor-pointer shrink-0"
            >
              去配置模型
            </button>
          )}
          <select
            value={aiSettings.preset}
            onChange={(e) => {
              const nextPreset = e.target.value as AIPresetId;
              onUpdateAISettings({ preset: nextPreset });
              if (nextPreset === 'custom') setEditingPrompt(true);
            }}
            aria-label="选择 AI 角色预设"
            className="h-7 px-2 rounded-md text-xs bg-slate-100 text-slate-700 border border-slate-200/80 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700/80 dark:hover:bg-slate-700/80 outline-none cursor-pointer shrink-0"
          >
            {AI_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setEditingPrompt((v) => !v)}
            aria-label="编辑角色提示词"
            title="快速编辑自定义角色模板"
            className={`w-7 h-7 inline-flex items-center justify-center rounded-md cursor-pointer shrink-0 ${
              editingPrompt
                ? 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Pencil className="w-3 h-3" />
          </button>
          {activeCustomModel && (
            <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap pl-0.5 tabular-nums">
              {activeCustomModel.temperature}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                handleStop();
                onUpdateMessages(() => []);
                setError(null);
              }}
              className="inline-flex items-center gap-1 h-7 px-2 rounded-md text-[11px] text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3 h-3" />
              <span>清空对话</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAISettings}
            aria-label="AI 模型设置"
            title="AI 模型设置"
            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline custom role template editor */}
      {editingPrompt && (
        <div className="px-4 py-2 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-950/60 flex items-center gap-2">
          <input
            type="text"
            value={aiSettings.customSystemPrompt}
            onChange={(e) =>
              onUpdateAISettings({ preset: 'custom', customSystemPrompt: e.target.value })
            }
            maxLength={2000}
            placeholder="自定义角色提示词（如：请始终用精炼的中文要点回答，保留代码命令）…"
            aria-label="自定义角色提示词"
            className="flex-1 h-7 px-2.5 rounded-md text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500"
          />
          <button
            type="button"
            onClick={() => setEditingPrompt(false)}
            className="h-7 px-2.5 rounded-md text-[11px] font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 cursor-pointer shrink-0"
          >
            完成
          </button>
        </div>
      )}

      {/* Transcript */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto palette-scroll p-3.5 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-center gap-4 px-2">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                在命令面板中直接提问、总结或翻译
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {activeCustomModel
                  ? `当前使用 ${activeCustomModel.name}（${activeCustomModel.modelId}）；在主搜索栏输入内容后按 Tab 可直接带入提问。`
                  : '尚未配置通用模型，点击上方「去配置模型」添加 OpenAI 兼容服务（并在服务端配置 CUSTOM_AI_API_KEY）。'}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => void sendPrompt(p.prompt)}
                  className="text-left px-3 py-2 rounded-xl text-xs bg-slate-100/80 text-slate-800 hover:bg-slate-200/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, msgIdx) => {
            const prevUserMsg =
              msg.role === 'assistant'
                ? [...messages.slice(0, msgIdx)].reverse().find((m) => m.role === 'user')?.content
                : undefined;
            const isSavingSnip = snippetTargetId === msg.id;
            const confirmSaveSnippet = () => {
              const kw = snippetKeyword.trim() || '!ai';
              const { title } = buildNoteFromAIReply(msg.content, prevUserMsg);
              onSaveAsSnippet({
                name: title,
                keyword: kw,
                template: msg.content.trim(),
                category: 'AI',
              });
              setSnippetTargetId(null);
              setSnippetKeyword('!ai');
            };
            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-1 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3.5 py-2.5 ${
                    msg.role === 'user'
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-slate-100/90 text-slate-800 dark:bg-slate-800/80 dark:text-slate-100 border border-slate-200/70 dark:border-slate-700/60'
                  }`}
                >
                  {msg.content ? (
                    <FormattedMessage content={msg.content} />
                  ) : (
                    <span className="text-xs text-slate-500 dark:text-slate-400">思考中…</span>
                  )}
                </div>
                {msg.role === 'assistant' && msg.content && (
                  <div className="flex flex-wrap items-center gap-1.5 px-0.5">
                    <button
                      type="button"
                      onClick={() => onCopyText(msg.content, '已复制 AI 回复')}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>复制</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const note = buildNoteFromAIReply(msg.content, prevUserMsg);
                        onSaveAsNote(note.title, note.content);
                      }}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <FilePlus2 className="w-3 h-3" />
                      <span>存为便签</span>
                    </button>
                    {isSavingSnip ? (
                      <div className="inline-flex items-center gap-1">
                        <input
                          ref={snippetInputRef}
                          type="text"
                          value={snippetKeyword}
                          onChange={(e) => setSnippetKeyword(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              confirmSaveSnippet();
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              e.stopPropagation();
                              setSnippetTargetId(null);
                            }
                          }}
                          placeholder="!ai"
                          aria-label="AI 片段触发词"
                          className="w-20 h-6 px-1.5 rounded text-[11px] font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none"
                        />
                        <button
                          type="button"
                          onClick={confirmSaveSnippet}
                          aria-label="确认存为片段"
                          className="w-5 h-5 inline-flex items-center justify-center rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSnippetTargetId(null)}
                          aria-label="取消存为片段"
                          className="w-5 h-5 inline-flex items-center justify-center rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSnippetTargetId(msg.id)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                      >
                        <BookmarkPlus className="w-3 h-3" />
                        <span>存为片段</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {error && (
          <div className="rounded-xl px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60">
            {error}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 px-3 py-2.5 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/40"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="继续追问或输入新的 AI 指令…"
          aria-label="AI 提问输入框"
          className="flex-1 h-9 px-3 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500"
        />
        {streaming ? (
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-200 text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Square className="w-3 h-3" />
            <span>停止</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!draft.trim() && !query.trim()}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
          >
            <span>发送</span>
            <CornerDownLeft className="w-3 h-3" />
          </button>
        )}
      </form>
    </div>
  );
}
