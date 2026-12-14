import { Post } from '../types/models';

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'was', 'are', 'were', 'it', 'its', 'my', 'this',
  'that', 'has', 'have', 'had', 'near', 'inside', 'around', 'lost', 'found',
  'item', 'thing', 'color', 'colour', 'some', 'one', 'two',
]);

export function tokenize(text: string): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

export interface ClaimSimilarityResult {
  score: number; // 0 to 100
  matchedKeywords: string[];
}

/**
 * Compares the claimant's answer against the finder's hidden detail using
 * keyword overlap + partial substring matching. Never exposes hiddenDetail.
 */
export function computeClaimSimilarity(
  hiddenDetail: string,
  answerText: string
): ClaimSimilarityResult {
  const secretTokens = Array.from(new Set(tokenize(hiddenDetail)));
  const answerTokens = Array.from(new Set(tokenize(answerText)));

  if (secretTokens.length === 0 || answerTokens.length === 0) {
    return { score: 0, matchedKeywords: [] };
  }

  const matchedKeywords: string[] = [];
  let hitWeight = 0;

  for (const sToken of secretTokens) {
    if (answerTokens.includes(sToken)) {
      matchedKeywords.push(sToken);
      hitWeight += 1;
    } else if (
      sToken.length >= 4 &&
      answerTokens.some((a) => a.includes(sToken) || sToken.includes(a))
    ) {
      matchedKeywords.push(sToken);
      hitWeight += 0.7;
    }
  }

  const recall = hitWeight / secretTokens.length;
  const precision = matchedKeywords.length / answerTokens.length;
  // Weighted towards recall of the finder's hidden detail keywords
  const raw = recall * 0.75 + precision * 0.25;
  const score = Math.min(100, Math.round(raw * 100));

  return { score, matchedKeywords };
}

export interface PostMatchResult {
  score: number; // 0 to 100
  reasons: string[];
}

export function computePostMatchScore(lostPost: Post, foundPost: Post): PostMatchResult {
  let score = 0;
  const reasons: string[] = [];

  // 1. Category check (max 35)
  if (lostPost.category === foundPost.category) {
    score += 35;
    reasons.push('Same category');
  } else {
    const techPair = new Set(['phone', 'laptop', 'electronics']);
    if (techPair.has(lostPost.category) && techPair.has(foundPost.category)) {
      score += 12;
      reasons.push('Related electronics category');
    }
  }

  // 2. Location proximity (max 20)
  if (lostPost.location && foundPost.location) {
    if (lostPost.location.toLowerCase() === foundPost.location.toLowerCase()) {
      score += 20;
      reasons.push('Same campus location');
    } else {
      const lostLocWords = new Set(tokenize(lostPost.location));
      const foundLocWords = tokenize(foundPost.location);
      if (foundLocWords.some((w) => lostLocWords.has(w))) {
        score += 10;
        reasons.push('Nearby campus area');
      }
    }
  }

  // 3. Date proximity (max 15)
  const lostTime = new Date(lostPost.incidentAt).getTime();
  const foundTime = new Date(foundPost.incidentAt).getTime();
  if (!Number.isNaN(lostTime) && !Number.isNaN(foundTime)) {
    const diffDays = Math.abs(foundTime - lostTime) / (1000 * 60 * 60 * 24);
    if (diffDays <= 1) {
      score += 15;
      reasons.push('Within 24 hours');
    } else if (diffDays <= 3) {
      score += 10;
      reasons.push('Within 3 days');
    } else if (diffDays <= 7) {
      score += 5;
      reasons.push('Within 7 days');
    }
  }

  // 4. Keyword overlap in title + description (max 30)
  const lostTokens = new Set(tokenize(`${lostPost.title} ${lostPost.description}`));
  const foundTokens = new Set(tokenize(`${foundPost.title} ${foundPost.description}`));
  if (lostTokens.size > 0 && foundTokens.size > 0) {
    let overlapCount = 0;
    const matchedWords: string[] = [];
    for (const token of lostTokens) {
      if (foundTokens.has(token)) {
        overlapCount += 1;
        matchedWords.push(token);
      }
    }
    const unionSize = new Set([...lostTokens, ...foundTokens]).size;
    const jaccard = overlapCount / Math.max(1, unionSize);
    const titleLost = new Set(tokenize(lostPost.title));
    const titleOverlap = Array.from(titleLost).filter((t) => foundTokens.has(t)).length;
    const keywordPts = Math.min(30, Math.round(jaccard * 55 + titleOverlap * 8));
    if (keywordPts > 0) {
      score += keywordPts;
      reasons.push(`Matching keywords: ${matchedWords.slice(0, 4).join(', ')}`);
    }
  }

  // 5. Optional photo label similarity bonus (max 10)
  if (lostPost.photoLabels?.length && foundPost.photoLabels?.length) {
    const lostLabels = new Set(lostPost.photoLabels.map((l) => l.toLowerCase()));
    const sharedLabels = foundPost.photoLabels.filter((l) =>
      lostLabels.has(l.toLowerCase())
    );
    if (sharedLabels.length > 0) {
      score += Math.min(10, sharedLabels.length * 5);
      reasons.push(`Visual tag overlap (${sharedLabels.slice(0, 2).join(', ')})`);
    }
  }

  return {
    score: Math.min(100, score),
    reasons,
  };
}
