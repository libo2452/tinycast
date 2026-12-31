/**
 * Pure fuzzy search and launcher relevance scorer (mirrors Tinycast's SearchRelevance / LauncherMatch).
 * Zero DOM/browser dependencies.
 */

export interface SearchableItem {
  id: string;
  title: string;
  subtitle?: string;
  keywords?: string[];
  categoryWeight?: number;
}

export interface ScoredMatch<T extends SearchableItem> {
  item: T;
  score: number;
  matchedIndices: number[];
}

function isWordBoundary(text: string, index: number): boolean {
  if (index === 0) return true;
  const prev = text[index - 1];
  return prev === ' ' || prev === '-' || prev === '_' || prev === '/' || prev === '.';
}

export function scoreTextMatch(
  query: string,
  target: string
): { score: number; indices: number[] } | null {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 0, indices: [] };

  const t = target.toLowerCase();
  if (t === q) {
    return {
      score: 1000,
      indices: Array.from({ length: q.length }, (_, i) => i),
    };
  }

  if (t.startsWith(q)) {
    return {
      score: 800 - Math.min(target.length - q.length, 60),
      indices: Array.from({ length: q.length }, (_, i) => i),
    };
  }

  const substrIdx = t.indexOf(q);
  if (substrIdx !== -1) {
    const boundaryBonus = isWordBoundary(t, substrIdx) ? 140 : 0;
    return {
      score: 520 + boundaryBonus - Math.min(substrIdx, 80),
      indices: Array.from({ length: q.length }, (_, i) => substrIdx + i),
    };
  }

  // Fuzzy subsequence match
  let qi = 0;
  let score = 120;
  let consecutive = 0;
  const indices: number[] = [];

  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      indices.push(ti);
      if (isWordBoundary(t, ti)) {
        score += 45;
      }
      if (consecutive > 0) {
        score += 32 * Math.min(consecutive, 3);
      }
      consecutive++;
      qi++;
    } else {
      consecutive = 0;
    }
  }

  if (qi < q.length) return null;

  const span = indices[indices.length - 1] - indices[0] + 1;
  const compactnessBonus = Math.max(0, 60 - (span - q.length) * 4);
  return {
    score: Math.max(1, score + compactnessBonus - Math.min(indices[0], 30)),
    indices,
  };
}

export interface UsageStat {
  count: number;
  lastUsedAt: number;
}

export type UsageStatsMap = Record<string, UsageStat>;

export function recordUsage(
  stats: UsageStatsMap,
  id: string,
  now: number = Date.now()
): UsageStatsMap {
  if (!id.trim()) return stats;
  const prev = stats[id];
  return {
    ...stats,
    [id]: {
      count: (prev?.count ?? 0) + 1,
      lastUsedAt: now,
    },
  };
}

export function sanitizeUsageStats(raw: unknown): UsageStatsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: UsageStatsMap = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !val || typeof val !== 'object') continue;
    const rec = val as { count?: unknown; lastUsedAt?: unknown };
    const count = typeof rec.count === 'number' && Number.isFinite(rec.count) && rec.count > 0
      ? Math.floor(rec.count)
      : 0;
    const lastUsedAt = typeof rec.lastUsedAt === 'number' && Number.isFinite(rec.lastUsedAt) && rec.lastUsedAt > 0
      ? rec.lastUsedAt
      : 0;
    if (count > 0) {
      out[key] = { count, lastUsedAt };
    }
  }
  return out;
}

/**
 * Returns a gentle relevance boost (0..180) so frequently & recently used items
 * rise above equal/similar matches without overriding exact text matches.
 */
export function computeUsageBoost(stat: UsageStat | undefined, now: number = Date.now()): number {
  if (!stat || stat.count <= 0) return 0;
  const freq = Math.min(120, Math.round(Math.log2(stat.count + 1) * 32));
  const ageHours = Math.max(0, (now - stat.lastUsedAt) / (1000 * 60 * 60));
  const recency =
    ageHours < 1 ? 60 : ageHours < 24 ? 40 : ageHours < 24 * 7 ? 20 : 0;
  return freq + recency;
}

export interface InlineQuicklinkCandidate {
  id: string;
  name: string;
  keyword: string;
  urlTemplate: string;
  needsArg: boolean;
}

export function matchInlineQuicklink<T extends InlineQuicklinkCandidate>(
  query: string,
  quicklinks: T[]
): { quicklink: T; arg: string } | null {
  const trimmedStart = query.trimStart();
  const spaceIdx = trimmedStart.indexOf(' ');
  if (spaceIdx <= 0) return null;
  const kw = trimmedStart.slice(0, spaceIdx).trim().toLowerCase();
  const arg = trimmedStart.slice(spaceIdx + 1).trim();
  if (!kw || !arg) return null;
  const matched = quicklinks.find(
    (ql) => ql.needsArg && ql.keyword.trim().toLowerCase() === kw
  );
  if (!matched) return null;
  return { quicklink: matched, arg };
}

export function classifyClipboardText(content: string): 'text' | 'code' | 'link' {
  const trimmed = content.trim();
  if (/^https?:\/\/\S+$/i.test(trimmed)) return 'link';
  if (
    /[{};]|=>|\b(const|let|function|pub fn|fn |import |export |SELECT |cargo |npm |git )\b/.test(
      trimmed
    )
  ) {
    return 'code';
  }
  return 'text';
}

export function rankSearchItems<T extends SearchableItem>(
  items: T[],
  query: string,
  usageStats?: UsageStatsMap,
  now: number = Date.now()
): ScoredMatch<T>[] {
  const q = query.trim();
  if (!q) {
    const scored = items.map((item) => ({
      item,
      score: (item.categoryWeight ?? 0) + computeUsageBoost(usageStats?.[item.id], now),
      matchedIndices: [],
    }));
    if (usageStats && Object.keys(usageStats).length > 0) {
      scored.sort((a, b) => b.score - a.score);
    }
    return scored;
  }

  const matches: ScoredMatch<T>[] = [];
  for (const item of items) {
    const titleMatch = scoreTextMatch(q, item.title);
    const subtitleMatch = item.subtitle ? scoreTextMatch(q, item.subtitle) : null;
    let bestKeywordScore = -1;

    if (item.keywords) {
      for (const kw of item.keywords) {
        const kwMatch = scoreTextMatch(q, kw);
        if (kwMatch && kwMatch.score > bestKeywordScore) {
          bestKeywordScore = kwMatch.score;
        }
      }
    }

    const candidates: number[] = [];
    if (titleMatch) candidates.push(titleMatch.score + 80);
    if (subtitleMatch) candidates.push(Math.floor(subtitleMatch.score * 0.55));
    if (bestKeywordScore > 0) candidates.push(Math.floor(bestKeywordScore * 0.78));

    if (candidates.length === 0) continue;

    const topScore =
      Math.max(...candidates) +
      (item.categoryWeight ?? 0) +
      computeUsageBoost(usageStats?.[item.id], now);
    matches.push({
      item,
      score: topScore,
      matchedIndices: titleMatch ? titleMatch.indices : [],
    });
  }

  matches.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return matches;
}
