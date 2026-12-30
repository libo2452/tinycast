import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectHostPlatform,
  formatHotkeyForPlatform,
  getAppPlatformMeta,
  resolvePlatform,
} from './platform.ts';

test('detects macOS and Windows hosts from UA/platform strings', () => {
  assert.equal(detectHostPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)', 'MacIntel'), 'macos');
  assert.equal(detectHostPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32'), 'windows');
  assert.equal(detectHostPlatform('', ''), 'windows');
});

test('resolves explicit override vs auto platform mode', () => {
  assert.equal(resolvePlatform('auto', 'macos'), 'macos');
  assert.equal(resolvePlatform('auto', 'windows'), 'windows');
  assert.equal(resolvePlatform('macos', 'windows'), 'macos');
  assert.equal(resolvePlatform('windows', 'macos'), 'windows');
});

test('formats canonical hotkeys using native macOS glyphs', () => {
  assert.equal(formatHotkeyForPlatform('Alt+Space', 'macos'), '⌥Space');
  assert.equal(formatHotkeyForPlatform('Ctrl+,', 'macos'), '⌃,');
  assert.equal(formatHotkeyForPlatform('Win+Alt+Left', 'macos'), '⌥⌘←');
  assert.equal(formatHotkeyForPlatform('Alt+Shift+C', 'macos'), '⌥⇧C');
  assert.equal(formatHotkeyForPlatform('Win+Alt+Enter', 'macos'), '⌥⌘↩');
  assert.equal(formatHotkeyForPlatform('Alt+Shift+C', 'windows'), 'Alt+Shift+C');
});

test('maps built-in apps to native macOS paths and names', () => {
  assert.deepEqual(
    getAppPlatformMeta({ id: 'app-explorer', name: 'File Explorer', path: 'explorer.exe' }, 'macos'),
    { name: 'Finder', path: '/System/Library/CoreServices/Finder.app' }
  );
  assert.deepEqual(
    getAppPlatformMeta({ id: 'app-explorer', name: 'File Explorer', path: 'explorer.exe' }, 'windows'),
    { name: 'File Explorer', path: 'explorer.exe' }
  );
});
