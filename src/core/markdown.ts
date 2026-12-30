/**
 * Pure, safe Markdown AST parser for Notes preview (no raw HTML injection).
 * Supports headings, paragraphs, fenced code blocks, blockquotes, horizontal rules,
 * unordered/ordered lists, interactive task lists, tables, and inline formatting.
 */

export type InlineToken =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'bold'; children: InlineToken[] }
  | { type: 'italic'; children: InlineToken[] }
  | { type: 'strike'; children: InlineToken[] }
  | { type: 'link'; label: InlineToken[]; href: string };

export interface ListItemNode {
  kind: 'unordered' | 'ordered' | 'task';
  checked?: boolean;
  lineIndex: number;
  tokens: InlineToken[];
}

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; tokens: InlineToken[] }
  | { type: 'paragraph'; tokens: InlineToken[] }
  | { type: 'code'; lang: string; content: string }
  | { type: 'blockquote'; blocks: MarkdownBlock[] }
  | { type: 'hr' }
  | { type: 'list'; ordered: boolean; items: ListItemNode[] }
  | { type: 'table'; headers: InlineToken[][]; rows: InlineToken[][][] };

export function sanitizeMarkdownUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:')
  ) {
    return trimmed;
  }
  return null;
}

export function parseInlineMarkdown(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let i = 0;

  const pushText = (chunk: string) => {
    if (!chunk) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === 'text') {
      prev.text += chunk;
    } else {
      tokens.push({ type: 'text', text: chunk });
    }
  };

  while (i < input.length) {
    // Inline code `...`
    if (input[i] === '`') {
      const end = input.indexOf('`', i + 1);
      if (end !== -1) {
        tokens.push({ type: 'code', text: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Links [label](url)
    if (input[i] === '[') {
      const closeBracket = input.indexOf(']', i + 1);
      if (closeBracket !== -1 && input[closeBracket + 1] === '(') {
        const closeParen = input.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          const rawLabel = input.slice(i + 1, closeBracket);
          const rawUrl = input.slice(closeBracket + 2, closeParen);
          const safeHref = sanitizeMarkdownUrl(rawUrl);
          if (safeHref) {
            tokens.push({
              type: 'link',
              label: parseInlineMarkdown(rawLabel),
              href: safeHref,
            });
            i = closeParen + 1;
            continue;
          }
          pushText(rawLabel);
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Bold **...** or __...__
    if (input.startsWith('**', i) || input.startsWith('__', i)) {
      const marker = input.slice(i, i + 2);
      const end = input.indexOf(marker, i + 2);
      if (end !== -1 && end > i + 2) {
        tokens.push({
          type: 'bold',
          children: parseInlineMarkdown(input.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // Strikethrough ~~...~~
    if (input.startsWith('~~', i)) {
      const end = input.indexOf('~~', i + 2);
      if (end !== -1 && end > i + 2) {
        tokens.push({
          type: 'strike',
          children: parseInlineMarkdown(input.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // Italic *...* or _..._
    if ((input[i] === '*' || input[i] === '_') && input[i + 1] !== ' ') {
      const marker = input[i];
      const end = input.indexOf(marker, i + 1);
      if (end !== -1 && end > i + 1 && input[end - 1] !== ' ') {
        tokens.push({
          type: 'italic',
          children: parseInlineMarkdown(input.slice(i + 1, end)),
        });
        i = end + 1;
        continue;
      }
    }

    pushText(input[i]);
    i += 1;
  }

  return tokens;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export function parseMarkdownBlocks(source: string, lineOffset = 0): MarkdownBlock[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block ```lang
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6,
        tokens: parseInlineMarkdown(headingMatch[2]),
      });
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(\*{3,}|-{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      const startLine = i;
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({
        type: 'blockquote',
        blocks: parseMarkdownBlocks(quoteLines.join('\n'), lineOffset + startLine),
      });
      continue;
    }

    // Table
    if (
      rawLine.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(rawLine).map((cell) => parseInlineMarkdown(cell));
      i += 2;
      const rows: InlineToken[][][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        const rawCells = splitTableRow(lines[i]);
        const padded = headers.map((_, idx) => parseInlineMarkdown(rawCells[idx] ?? ''));
        rows.push(padded);
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered or Task list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: ListItemNode[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^[-*+]\s+/, '');
        const taskMatch = /^\[([ xX])\]\s*(.*)$/.exec(itemText);
        if (taskMatch) {
          items.push({
            kind: 'task',
            checked: taskMatch[1].toLowerCase() === 'x',
            lineIndex: lineOffset + i,
            tokens: parseInlineMarkdown(taskMatch[2]),
          });
        } else {
          items.push({
            kind: 'unordered',
            lineIndex: lineOffset + i,
            tokens: parseInlineMarkdown(itemText),
          });
        }
        i += 1;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: ListItemNode[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^\d+\.\s+/, '');
        items.push({
          kind: 'ordered',
          lineIndex: lineOffset + i,
          tokens: parseInlineMarkdown(itemText),
        });
        i += 1;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        curTrim.startsWith('```') ||
        /^(#{1,6})\s+/.test(curTrim) ||
        /^(\*{3,}|-{3,}|_{3,})$/.test(curTrim) ||
        /^>\s?/.test(curTrim) ||
        /^[-*+]\s+/.test(curTrim) ||
        /^\d+\.\s+/.test(curTrim) ||
        (cur.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    blocks.push({
      type: 'paragraph',
      tokens: parseInlineMarkdown(paraLines.join('\n')),
    });
  }

  return blocks;
}

/**
 * Toggle a Markdown task list checkbox (`- [ ]` <-> `- [x]`) on a specific 0-indexed line.
 */
export function toggleTaskCheckbox(markdown: string, lineIndex: number): string {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) return markdown;
  lines[lineIndex] = lines[lineIndex].replace(/^(\s*[-*+]\s+)\[([ xX])\]/, (_, prefix: string, mark: string) => {
    const next = mark.toLowerCase() === 'x' ? ' ' : 'x';
    return `${prefix}[${next}]`;
  });
  return lines.join('\n');
}
