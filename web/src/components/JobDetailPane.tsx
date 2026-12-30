import { AlertTriangle, ArrowLeft, Bookmark, Check, CheckCircle2, ExternalLink, Info, Plus } from 'lucide-react';
import { BlockingReason, SearchResult } from '../types';

const AXIS_COLORS: Record<string, string> = {
  'Product & UI': '#3b82f6',
  'Backend & APIs': '#10b981',
  'Data & ML': '#8b5cf6',
  'Systems & Embedded': '#f59e0b',
  'DevTools & Infra': '#06b6d4',
};

const KNOWN_HEADINGS = new Set([
  'about the role',
  'role overview',
  'key responsibilities',
  'responsibilities',
  'potential responsibilities',
  'what you’ll do',
  "what you'll do",
  'qualifications',
  'required qualifications',
  'preferred qualifications',
  'basic qualifications',
  'desired capabilities',
  'extra credit',
  'internship eligibility',
  'basic eligibility',
  'what we offer',
  'requirements',
  'required',
  'preferred',
  'who can take it',
]);

type Block =
  | { type: 'heading'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'para'; text: string };

function formatDescription(raw: string): Block[] {
  const lines = raw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const blocks: Block[] = [];
  let inListSection = false;

  const pushBullet = (text: string) => {
    const last = blocks[blocks.length - 1];
    if (last && last.type === 'bullets') {
      last.items.push(text);
    } else {
      blocks.push({ type: 'bullets', items: [text] });
    }
  };

  for (const line of lines) {
    const isExplicitBullet = /^[\*\-\u2022]\s+/.test(line);
    const cleaned = line.replace(/^[\*\-\u2022]\s+/, '').trim();
    const normalized = cleaned.replace(/:$/, '').toLowerCase();

    const isHeading =
      !isExplicitBullet &&
      cleaned.length <= 65 &&
      (cleaned.endsWith(':') || KNOWN_HEADINGS.has(normalized));

    if (isHeading) {
      blocks.push({ type: 'heading', text: cleaned.replace(/:$/, '') });
      inListSection =
        /responsibilit|qualif|what you|capabilit|credit|eligib|offer|require|prefer|involves|asks for|may:/i.test(
          cleaned
        );
      continue;
    }

    if (isExplicitBullet || (inListSection && cleaned.length < 220)) {
      pushBullet(cleaned);
    } else {
      blocks.push({ type: 'para', text: cleaned });
    }
  }

  return blocks;
}

interface JobDetailPaneProps {
  result: SearchResult | null;
  hasQuery: boolean;
  hasResume: boolean;
  saved: boolean;
  titleBlind: boolean;
  onToggleSave: (id: string) => void;
  onRelax: (reason: BlockingReason) => void;
  onMobileBack?: () => void;
}

export function JobDetailPane({
  result,
  hasQuery,
  hasResume,
  saved,
  titleBlind,
  onToggleSave,
  onRelax,
  onMobileBack,
}: JobDetailPaneProps) {
  if (!result) {
    return (
      <div className="hs-detail-pane">
        <div className="hs-detail-inner" style={{ color: 'var(--text-muted)', paddingTop: '40px' }}>
          Select a job from the list to inspect its requirements, role focus, and description.
        </div>
      </div>
    );
  }

  const { listing, checks, matchedSentences, blockingReasons } = result;
  const hitTexts = matchedSentences.map((m) => m.text);
  const isLineHit = (lineText: string) =>
    hasQuery &&
    hitTexts.some(
      (h) => lineText.includes(h) || h.includes(lineText)
    );

  const sortedAxes = Object.entries(listing.work_mix)
    .sort((a, b) => b[1] - a[1])
    .filter(([, v]) => v >= 0.08);

  const blocks = formatDescription(listing.description);

  return (
    <div className="hs-detail-pane">
      <div className="hs-detail-inner">
        {onMobileBack && (
          <button
            type="button"
            className="hs-btn hs-mobile-back"
            onClick={onMobileBack}
          >
            <ArrowLeft size={14} />
            Back to jobs
          </button>
        )}
        <header className="hs-detail-header">
          <div>
            <div className="hs-detail-company">
              {titleBlind ? listing.industry : `${listing.company} · ${listing.industry}`}
            </div>
            <h2 className="hs-detail-title">
              {titleBlind
                ? `${listing.work_tags.join(' / ') || 'Software Engineering'} Role`
                : listing.title}
            </h2>
            <div className="hs-detail-meta">
              {listing.pay_display === 'See posting' ? (
                <a
                  href={listing.url}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    color: 'var(--blue)',
                    textDecoration: 'underline',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  See posting <ExternalLink size={12} />
                </a>
              ) : (
                <span>{listing.pay_display}</span>
              )}
              <span>{listing.work_mode}</span>
              <span>{listing.locations.join(', ')}</span>
              <span>{listing.job_type}</span>
              <span>{listing.dates}</span>
              <span className={`hs-pill ${listing.is_recent ? 'hs-pill-match' : 'hs-pill-neutral'}`}>
                {listing.posted_at}
              </span>
            </div>
          </div>

          <div className="hs-detail-actions">
            <button
              type="button"
              className="hs-btn"
              onClick={() => onToggleSave(listing.id)}
            >
              <Bookmark size={14} fill={saved ? 'currentColor' : 'none'} />
              {saved ? 'Saved' : 'Save'}
            </button>
            {!titleBlind && (
              <a
                className="hs-btn hs-btn-lime"
                href={listing.url}
                target="_blank"
                rel="noreferrer"
              >
                Apply <ExternalLink size={14} />
              </a>
            )}
          </div>
        </header>

        {blockingReasons.length > 0 && (
          <section className="hs-section">
            <h3 className="hs-section-title">Why this was filtered out</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              {blockingReasons.map((reason) => (
                <div key={reason.key} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span className="hs-pill hs-pill-review">{reason.label}</span>
                  <button
                    type="button"
                    className="hs-btn"
                    onClick={() => onRelax(reason)}
                  >
                    {reason.relaxLabel}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="hs-section">
          <h3 className="hs-section-title">What they&apos;re looking for</h3>
          <div className="hs-qual-list">
            {checks.map((chk) => (
              <div key={chk.label} className="hs-qual-item">
                <div className="hs-qual-text">
                  <div style={{ fontWeight: 500, fontSize: '0.88rem' }}>{chk.label}</div>
                  <div className="hs-qual-evidence">{chk.detail}</div>
                  {chk.evidence && (
                    <div
                      className="hs-qual-evidence"
                      title={chk.evidence}
                      style={{
                        fontStyle: 'italic',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      &ldquo;{chk.evidence}&rdquo;
                    </div>
                  )}
                </div>
                <span className={`hs-pill hs-pill-${chk.status} hs-qual-status`}>
                  {chk.status === 'match' && <CheckCircle2 size={12} />}
                  {chk.status === 'review' && <Info size={12} />}
                  {chk.status === 'conflict' && <AlertTriangle size={12} />}
                  {chk.status === 'match'
                    ? 'Match'
                    : chk.status === 'review'
                    ? 'Needs review'
                    : 'Conflict'}
                </span>
              </div>
            ))}
          </div>

          {listing.constraints.discrepancies.length > 0 && (
            <div className="hs-badge-note">
              <strong>Profile badge note:</strong> Handshake displays &ldquo;
              {listing.handshake_badge.status}&rdquo;, but the description specifies:{' '}
              {listing.constraints.discrepancies[0].jd_reality}
            </div>
          )}
        </section>

        {result.resumeOverlapTerms.length > 0 && (
          <section className="hs-section">
            <h3 className="hs-section-title">Matched from your resume</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {result.resumeOverlapTerms.map((term) => (
                <span key={term} className="hs-pill hs-pill-neutral">
                  {term}
                </span>
              ))}
            </div>
          </section>
        )}

        {(result.matchedResumeKeywords.length > 0 || result.missingResumeKeywords.length > 0) && (
          <section className="hs-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 className="hs-section-title" style={{ margin: 0 }}>
                {hasResume ? 'Resume keywords to target' : 'Top resume keywords'}
              </h3>
              {hasResume && (
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Matched vs. missing from your resume
                </span>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {result.matchedResumeKeywords.map((kw) => (
                <span key={kw} className="hs-pill hs-pill-match">
                  <Check size={11} />
                  {kw}
                </span>
              ))}
              {result.missingResumeKeywords.map((kw) => (
                <span
                  key={kw}
                  className={`hs-pill ${hasResume ? 'hs-pill-review' : 'hs-pill-neutral'}`}
                >
                  {hasResume && <Plus size={11} />}
                  {kw}
                </span>
              ))}
            </div>
          </section>
        )}

        <section className="hs-section">
          <h3 className="hs-section-title">Role focus</h3>
          <div className="work-mix-bar">
            {sortedAxes.map(([axis, pct]) => (
              <div
                key={axis}
                style={{
                  width: `${Math.round(pct * 100)}%`,
                  background: AXIS_COLORS[axis] ?? '#64748b',
                }}
              />
            ))}
          </div>
          <div className="work-mix-legend">
            {sortedAxes.slice(0, 4).map(([axis, pct]) => (
              <span key={axis} className="legend-item">
                <span
                  className="legend-dot"
                  style={{ background: AXIS_COLORS[axis] ?? '#64748b' }}
                />
                {axis} {Math.round(pct * 100)}%
              </span>
            ))}
          </div>
        </section>

        <section className="hs-section" style={{ borderBottom: 'none' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 className="hs-section-title" style={{ margin: 0 }}>Job description</h3>
            {hasQuery && (
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Highlighted lines match your search
              </span>
            )}
          </div>
          <div>
            {blocks.map((block, idx) => {
              if (block.type === 'heading') {
                return (
                  <h4 key={idx} className="jd-heading">
                    {block.text}
                  </h4>
                );
              }
              if (block.type === 'bullets') {
                return (
                  <ul key={idx} className="jd-list">
                    {block.items.map((item, j) => (
                      <li key={j} className={isLineHit(item) ? 'jd-sentence-hit' : ''}>
                        {item}
                      </li>
                    ))}
                  </ul>
                );
              }
              return (
                <p key={idx} className={`jd-para ${isLineHit(block.text) ? 'jd-sentence-hit' : ''}`}>
                  {block.text}
                </p>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
