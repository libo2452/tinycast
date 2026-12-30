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

export function rankSearchItems<T extends SearchableItem>(
  items: T[],
  query: string
): ScoredMatch<T>[] {
  const q = query.trim();
  if (!q) {
    return items.map((item) => ({
      item,
      score: item.categoryWeight ?? 0,
      matchedIndices: [],
    }));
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

    const topScore = Math.max(...candidates) + (item.categoryWeight ?? 0);
    matches.push({
      item,
      score: topScore,
      matchedIndices: titleMatch ? titleMatch.indices : [],
    });
  }

  matches.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return matches;
}
