import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canonicalizeHotkey,
  findHotkeyConflict,
  formatHotkeyEvent,
  matchesHotkey,
} from './hotkeys.ts';

test('formats keyboard events into normalized hotkey strings', () => {
  assert.equal(
    formatHotkeyEvent({ key: 'Control', ctrlKey: true, altKey: false, shiftKey: false, metaKey: false }),
    null
  );
  assert.equal(
    formatHotkeyEvent({ key: ' ', code: 'Space', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false }),
    'Alt+Space'
  );
  assert.equal(
    formatHotkeyEvent({ key: 'ç', code: 'KeyC', ctrlKey: false, altKey: true, shiftKey: true, metaKey: false }),
    'Alt+Shift+C'
  );
  assert.equal(
    formatHotkeyEvent({ key: ',', code: 'Comma', ctrlKey: true, altKey: false, shiftKey: false, metaKey: false }),
    'Ctrl+,'
  );
  assert.equal(
    formatHotkeyEvent({ key: '“', code: 'BracketLeft', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false }),
    'Alt+['
  );
  assert.equal(
    formatHotkeyEvent({ key: '…', code: 'Semicolon', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false }),
    'Alt+;'
  );
  assert.equal(
    formatHotkeyEvent({ key: 'æ', code: 'Quote', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false }),
    "Alt+'"
  );
  assert.equal(
    formatHotkeyEvent({ key: '`', code: 'Backquote', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false }),
    'Alt+`'
  );
});

test('matches exact modifier state without false positives', () => {
  const altV = { key: 'v', code: 'KeyV', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false };
  const altShiftV = { key: 'V', code: 'KeyV', ctrlKey: false, altKey: true, shiftKey: true, metaKey: false };
  assert.equal(matchesHotkey(altV, 'Alt+V'), true);
  assert.equal(matchesHotkey(altShiftV, 'Alt+V'), false);
  assert.equal(matchesHotkey(altShiftV, 'Alt+Shift+V'), true);
  assert.equal(
    matchesHotkey(
      { key: 'ArrowLeft', code: 'ArrowLeft', ctrlKey: false, altKey: true, shiftKey: false, metaKey: true },
      'Win+Alt+Left'
    ),
    true
  );
});

test('detects hotkey conflicts case-insensitively and skips excluded id', () => {
  const list = [
    { id: 'sys:togglePalette', label: '唤出命令面板', combo: 'Alt+Space' },
    { id: 'app:app-vscode', label: 'Visual Studio Code', combo: 'Alt+Shift+C' },
  ];
  assert.equal(canonicalizeHotkey('shift+alt+c'), 'Alt+Shift+C');
  assert.deepEqual(findHotkeyConflict('shift+alt+c', list), {
    id: 'app:app-vscode',
    label: 'Visual Studio Code',
  });
  assert.equal(findHotkeyConflict('shift+alt+c', list, 'app:app-vscode'), null);
  assert.equal(findHotkeyConflict('Alt+Shift+Z', list), null);
});
