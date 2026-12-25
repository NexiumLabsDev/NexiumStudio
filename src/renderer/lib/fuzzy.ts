export interface FuzzyMatch {
  score: number;
  /** Indices of the matched characters, for highlighting. */
  positions: number[];
}

/**
 * Subsequence match that favours consecutive characters, word starts and the
 * file name over its folders.
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  if (!query) return { score: 0, positions: [] };
  const needle = query.toLowerCase().replaceAll(' ', '');
  const haystack = text.toLowerCase();
  const nameStart = text.lastIndexOf('/') + 1;

  // A match entirely inside the file name always ranks first.
  const inName = scan(needle, haystack, text, nameStart);
  if (inName) return { score: inName.score + 100, positions: inName.positions };
  return scan(needle, haystack, text, 0);
}

function scan(needle: string, haystack: string, text: string, from: number): FuzzyMatch | null {
  const positions: number[] = [];
  let score = 0;
  let index = from;

  for (const char of needle) {
    const found = haystack.indexOf(char, index);
    if (found < 0) return null;
    const previous = positions[positions.length - 1];
    if (previous === found - 1) score += 8;
    if (found === from || /[/\\_\-. ]/.test(text[found - 1]!)) score += 10;
    else if (text[found] !== haystack[found]) score += 6; // camelCase boundary
    score += 1;
    positions.push(found);
    index = found + 1;
  }
  return { score: score - (text.length - from) * 0.05, positions };
}

export function fuzzyFilter<T>(
  items: readonly T[],
  query: string,
  label: (item: T) => string,
  limit = 100,
): { item: T; positions: number[] }[] {
  const results: { item: T; positions: number[]; score: number }[] = [];
  for (const item of items) {
    const match = fuzzyMatch(query, label(item));
    if (match) results.push({ item, positions: match.positions, score: match.score });
  }
  if (query) results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}
