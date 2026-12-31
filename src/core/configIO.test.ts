import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRaycastCompatibleExport,
  buildTinycastExport,
  normalizeRaycastQuicklinkUrl,
  parseConfigImport,
} from './configIO';

test('round-trips Tinycast Mini backup JSON', () => {
  const json = buildTinycastExport({
    settings: {
      theme: 'system',
      windowGap: 16,
      maxClipboardItems: 100,
      autoCloseOnRun: true,
      paletteSize: { width: 840, height: 560 },
      customApps: [
        {
          id: 'custom-notion',
          name: 'Notion',
          category: '效率',
          windowsPath: 'Notion.exe',
          macosPath: '/Applications/Notion.app',
          iconKey: 'sparkles',
        },
      ],
      ai: {
        activeCustomModelId: 'c-ds',
        customModels: [
          {
            id: 'c-ds',
            name: 'DeepSeek Chat',
            baseUrl: 'https://api.deepseek.com/v1',
            modelId: 'deepseek-chat',
            temperature: 0.6,
            maxTokens: 4096,
          },
          {
            id: 'c-bad',
            name: 'Local Unsafe',
            baseUrl: 'http://127.0.0.1:8080/v1',
            modelId: 'local',
            temperature: 0.7,
            maxTokens: 2048,
          },
        ],
        preset: 'assistant',
        customSystemPrompt: '',
      },
      hotkeys: {
        togglePalette: 'Alt+Space',
        clipboardHistory: 'Alt+V',
        windowLeftHalf: 'Win+Alt+Left',
        windowRightHalf: 'Win+Alt+Right',
        windowMaximize: 'Win+Alt+Enter',
        openSettings: 'Ctrl+,',
      },
    },
    clipboard: [
      { id: 'c1', content: 'hello', kind: 'text', sourceApp: 'Notes', pinned: true, createdAt: 1000 },
    ],
    snippets: [{ id: 's1', name: 'Sig', keyword: '!sig', template: 'Best, {date}', category: 'Work' }],
    quicklinks: [
      { id: 'q1', name: 'GH', keyword: 'gh', urlTemplate: 'https://github.com/search?q={query}', needsArg: true },
    ],
    notes: [{ id: 'n1', title: 'Todo', content: '- [ ] test', updatedAt: 2000 }],
  });

  const parsed = parseConfigImport(json, 'backup.json');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.bundle.sourceFormat, 'tinycast-mini');
  assert.equal(parsed.bundle.settings?.theme, 'system');
  assert.equal(parsed.bundle.settings?.windowGap, 16);
  assert.deepEqual(parsed.bundle.settings?.paletteSize, { width: 840, height: 560 });
  assert.equal(parsed.bundle.settings?.customApps?.[0].name, 'Notion');
  assert.equal(parsed.bundle.settings?.ai?.customModels.length, 1);
  assert.equal(parsed.bundle.settings?.ai?.customModels[0].id, 'c-ds');
  assert.equal(parsed.bundle.snippets?.length, 1);
  assert.equal(parsed.bundle.quicklinks?.length, 1);
});

test('imports Raycast Snippets JSON array', () => {
  const raycastSnippets = JSON.stringify([
    { name: 'Email Sig', keyword: '!em', text: 'Cheers,\nAlex ({date}) — {cursor}' },
    { name: 'Clip Link', text: '[{cursor}]({clipboard format="plain"})' },
  ]);
  const parsed = parseConfigImport(raycastSnippets, 'snippets.json');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.bundle.sourceFormat, 'raycast-snippets');
  assert.equal(parsed.bundle.snippets?.length, 2);
  assert.equal(parsed.bundle.snippets?.[1].template, '[{cursor}]({clipboard})');
});

test('imports Raycast Quicklinks JSON array and normalizes argument placeholder', () => {
  const normalized = normalizeRaycastQuicklinkUrl(
    'https://www.google.com/search?q={argument name="Query"}'
  );
  assert.equal(normalized.needsArg, true);
  assert.equal(normalized.url, 'https://www.google.com/search?q={query}');

  const raycastLinks = JSON.stringify([
    { name: 'Google', link: 'https://www.google.com/search?q={argument name="Search"}' },
    { name: 'Tauri', link: 'https://v2.tauri.app/' },
  ]);
  const parsed = parseConfigImport(raycastLinks, 'quicklinks.json');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.bundle.sourceFormat, 'raycast-quicklinks');
  assert.equal(parsed.bundle.quicklinks?.[0].urlTemplate, 'https://www.google.com/search?q={query}');
  assert.equal(parsed.bundle.quicklinks?.[1].needsArg, false);
});

test('exports Raycast-compatible JSON and re-imports cleanly', () => {
  const exported = buildRaycastCompatibleExport({
    snippets: [{ id: 's1', name: 'Today', keyword: '!d', template: '{date}', category: '通用' }],
    quicklinks: [
      { id: 'q1', name: 'GH', keyword: 'gh', urlTemplate: 'https://github.com/search?q={query}', needsArg: true },
    ],
  });
  const parsed = parseConfigImport(exported, 'raycast-export.json');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.bundle.sourceFormat, 'raycast-combined');
  assert.equal(parsed.bundle.snippets?.length, 1);
  assert.equal(parsed.bundle.quicklinks?.[0].urlTemplate, 'https://github.com/search?q={query}');
});

test('detects encrypted binary .rayconfig files cleanly', () => {
  const parsed = parseConfigImport('Salted__\x00\x01\x02encrypted-bytes', 'backup.rayconfig');
  assert.equal(parsed.ok, false);
  if (parsed.ok) return;
  assert.match(parsed.error, /rayconfig/i);
});

test('parses nested Raycast export wrappers and variant item field aliases', () => {
  const json = JSON.stringify({
    categories: {
      snippets: { items: [{ title: 'Addr', content: 'Shanghai', keyword: '!addr' }] },
      links: [{ name: 'Search', alias: 's', url: 'https://example.com?q={argument}' }],
      raycastNotes: [{ title: 'Memo', markdown: 'Hello world', date: '2026-01-01T00:00:00Z' }],
      clipboardHistory: [{ value: 'const x = 1;', type: 'code', sourceAppName: 'VS Code' }],
    },
    windowManagement: {},
  });
  const parsed = parseConfigImport(json, 'decrypted.rayconfig');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.bundle.sourceLabel, 'Raycast .rayconfig 备份');
  assert.equal(parsed.bundle.snippets?.[0].name, 'Addr');
  assert.equal(parsed.bundle.quicklinks?.[0].keyword, 's');
  assert.equal(parsed.bundle.notes?.[0].content, 'Hello world');
  assert.equal(parsed.bundle.clipboard?.[0].sourceApp, 'VS Code');
  assert.equal(parsed.bundle.warnings.length, 1);
});

