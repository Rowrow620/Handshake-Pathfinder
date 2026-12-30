import { useState } from 'react';
import { Check, FileText, Upload, X } from 'lucide-react';
import { WorkAuthProfile } from '../types';

interface ResumeModalProps {
  open: boolean;
  resumeText: string;
  selectedLanguages: string[];
  customSkills: string[];
  workAuth: WorkAuthProfile;
  degreeLevel: 'Bachelors' | 'Masters';
  gradWindow: string;
  onClose: () => void;
  onSave: (payload: {
    resumeText: string;
    languages: string[];
    customSkills: string[];
    workAuth: WorkAuthProfile;
    degreeLevel: 'Bachelors' | 'Masters';
    gradWindow: string;
  }) => void;
}

const MAX_SKILLS = 15;

const GRAD_OPTIONS = [
  'Spring 2027',
  'Fall 2027',
  'May 2028',
  'Fall 2028',
  'Already graduated',
];

const LANGUAGE_OPTIONS = [
  'Python',
  'TypeScript',
  'JavaScript',
  'Go',
  'Java',
  'C++',
  'C',
  'Ruby',
  'SQL',
];

const AUTH_OPTIONS: Array<{ value: WorkAuthProfile; label: string }> = [
  {
    value: 'needs_sponsorship',
    label: 'United States — CPT / OPT (requires sponsorship)',
  },
  {
    value: 'authorized_no_sponsor',
    label: 'United States — Work authorized (no sponsorship needed)',
  },
  {
    value: 'us_citizen',
    label: 'United States — US Citizen (clearance eligible)',
  },
];

const SAMPLE_RESUME = `Computer Science Student (Expected May 2028)
Skills: TypeScript, React, Python, Go, PostgreSQL, Docker, Git, PyTorch, REST APIs
Projects:
- CampusTransit: Built a real-time bus arrival tracker using React, TypeScript, and a Go backend API backed by PostgreSQL.
- LogLens: Developed a Python CLI and web dashboard for indexing build logs and surfacing recurring test failures.`;

export function ResumeModal({
  open,
  resumeText,
  selectedLanguages,
  customSkills,
  workAuth,
  degreeLevel,
  gradWindow,
  onClose,
  onSave,
}: ResumeModalProps) {
  const [draft, setDraft] = useState(resumeText);
  const [langs, setLangs] = useState<string[]>(selectedLanguages);
  const [skills, setSkills] = useState<string[]>(customSkills);
  const [skillInput, setSkillInput] = useState('');
  const [auth, setAuth] = useState<WorkAuthProfile>(workAuth);
  const [degree, setDegree] = useState<'Bachelors' | 'Masters'>(degreeLevel);
  const [grad, setGrad] = useState<string>(gradWindow);
  const [fileError, setFileError] = useState<string | null>(null);

  if (!open) return null;

  const toggleLang = (lang: string) => {
    setLangs((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  };

  const addSkill = () => {
    const cleaned = skillInput.trim();
    if (!cleaned || skills.length >= MAX_SKILLS) return;
    if (skills.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setSkillInput('');
      return;
    }
    setSkills((prev) => [...prev, cleaned]);
    setSkillInput('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);

    if (
      file.type.startsWith('text/') ||
      /\.(txt|md|json|csv)$/i.test(file.name)
    ) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setDraft(reader.result);
        }
      };
      reader.readAsText(file);
    } else {
      setFileError(
        'For PDF/DOCX files, copy and paste your resume text below (plain .txt and .md files can be uploaded directly).'
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      resumeText: draft.trim(),
      languages: langs,
      customSkills: skills,
      workAuth: auth,
      degreeLevel: degree,
      gradWindow: grad,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Resume &amp; Skills</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
              Select your languages, country work authorization, or paste your resume to match jobs.
            </p>
          </div>
          <button type="button" className="hs-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="field">
            <label>Programming languages</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '2px' }}>
              {LANGUAGE_OPTIONS.map((lang) => {
                const checked = langs.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    className={`hs-chip ${checked ? 'active' : ''}`}
                    onClick={() => toggleLang(lang)}
                    aria-pressed={checked}
                  >
                    {checked && <Check size={12} />}
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field">
            <label htmlFor="res-skill-input">Skills ({skills.length} / {MAX_SKILLS})</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                id="res-skill-input"
                type="text"
                value={skillInput}
                disabled={skills.length >= MAX_SKILLS}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkill();
                  }
                }}
                placeholder={
                  skills.length >= MAX_SKILLS
                    ? 'Maximum 15 skills reached'
                    : 'Type a skill (e.g. React, FastAPI, Docker) and press Enter'
                }
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="hs-btn"
                onClick={addSkill}
                disabled={!skillInput.trim() || skills.length >= MAX_SKILLS}
              >
                Add
              </button>
            </div>
            {skills.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                {skills.map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    className="hs-chip active"
                    onClick={() => setSkills((prev) => prev.filter((s) => s !== skill))}
                    title="Remove skill"
                  >
                    {skill}
                    <X size={11} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div className="field">
              <label htmlFor="res-education">Education</label>
              <select
                id="res-education"
                value={degree}
                onChange={(e) => setDegree(e.target.value as 'Bachelors' | 'Masters')}
              >
                <option value="Masters">M.S. / Master&apos;s Degree</option>
                <option value="Bachelors">B.S. / Bachelor&apos;s Degree</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="res-grad-window">Graduation window</label>
              <select
                id="res-grad-window"
                value={grad}
                onChange={(e) => setGrad(e.target.value)}
              >
                {GRAD_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label>Country work authorization</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '2px' }}>
              {AUTH_OPTIONS.map((opt) => {
                const checked = auth === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAuth(opt.value)}
                    aria-pressed={checked}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: `1px solid ${checked ? 'var(--lime)' : 'var(--border-strong)'}`,
                      background: checked ? 'var(--surface-elevated)' : 'var(--bg)',
                      color: checked ? 'var(--text)' : 'var(--text-muted)',
                      fontSize: '0.84rem',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <span
                      style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '4px',
                        border: `1px solid ${checked ? 'var(--lime)' : 'var(--border-strong)'}`,
                        background: checked ? 'var(--lime)' : 'transparent',
                        color: 'var(--lime-text)',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {checked && <Check size={12} strokeWidth={3} />}
                    </span>
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <label className="hs-btn" style={{ cursor: 'pointer' }}>
              <Upload size={14} />
              Upload .txt / .md
              <input
                type="file"
                accept=".txt,.md,text/plain"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
            </label>
            <button
              type="button"
              className="hs-btn"
              onClick={() => {
                setFileError(null);
                setDraft(SAMPLE_RESUME);
                setLangs(['Python', 'TypeScript', 'Go', 'SQL']);
                setSkills(['React', 'PostgreSQL', 'Docker', 'PyTorch', 'REST APIs']);
              }}
            >
              <FileText size={14} />
              Load sample resume
            </button>
          </div>

          {fileError && (
            <div style={{ fontSize: '0.82rem', color: 'var(--review-text)' }}>
              {fileError}
            </div>
          )}

          <div className="field">
            <label htmlFor="resume-textarea">Resume text</label>
            <textarea
              id="resume-textarea"
              rows={6}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Paste your resume summary, skills, and project experience..."
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              type="button"
              className="hs-btn hs-btn-ghost"
              onClick={() => {
                setDraft('');
                setLangs([]);
                setSkills([]);
                onSave({
                  resumeText: '',
                  languages: [],
                  customSkills: [],
                  workAuth: auth,
                  degreeLevel: degree,
                  gradWindow: grad,
                });
                onClose();
              }}
            >
              Clear resume
            </button>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="hs-btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="hs-btn hs-btn-lime">
                Save
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
