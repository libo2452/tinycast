import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  ClipboardPaste,
  Copy,
  CornerDownLeft,
  Languages,
  Loader2,
  Replace,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { AISettings, getActiveCustomModel } from '../../core/aiConfig';
import { formatHotkeyForPlatform, ResolvedPlatform } from '../../core/platform';
import {
  buildTranslatePrompts,
  getLanguageOption,
  resolveEffectiveTargetLang,
  TRANSLATE_LANGUAGES,
  TRANSLATE_STYLES,
  TranslateLangCode,
  TranslateStyle,
  TranslationRecord,
} from '../../core/translate';

interface TranslateScreenProps {
  query: string;
  aiSettings: AISettings;
  latestClipboard: string;
  resolvedPlatform: ResolvedPlatform;
  translateHotkey: string;
  pasteBehavior: 'paste' | 'copy';
  pendingText: string | null;
  history: TranslationRecord[];
  onConsumePendingText: () => void;
  onAddHistory: (record: TranslationRecord) => void;
  onClearHistory: () => void;
  onOpenAISettings: () => void;
  onOutputText: (text: string, label: string, options?: { forcePaste?: boolean }) => void;
  onSaveAsSnippet: (snippet: { name: string; keyword: string; template: string; category: string }) => void;
}

export function TranslateScreen({
  query,
  aiSettings,
  latestClipboard,
  resolvedPlatform,
  translateHotkey,
  pasteBehavior,
  pendingText,
  history,
  onConsumePendingText,
  onAddHistory,
  onClearHistory,
  onOpenAISettings,
  onOutputText,
  onSaveAsSnippet,
}: TranslateScreenProps) {
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [sourceLang, setSourceLang] = useState<TranslateLangCode>('auto');
  const [targetLang, setTargetLang] = useState<TranslateLangCode>('auto');
  const [style, setStyle] = useState<TranslateStyle>('natural');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastEffectiveTarget, setLastEffectiveTarget] = useState<Exclude<TranslateLangCode, 'auto'> | null>(null);
  const [cameFromSelection, setCameFromSelection] = useState(false);
  const [savingSnippet, setSavingSnippet] = useState(false);
  const [snippetKeyword, setSnippetKeyword] = useState('!tr');
  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const snippetInputRef = useRef<HTMLInputElement>(null);

  const activeCustomModel = getActiveCustomModel(aiSettings);

  const runTranslate = async (
    rawText: string,
    overrideSource = sourceLang,
    overrideTarget = targetLang,
    overrideStyle = style
  ) => {
    const clean = rawText.trim();
    if (!clean) return;
    if (!activeCustomModel) {
      setError('尚未配置通用模型，请点击右上角设置按钮添加 OpenAI 兼容模型后再使用 AI 翻译。');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setTranslatedText('');
    setStreaming(true);

    const { effectiveTarget, systemInstruction, userPrompt } = buildTranslatePrompts(
      clean,
      overrideSource,
      overrideTarget,
      overrideStyle
    );
    setLastEffectiveTarget(effectiveTarget);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: userPrompt }],
          customModel: {
            baseUrl: activeCustomModel.baseUrl,
            modelId: activeCustomModel.modelId,
            temperature: Math.min(activeCustomModel.temperature, 0.4),
            maxTokens: activeCustomModel.maxTokens,
          },
          systemInstruction,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let msg = `翻译请求失败（HTTP ${response.status}）`;
        try {
          const data = (await response.json()) as { error?: string };
          if (data.error) msg = data.error;
        } catch {
          // Keep HTTP message
        }
        throw new Error(msg);
      }
      if (!response.body) throw new Error('服务端未返回流式响应。');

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
          const payload = JSON.parse(payloadStr) as { type?: string; text?: string; error?: string };
          if (payload.type === 'error') throw new Error(payload.error || 'AI 翻译出错');
          if (payload.type === 'delta' && payload.text) {
            accumulated += payload.text;
            setTranslatedText(accumulated);
          }
        }
      }

      if (accumulated.trim()) {
        onAddHistory({
          id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sourceText: clean,
          translatedText: accumulated.trim(),
          sourceLang: overrideSource,
          targetLang: effectiveTarget,
          style: overrideStyle,
          createdAt: Date.now(),
        });
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : '翻译失败，请稍后重试。');
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  // Trigger auto-translation when arriving from selected-text hotkey or root search
  useEffect(() => {
    if (pendingText !== null) {
      const incoming = pendingText.trim();
      onConsumePendingText();
      if (incoming) {
        setCameFromSelection(true);
        setSavingSnippet(false);
        setSourceText(incoming);
        void runTranslate(incoming);
      } else {
        setCameFromSelection(false);
        window.requestAnimationFrame(() => textareaRef.current?.focus());
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingText]);

  // Global Cmd/Ctrl+Shift+Enter shortcut inside translate screen to replace selection / paste back
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'Enter') {
        const clean = translatedText.trim();
        if (!clean) return;
        e.preventDefault();
        onOutputText(clean, '译文', { forcePaste: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onOutputText, translatedText]);

  useEffect(() => {
    if (savingSnippet) {
      window.requestAnimationFrame(() => snippetInputRef.current?.focus());
    }
  }, [savingSnippet]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleSwapLanguages = () => {
    const nextSource = targetLang === 'auto' ? lastEffectiveTarget ?? 'en' : targetLang;
    const nextTarget =
      sourceLang === 'auto'
        ? resolveEffectiveTargetLang(translatedText || sourceText, nextSource, 'auto')
        : sourceLang;
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    if (translatedText.trim()) {
      const nextText = translatedText.trim();
      setSourceText(nextText);
      void runTranslate(nextText, nextSource, nextTarget, style);
    }
  };

  const handleUseClipboard = () => {
    const clip = latestClipboard.trim();
    if (!clip) return;
    setCameFromSelection(false);
    setSavingSnippet(false);
    setSourceText(clip);
    void runTranslate(clip);
  };

  const handleConfirmSaveSnippet = () => {
    const cleanTemplate = translatedText.trim();
    if (!cleanTemplate) return;
    const kw = snippetKeyword.trim() || '!tr';
    const rawName = sourceText.trim().slice(0, 18);
    onSaveAsSnippet({
      name: rawName || '译文片段',
      keyword: kw,
      template: cleanTemplate,
      category: '翻译',
    });
    setSavingSnippet(false);
    setSnippetKeyword('!tr');
  };

  const handleSubmit = () => {
    const candidate = sourceText.trim() || query.trim();
    if (!candidate) return;
    if (!sourceText.trim() && query.trim()) setSourceText(query.trim());
    void runTranslate(candidate);
  };

  const formattedHotkey = formatHotkeyForPlatform(translateHotkey, resolvedPlatform);

  return (
    <div className="flex flex-col h-[390px]">
      {/* Language & style bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-200/80 dark:border-slate-800/80 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <Languages className="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-slate-300" />
          <select
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value as TranslateLangCode)}
            aria-label="源语言"
            className="h-7 px-2 rounded-md text-xs bg-slate-100 text-slate-800 border border-slate-200/80 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700/80 outline-none cursor-pointer"
          >
            {TRANSLATE_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleSwapLanguages}
            aria-label="交换语言"
            title="交换源语言与目标语言"
            className="w-6 h-6 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>
          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value as TranslateLangCode)}
            aria-label="目标语言"
            className="h-7 px-2 rounded-md text-xs bg-slate-100 text-slate-800 border border-slate-200/80 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700/80 outline-none cursor-pointer"
          >
            {TRANSLATE_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.code === 'auto' ? '自动（中⇄英）' : l.label}
              </option>
            ))}
          </select>
          <select
            value={style}
            onChange={(e) => setStyle(e.target.value as TranslateStyle)}
            aria-label="翻译风格"
            className="h-7 px-2 rounded-md text-xs bg-slate-100 text-slate-700 border border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700/80 outline-none cursor-pointer hidden sm:block"
          >
            {TRANSLATE_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!activeCustomModel && (
            <button
              type="button"
              onClick={onOpenAISettings}
              className="h-7 px-2 rounded-md text-[11px] font-medium border border-dashed border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              去配置模型
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAISettings}
            aria-label="AI 模型设置"
            title="AI 模型设置"
            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main split editor */}
      <div className="flex-1 overflow-y-auto palette-scroll p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Source box */}
          <div className="flex flex-col gap-1.5">
            <textarea
              ref={textareaRef}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={`输入或粘贴待翻译文本（选中任意文字按 ${formattedHotkey} 可直接划词翻译）`}
              aria-label="待翻译原文"
              rows={5}
              className="w-full h-[140px] resize-none rounded-xl p-3 text-xs leading-relaxed bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-400"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {latestClipboard.trim() && (
                  <button
                    type="button"
                    onClick={handleUseClipboard}
                    className="inline-flex items-center gap-1 h-7 px-2 rounded-md text-[11px] text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ClipboardPaste className="w-3 h-3" />
                    <span>读取剪贴板</span>
                  </button>
                )}
              </div>
              {streaming ? (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setStreaming(false);
                  }}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-medium bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <Square className="w-3 h-3" />
                  <span>停止</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!sourceText.trim() && !query.trim()}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-medium bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
                >
                  <span>翻译</span>
                  <CornerDownLeft className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Target box */}
          <div className="flex flex-col gap-1.5">
            <div className="w-full h-[140px] overflow-y-auto palette-scroll rounded-xl p-3 text-xs leading-relaxed whitespace-pre-wrap bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 text-slate-900 dark:text-slate-100">
              {translatedText ? (
                translatedText
              ) : streaming ? (
                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>正在调用 AI 翻译…</span>
                </span>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">译文将显示在这里</span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] min-h-[28px]">
              {savingSnippet && translatedText.trim() ? (
                <div className="flex items-center gap-1 w-full">
                  <input
                    ref={snippetInputRef}
                    type="text"
                    value={snippetKeyword}
                    onChange={(e) => setSnippetKeyword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleConfirmSaveSnippet();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        setSavingSnippet(false);
                      }
                    }}
                    placeholder="触发词，如 !tr"
                    aria-label="片段触发词"
                    className="flex-1 min-w-0 h-7 px-2 rounded-md text-[11px] font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500"
                  />
                  <button
                    type="button"
                    onClick={handleConfirmSaveSnippet}
                    aria-label="确认存为片段"
                    className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSavingSnippet(false)}
                    aria-label="取消存为片段"
                    className="inline-flex items-center justify-center w-7 h-7 rounded-md text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <span className="text-slate-500 dark:text-slate-400 truncate">
                    {lastEffectiveTarget ? `目标：${getLanguageOption(lastEffectiveTarget).label}` : `划词热键：${formattedHotkey}`}
                  </span>
                  {translatedText.trim() && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSavingSnippet(true)}
                        title="将译文保存为文本片段"
                        className="inline-flex items-center gap-1 h-7 px-2 rounded-lg font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <BookmarkPlus className="w-3 h-3" />
                        <span>存为片段</span>
                      </button>
                      {cameFromSelection ? (
                        <button
                          type="button"
                          onClick={() => onOutputText(translatedText.trim(), '译文', { forcePaste: true })}
                          title="将译文粘贴替换原选中文本 (⌘/Ctrl+Shift+Enter)"
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
                        >
                          <Replace className="w-3 h-3" />
                          <span>替换原选中</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOutputText(translatedText.trim(), '译文')}
                          title="⌘/Ctrl+Shift+Enter 强制粘贴回上一窗口"
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{pasteBehavior === 'paste' ? '粘贴回窗口' : '复制译文'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-xl px-3 py-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60">
            {error}
          </div>
        )}

        {/* Recent translation history */}
        {history.length > 0 && (
          <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                最近翻译
              </span>
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>清空</span>
              </button>
            </div>
            <div className="space-y-1">
              {history.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setCameFromSelection(false);
                    setSavingSnippet(false);
                    setSourceText(item.sourceText);
                    setTranslatedText(item.translatedText);
                    setSourceLang(item.sourceLang);
                    setTargetLang(item.targetLang);
                    setStyle(item.style);
                  }}
                  className="w-full text-left flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg text-[11px] bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/40 dark:hover:bg-slate-800/80 border border-slate-200/60 dark:border-slate-800 cursor-pointer"
                >
                  <span className="truncate text-slate-600 dark:text-slate-300 flex-1">
                    {item.sourceText}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">→</span>
                  <span className="truncate text-slate-900 dark:text-slate-100 font-medium flex-1">
                    {item.translatedText}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
