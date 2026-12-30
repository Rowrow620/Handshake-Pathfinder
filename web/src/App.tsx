import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, FileText, HelpCircle, Search, SlidersHorizontal, X } from 'lucide-react';
import indexData from './data/index.json';
import {
  BlockingReason,
  IndexPayload,
  StudentProfile,
  WorkAuthProfile,
} from './types';
import { HybridSearchEngine } from './search/engine';
import { JobCard } from './components/JobCard';
import { JobDetailPane } from './components/JobDetailPane';
import { ResumeModal } from './components/ResumeModal';
import { FaqModal } from './components/FaqModal';

const typedIndex = indexData as unknown as IndexPayload;

const SHORTCUTS = [
  { label: 'React & TypeScript', query: 'React TypeScript student-facing web product' },
  { label: 'AI & Post-Training', query: 'LLM post-training evaluation coding machine learning' },
  { label: 'Backend & APIs', query: 'Python backend APIs distributed systems PostgreSQL' },
  { label: 'Embedded & Hardware', query: 'embedded C++ firmware hardware real-time' },
  { label: 'Data & Analytics', query: 'analytics engineering data pipelines SQL' },
];

const DEFAULT_PROFILE: StudentProfile = {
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

function getInitialUrlState() {
  if (typeof window === 'undefined') {
    return {
      q: 'React TypeScript student-facing web product',
      tab: 'matches' as const,
      sort: 'closest' as const,
      blind: false,
    };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    q: params.get('q') ?? 'React TypeScript student-facing web product',
    tab: params.get('tab') === 'near_misses' ? ('near_misses' as const) : ('matches' as const),
    sort: params.get('sort') === 'newest' ? ('newest' as const) : ('closest' as const),
    blind: params.get('blind') === '1',
  };
}

export function App() {
  const initialUrl = useMemo(() => getInitialUrlState(), []);
  const engine = useMemo(() => new HybridSearchEngine(typedIndex), []);

  const [navTab, setNavTab] = useState<'search' | 'saved'>('search');
  const [listTab, setListTab] = useState<'matches' | 'near_misses'>(initialUrl.tab);
  const [sortBy, setSortBy] = useState<'closest' | 'newest'>(initialUrl.sort);
  const [query, setQuery] = useState(initialUrl.q);
  const [profile, setProfile] = useState<StudentProfile>({
    ...DEFAULT_PROFILE,
    titleBlind: initialUrl.blind,
  });
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [resumeOpen, setResumeOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [resumeText, setResumeText] = useState('');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);
  const [customSkills, setCustomSkills] = useState<string[]>([]);
  const filterWrapRef = useRef<HTMLDivElement>(null);

  const effectiveResumeText = useMemo(
    () =>
      [resumeText.trim(), selectedLanguages.join(' '), customSkills.join(' ')]
        .filter(Boolean)
        .join(' '),
    [resumeText, selectedLanguages, customSkills]
  );

  useEffect(() => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (listTab !== 'matches') params.set('tab', listTab);
    if (sortBy !== 'closest') params.set('sort', sortBy);
    if (profile.titleBlind) params.set('blind', '1');
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [query, listTab, sortBy, profile.titleBlind]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (filterWrapRef.current && !filterWrapRef.current.contains(e.target as Node)) {
        setFiltersOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const activeFilterCount = [
    profile.workModeFilter !== DEFAULT_PROFILE.workModeFilter,
    profile.sourceFilter !== DEFAULT_PROFILE.sourceFilter,
    profile.degreeLevel !== DEFAULT_PROFILE.degreeLevel,
    profile.workAuth !== DEFAULT_PROFILE.workAuth,
    profile.strictDegreeMatch !== DEFAULT_PROFILE.strictDegreeMatch,
    profile.strictAuthMatch !== DEFAULT_PROFILE.strictAuthMatch,
  ].filter(Boolean).length;

  const { matches, nearMisses } = useMemo(
    () => engine.search(query, profile, effectiveResumeText, sortBy),
    [engine, query, profile, effectiveResumeText, sortBy]
  );

  const visibleList = useMemo(() => {
    if (navTab === 'saved') {
      return [...matches, ...nearMisses].filter((r) => savedIds.has(r.listing.id));
    }
    return listTab === 'matches' ? matches : nearMisses;
  }, [navTab, listTab, matches, nearMisses, savedIds]);

  useEffect(() => {
    if (visibleList.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !visibleList.some((r) => r.listing.id === selectedId)) {
      setSelectedId(visibleList[0].listing.id);
    }
  }, [visibleList, selectedId]);

  const selectedResult = useMemo(
    () => visibleList.find((r) => r.listing.id === selectedId) ?? visibleList[0] ?? null,
    [visibleList, selectedId]
  );

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRelax = (reason: BlockingReason) => {
    setProfile((prev) => {
      if (reason.key === 'jobType') return { ...prev, jobTypeFilter: 'all' };
      if (reason.key === 'workMode') return { ...prev, workModeFilter: 'all' };
      if (reason.key === 'source') return { ...prev, sourceFilter: 'all' };
      if (reason.key === 'degree') return { ...prev, strictDegreeMatch: false };
      if (reason.key === 'auth') return { ...prev, strictAuthMatch: false };
      return prev;
    });
    setListTab('matches');
  };

  const clearAll = () => {
    setQuery('');
    setProfile(DEFAULT_PROFILE);
    setListTab('matches');
  };

  const hasQuery = query.trim().length > 0;

  return (
    <div className="hs-layout">
      <header className="hs-topnav">
        <div className="hs-brand-group">
          <img
            src="./handshake-logo.png"
            alt="Handshake"
            style={{ width: '28px', height: '28px', borderRadius: '6px', display: 'block' }}
          />
          <nav className="hs-nav-tabs" aria-label="Primary">
            <button
              type="button"
              className={`hs-nav-tab ${navTab === 'search' ? 'active' : ''}`}
              onClick={() => setNavTab('search')}
            >
              Search
            </button>
            <button
              type="button"
              className={`hs-nav-tab ${navTab === 'saved' ? 'active' : ''}`}
              onClick={() => setNavTab('saved')}
            >
              Saved ({savedIds.size})
            </button>
          </nav>
        </div>

        <div className="hs-top-actions">
          <span
            style={{
              fontSize: '0.74rem',
              color: 'var(--text-dim)',
              border: '1px solid var(--border)',
              borderRadius: '999px',
              padding: '3px 9px',
              whiteSpace: 'nowrap',
            }}
          >
            Prototype with made-up data
          </span>
          <button
            type="button"
            className="hs-btn"
            onClick={() => setResumeOpen(true)}
            style={
              effectiveResumeText
                ? { borderColor: 'var(--lime)', color: 'var(--lime)' }
                : undefined
            }
          >
            <FileText size={14} />
            {effectiveResumeText ? 'Resume active' : 'Add resume'}
          </button>
          <button
            type="button"
            className="hs-btn hs-btn-ghost"
            onClick={() => setFaqOpen(true)}
          >
            <HelpCircle size={15} />
            FAQ
          </button>
        </div>
      </header>

      <section className="hs-filter-bar" aria-label="Search and filters">
        <div className="hs-search-row">
          <div className="hs-search-box">
            <Search size={15} />
            <input
              className="hs-search-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search jobs, skills, or day-to-day work..."
              aria-label="Search jobs"
            />
            {query && (
              <button
                type="button"
                className="hs-search-clear"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <select
            className="hs-select"
            aria-label="Job type"
            value={profile.jobTypeFilter}
            onChange={(e) =>
              setProfile((prev) => ({
                ...prev,
                jobTypeFilter: e.target.value as StudentProfile['jobTypeFilter'],
              }))
            }
          >
            <option value="all">All job types</option>
            <option value="Internship">Internships</option>
            <option value="Full-time Job">Full-time</option>
          </select>

          <div className="hs-filter-wrap" ref={filterWrapRef}>
            <button
              type="button"
              className="hs-btn"
              onClick={() => setFiltersOpen((o) => !o)}
              style={
                activeFilterCount > 0
                  ? { borderColor: 'var(--lime)', color: 'var(--lime)' }
                  : undefined
              }
            >
              <SlidersHorizontal size={14} />
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>

            {filtersOpen && (
              <div className="hs-filter-popover">
                <div className="field">
                  <label htmlFor="flt-degree">Student degree</label>
                  <select
                    id="flt-degree"
                    value={profile.degreeLevel}
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        degreeLevel: e.target.value as 'Bachelors' | 'Masters',
                      }))
                    }
                  >
                    <option value="Masters">M.S. Computer Science</option>
                    <option value="Bachelors">B.S. Computer Science</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="flt-auth">Work authorization</label>
                  <select
                    id="flt-auth"
                    value={profile.workAuth}
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        workAuth: e.target.value as WorkAuthProfile,
                      }))
                    }
                  >
                    <option value="needs_sponsorship">Needs Sponsorship (F-1 / OPT)</option>
                    <option value="authorized_no_sponsor">US Work Auth (No Sponsor)</option>
                    <option value="us_citizen">US Citizen</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="flt-mode">Work mode</label>
                  <select
                    id="flt-mode"
                    value={profile.workModeFilter}
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        workModeFilter: e.target.value as StudentProfile['workModeFilter'],
                      }))
                    }
                  >
                    <option value="all">Any work mode</option>
                    <option value="Remote">Remote</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="Onsite">Onsite</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="flt-source">Listing source</label>
                  <select
                    id="flt-source"
                    value={profile.sourceFilter}
                    onChange={(e) =>
                      setProfile((prev) => ({
                        ...prev,
                        sourceFilter: e.target.value as StudentProfile['sourceFilter'],
                      }))
                    }
                  >
                    <option value="all">All sources</option>
                    <option value="handshake_real">Student Portal</option>
                    <option value="handshake_ashby">Handshake AI</option>
                  </select>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={profile.strictDegreeMatch}
                    onChange={(e) =>
                      setProfile((prev) => ({ ...prev, strictDegreeMatch: e.target.checked }))
                    }
                  />
                  Enforce JD degree rule
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={profile.strictAuthMatch}
                    onChange={(e) =>
                      setProfile((prev) => ({ ...prev, strictAuthMatch: e.target.checked }))
                    }
                  />
                  Enforce work auth / clearance
                </label>
              </div>
            )}
          </div>

          <button type="button" className="hs-btn hs-btn-ghost" onClick={clearAll}>
            Clear all
          </button>
        </div>

        <div className="hs-shortcuts-row">
          <span className="hs-shortcuts-label">Shortcuts</span>
          {SHORTCUTS.map((s) => (
            <button
              key={s.label}
              type="button"
              className={`hs-chip ${query === s.query ? 'active' : ''}`}
              onClick={() => setQuery(s.query)}
            >
              {s.label}
            </button>
          ))}
          <button
            type="button"
            className={`hs-chip ${profile.titleBlind ? 'active' : ''}`}
            onClick={() =>
              setProfile((prev) => ({ ...prev, titleBlind: !prev.titleBlind }))
            }
          >
            {profile.titleBlind ? <EyeOff size={12} /> : <Eye size={12} />}
            Title-blind
          </button>
        </div>
      </section>

      <main className={`hs-workspace ${mobileShowDetail ? 'mobile-detail' : ''}`}>
        <section className="hs-list-pane" aria-label="Job list">
          <div className="hs-list-header">
            {navTab === 'search' ? (
              <div className="hs-seg-tabs">
                <button
                  type="button"
                  className={`hs-seg-tab ${listTab === 'matches' ? 'active' : ''}`}
                  onClick={() => setListTab('matches')}
                >
                  Matches ({matches.length})
                </button>
                <button
                  type="button"
                  className={`hs-seg-tab ${listTab === 'near_misses' ? 'active' : ''}`}
                  onClick={() => setListTab('near_misses')}
                >
                  Near misses ({nearMisses.length})
                </button>
              </div>
            ) : (
              <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                Saved jobs ({visibleList.length})
              </span>
            )}
            <select
              className="hs-select"
              aria-label="Sort jobs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'closest' | 'newest')}
              style={{ height: '28px', fontSize: '0.76rem', padding: '0 8px' }}
            >
              <option value="closest">Closest match</option>
              <option value="newest">Newest</option>
            </select>
          </div>

          <div className="hs-list-scroll">
            {visibleList.length === 0 ? (
              <div style={{ padding: '24px 16px', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                {navTab === 'saved'
                  ? 'No saved jobs yet. Click the bookmark icon on any listing to save it.'
                  : 'No listings in this view. Try clearing a filter or switching tabs.'}
              </div>
            ) : (
              visibleList.map((item) => (
                <JobCard
                  key={item.listing.id}
                  result={item}
                  selected={selectedResult?.listing.id === item.listing.id}
                  saved={savedIds.has(item.listing.id)}
                  titleBlind={profile.titleBlind}
                  isNearMiss={navTab === 'search' && listTab === 'near_misses'}
                  onSelect={() => {
                    setSelectedId(item.listing.id);
                    setMobileShowDetail(true);
                  }}
                  onToggleSave={toggleSave}
                  onRelax={handleRelax}
                />
              ))
            )}
          </div>
        </section>

        <JobDetailPane
          result={selectedResult}
          hasQuery={hasQuery}
          hasResume={Boolean(effectiveResumeText)}
          saved={selectedResult ? savedIds.has(selectedResult.listing.id) : false}
          titleBlind={profile.titleBlind}
          onToggleSave={toggleSave}
          onRelax={handleRelax}
          onMobileBack={() => setMobileShowDetail(false)}
        />
      </main>

      <ResumeModal
        open={resumeOpen}
        resumeText={resumeText}
        selectedLanguages={selectedLanguages}
        customSkills={customSkills}
        workAuth={profile.workAuth}
        degreeLevel={profile.degreeLevel}
        gradWindow={profile.gradWindow}
        onClose={() => setResumeOpen(false)}
        onSave={({ resumeText: nextText, languages, customSkills: nextSkills, workAuth, degreeLevel, gradWindow }) => {
          setResumeText(nextText);
          setSelectedLanguages(languages);
          setCustomSkills(nextSkills);
          setProfile((prev) => ({ ...prev, workAuth, degreeLevel, gradWindow }));
        }}
      />

      <FaqModal open={faqOpen} onClose={() => setFaqOpen(false)} />
    </div>
  );
}

export default App;
