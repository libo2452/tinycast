import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_IGNORED_CLIPBOARD_APPS,
  looksLikeSecretText,
  parseIgnoredAppsInput,
  sanitizeIgnoredApps,
  shouldIgnoreClipboardText,
} from './clipboardFilter';

test('ignores known password manager source apps case-insensitively', () => {
  assert.deepEqual(
    shouldIgnoreClipboardText('hello world', { sourceApp: '1Password 8' }),
    { ignore: true, reason: 'app' }
  );
  assert.deepEqual(
    shouldIgnoreClipboardText('hello world', { sourceApp: 'Bitwarden Desktop' }),
    { ignore: true, reason: 'app' }
  );
  assert.deepEqual(
    shouldIgnoreClipboardText('hello world', { sourceApp: 'Visual Studio Code' }),
    { ignore: false }
  );
});

test('detects common API keys, private keys, and long Bearer tokens', () => {
  const fakeOpenAi = ['sk', 'projABCDEFGHIJKLMNOPQRSTUV123456'].join('-');
  const fakeGithub = ['ghp', '1234567890abcdefghijklmnop'].join('_');
  const fakeAws = ['AKIA', 'IOSFODNN7EXAMPLE'].join('');
  assert.equal(looksLikeSecretText(fakeOpenAi), true);
  assert.equal(looksLikeSecretText(fakeGithub), true);
  assert.equal(looksLikeSecretText(fakeAws), true);
  assert.equal(looksLikeSecretText('-----BEGIN RSA PRIVATE KEY-----\nabc'), true);
  assert.equal(looksLikeSecretText('Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc'), true);
  assert.equal(looksLikeSecretText('https://github.com/tauri-apps/tauri'), false);
  assert.equal(looksLikeSecretText('普通中文文本内容'), false);
});

test('respects ignoreSecrets=false and parses comma-separated app lists', () => {
  const fakeKey = ['sk', 'ant', 'api03ABCDEFGHIJKLMNOPQRSTUV1234'].join('-');
  assert.deepEqual(
    shouldIgnoreClipboardText(fakeKey, { ignoreSecrets: false }),
    { ignore: false }
  );
  assert.deepEqual(
    parseIgnoredAppsInput('1Password, 1password， KeepassXC\nCustomVault'),
    ['1password', 'keepassxc', 'customvault']
  );
  assert.deepEqual(sanitizeIgnoredApps(null), DEFAULT_IGNORED_CLIPBOARD_APPS);
});
