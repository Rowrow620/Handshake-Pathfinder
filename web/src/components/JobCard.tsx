import { Bookmark } from 'lucide-react';
import { BlockingReason, SearchResult } from '../types';

interface JobCardProps {
  result: SearchResult;
  selected: boolean;
  saved: boolean;
  titleBlind: boolean;
  isNearMiss?: boolean;
  onSelect: () => void;
  onToggleSave: (id: string) => void;
  onRelax?: (reason: BlockingReason) => void;
}

const AVATAR_TINTS = [
  { bg: 'rgba(59, 130, 246, 0.16)', color: '#93c5fd', border: 'rgba(59, 130, 246, 0.3)' },
  { bg: 'rgba(16, 185, 129, 0.16)', color: '#6ee7b7', border: 'rgba(16, 185, 129, 0.3)' },
  { bg: 'rgba(139, 92, 246, 0.16)', color: '#c4b5fd', border: 'rgba(139, 92, 246, 0.3)' },
  { bg: 'rgba(245, 158, 11, 0.16)', color: '#fcd34d', border: 'rgba(245, 158, 11, 0.3)' },
  { bg: 'rgba(6, 182, 212, 0.16)', color: '#67e8f9', border: 'rgba(6, 182, 212, 0.3)' },
];

function getAvatarTint(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_TINTS[Math.abs(hash) % AVATAR_TINTS.length];
}

export function JobCard({
  result,
  selected,
  saved,
  titleBlind,
  isNearMiss = false,
  onSelect,
  onToggleSave,
  onRelax,
}: JobCardProps) {
  const { listing, blockingReasons } = result;
  const hasDiscrepancy = listing.constraints.discrepancies.length > 0;
  const displayOrg = titleBlind ? listing.industry : listing.company;
  const monogram = displayOrg.trim().charAt(0).toUpperCase() || 'H';
  const tint = getAvatarTint(displayOrg);

  return (
    <article
      className={`hs-job-row ${selected ? 'selected' : ''}`}
      onClick={onSelect}
    >
      <div className="hs-row-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <div
            className="hs-avatar"
            aria-hidden="true"
            style={{
              background: tint.bg,
              color: tint.color,
              borderColor: tint.border,
            }}
          >
            {monogram}
          </div>
          <div className="hs-row-company" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {displayOrg}
          </div>
        </div>
        <button
          type="button"
          className="hs-btn-ghost"
          style={{ padding: '2px 4px', borderRadius: '4px', cursor: 'pointer', border: 'none' }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(listing.id);
          }}
          aria-label={saved ? 'Remove bookmark' : 'Save job'}
          title={saved ? 'Saved' : 'Save job'}
        >
          <Bookmark
            size={15}
            fill={saved ? 'currentColor' : 'none'}
            color={saved ? '#d2f851' : '#9ca3af'}
          />
        </button>
      </div>

      <h3 className="hs-row-title" style={{ marginTop: '6px' }}>
        {titleBlind
          ? `${listing.work_tags.join(' / ') || 'Software Engineering'} Role`
          : listing.title}
      </h3>

      <div className="hs-row-meta">
        {listing.pay_display} · {listing.job_type} · {listing.work_mode}
      </div>
      <div className="hs-row-meta" style={{ marginTop: '2px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        <span>
          {listing.locations[0]}
          {listing.locations.length > 1 ? ` +${listing.locations.length - 1}` : ''}
        </span>
        <span>·</span>
        <span style={{ color: listing.is_recent ? 'var(--text)' : 'var(--text-dim)' }}>
          {listing.posted_at}
        </span>
        {listing.is_recent && (
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 600,
              padding: '1px 6px',
              borderRadius: '999px',
              background: 'var(--match-bg)',
              color: 'var(--match-text)',
            }}
          >
            New
          </span>
        )}
      </div>

      {(isNearMiss || hasDiscrepancy || result.resumeScore >= 0.28) && (
        <div className="hs-row-flags">
          {isNearMiss && blockingReasons[0] && (
            <>
              <span className="hs-pill hs-pill-review">
                {blockingReasons[0].label}
              </span>
              {onRelax && (
                <button
                  type="button"
                  className="hs-pill hs-pill-neutral"
                  style={{ cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRelax(blockingReasons[0]);
                  }}
                >
                  Relax filter
                </button>
              )}
            </>
          )}

          {!isNearMiss && hasDiscrepancy && (
            <span className="hs-pill hs-pill-review">Check requirements</span>
          )}

          {result.resumeScore >= 0.28 && (
            <span className="hs-pill hs-pill-match">Strong resume fit</span>
          )}
        </div>
      )}
    </article>
  );
}
