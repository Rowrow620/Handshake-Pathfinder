import {
  BlockingReason,
  ConstraintCheckItem,
  Listing,
  StudentProfile,
} from '../types';

export function evaluateConstraints(
  listing: Listing,
  profile: StudentProfile
): {
  checks: ConstraintCheckItem[];
  blockingReasons: BlockingReason[];
} {
  const c = listing.constraints;
  const checks: ConstraintCheckItem[] = [];
  const blockingReasons: BlockingReason[] = [];

  // 0. Source filter check
  if (profile.sourceFilter !== 'all' && listing.source !== profile.sourceFilter) {
    blockingReasons.push({
      key: 'source',
      label:
        listing.source === 'handshake_ashby'
          ? 'Live Handshake AI (Ashby)'
          : 'Student Portal Listing',
      detail: `Filtered to ${profile.sourceFilter} only`,
      relaxLabel: 'Show all sources',
    });
  }

  // 1. Job type check (Internship vs Full-time Job)
  if (profile.jobTypeFilter !== 'all' && listing.job_type !== profile.jobTypeFilter) {
    blockingReasons.push({
      key: 'jobType',
      label: `Job type is ${listing.job_type}`,
      detail: `Filtered to ${profile.jobTypeFilter} only`,
      relaxLabel: 'Include Full-time / New Grad',
    });
  }

  // 2. Work mode check
  if (profile.workModeFilter !== 'all' && listing.work_mode !== profile.workModeFilter) {
    blockingReasons.push({
      key: 'workMode',
      label: `Work mode is ${listing.work_mode}`,
      detail: `Filtered to ${profile.workModeFilter} only`,
      relaxLabel: `Allow ${listing.work_mode}`,
    });
  }

  // 3. Degree level check
  const degreeMatches = c.degree_levels.includes(profile.degreeLevel);
  if (degreeMatches) {
    checks.push({
      label: 'Degree Program',
      status: 'match',
      detail: `Accepts ${c.degree_levels.join(' / ')}`,
      evidence: c.degree_evidence,
    });
  } else {
    checks.push({
      label: 'Degree Program',
      status: 'conflict',
      detail: `JD specifies ${c.degree_levels.join(' / ')} (profile: ${profile.degreeLevel})`,
      evidence: c.degree_evidence,
    });
    if (profile.strictDegreeMatch) {
      blockingReasons.push({
        key: 'degree',
        label: `Requires ${c.degree_levels.join('/')}`,
        detail: c.degree_evidence ?? `Profile is ${profile.degreeLevel}`,
        relaxLabel: 'Relax degree requirement',
      });
    }
  }

  // 4. Work authorization / sponsorship / clearance check
  if (c.auth_status === 'us_citizen_or_clearance') {
    const isCitizen = profile.workAuth === 'us_citizen';
    checks.push({
      label: 'Citizenship / Clearance',
      status: isCitizen ? 'match' : 'conflict',
      detail: isCitizen
        ? 'US Citizenship / clearance requirement satisfied'
        : 'Requires US Citizenship and/or security clearance',
      evidence: c.auth_evidence,
    });
    if (!isCitizen && profile.strictAuthMatch) {
      blockingReasons.push({
        key: 'auth',
        label: 'US Citizenship / Clearance',
        detail: c.auth_evidence || 'Requires US citizenship',
        relaxLabel: 'Show citizen/clearance roles',
      });
    }
  } else if (c.auth_status === 'ambiguous_citizenship') {
    const isCitizen = profile.workAuth === 'us_citizen';
    checks.push({
      label: 'Work Authorization',
      status: isCitizen ? 'match' : 'review',
      detail: isCitizen
        ? 'US Citizen eligible'
        : 'Ambiguous: posting says some roles are US-citizen only',
      evidence: c.auth_evidence,
    });
  } else if (c.auth_status === 'no_sponsorship') {
    const needsSponsor = profile.workAuth === 'needs_sponsorship';
    checks.push({
      label: 'Sponsorship',
      status: needsSponsor ? 'conflict' : 'match',
      detail: needsSponsor
        ? 'No current or future visa sponsorship'
        : 'US work authorized (no sponsorship needed)',
      evidence: c.auth_evidence,
    });
    if (needsSponsor && profile.strictAuthMatch) {
      blockingReasons.push({
        key: 'auth',
        label: 'No Visa Sponsorship',
        detail: c.auth_evidence || 'Does not sponsor visas',
        relaxLabel: 'Relax sponsorship filter',
      });
    }
  } else if (c.auth_status === 'sponsorship_or_cpt_ok') {
    checks.push({
      label: 'Sponsorship / CPT',
      status: 'match',
      detail: 'Open to CPT / OPT / sponsorship',
      evidence: c.auth_evidence,
    });
  } else {
    checks.push({
      label: 'Work Authorization',
      status: profile.workAuth === 'needs_sponsorship' ? 'review' : 'match',
      detail:
        profile.workAuth === 'needs_sponsorship'
          ? 'US work authorization required; sponsorship policy unspecified'
          : 'Work authorization satisfied',
      evidence: c.auth_evidence,
    });
  }

  // 5. Graduation window (informational / review)
  if (c.grad_window) {
    checks.push({
      label: 'Graduation Window',
      status: 'review',
      detail: `Target: ${c.grad_window} (profile: ${profile.gradWindow})`,
      evidence: c.grad_evidence,
    });
  }

  return { checks, blockingReasons };
}
