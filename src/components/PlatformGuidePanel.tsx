import React, { useState } from 'react';
import { Check, Copy, Globe, Laptop, Monitor } from 'lucide-react';
import { formatHotkeyForPlatform, ResolvedPlatform } from '../core/platform';
import { GuidePlatform, PLATFORM_GUIDES } from '../core/platformGuide';
import { HotkeyBindings } from '../data/defaults';
import { tauriBridge } from '../bridge/tauriBridge';
import { KeyCap } from './KeyCap';

interface PlatformGuidePanelProps {
  resolvedPlatform: ResolvedPlatform;
  hotkeys: HotkeyBindings;
}

const GUIDE_TABS: { id: GuidePlatform; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'windows', label: 'Windows', icon: Monitor },
  { id: 'macos', label: 'macOS', icon: Laptop },
  { id: 'web', label: 'Web 预览', icon: Globe },
];

const SHORTCUT_ROWS: { key: keyof HotkeyBindings; label: string }[] = [
  { key: 'togglePalette', label: '唤出 / 隐藏命令面板' },
  { key: 'clipboardHistory', label: '打开剪贴板历史' },
  { key: 'windowLeftHalf', label: '当前窗口左半屏' },
  { key: 'windowRightHalf', label: '当前窗口右半屏' },
  { key: 'windowMaximize', label: '当前窗口最大化' },
  { key: 'openSettings', label: '打开设置与使用指引' },
];

export function PlatformGuidePanel({ resolvedPlatform, hotkeys }: PlatformGuidePanelProps) {
  const [guidePlatform, setGuidePlatform] = useState<GuidePlatform>(resolvedPlatform);
  const [copied, setCopied] = useState(false);

  const spec = PLATFORM_GUIDES[guidePlatform];
  const displayPlatform: ResolvedPlatform = guidePlatform === 'macos' ? 'macos' : resolvedPlatform;
  const commandBlock = spec.commands.join('\n');

  const handleCopyCommands = async () => {
    await tauriBridge.copyText(commandBlock);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300">
      {/* Platform switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-200/70 dark:border-slate-800/70">
        <div>
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
            选择目标平台查看操作指引
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 whitespace-nowrap">
            {spec.badge} · 快捷键与权限说明
          </p>
        </div>
        <div
          role="tablist"
          aria-label="目标平台指引"
          className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0 w-fit"
        >
          {GUIDE_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={guidePlatform === id}
              onClick={() => {
                setGuidePlatform(id);
                setCopied(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                guidePlatform === id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Overview */}
      <p className="leading-relaxed text-slate-600 dark:text-slate-300">{spec.summary}</p>

      {/* Steps */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          操作步骤
        </p>
        <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-slate-50/60 dark:bg-slate-950/40">
          {spec.steps.map((step) => (
            <div key={step.title} className="px-3.5 py-2">
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100">{step.title}</p>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 mt-0.5 font-sans">
                {step.detail}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Platform Shortcut Reference */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          常用快捷键对照（{guidePlatform === 'macos' ? 'macOS 符号' : guidePlatform === 'windows' ? 'Windows' : `当前：${resolvedPlatform === 'macos' ? 'macOS' : 'Windows'}`}）
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 divide-y divide-slate-200/60 dark:divide-slate-800/60 border-y border-slate-200/70 dark:border-slate-800/70">
          {SHORTCUT_ROWS.map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-2 py-2">
              <span className="text-[11px] text-slate-700 dark:text-slate-300 truncate">
                {row.label}
              </span>
              <KeyCap>{formatHotkeyForPlatform(hotkeys[row.key], displayPlatform)}</KeyCap>
            </div>
          ))}
        </div>
      </div>

      {/* Window Drag & Pin quick guide */}
      <div className="rounded-xl px-3.5 py-2.5 bg-slate-100/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800/80 space-y-1">
        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
          窗口拖动与置顶说明
        </p>
        <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
          • 拖动：按住命令面板顶部抓手栏移动位置，双击抓手栏或点击「复位」回到居中位置。
        </p>
        <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
          • 面板置顶：点击右上角「置顶」，面板在失焦或执行命令后仍保持悬浮可见。
        </p>
        <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
          • 功能置顶：悬停命令面板中的任意工具、应用或布局行，点击右侧图钉即可固定到顶部「已置顶」分组（支持备份导入导出）。
        </p>
      </div>

      {/* Permissions / Notes */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          权限与注意事项
        </p>
        <div className="space-y-1.5">
          {spec.permissions.map((perm) => (
            <div
              key={perm.title}
              className="rounded-xl px-3.5 py-2 bg-amber-50/75 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/50"
            >
              <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                {perm.title}
              </p>
              <p className="text-[11px] leading-relaxed text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                {perm.detail}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Copyable Commands */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {spec.commandsTitle}
          </p>
          <button
            type="button"
            onClick={handleCopyCommands}
            className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? '已复制' : '复制命令'}</span>
          </button>
        </div>
        <pre className="rounded-xl p-3 bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto">
          {commandBlock}
        </pre>
        <div className="space-y-0.5 pt-0.5">
          {spec.tips.map((tip) => (
            <p key={tip} className="text-[11px] text-slate-500 dark:text-slate-400">
              · {tip}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
