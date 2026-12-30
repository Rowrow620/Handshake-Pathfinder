export interface BadgeDiscrepancy {
  field: string;
  badge_claim: string;
  jd_reality: string;
}

export interface ListingConstraints {
  degree_levels: string[];
  degree_evidence: string | null;
  grad_window: string | null;
  grad_evidence: string | null;
  auth_status:
    | 'us_citizen_or_clearance'
    | 'ambiguous_citizenship'
    | 'no_sponsorship'
    | 'sponsorship_or_cpt_ok'
    | 'auth_not_required'
    | 'us_work_auth_required';
  auth_evidence: string;
  clearance_required: boolean;
  discrepancies: BadgeDiscrepancy[];
}

export interface SentenceEntry {
  text: string;
  embedding: number[];
}

export interface Listing {
  id: string;
  source: 'handshake_real' | 'handshake_ashby' | 'custom_paste';
  url: string;
  company: string;
  industry: string;
  title: string;
  job_type: 'Internship' | 'Full-time Job';
  employment_type: string;
  work_mode: 'Onsite' | 'Hybrid' | 'Remote';
  locations: string[];
  pay_display: string;
  pay_min_hourly: number | null;
  pay_max_hourly: number | null;
  dates: string;
  deadline: string;
  posted_at: string;
  is_recent: boolean;
  posted_days_ago: number;
  handshake_badge: {
    status: string;
    matched_items: string[];
  };
  header_work_auth: string;
  description: string;
  constraints: ListingConstraints;
  work_mix: Record<string, number>;
  work_tags: string[];
  resume_keywords: string[];
  doc_embedding: number[];
  sentences: SentenceEntry[];
}

export interface Projector {
  vocab: string[];
  idf: number[];
  weights: number[][];
  intercept: number[];
}

export interface IndexPayload {
  meta: {
    model: string;
    pca_dims: number;
    pca_explained_variance: number;
    vocab_size: number;
    listing_count: number;
    work_axes: string[];
  };
  projector: Projector;
  listings: Listing[];
}

export interface EvalPayload {
  query_count: number;
  listing_count: number;
  real_listing_count: number;
  retrieval_metrics: Record<
    string,
    {
      'mrr@5': number;
      'recall@5': number;
      'ndcg@5': number;
    }
  >;
  badge_discrepancies_detected: number;
}

export type WorkAuthProfile =
  | 'us_citizen'
  | 'authorized_no_sponsor'
  | 'needs_sponsorship';

export interface StudentProfile {
  degreeLevel: 'Bachelors' | 'Masters';
  gradWindow: string;
  workAuth: WorkAuthProfile;
  jobTypeFilter: 'all' | 'Internship' | 'Full-time Job';
  workModeFilter: 'all' | 'Remote' | 'Hybrid' | 'Onsite';
  sourceFilter: 'all' | 'handshake_real' | 'handshake_ashby';
  strictDegreeMatch: boolean;
  strictAuthMatch: boolean;
  preferredAxis: string | null;
  titleBlind: boolean;
}

export type ConstraintStatus = 'match' | 'review' | 'conflict';

export interface ConstraintCheckItem {
  label: string;
  status: ConstraintStatus;
  detail: string;
  evidence: string | null;
}

export interface BlockingReason {
  key: 'jobType' | 'workMode' | 'degree' | 'auth' | 'source';
  label: string;
  detail: string;
  relaxLabel: string;
}

export interface SearchResult {
  listing: Listing;
  bm25Score: number;
  bm25Rank: number;
  denseScore: number;
  denseRank: number;
  rrfScore: number;
  finalScore: number;
  resumeScore: number;
  resumeOverlapTerms: string[];
  matchedResumeKeywords: string[];
  missingResumeKeywords: string[];
  matchedSentences: Array<{ text: string; score: number }>;
  matchedTerms: string[];
  checks: ConstraintCheckItem[];
  blockingReasons: BlockingReason[];
}
