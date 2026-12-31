import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterVisibleApps,
  inferAppMeta,
  markExistingScannedApps,
  moveIdInOrder,
  orderAppsByIds,
  resolveCustomAppPath,
  sanitizeCustomApps,
  sanitizeStringIdList,
  scannedToCustomAppRecord,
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

test('inferAppMeta classifies common apps across platforms', () => {
  assert.deepEqual(inferAppMeta('Visual Studio Code', '/Applications/Visual Studio Code.app'), {
    iconKey: 'code',
    category: '开发工具',
  });
  assert.deepEqual(inferAppMeta('iTerm'), { iconKey: 'terminal', category: '终端' });
  assert.deepEqual(inferAppMeta('Arc', '/Applications/Arc.app'), {
    iconKey: 'globe',
    category: '浏览器',
  });
  assert.deepEqual(inferAppMeta('WeChat'), { iconKey: 'file', category: '系统应用' });
});

test('markExistingScannedApps and scannedToCustomAppRecord dedupe and map platform paths', () => {
  const marked = markExistingScannedApps(
    [
      {
        name: 'Visual Studio Code',
        path: '/Applications/Visual Studio Code.app',
        category: '开发工具',
        platform: 'macos',
        iconKey: 'code',
      },
      {
        name: 'Slack',
        path: '/Applications/Slack.app',
        category: '系统应用',
        platform: 'macos',
        iconKey: 'file',
      },
      {
        name: 'Slack Duplicate Path',
        path: '/Applications/Slack.app',
        category: '系统应用',
        platform: 'macos',
        iconKey: 'file',
      },
    ],
    [{ name: 'visual studio code', path: '/Applications/Other.app' }]
  );
  assert.equal(marked.length, 2);
  assert.equal(marked[0].exists, true);
  assert.equal(marked[1].exists, false);

  const macRecord = scannedToCustomAppRecord(marked[1]);
  assert.equal(macRecord.macosPath, '/Applications/Slack.app');
  assert.equal(macRecord.windowsPath, '');

  const winRecord = scannedToCustomAppRecord({
    name: 'WeChat',
    path: 'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\WeChat.lnk',
    category: '系统应用',
    platform: 'windows',
    iconKey: 'file',
  });
  assert.equal(winRecord.windowsPath.endsWith('WeChat.lnk'), true);
  assert.equal(winRecord.macosPath, '');
});

test('orderAppsByIds, filterVisibleApps, sanitizeStringIdList, and moveIdInOrder work cleanly', () => {
  assert.deepEqual(sanitizeStringIdList(['a', ' a ', '', 'b', 42]), ['a', 'b']);

  const apps = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(
    orderAppsByIds(apps, ['c', 'a']).map((x) => x.id),
    ['c', 'a', 'b']
  );
  assert.deepEqual(
    filterVisibleApps(apps, ['b']).map((x) => x.id),
    ['a', 'c']
  );
  assert.deepEqual(moveIdInOrder(['a', 'b', 'c'], [], 'c', 'up'), ['a', 'c', 'b']);
  assert.deepEqual(moveIdInOrder(['a', 'b', 'c'], ['c', 'a', 'b'], 'c', 'up'), ['c', 'a', 'b']);
  assert.deepEqual(moveIdInOrder(['a', 'b', 'c'], ['c', 'a', 'b'], 'a', 'down'), ['c', 'b', 'a']);
});
