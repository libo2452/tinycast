/**
 * Pure snippet expansion engine (mirrors Tinycast's Snippets/Model template expander).
 */

export interface SnippetRecord {
  id: string;
  name: string;
  keyword: string;
  template: string;
  category: string;
}

export interface ExpansionContext {
  now: Date;
  clipboard: string;
  uuid?: string;
}

export interface ExpandedSnippet {
  text: string;
  cursorOffset: number | null;
}

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatTime(d: Date): string {
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function expandSnippetTemplate(
  template: string,
  context: ExpansionContext
): ExpandedSnippet {
  const uuidValue = context.uuid ?? '00000000-0000-4000-8000-000000000000';
  let result = template
    .replaceAll('{date}', formatDate(context.now))
    .replaceAll('{time}', formatTime(context.now))
    .replaceAll('{clipboard}', context.clipboard)
    .replaceAll('{uuid}', uuidValue);

  const cursorIdx = result.indexOf('{cursor}');
  if (cursorIdx !== -1) {
    result = result.replace('{cursor}', '');
    return { text: result, cursorOffset: cursorIdx };
  }

  return { text: result, cursorOffset: null };
}

export function applySnippetAtBufferEnd(
  buffer: string,
  snippets: SnippetRecord[],
  context: ExpansionContext
): { nextBuffer: string; matched: SnippetRecord; cursorOffset: number | null } | null {
  for (const snippet of snippets) {
    const kw = snippet.keyword;
    if (!kw) continue;
    if (buffer.endsWith(kw)) {
      const prefix = buffer.slice(0, buffer.length - kw.length);
      const expanded = expandSnippetTemplate(snippet.template, context);
      return {
        nextBuffer: prefix + expanded.text,
        matched: snippet,
        cursorOffset:
          expanded.cursorOffset === null ? null : prefix.length + expanded.cursorOffset,
      };
    }
  }
  return null;
}

export function expandQuicklinkUrl(template: string, arg: string): string {
  const encoded = encodeURIComponent(arg.trim());
  if (template.includes('{query}')) {
    return template.replaceAll('{query}', encoded);
  }
  if (template.includes('{argument}')) {
    return template.replaceAll('{argument}', encoded);
  }
  return template;
}
