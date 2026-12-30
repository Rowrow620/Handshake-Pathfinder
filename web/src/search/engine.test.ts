import { describe, expect, it } from 'vitest';
import indexData from '../data/index.json';
import { IndexPayload, StudentProfile } from '../types';
import { BM25Index } from './bm25';
import { cosineDot, DenseProjector } from './vector';
import { evaluateConstraints } from './constraints';
import { HybridSearchEngine } from './engine';

const typedIndex = indexData as unknown as IndexPayload;

const BASE_PROFILE: StudentProfile = {
  degreeLevel: 'Masters',
  gradWindow: 'May 2028',
  workAuth: 'needs_sponsorship',
  jobTypeFilter: 'all',
  workModeFilter: 'all',
  sourceFilter: 'all',
  strictDegreeMatch: true,
  strictAuthMatch: true,
  preferredAxis: null,
  titleBlind: false,
};

describe('BM25Index', () => {
  it('ranks documents containing query terms higher and returns matched terms', () => {
    const bm25 = new BM25Index([
      'Build React and TypeScript web applications',
      'Embedded firmware in C++ for tactical radio',
      'Python data pipelines and SQL analytics',
    ]);
    const scores = bm25.scoreAll('React TypeScript');
    expect(scores[0].score).toBeGreaterThan(scores[1].score);
    expect(scores[0].score).toBeGreaterThan(scores[2].score);
    expect(scores[0].matchedTerms).toContain('react');
    expect(scores[0].matchedTerms).toContain('typescript');
  });
});

describe('DenseProjector', () => {
  it('projects queries into unit-normalized 128-d vectors', () => {
    const projector = new DenseProjector(typedIndex.projector);
    const vec = projector.projectQuery('React TypeScript frontend');
    expect(vec).toHaveLength(typedIndex.meta.pca_dims);
    const norm = Math.sqrt(cosineDot(vec, vec));
    expect(norm).toBeCloseTo(1.0, 4);
  });
});

describe('evaluateConstraints', () => {
  it('flags degree conflict for Masters profile on undergrad-only listings', () => {
    const tcs = typedIndex.listings.find((l) => l.id === 'hs-12275208')!;
    const { checks, blockingReasons } = evaluateConstraints(tcs, BASE_PROFILE);
    const degreeCheck = checks.find((c) => c.label === 'Degree Program');
    expect(degreeCheck?.status).toBe('conflict');
    expect(blockingReasons.some((b) => b.key === 'degree')).toBe(true);
  });

  it('flags citizenship/clearance conflict when profile is not US citizen', () => {
    const nswcdd = typedIndex.listings.find((l) => l.id === 'hs-11350142')!;
    const { checks, blockingReasons } = evaluateConstraints(nswcdd, BASE_PROFILE);
    const authCheck = checks.find((c) => c.label === 'Citizenship / Clearance');
    expect(authCheck?.status).toBe('conflict');
    expect(blockingReasons.some((b) => b.key === 'auth')).toBe(true);
  });

  it('allows sponsorship/CPT roles for needs_sponsorship profile', () => {
    const asymptote = typedIndex.listings.find((l) => l.id === 'hs-12156342')!;
    const { checks, blockingReasons } = evaluateConstraints(asymptote, BASE_PROFILE);
    const authCheck = checks.find((c) => c.label === 'Sponsorship / CPT');
    expect(authCheck?.status).toBe('match');
    expect(blockingReasons).toHaveLength(0);
  });
});

describe('HybridSearchEngine', () => {
  const engine = new HybridSearchEngine(typedIndex);

  it('moves full-time roles to nearMisses when Internship filter is active', () => {
    const { matches, nearMisses } = engine.search(
      'distributed systems PostgreSQL',
      { ...BASE_PROFILE, jobTypeFilter: 'Internship' }
    );
    expect(matches.every((m) => m.listing.job_type === 'Internship')).toBe(true);
    expect(nearMisses.some((n) => n.listing.id === 'hs-12156342')).toBe(true);
  });

  it('sorts by newest when sortBy is newest', () => {
    const { matches } = engine.search('', BASE_PROFILE, '', 'newest');
    for (let i = 1; i < matches.length; i++) {
      expect(matches[i].listing.posted_days_ago).toBeGreaterThanOrEqual(
        matches[i - 1].listing.posted_days_ago
      );
    }
  });

  it('splits resume keywords into matched and missing', () => {
    const { matches } = engine.search(
      'React TypeScript',
      BASE_PROFILE,
      'Experience with TypeScript, React, and PostgreSQL'
    );
    const hs = matches.find((m) => m.listing.id === 'hs-12156342') ?? matches[0];
    expect(hs.matchedResumeKeywords.length + hs.missingResumeKeywords.length).toBe(
      hs.listing.resume_keywords.length
    );
  });
});
