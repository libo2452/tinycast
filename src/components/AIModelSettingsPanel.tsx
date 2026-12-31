import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Zap } from 'lucide-react';
import { isTauriRuntime } from '../bridge/tauriBridge';
import { testAIModelConnection } from '../core/aiClient';
import {
  AI_PRESETS,
  AIModelStatus,
  AISettings,
  CustomAIModelProfile,
  DEFAULT_CUSTOM_MAX_TOKENS,
  DEFAULT_CUSTOM_TEMPERATURE,
  GENERIC_PROVIDER_TEMPLATES,
  validateCustomModelDraft,
} from '../core/aiConfig';

interface AIModelSettingsPanelProps {
  aiSettings: AISettings;
  onUpdateAI: (patch: Partial<AISettings>) => void;
}

interface DraftState {
  name: string;
  baseUrl: string;
  modelId: string;
  temperature: string;
  maxTokens: string;
}

const EMPTY_DRAFT: DraftState = {
  name: '',
  baseUrl: '',
  modelId: '',
  temperature: String(DEFAULT_CUSTOM_TEMPERATURE),
  maxTokens: String(DEFAULT_CUSTOM_MAX_TOKENS),
};

export function AIModelSettingsPanel({ aiSettings, onUpdateAI }: AIModelSettingsPanelProps) {
  const activePreset = AI_PRESETS.find((p) => p.id === aiSettings.preset) ?? AI_PRESETS[0];

  const [serverStatus, setServerStatus] = useState<AIModelStatus | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [testState, setTestState] = useState<{
    status: 'idle' | 'loading' | 'ok' | 'error';
    message?: string;
    targetId?: string;
  }>({ status: 'idle' });

  const isNative = isTauriRuntime();

  useEffect(() => {
    if (isNative) return;
    let active = true;
    fetch('/api/ai/models')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { status?: AIModelStatus } | null) => {
        if (active && data?.status) {
          setServerStatus(data.status);
        }
      })
      .catch(() => {
        // Ignore offline/preview status lookup errors
      });
    return () => {
      active = false;
    };
  }, [isNative]);

  const handleApplyTemplate = (templateId: string) => {
    const tpl = GENERIC_PROVIDER_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setFormError(null);
    setTestState({ status: 'idle' });
    setDraft((prev) => ({
      ...prev,
      name: tpl.name,
      baseUrl: tpl.baseUrl,
      modelId: tpl.modelId,
    }));
  };

  const handleSubmitProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateCustomModelDraft(draft);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setFormError(null);

    if (editingId) {
      const nextModels = aiSettings.customModels.map((m) =>
        m.id === editingId ? { id: editingId, ...res.value } : m
      );
      onUpdateAI({
        customModels: nextModels,
        activeCustomModelId: editingId,
      });
      setEditingId(null);
    } else {
      const newId = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const created: CustomAIModelProfile = { id: newId, ...res.value };
      onUpdateAI({
        customModels: [...aiSettings.customModels, created],
        activeCustomModelId: newId,
      });
    }
    setDraft(EMPTY_DRAFT);
  };

  const handleEditProfile = (profile: CustomAIModelProfile) => {
    setFormError(null);
    setTestState({ status: 'idle' });
    setEditingId(profile.id);
    setDraft({
      name: profile.name,
      baseUrl: profile.baseUrl,
      modelId: profile.modelId,
      temperature: String(profile.temperature),
      maxTokens: String(profile.maxTokens),
    });
  };

  const handleDeleteProfile = (id: string) => {
    const nextModels = aiSettings.customModels.filter((m) => m.id !== id);
    const nextActiveId =
      aiSettings.activeCustomModelId === id
        ? nextModels[0]?.id ?? null
        : aiSettings.activeCustomModelId;
    if (editingId === id) {
      setEditingId(null);
      setDraft(EMPTY_DRAFT);
    }
    onUpdateAI({
      customModels: nextModels,
      activeCustomModelId: nextActiveId,
    });
  };

  const handleTestConnection = async (baseUrl: string, modelId: string, targetId?: string) => {
    setTestState({ status: 'loading', targetId });
    try {
      const data = await testAIModelConnection(baseUrl, modelId);
      if (!data.ok) {
        setTestState({
          status: 'error',
          targetId,
          message: data.error || '连接失败，请检查配置。',
        });
        return;
      }
      setTestState({
        status: 'ok',
        targetId,
        message: `连接成功（${data.latencyMs ?? 0}ms）`,
      });
    } catch {
      setTestState({
        status: 'error',
        targetId,
        message: '测试请求发送失败，请稍后重试。',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3.5 pb-3.5 border-b border-slate-200/70 dark:border-slate-800/70">
        <div>
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
            通用模型（OpenAI 兼容）
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            接入任意支持 OpenAI Chat Completions 协议的公网 HTTPS 服务，配置随本地存储与 Tinycast 备份自动保存。
          </p>
        </div>

        {/* Server secret boundary notice (no API key input in UI) */}
        <div className="rounded-xl px-3.5 py-2.5 bg-slate-100/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800/80 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 space-y-1">
          <p className="font-medium text-slate-900 dark:text-slate-100">
            密钥托管在{isNative ? '桌面端环境变量' : '服务端'}（CUSTOM_AI_API_KEY）
          </p>
          <p>
            {isNative
              ? '独立桌面端通过 Rust 原生直接请求 HTTPS 模型接口，从系统环境变量或应用目录 .env 读取 CUSTOM_AI_API_KEY，无需启动本地 Node 服务。'
              : serverStatus?.hasCustomKey
              ? '已检测到服务端环境变量 CUSTOM_AI_API_KEY，请求会经由后端安全转发，浏览器不会保存密钥。'
              : '尚未检测到 CUSTOM_AI_API_KEY。请在 Settings → Secrets（或本地 .env）配置该变量，浏览器与导出的 JSON 备份不会保存 API 密钥。'}
          </p>
        </div>

        {/* Saved custom models */}
        {aiSettings.customModels.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              已保存的模型（点击切换为当前模型）
            </p>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              {aiSettings.customModels.map((profile) => {
                const selected =
                  aiSettings.activeCustomModelId === profile.id ||
                  (!aiSettings.activeCustomModelId &&
                    aiSettings.customModels[0]?.id === profile.id);
                return (
                  <div
                    key={profile.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 ${
                      selected
                        ? 'bg-slate-100/95 dark:bg-slate-800/90'
                        : 'bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() =>
                        onUpdateAI({
                          activeCustomModelId: profile.id,
                        })
                      }
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {profile.name}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {profile.modelId}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                        {profile.baseUrl} · 温度 {profile.temperature} · 最大 {profile.maxTokens}
                      </p>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleTestConnection(profile.baseUrl, profile.modelId, profile.id)
                        }
                        aria-label={`测试 ${profile.name} 连接`}
                        title="测试连接"
                        className="h-7 px-2 inline-flex items-center gap-1 rounded-md text-[11px] text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Zap className="w-3 h-3" />
                        <span>测试</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditProfile(profile)}
                        aria-label={`编辑 ${profile.name}`}
                        title="编辑"
                        className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProfile(profile.id)}
                        aria-label={`删除 ${profile.name}`}
                        title="删除"
                        className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {testState.status !== 'idle' && (
          <div
            className={`rounded-lg px-3 py-2 text-[11px] border ${
              testState.status === 'ok'
                ? 'bg-emerald-50/80 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60'
                : testState.status === 'error'
                ? 'bg-rose-50/80 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/60'
                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
            }`}
          >
            {testState.status === 'loading' ? '正在测试服务端连接…' : testState.message}
          </div>
        )}

        {/* Add / Edit generic model form */}
        <form
          onSubmit={handleSubmitProfile}
          className="rounded-xl p-3.5 bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
              {editingId ? '编辑模型配置' : '新增模型配置'}
            </p>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setDraft(EMPTY_DRAFT);
                  setFormError(null);
                }}
                className="text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
              >
                取消编辑
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-0.5">快速填充：</span>
            {GENERIC_PROVIDER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleApplyTemplate(tpl.id)}
                className="px-2 py-1 rounded-md text-[11px] font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                显示名称 *
              </span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="例如：DeepSeek Chat"
                className="w-full h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                模型 ID *
              </span>
              <input
                type="text"
                value={draft.modelId}
                onChange={(e) => setDraft((prev) => ({ ...prev, modelId: e.target.value }))}
                placeholder="例如：deepseek-chat / gpt-4o-mini"
                className="w-full h-8 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              API Base URL（仅 HTTPS）*
            </span>
            <input
              type="text"
              value={draft.baseUrl}
              onChange={(e) => setDraft((prev) => ({ ...prev, baseUrl: e.target.value }))}
              placeholder="https://api.deepseek.com/v1"
              className="w-full h-8 px-2.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                温度（0–2）
              </span>
              <input
                type="number"
                step="0.1"
                min={0}
                max={2}
                value={draft.temperature}
                onChange={(e) => setDraft((prev) => ({ ...prev, temperature: e.target.value }))}
                className="w-full h-8 px-2.5 rounded-lg text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                最大输出 Token
              </span>
              <input
                type="number"
                step={128}
                min={128}
                max={32768}
                value={draft.maxTokens}
                onChange={(e) => setDraft((prev) => ({ ...prev, maxTokens: e.target.value }))}
                className="w-full h-8 px-2.5 rounded-lg text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500"
              />
            </label>
          </div>

          {formError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{formError}</p>}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{editingId ? '保存修改' : '添加模型'}</span>
            </button>
            <button
              type="button"
              disabled={!draft.baseUrl.trim() || !draft.modelId.trim() || testState.status === 'loading'}
              onClick={() => {
                const res = validateCustomModelDraft({
                  ...draft,
                  name: draft.name.trim() || 'Test',
                });
                if (!res.ok) {
                  setFormError(res.error);
                  return;
                }
                setFormError(null);
                void handleTestConnection(res.value.baseUrl, res.value.modelId);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>测试连接</span>
            </button>
          </div>
        </form>
      </div>

      {/* Shared System Prompt Preset */}
      <div className="space-y-2">
        <div>
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100">系统提示词预设</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            定义 Quick AI 的默认角色与回复风格
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
          {AI_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onUpdateAI({ preset: preset.id })}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                aiSettings.preset === preset.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {aiSettings.preset === 'custom' ? (
          <div className="space-y-1">
            <textarea
              value={aiSettings.customSystemPrompt}
              onChange={(e) => onUpdateAI({ customSystemPrompt: e.target.value })}
              maxLength={2000}
              rows={2}
              aria-label="自定义系统提示词"
              placeholder="输入自定义系统提示词，例如：请始终用简短表格总结技术方案差异…"
              className="w-full rounded-xl p-2.5 text-xs bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 outline-none focus:border-slate-400"
            />
            <div className="text-right text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {aiSettings.customSystemPrompt.length} / 2000
            </div>
          </div>
        ) : (
          <p className="rounded-xl px-3 py-2 text-[11px] leading-relaxed bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800/80 text-slate-600 dark:text-slate-400">
            {activePreset.prompt}
          </p>
        )}
      </div>
    </div>
  );
}
