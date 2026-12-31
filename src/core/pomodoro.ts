/**
 * Pure Pomodoro timer engine inspired by Raycast's Pomodoro extension
 * (focus / short break / long break cycles, auto-cycle, session history & stats).
 * Uses wall-clock `endTimeMs` while running so countdown never drifts.
 */

export type PomodoroIntervalType = 'focus' | 'short-break' | 'long-break';
export type PomodoroStatus = 'idle' | 'running' | 'paused';

export interface PomodoroConfig {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakEvery: number;
  dailyGoal: number;
  autoStartNext: boolean;
  soundEnabled: boolean;
  showInMenuBar: boolean;
}

export interface PomodoroState {
  status: PomodoroStatus;
  intervalType: PomodoroIntervalType;
  remainingSeconds: number;
  endTimeMs: number | null;
  completedFocusCount: number;
  currentLabel: string;
}

export interface PomodoroSessionRecord {
  id: string;
  type: PomodoroIntervalType;
  durationMinutes: number;
  label: string;
  completedAt: number;
}

export interface PomodoroStats {
  todayFocusCount: number;
  todayFocusMinutes: number;
  weekFocusCount: number;
  weekFocusMinutes: number;
  totalFocusCount: number;
  totalFocusMinutes: number;
}

export interface DailyFocusPoint {
  dateKey: string;
  label: string;
  count: number;
  minutes: number;
  isToday: boolean;
}

export const DEFAULT_POMODORO_CONFIG: PomodoroConfig = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
  dailyGoal: 8,
  autoStartNext: false,
  soundEnabled: true,
  showInMenuBar: true,
};

export const POMODORO_PRESETS: {
  id: string;
  label: string;
  type: PomodoroIntervalType;
  minutes: number;
}[] = [
  { id: 'focus-25', label: '25m 专注', type: 'focus', minutes: 25 },
  { id: 'focus-50', label: '50m 深度', type: 'focus', minutes: 50 },
  { id: 'short-5', label: '5m 短休', type: 'short-break', minutes: 5 },
  { id: 'long-15', label: '15m 长休', type: 'long-break', minutes: 15 },
];

export const MAX_POMODORO_HISTORY = 100;

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function getIntervalDurationMinutes(
  type: PomodoroIntervalType,
  config: PomodoroConfig
): number {
  switch (type) {
    case 'focus':
      return config.focusMinutes;
    case 'short-break':
      return config.shortBreakMinutes;
    case 'long-break':
      return config.longBreakMinutes;
  }
}

export function getIntervalLabel(type: PomodoroIntervalType): string {
  switch (type) {
    case 'focus':
      return '专注';
    case 'short-break':
      return '短休息';
    case 'long-break':
      return '长休息';
  }
}

export function createInitialPomodoroState(
  config: PomodoroConfig = DEFAULT_POMODORO_CONFIG
): PomodoroState {
  return {
    status: 'idle',
    intervalType: 'focus',
    remainingSeconds: config.focusMinutes * 60,
    endTimeMs: null,
    completedFocusCount: 0,
    currentLabel: '',
  };
}

export function sanitizePomodoroConfig(raw: unknown): PomodoroConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_POMODORO_CONFIG };
  const obj = raw as Record<string, unknown>;
  return {
    focusMinutes: clampInt(obj.focusMinutes, 1, 180, DEFAULT_POMODORO_CONFIG.focusMinutes),
    shortBreakMinutes: clampInt(obj.shortBreakMinutes, 1, 60, DEFAULT_POMODORO_CONFIG.shortBreakMinutes),
    longBreakMinutes: clampInt(obj.longBreakMinutes, 1, 90, DEFAULT_POMODORO_CONFIG.longBreakMinutes),
    longBreakEvery: clampInt(obj.longBreakEvery, 2, 12, DEFAULT_POMODORO_CONFIG.longBreakEvery),
    dailyGoal: clampInt(obj.dailyGoal, 1, 24, DEFAULT_POMODORO_CONFIG.dailyGoal),
    autoStartNext: Boolean(obj.autoStartNext),
    soundEnabled: obj.soundEnabled !== false,
    showInMenuBar: obj.showInMenuBar !== false,
  };
}

export function sanitizePomodoroState(
  raw: unknown,
  config: PomodoroConfig = DEFAULT_POMODORO_CONFIG
): PomodoroState {
  const fallback = createInitialPomodoroState(config);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const intervalType: PomodoroIntervalType =
    obj.intervalType === 'focus' ||
    obj.intervalType === 'short-break' ||
    obj.intervalType === 'long-break'
      ? obj.intervalType
      : 'focus';
  const status: PomodoroStatus =
    obj.status === 'idle' || obj.status === 'running' || obj.status === 'paused'
      ? obj.status
      : 'idle';
  const defaultSec = getIntervalDurationMinutes(intervalType, config) * 60;
  const remainingSeconds = clampInt(obj.remainingSeconds, 0, 180 * 60, defaultSec);
  const endTimeMs =
    status === 'running' && typeof obj.endTimeMs === 'number' && Number.isFinite(obj.endTimeMs)
      ? obj.endTimeMs
      : null;
  return {
    status: status === 'running' && endTimeMs === null ? 'paused' : status,
    intervalType,
    remainingSeconds,
    endTimeMs,
    completedFocusCount: clampInt(obj.completedFocusCount, 0, 9999, 0),
    currentLabel: typeof obj.currentLabel === 'string' ? obj.currentLabel.slice(0, 60) : '',
  };
}

export function sanitizePomodoroHistory(raw: unknown): PomodoroSessionRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: PomodoroSessionRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type: PomodoroIntervalType =
      obj.type === 'focus' || obj.type === 'short-break' || obj.type === 'long-break'
        ? obj.type
        : 'focus';
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    if (typeof obj.completedAt !== 'number' || !Number.isFinite(obj.completedAt)) continue;
    out.push({
      id: obj.id,
      type,
      durationMinutes: clampInt(obj.durationMinutes, 1, 180, 25),
      label: typeof obj.label === 'string' ? obj.label.slice(0, 60) : '',
      completedAt: obj.completedAt,
    });
    if (out.length >= MAX_POMODORO_HISTORY) break;
  }
  return out;
}

export function getLiveRemainingSeconds(state: PomodoroState, now: number = Date.now()): number {
  if (state.status !== 'running' || state.endTimeMs === null) {
    return Math.max(0, state.remainingSeconds);
  }
  return Math.max(0, Math.ceil((state.endTimeMs - now) / 1000));
}

export function getNextIntervalType(
  currentType: PomodoroIntervalType,
  completedFocusCount: number,
  config: PomodoroConfig
): PomodoroIntervalType {
  if (currentType === 'focus') {
    const nextCount = completedFocusCount + 1;
    return nextCount % config.longBreakEvery === 0 ? 'long-break' : 'short-break';
  }
  return 'focus';
}

export function startPomodoro(
  state: PomodoroState,
  config: PomodoroConfig,
  now: number = Date.now(),
  options?: { type?: PomodoroIntervalType; durationMinutes?: number; label?: string }
): PomodoroState {
  const intervalType = options?.type ?? state.intervalType;
  const minutes = options?.durationMinutes ?? getIntervalDurationMinutes(intervalType, config);
  const seconds = Math.max(1, Math.round(minutes * 60));
  return {
    ...state,
    status: 'running',
    intervalType,
    remainingSeconds: seconds,
    endTimeMs: now + seconds * 1000,
    currentLabel: options?.label !== undefined ? options.label.slice(0, 60) : state.currentLabel,
  };
}

export function pausePomodoro(state: PomodoroState, now: number = Date.now()): PomodoroState {
  if (state.status !== 'running') return state;
  return {
    ...state,
    status: 'paused',
    remainingSeconds: getLiveRemainingSeconds(state, now),
    endTimeMs: null,
  };
}

export function resumePomodoro(state: PomodoroState, now: number = Date.now()): PomodoroState {
  if (state.status !== 'paused') return state;
  const sec = Math.max(1, state.remainingSeconds);
  return {
    ...state,
    status: 'running',
    remainingSeconds: sec,
    endTimeMs: now + sec * 1000,
  };
}

export function stopPomodoro(state: PomodoroState, config: PomodoroConfig): PomodoroState {
  return {
    ...state,
    status: 'idle',
    remainingSeconds: getIntervalDurationMinutes(state.intervalType, config) * 60,
    endTimeMs: null,
  };
}

export function advancePomodoroInterval(
  state: PomodoroState,
  config: PomodoroConfig,
  now: number = Date.now(),
  recordCompletion = false
): { nextState: PomodoroState; completedRecord: PomodoroSessionRecord | null } {
  const wasFocus = state.intervalType === 'focus';
  const nextCompletedFocus = recordCompletion && wasFocus
    ? state.completedFocusCount + 1
    : state.completedFocusCount;

  const completedRecord: PomodoroSessionRecord | null = recordCompletion
    ? {
        id: `pomo-${now}-${Math.random().toString(36).slice(2, 6)}`,
        type: state.intervalType,
        durationMinutes: getIntervalDurationMinutes(state.intervalType, config),
        label: state.currentLabel.trim(),
        completedAt: now,
      }
    : null;

  const nextType = getNextIntervalType(state.intervalType, state.completedFocusCount, config);
  const nextSeconds = getIntervalDurationMinutes(nextType, config) * 60;
  const autoStart = recordCompletion && config.autoStartNext;

  return {
    nextState: {
      status: autoStart ? 'running' : 'idle',
      intervalType: nextType,
      remainingSeconds: nextSeconds,
      endTimeMs: autoStart ? now + nextSeconds * 1000 : null,
      completedFocusCount: nextCompletedFocus,
      currentLabel: state.currentLabel,
    },
    completedRecord,
  };
}

export function tickPomodoro(
  state: PomodoroState,
  config: PomodoroConfig,
  now: number = Date.now()
): { nextState: PomodoroState; completedRecord: PomodoroSessionRecord | null } {
  if (state.status !== 'running' || state.endTimeMs === null) {
    return { nextState: state, completedRecord: null };
  }
  const remaining = Math.ceil((state.endTimeMs - now) / 1000);
  if (remaining > 0) {
    if (remaining === state.remainingSeconds) {
      return { nextState: state, completedRecord: null };
    }
    return {
      nextState: { ...state, remainingSeconds: remaining },
      completedRecord: null,
    };
  }
  return advancePomodoroInterval(state, config, now, true);
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMenuBarBadge(state: PomodoroState, now: number = Date.now()): string | null {
  if (state.status === 'idle') return null;
  const sec = getLiveRemainingSeconds(state, now);
  const clock = formatCountdown(sec);
  const tag = state.intervalType === 'focus' ? '专注' : '休息';
  return state.status === 'paused' ? `${tag} ${clock} (暂停)` : `${tag} ${clock}`;
}

export function computePomodoroStats(
  history: PomodoroSessionRecord[],
  now: number = Date.now()
): PomodoroStats {
  const d = new Date(now);
  const startOfToday = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;

  let todayFocusCount = 0;
  let todayFocusMinutes = 0;
  let weekFocusCount = 0;
  let weekFocusMinutes = 0;
  let totalFocusCount = 0;
  let totalFocusMinutes = 0;

  for (const rec of history) {
    if (rec.type !== 'focus') continue;
    totalFocusCount += 1;
    totalFocusMinutes += rec.durationMinutes;
    if (rec.completedAt >= startOfWeek) {
      weekFocusCount += 1;
      weekFocusMinutes += rec.durationMinutes;
    }
    if (rec.completedAt >= startOfToday) {
      todayFocusCount += 1;
      todayFocusMinutes += rec.durationMinutes;
    }
  }

  return {
    todayFocusCount,
    todayFocusMinutes,
    weekFocusCount,
    weekFocusMinutes,
    totalFocusCount,
    totalFocusMinutes,
  };
}

function toLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeDailyFocusSeries(
  history: PomodoroSessionRecord[],
  days = 7,
  now: number = Date.now()
): DailyFocusPoint[] {
  const countMap = new Map<string, { count: number; minutes: number }>();
  for (const rec of history) {
    if (rec.type !== 'focus') continue;
    const key = toLocalDateKey(rec.completedAt);
    const prev = countMap.get(key) ?? { count: 0, minutes: 0 };
    countMap.set(key, { count: prev.count + 1, minutes: prev.minutes + rec.durationMinutes });
  }

  const today = new Date(now);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  const points: DailyFocusPoint[] = [];

  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(startOfToday);
    d.setDate(startOfToday.getDate() - offset);
    const key = toLocalDateKey(d.getTime());
    const entry = countMap.get(key) ?? { count: 0, minutes: 0 };
    points.push({
      dateKey: key,
      label: offset === 0 ? '今天' : `周${weekdays[d.getDay()]}`,
      count: entry.count,
      minutes: entry.minutes,
      isToday: offset === 0,
    });
  }
  return points;
}
