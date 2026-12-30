import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveCustomAppPath,
  sanitizeCustomApps,
  validateCustomAppDraft,
} from './apps';

test('validateCustomAppDraft rejects missing name or paths', () => {
  const noName = validateCustomAppDraft({
    name: '  ',
    category: '效率',
    windowsPath: 'Notion.exe',
    macosPath: '',
    iconKey: 'file',
  });
  assert.equal(noName.ok, false);

  const noPath = validateCustomAppDraft({
    name: 'Notion',
    category: '效率',
    windowsPath: '',
    macosPath: '   ',
    iconKey: 'file',
  });
  assert.equal(noPath.ok, false);
});

test('validateCustomAppDraft trims valid fields and defaults category', () => {
  const valid = validateCustomAppDraft({
    name: '  Notion  ',
    category: '',
    windowsPath: 'C:\\Apps\\Notion.exe',
    macosPath: '/Applications/Notion.app',
    iconKey: 'sparkles',
  });
  assert.equal(valid.ok, true);
  if (!valid.ok) return;
  assert.equal(valid.record.name, 'Notion');
  assert.equal(valid.record.category, '自定义应用');
  assert.equal(valid.record.iconKey, 'sparkles');
});

test('resolveCustomAppPath picks platform path and falls back cleanly', () => {
  const app = {
    id: 'app-1',
    name: 'Notion',
    category: '效率',
    windowsPath: 'Notion.exe',
    macosPath: '/Applications/Notion.app',
    iconKey: 'file' as const,
  };
  assert.equal(resolveCustomAppPath(app, 'windows'), 'Notion.exe');
  assert.equal(resolveCustomAppPath(app, 'macos'), '/Applications/Notion.app');

  const winOnly = { ...app, macosPath: '' };
  assert.equal(resolveCustomAppPath(winOnly, 'macos'), 'Notion.exe');
});

test('sanitizeCustomApps drops invalid or duplicate records', () => {
  const clean = sanitizeCustomApps([
    {
      id: 'c1',
      name: 'Figma',
      category: '设计',
      windowsPath: 'Figma.exe',
      macosPath: '/Applications/Figma.app',
      iconKey: 'sparkles',
    },
    { id: 'c1', name: 'Duplicate', windowsPath: 'dup.exe', macosPath: '', iconKey: 'file' },
    { id: 'bad', name: '', windowsPath: 'bad.exe', macosPath: '' },
    { id: 'bad-icon', name: 'Slack', windowsPath: 'Slack.exe', macosPath: '', iconKey: 'unknown' },
  ]);
  assert.equal(clean.length, 2);
  assert.equal(clean[0].name, 'Figma');
  assert.equal(clean[1].name, 'Slack');
  assert.equal(clean[1].iconKey, 'file');
});
