import React, { useMemo } from 'react';
import {
  InlineToken,
  MarkdownBlock,
  parseMarkdownBlocks,
  toggleTaskCheckbox,
} from '../core/markdown';

interface MarkdownViewProps {
  content: string;
  onChangeContent?: (next: string) => void;
}

function renderInline(tokens: InlineToken[], keyPrefix: string): React.ReactNode {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case 'text':
        return <React.Fragment key={key}>{token.text}</React.Fragment>;
      case 'code':
        return (
          <code
            key={key}
            className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-100"
          >
            {token.text}
          </code>
        );
      case 'bold':
        return (
          <strong key={key} className="font-semibold text-slate-950 dark:text-white">
            {renderInline(token.children, key)}
          </strong>
        );
      case 'italic':
        return (
          <em key={key} className="italic">
            {renderInline(token.children, key)}
          </em>
        );
      case 'strike':
        return (
          <del key={key} className="line-through text-slate-400 dark:text-slate-500">
            {renderInline(token.children, key)}
          </del>
        );
      case 'link':
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-slate-400 underline-offset-2 text-slate-900 hover:text-slate-600 dark:text-slate-100 dark:hover:text-slate-300"
          >
            {renderInline(token.label, key)}
          </a>
        );
      default:
        return null;
    }
  });
}

function renderBlocks(
  blocks: MarkdownBlock[],
  keyPrefix: string,
  onToggleTask?: (lineIndex: number) => void
): React.ReactNode {
  return blocks.map((block, idx) => {
    const key = `${keyPrefix}-b${idx}`;
    switch (block.type) {
      case 'heading': {
        const sizes: Record<number, string> = {
          1: 'text-base font-display font-semibold tracking-tight text-slate-950 dark:text-white pb-1.5 border-b border-slate-200/80 dark:border-slate-800/80',
          2: 'text-sm font-display font-semibold text-slate-950 dark:text-white pt-1',
          3: 'text-xs font-semibold text-slate-900 dark:text-slate-100 pt-1',
          4: 'text-xs font-semibold text-slate-800 dark:text-slate-200',
          5: 'text-[11px] font-semibold text-slate-700 dark:text-slate-300',
          6: 'text-[11px] font-medium text-slate-600 dark:text-slate-400',
        };
        const Tag = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
        return (
          <Tag key={key} className={sizes[block.level]}>
            {renderInline(block.tokens, key)}
          </Tag>
        );
      }
      case 'paragraph':
        return (
          <p key={key} className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
            {renderInline(block.tokens, key)}
          </p>
        );
      case 'code':
        return (
          <div
            key={key}
            className="rounded-lg overflow-hidden bg-slate-900 text-slate-100 border border-slate-800"
          >
            {block.lang && (
              <div className="px-2.5 py-1 text-[10px] font-mono text-slate-400 border-b border-slate-800/90">
                {block.lang}
              </div>
            )}
            <pre className="p-2.5 font-mono text-[11px] leading-relaxed overflow-x-auto">
              <code>{block.content}</code>
            </pre>
          </div>
        );
      case 'blockquote':
        return (
          <blockquote
            key={key}
            className="pl-3 border-l-2 border-slate-300 dark:border-slate-700 space-y-1.5 text-slate-600 dark:text-slate-400"
          >
            {renderBlocks(block.blocks, key, onToggleTask)}
          </blockquote>
        );
      case 'hr':
        return <hr key={key} className="border-slate-200 dark:border-slate-800 my-2" />;
      case 'list': {
        const hasTasks = block.items.some((it) => it.kind === 'task');
        if (block.ordered) {
          return (
            <ol key={key} className="list-decimal list-inside space-y-1 text-xs text-slate-700 dark:text-slate-300">
              {block.items.map((item, li) => (
                <li key={`${key}-li${li}`} className="leading-relaxed">
                  {renderInline(item.tokens, `${key}-li${li}`)}
                </li>
              ))}
            </ol>
          );
        }
        return (
          <ul
            key={key}
            className={`${hasTasks ? 'list-none space-y-1.5' : 'list-disc list-inside space-y-1'} text-xs text-slate-700 dark:text-slate-300`}
          >
            {block.items.map((item, li) => {
              if (item.kind === 'task') {
                const checked = Boolean(item.checked);
                return (
                  <li key={`${key}-li${li}`} className="flex items-start gap-2 leading-relaxed">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleTask?.(item.lineIndex)}
                      aria-label={`切换待办项 ${li + 1}`}
                      className="mt-0.5 rounded accent-slate-900 dark:accent-slate-100 cursor-pointer shrink-0"
                    />
                    <span className={checked ? 'line-through text-slate-400 dark:text-slate-500' : ''}>
                      {renderInline(item.tokens, `${key}-li${li}`)}
                    </span>
                  </li>
                );
              }
              return (
                <li key={`${key}-li${li}`} className="leading-relaxed">
                  {renderInline(item.tokens, `${key}-li${li}`)}
                </li>
              );
            })}
          </ul>
        );
      }
      case 'table':
        return (
          <div key={key} className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead className="bg-slate-100/80 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200">
                <tr>
                  {block.headers.map((cell, ci) => (
                    <th
                      key={`${key}-th${ci}`}
                      className="px-2.5 py-1.5 font-semibold border-b border-slate-200 dark:border-slate-700"
                    >
                      {renderInline(cell, `${key}-th${ci}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
                {block.rows.map((row, ri) => (
                  <tr key={`${key}-tr${ri}`}>
                    {row.map((cell, ci) => (
                      <td key={`${key}-td${ri}-${ci}`} className="px-2.5 py-1.5">
                        {renderInline(cell, `${key}-td${ri}-${ci}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      default:
        return null;
    }
  });
}

export function MarkdownView({ content, onChangeContent }: MarkdownViewProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  if (!content.trim()) {
    return (
      <p className="text-xs text-slate-400 dark:text-slate-500 py-4">
        暂无内容，切换到“编辑”或“分栏”模式输入 Markdown 文本…
      </p>
    );
  }

  return (
    <div className="space-y-2.5 break-words" data-testid="markdown-preview">
      {renderBlocks(
        blocks,
        'md',
        onChangeContent
          ? (lineIndex) => onChangeContent(toggleTaskCheckbox(content, lineIndex))
          : undefined
      )}
    </div>
  );
}
