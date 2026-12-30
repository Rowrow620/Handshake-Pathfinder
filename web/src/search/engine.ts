import { IndexPayload, Listing, SearchResult, StudentProfile } from '../types';
import { BM25Index, tokenize } from './bm25';
import { evaluateConstraints } from './constraints';
import { cosineDot, DenseProjector } from './vector';

const STOPWORDS = new Set([
  'and', 'the', 'for', 'with', 'that', 'this', 'from', 'your', 'will', 'are',
  'have', 'has', 'our', 'you', 'work', 'using', 'used', 'built', 'build',
  'experience', 'skills', 'project', 'projects', 'software', 'engineering',
  'engineer', 'intern', 'internship', 'computer', 'science', 'university',
]);

export class HybridSearchEngine {
  private listings: Listing[];
  private bm25: BM25Index;
  private projector: DenseProjector;
  private listingTokens: Set<string>[];

  constructor(payload: IndexPayload) {
    this.listings = payload.listings;
    const docs = this.listings.map(
      (l) => `${l.title} ${l.company} ${l.work_tags.join(' ')} ${l.description}`
    );
    this.bm25 = new BM25Index(docs);
    this.projector = new DenseProjector(payload.projector);
    this.listingTokens = docs.map((d) => new Set(tokenize(d)));
  }

  search(
    query: string,
    profile: StudentProfile,
    resumeText = '',
    sortBy: 'closest' | 'newest' = 'closest'
  ): {
    matches: SearchResult[];
    nearMisses: SearchResult[];
  } {
    const trimmed = query.trim();
    const hasQuery = trimmed.length > 0;
    const trimmedResume = resumeText.trim();
    const hasResume = trimmedResume.length > 0;

    const qVec = hasQuery ? this.projector.projectQuery(trimmed) : [];
    const rVec = hasResume ? this.projector.projectQuery(trimmedResume) : [];
    const resumeTerms = hasResume
      ? Array.from(
          new Set(
            tokenize(trimmedResume).filter(
              (t) => t.length >= 2 && !STOPWORDS.has(t)
            )
          )
        )
      : [];

    // Use query for BM25 if present, otherwise use resume text
    const bm25Query = hasQuery ? trimmed : trimmedResume;
    const bm25All = this.bm25.scoreAll(bm25Query);

    const rawEntries = this.listings.map((listing, idx) => {
      const bm25Score = bm25All[idx].score;
      const matchedTerms = bm25All[idx].matchedTerms;
      const denseScore = hasQuery
        ? Math.max(0, cosineDot(listing.doc_embedding, qVec))
        : 0;
      const resumeScore = hasResume
        ? Math.max(0, cosineDot(listing.doc_embedding, rVec))
        : 0;

      const docSet = this.listingTokens[idx];
      const resumeOverlapTerms = hasResume
        ? resumeTerms.filter((t) => docSet.has(t)).slice(0, 10)
        : [];

      const resumeLow = trimmedResume.toLowerCase();
      const matchedResumeKeywords: string[] = [];
      const missingResumeKeywords: string[] = [];
      for (const kw of listing.resume_keywords ?? []) {
        if (hasResume && resumeLow.includes(kw.toLowerCase())) {
          matchedResumeKeywords.push(kw);
        } else {
          missingResumeKeywords.push(kw);
        }
      }

      const activeVec = hasQuery ? qVec : rVec;
      const matchedSentences =
        hasQuery || hasResume
          ? listing.sentences
              .map((s) => ({
                text: s.text,
                score: Math.max(0, cosineDot(s.embedding, activeVec)),
              }))
              .sort((a, b) => b.score - a.score)
              .slice(0, 2)
          : listing.sentences.slice(0, 2).map((s) => ({ text: s.text, score: 0 }));

      return {
        listing,
        bm25Score,
        denseScore,
        resumeScore,
        resumeOverlapTerms,
        matchedResumeKeywords,
        missingResumeKeywords,
        matchedTerms,
        matchedSentences,
      };
    });

    const byBm25 = [...rawEntries].sort((a, b) => b.bm25Score - a.bm25Score);
    const byDense = [...rawEntries].sort((a, b) =>
      hasQuery ? b.denseScore - a.denseScore : b.resumeScore - a.resumeScore
    );

    const bm25RankMap = new Map<string, number>();
    byBm25.forEach((e, i) => bm25RankMap.set(e.listing.id, i + 1));

    const denseRankMap = new Map<string, number>();
    byDense.forEach((e, i) => denseRankMap.set(e.listing.id, i + 1));

    const kRrf = 20;
    const scored: SearchResult[] = rawEntries.map((entry) => {
      const bm25Rank = bm25RankMap.get(entry.listing.id) ?? 99;
      const denseRank = denseRankMap.get(entry.listing.id) ?? 99;

      let rrfScore = 0;
      if (hasQuery || hasResume) {
        const bm25Contrib = entry.bm25Score > 0 ? 1 / (kRrf + bm25Rank) : 0;
        const activeDense = hasQuery ? entry.denseScore : entry.resumeScore;
        const denseContrib = activeDense > 0 ? 1 / (kRrf + denseRank) : 0;
        rrfScore = bm25Contrib + denseContrib;
      }

      const resumeBoost = hasQuery && hasResume ? entry.resumeScore * 0.025 : 0;
      const axisBoost = profile.preferredAxis
        ? (entry.listing.work_mix[profile.preferredAxis] ?? 0) * 0.03
        : 0;

      const finalScore = rrfScore + resumeBoost + axisBoost;
      const { checks, blockingReasons } = evaluateConstraints(entry.listing, profile);

      return {
        listing: entry.listing,
        bm25Score: entry.bm25Score,
        bm25Rank,
        denseScore: entry.denseScore,
        denseRank,
        rrfScore,
        finalScore,
        resumeScore: entry.resumeScore,
        resumeOverlapTerms: entry.resumeOverlapTerms,
        matchedResumeKeywords: entry.matchedResumeKeywords,
        missingResumeKeywords: entry.missingResumeKeywords,
        matchedSentences: entry.matchedSentences,
        matchedTerms: entry.matchedTerms,
        checks,
        blockingReasons,
      };
    });

    scored.sort((a, b) => {
      if (sortBy === 'newest') {
        const diff = (a.listing.posted_days_ago ?? 30) - (b.listing.posted_days_ago ?? 30);
        if (diff !== 0) return diff;
      }
      if (Math.abs(b.finalScore - a.finalScore) > 1e-6) {
        return b.finalScore - a.finalScore;
      }
      return a.listing.source === 'handshake_real' ? -1 : 1;
    });

    const matches = scored.filter((r) => r.blockingReasons.length === 0);
    const nearMisses = scored.filter(
      (r) =>
        r.blockingReasons.length > 0 &&
        (!hasQuery || r.denseScore > 0.15 || r.bm25Score > 0)
    );

    return { matches, nearMisses };
  }
}
