import { X } from 'lucide-react';

interface FaqModalProps {
  open: boolean;
  onClose: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'What does this do?',
    a: 'It helps you find roles based on the actual engineering work rather than job titles, checks degree and visa rules against the job description, and shows near-miss roles you might have missed.',
  },
  {
    q: 'What is Title-blind?',
    a: 'It hides company names and job titles so you can judge roles by the work itself. For example, a "Software Engineer Intern" might actually be embedded firmware, while a "Forward Deployed Engineer" might be the full-stack AI role you want.',
  },
  {
    q: 'What are Near misses?',
    a: 'Strong matches that got filtered out by a single setting—like job type, degree, or sponsorship—with a one-click button to relax that filter.',
  },
  {
    q: 'How does Add resume work?',
    a: 'Your skills, education, work authorization, and resume text help rank better-fitting roles higher and show which target keywords are already on your resume or missing.',
  },
];

export function FaqModal({ open, onClose }: FaqModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>FAQ</h2>
          <button type="button" className="hs-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {FAQ_ITEMS.map((item) => (
            <div
              key={item.q}
              style={{
                paddingBottom: '12px',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '4px' }}>
                {item.q}
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {item.a}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
