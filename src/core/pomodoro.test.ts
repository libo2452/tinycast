import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advancePomodoroInterval,
  computeDailyFocusSeries,
  computePomodoroStats,
  createInitialPomodoroState,
  DEFAULT_POMODORO_CONFIG,
  formatCountdown,
  formatMenuBarBadge,
  pausePomodoro,
  resumePomodoro,
  sanitizePomodoroConfig,
  startPomodoro,
  stopPomodoro,
  tickPomodoro,
} from './pomodoro';

test('Pomodoro start, pause, resume, stop follow wall-clock timestamps', () => {
  const config = { ...DEFAULT_POMODORO_CONFIG, focusMinutes: 25 };
  const initial = createInitialPomodoroState(config);
  const started = startPomodoro(initial, config, 1_000_000, { label: '写文档' });
  assert.equal(started.status, 'running');
  assert.equal(started.remainingSeconds, 25 * 60);
  assert.equal(started.endTimeMs, 1_000_000 + 25 * 60 * 1000);

  const paused = pausePomodoro(started, 1_000_000 + 60_000);
  assert.equal(paused.status, 'paused');
  assert.equal(paused.remainingSeconds, 24 * 60);
  assert.equal(paused.endTimeMs, null);

  const resumed = resumePomodoro(paused, 2_000_000);
  assert.equal(resumed.status, 'running');
  assert.equal(resumed.endTimeMs, 2_000_000 + 24 * 60 * 1000);

  const stopped = stopPomodoro(resumed, config);
  assert.equal(stopped.status, 'idle');
  assert.equal(stopped.remainingSeconds, 25 * 60);
});

test('Pomodoro cycles to short break and long break every N rounds', () => {
  const config = { ...DEFAULT_POMODORO_CONFIG, focusMinutes: 1, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakEvery: 2 };
  let state = startPomodoro(createInitialPomodoroState(config), config, 0);

  // Finish focus #1 -> short-break
  let tick = tickPomodoro(state, config, 60_000);
  assert.equal(tick.completedRecord?.type, 'focus');
  assert.equal(tick.nextState.intervalType, 'short-break');
  assert.equal(tick.nextState.completedFocusCount, 1);

  // Skip short break -> focus
  const skipped = advancePomodoroInterval(tick.nextState, config, 61_000, false);
  assert.equal(skipped.nextState.intervalType, 'focus');

  // Finish focus #2 -> long-break
  state = startPomodoro(skipped.nextState, config, 100_000);
  tick = tickPomodoro(state, config, 160_000);
  assert.equal(tick.nextState.intervalType, 'long-break');
  assert.equal(tick.nextState.completedFocusCount, 2);
});

test('formatCountdown, menu bar badge, sanitizePomodoroConfig, stats, and 7-day series work cleanly', () => {
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(65), '01:05');

  const cfg = sanitizePomodoroConfig({ focusMinutes: 999, longBreakEvery: 1, dailyGoal: 99, autoStartNext: true });
  assert.equal(cfg.focusMinutes, 180);
  assert.equal(cfg.longBreakEvery, 2);
  assert.equal(cfg.dailyGoal, 24);
  assert.equal(cfg.autoStartNext, true);

  const running = startPomodoro(createInitialPomodoroState(cfg), { ...cfg, focusMinutes: 10 }, 0);
  assert.equal(formatMenuBarBadge(running, 1000), '专注 09:59');
  assert.equal(formatMenuBarBadge(createInitialPomodoroState(cfg), 0), null);

  const now = new Date('2026-12-30T12:00:00').getTime();
  const sampleHistory = [
    { id: '1', type: 'focus' as const, durationMinutes: 25, label: 'A', completedAt: now - 3600_000 },
    { id: '2', type: 'short-break' as const, durationMinutes: 5, label: '', completedAt: now - 1800_000 },
    { id: '3', type: 'focus' as const, durationMinutes: 50, label: 'B', completedAt: now - 3 * 86400_000 },
  ];
  const stats = computePomodoroStats(sampleHistory, now);
  assert.equal(stats.todayFocusCount, 1);
  assert.equal(stats.todayFocusMinutes, 25);
  assert.equal(stats.weekFocusCount, 2);
  assert.equal(stats.weekFocusMinutes, 75);

  const series = computeDailyFocusSeries(sampleHistory, 7, now);
  assert.equal(series.length, 7);
  assert.equal(series[6].isToday, true);
  assert.equal(series[6].label, '今天');
  assert.equal(series[6].count, 1);
  assert.equal(series[3].count, 1);
  assert.equal(series[3].minutes, 50);
});
