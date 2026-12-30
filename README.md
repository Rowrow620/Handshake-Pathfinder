# Handshake Pathfinder

Built for Handshake's **"Build Your Take on a Handshake Feature"** project for the Software Engineer Intern application.

**Live Demo:** https://rowrow620.github.io/Handshake-Pathfinder/

Handshake Pathfinder helps students find internships and early-career roles based on the actual engineering work, check degree and visa rules against the job description, and recover strong matches hidden by a single filter.

## Why I Built This

Handshake makes it easy to filter by job title or location, but it is surprisingly hard to search by the actual engineering work—or tell when a qualification badge doesn't match the fine print.

While browsing internships, three things stood out:

1. **Qualification badges can be misleading:** A posting can show `"You match all qualifications. Nice!"` even when the job description restricts applicants to 3rd/4th-year undergraduates, requires U.S. citizenship or a security clearance, or says no visa sponsorship is available.
2. **Filters hide good roles without explaining why:** Turning on a filter like `Internships only` or strict degree/visa matching silently drops relevant roles, without showing which single requirement excluded them.
3. **Job titles hide what you'll actually do:** Two postings both titled `"Software Engineer Intern"` can be completely different—one frontend product work, another embedded firmware—while relevant roles with titles like `"Product Engineering Intern"` or `"Forward Deployed Engineer"` get missed by title-first search.

## FAQ

**What does Handshake Pathfinder do?**

It searches internships and early-career roles by actual engineering work rather than just job titles, checks degree and work-authorization rules directly against the job description, and surfaces strong matches you might otherwise miss.

**What's a near miss?**

A near miss is a role that matches your search well, but got filtered out by a single setting—such as job type, degree rule, or visa sponsorship. Instead of hiding it silently, Pathfinder groups it under **Near misses** with a one-click button to relax that filter.

**What's Title-blind mode?**

Title-blind mode hides company names, job titles, and apply links so you can judge roles purely on their work focus, requirements, and responsibilities. For example, a "Software Engineer Intern" might actually be embedded firmware, while a "Forward Deployed Engineer" might be the full-stack AI role you want. Toggle it off anytime to reveal the employer and apply.

**How does Add resume work?**

You can select your programming languages, education, graduation window, and work authorization, or paste your resume text. Pathfinder uses that to rank better-fitting roles higher and highlight which target keywords are already on your resume or missing.

## How It Works

The project has two parts: an offline Python script that prepares the job data and embeddings, and a React + TypeScript web app that runs search and filtering directly in the browser.

```
pipeline/
  raw_listings.json        # 7 student-portal-style postings + 25 public Handshake / Ashby postings
  fetch_handshake_ashby.py # Pulls public Handshake roles from Ashby's job board API
  extract_constraints.py   # Pulls degree, visa, and clearance rules from job descriptions
  build_index.py           # Computes embeddings, role focus tags, and top resume keywords
  evaluate.py              # Checks search ranking quality across sample student queries
web/
  src/search/
    bm25.ts                # Keyword search scoring
    vector.ts              # Semantic search scoring in the browser
    constraints.ts         # Checks student profile against job requirements
    engine.ts              # Combines keyword + semantic search, resume matching, and sorting
  src/components/          # JobCard, JobDetailPane, ResumeModal, FaqModal
```

### Search & Matching
1. **Preparing the data (`pipeline/build_index.py`):**
   - Encodes every job posting and sentence using `sentence-transformers/all-MiniLM-L6-v2` so search understands meaning, not just exact words.
   - Estimates each role's **Role focus** across five areas (`Product & UI`, `Backend & APIs`, `Data & ML`, `Systems & Embedded`, `DevTools & Infra`).
   - Picks 8 distinct **Resume keywords** per job using embedding similarity and keyword specificity.
   - Compresses the vectors to 128 dimensions and exports a lightweight lookup table to `web/src/data/index.json` so the browser can embed any search query or resume instantly.
2. **Running in the browser (`web/src/search/`):**
   - Combines keyword matching (BM25) and semantic similarity using Reciprocal Rank Fusion, then highlights the best-matching lines inside each job description.

## Running Locally

### 1. Refresh Listings & Rebuild Search Index
```bash
cd pipeline
uv sync
uv run python fetch_handshake_ashby.py
uv run python build_index.py
```

### 2. Run the Web App & Tests
```bash
cd web
npm install
npm test
npm run dev
```

### 3. Production Build
```bash
cd web
npm run build
```

## Design Choices, Assumptions & AI Workflow

**Why run the search in the browser instead of a Python backend?**

Hosting a live Python ML server on a free tier often causes cold starts or timeouts when someone opens the demo. Instead, `pipeline/build_index.py` computes the `all-MiniLM-L6-v2` embeddings and a lightweight projection table offline and saves them to `web/src/data/index.json`. The React + TypeScript app then runs keyword matching, semantic search, and requirement checks directly in the browser with zero backend latency.

**What assumptions did you make?**

Since Handshake's student-portal search requires logging in, the demo uses 7 real-style student-portal postings paired with 25 public Handshake roles from Ashby's job board API. The requirement checker also assumes job descriptions are written in English using standard degree and visa phrasing.

**What AI tools did you use, and what rules did you follow?**

I used an AI coding agent to help scaffold the Python indexing script, TypeScript search engine, and React UI. My main rules were keeping the interface clean without debug clutter, verifying every change with `npm test` and `npm run build`, and checking the layout side-by-side against Handshake's real dark-mode UI.

**What's one AI output you kept, changed, or threw out—and why?**

- **Threw out:** An early dashboard design with floating metric pills, debug scores on every card, and a `Model info` modal—plus a proposed AI chat box under each job—because they made the page feel like a developer console rather than a real Handshake screen.
- **Changed:** Rebuilt the initial two-column card grid into Handshake's master-detail split layout with a `Filters` popover and a `Matches` / `Near misses` tab switcher.
- **Kept:** The combined keyword + semantic search, one-click Near-Miss filter relaxation, and resume keyword extraction.
