import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computeDailyFocusSeries,
  computePomodoroStats,
  formatCountdown,
  getIntervalDurationMinutes,
  getIntervalLabel,
  getLiveRemainingSeconds,
  POMODORO_PRESETS,
  PomodoroConfig,
  PomodoroIntervalType,
  PomodoroSessionRecord,
  PomodoroState,
} from '../../core/pomodoro';

interface PomodoroScreenProps {
  query: string;
  config: PomodoroConfig;
  state: PomodoroState;
  history: PomodoroSessionRecord[];
  onStart: (options?: { type?: PomodoroIntervalType; durationMinutes?: number; label?: string }) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onSkipNext: () => void;
  onUpdateLabel: (label: string) => void;
  onUpdateConfig: (patch: Partial<PomodoroConfig>) => void;
  onClearHistory: () => void;
}

export function PomodoroScreen({
  query,
  config,
  state,
  history,
  onStart,
  onPause,
  onResume,
  onStop,
  onSkipNext,
  onUpdateLabel,
  onUpdateConfig,
  onClearHistory,
}: PomodoroScreenProps) {
  const [activeTab, setActiveTab] = useState<'timer' | 'stats'>('timer');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (state.status !== 'running') return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [state.status]);

  // Quick keyboard shortcuts inside timer tab
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="dialog"]')) return;
      const tag = target?.tagName?.toLowerCase();
      const isOtherInput =
        tag === 'textarea' ||
        tag === 'select' ||
        (tag === 'input' && target?.getAttribute('data-palette-search') !== 'true');
      if (isOtherInput) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        onSkipNext();
      } else if (e.key === 'Enter' && activeTab === 'timer') {
        e.preventDefault();
        if (state.status === 'running') onPause();
        else if (state.status === 'paused') onResume();
        else onStart({ label: query.trim() || state.currentLabel });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, onPause, onResume, onSkipNext, onStart, query, state.currentLabel, state.status]);

  const remaining = getLiveRemainingSeconds(state, now);
  const totalSeconds = Math.max(1, getIntervalDurationMinutes(state.intervalType, config) * 60);
  const progress = Math.max(0, Math.min(1, 1 - remaining / totalSeconds));
  const stats = computePomodoroStats(history, now);
  const dailySeries = computeDailyFocusSeries(history, 7, now);
  const goalMax = Math.max(config.dailyGoal, ...dailySeries.map((p) => p.count), 1);
  const goalProgress = Math.max(0, Math.min(1, stats.todayFocusCount / Math.max(1, config.dailyGoal)));
  const goalReached = stats.todayFocusCount >= config.dailyGoal;
  const cycleDone = state.completedFocusCount % config.longBreakEvery;

  return (
    <div className="flex flex-col h-[390px]">
      {/* Sub-header */}
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-200/80 dark:border-slate-800/80 text-xs">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('timer')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
              activeTab === 'timer'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Timer className="w-3 h-3" />
            <span>计时器</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
              activeTab === 'stats'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <BarChart3 className="w-3 h-3" />
            <span>统计与设置</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            今日专注 {stats.todayFocusCount} 次 · {stats.todayFocusMinutes} 分钟
          </span>
          <button
            type="button"
            onClick={() => onUpdateConfig({ soundEnabled: !config.soundEnabled })}
            aria-label={config.soundEnabled ? '静音提醒' : '开启提示音'}
            title={config.soundEnabled ? '完成时播放提示音' : '已静音'}
            className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {config.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 opacity-60" />
            )}
          </button>
        </div>
      </div>

      {activeTab === 'timer' ? (
        <div className="flex-1 flex flex-col justify-between p-5">
          {/* Phase badge & round dots */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>{getIntervalLabel(state.intervalType)}</span>
              {state.status === 'paused' && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400">已暂停</span>
              )}
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="inline-flex items-center gap-1" title={`每 ${config.longBreakEvery} 轮触发长休息`}>
                {Array.from({ length: config.longBreakEvery }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-1.5 h-1.5 rounded-full ${
                      idx < cycleDone || (state.status === 'running' && state.intervalType === 'focus' && idx === cycleDone)
                        ? 'bg-slate-900 dark:bg-slate-100'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  />
                ))}
              </span>
            </div>

            {/* Big tabular countdown */}
            <div className="font-mono text-6xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums select-none py-1">
              {formatCountdown(remaining)}
            </div>

            {/* Subtle linear progress */}
            <div className="w-full max-w-xs h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-slate-900 dark:bg-slate-100 transition-all duration-300"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>

            {/* Task label input */}
            <input
              type="text"
              value={state.currentLabel}
              onChange={(e) => onUpdateLabel(e.target.value)}
              placeholder="当前专注任务（可选，如：写需求文档）"
              aria-label="当前专注任务"
              className="mt-2 w-full max-w-xs h-8 px-3 text-center rounded-lg text-xs bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 text-slate-800 dark:text-slate-200 outline-none focus:border-slate-400"
            />

            {/* Daily goal compact progress */}
            <div className="w-full max-w-xs flex items-center gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className={`tabular-nums shrink-0 ${goalReached ? 'font-medium text-emerald-600 dark:text-emerald-400' : ''}`}>
                今日 {stats.todayFocusCount} / {config.dailyGoal} 个番茄{goalReached ? ' · 已达标' : ''}
              </span>
              <div className="flex-1 h-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    goalReached ? 'bg-emerald-500' : 'bg-slate-700 dark:bg-slate-300'
                  }`}
                  style={{ width: `${Math.round(goalProgress * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Primary controls */}
          <div className="flex items-center justify-center gap-2">
            {state.status === 'running' ? (
              <button
                type="button"
                onClick={onPause}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>暂停</span>
              </button>
            ) : state.status === 'paused' ? (
              <button
                type="button"
                onClick={onResume}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>继续</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStart({ label: query.trim() || state.currentLabel })}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>开始{getIntervalLabel(state.intervalType)}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onSkipNext}
              title="跳到下一阶段 (⌘/Ctrl+N)"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>下一阶段</span>
            </button>

            <button
              type="button"
              onClick={onStop}
              disabled={state.status === 'idle'}
              title="重置当前计时"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重置</span>
            </button>
          </div>

          {/* Quick presets */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            {POMODORO_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onStart({
                    type: preset.type,
                    durationMinutes: preset.minutes,
                    label: state.currentLabel,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto palette-scroll p-4 space-y-4">
          {/* Stats summary */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl p-3 bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">今日专注</p>
              <p className="text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {stats.todayFocusCount} <span className="text-xs font-normal">次</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {stats.todayFocusMinutes} 分钟
              </p>
            </div>
            <div className="rounded-xl p-3 bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">近 7 天</p>
              <p className="text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {stats.weekFocusCount} <span className="text-xs font-normal">次</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {stats.weekFocusMinutes} 分钟
              </p>
            </div>
            <div className="rounded-xl p-3 bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">累计完成</p>
              <p className="text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {stats.totalFocusCount} <span className="text-xs font-normal">次</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {stats.totalFocusMinutes} 分钟
              </p>
            </div>
          </div>

          {/* 7-day simple bar chart */}
          <div className="rounded-xl p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <p className="font-medium text-slate-900 dark:text-slate-100">近 7 天专注分布</p>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                每日目标 {config.dailyGoal} 次
              </span>
            </div>
            <div className="relative h-24">
              {/* Target dashed line aligned with bar area */}
              <div className="pointer-events-none absolute inset-x-0 top-4 bottom-[14px]">
                <div
                  className="absolute inset-x-0 border-t border-dashed border-slate-300 dark:border-slate-700"
                  style={{
                    bottom: `${Math.round((config.dailyGoal / goalMax) * 100)}%`,
                  }}
                />
              </div>
              <div className="relative h-full flex items-end justify-between gap-2">
                {dailySeries.map((point) => {
                  const pct = point.count > 0 ? Math.max(8, Math.round((point.count / goalMax) * 100)) : 0;
                  return (
                    <div
                      key={point.dateKey}
                      title={`${point.label}：${point.count} 次 · ${point.minutes} 分钟`}
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1"
                    >
                      <span className="text-[10px] leading-none text-slate-500 dark:text-slate-400 tabular-nums h-3">
                        {point.count > 0 ? point.count : ''}
                      </span>
                      <div className="w-full max-w-[28px] flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t-md transition-all duration-300 ${
                            point.count === 0
                              ? 'h-[2px] bg-slate-200 dark:bg-slate-800'
                              : point.isToday
                              ? 'bg-slate-900 dark:bg-slate-100'
                              : point.count >= config.dailyGoal
                              ? 'bg-emerald-500/85 dark:bg-emerald-400/85'
                              : 'bg-slate-400 dark:bg-slate-600'
                          }`}
                          style={point.count > 0 ? { height: `${pct}%` } : undefined}
                        />
                      </div>
                      <span
                        className={`text-[10px] leading-none whitespace-nowrap ${
                          point.isToday
                            ? 'font-medium text-slate-900 dark:text-slate-100'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {point.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Interval preferences */}
          <div className="rounded-xl p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <p className="text-xs font-medium text-slate-900 dark:text-slate-100">时长与提醒偏好</p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
              {(
                [
                  { key: 'focusMinutes', label: '专注(分)', min: 1, max: 180 },
                  { key: 'shortBreakMinutes', label: '短休(分)', min: 1, max: 60 },
                  { key: 'longBreakMinutes', label: '长休(分)', min: 1, max: 90 },
                  { key: 'longBreakEvery', label: '长休间隔(轮)', min: 2, max: 12 },
                  { key: 'dailyGoal', label: '每日目标(次)', min: 1, max: 24 },
                ] as const
              ).map((field) => (
                <label key={field.key} className="flex flex-col gap-1 text-slate-500 dark:text-slate-400">
                  <span>{field.label}</span>
                  <input
                    type="number"
                    min={field.min}
                    max={field.max}
                    value={config[field.key]}
                    onChange={(e) =>
                      onUpdateConfig({ [field.key]: Number(e.target.value) || field.min })
                    }
                    className="h-7 px-2 rounded-lg text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-none focus:border-slate-500 tabular-nums"
                  />
                </label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300 pt-1">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.autoStartNext}
                  onChange={(e) => onUpdateConfig({ autoStartNext: e.target.checked })}
                  className="accent-slate-900 dark:accent-slate-100"
                />
                <span>结束后自动进入下一阶段</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showInMenuBar}
                  onChange={(e) => onUpdateConfig({ showInMenuBar: e.target.checked })}
                  className="accent-slate-900 dark:accent-slate-100"
                />
                <span>在菜单栏/托盘显示倒计时</span>
              </label>
            </div>
          </div>

          {/* Recent history */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100">最近记录</p>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>清空记录</span>
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 py-3 text-center">
                完成一次专注或休息后，记录会自动出现在这里。
              </p>
            ) : (
              <div className="space-y-1">
                {history.slice(0, 12).map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-[11px] bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800"
                  >
                    <div className="min-w-0 truncate text-slate-700 dark:text-slate-200">
                      <span className="font-medium">{getIntervalLabel(rec.type)}</span>
                      {rec.label ? <span className="text-slate-500 dark:text-slate-400"> · {rec.label}</span> : null}
                    </div>
                    <div className="shrink-0 text-slate-500 dark:text-slate-400 tabular-nums">
                      {rec.durationMinutes} 分钟 ·{' '}
                      {new Date(rec.completedAt).toLocaleTimeString('zh-CN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
