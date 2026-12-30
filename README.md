# Handshake Pathfinder

Built for Handshake's **"Build Your Take on a Handshake Feature"** project for the Software Engineer Intern application.

**Live Demo:** https://rowrow620.github.io/Handshake-Pathfinder/

A hybrid job-search and qualification-audit prototype built for students navigating internship and early-career postings. It separates **work relevance** from **hard eligibility constraints**, surfaces **Near Misses** with one-click filter relaxation, and audits **Handshake profile-match badges** against the actual text of each job description.

## Problem Statement

Inspecting real Handshake postings reveals three recurring search and matching failure modes:
1. **Misleading Qualification Badges:** Postings can display `"You match all qualifications. Nice!"` for an M.S. Computer Science profile even when the description restricts eligibility to 3rd/4th-year undergraduates, requires U.S. citizenship and security clearance, or prohibits visa sponsorship.
2. **Opaque Filter Exclusions:** Rigid filters (e.g., `Internship only`, strict degree level, or sponsorship flags) hide strong technical matches without showing *which* single constraint removed them.
3. **Title Bias & Multi-Track Postings:** Identical titles hide different day-to-day work (frontend product vs. embedded firmware), while non-standard titles (*Product Engineering Intern*, *Solutions Engineering Intern*) get missed by title-first keyword search.

## FAQ

**What does Handshake Pathfinder do?**
It searches internships and early-career roles by actual engineering work rather than just job titles, verifies degree and work-authorization rules directly against the job description, and surfaces strong matches you might otherwise miss.

**What's a near miss?**
A near miss is a role that matches your search well, but got filtered out by a single setting—such as job type, degree rule, or visa sponsorship. Instead of hiding it silently, Pathfinder groups it under **Near misses** with a one-click button to relax that filter.

**What's Title-blind mode?**
Title-blind mode hides company names, job titles, and apply links so you can judge roles purely on their work focus, requirements, and responsibilities. For example, a "Software Engineer Intern" might actually be embedded firmware, while a "Forward Deployed Engineer" might be the full-stack AI role you want. Toggle it off anytime to reveal the employer and apply.

**How does Add resume work?**
You can select your programming languages, education, graduation window, and work authorization, or paste your resume text. Pathfinder uses that to rank better-fitting roles higher and highlight which target keywords are already on your resume or missing.

## Architecture

The project is split into an offline Python ML pipeline and a zero-backend React + TypeScript search engine:

```
pipeline/
  raw_listings.json        # 7 real student-portal postings + 25 live Handshake AI / Ashby postings (32 total)
  fetch_handshake_ashby.py # Fetches live Handshake & Handshake AI roles from Ashby's public job board API
  extract_constraints.py   # Rule + evidence-span extractor for degree, auth, clearance, and badge audits
  build_index.py           # MiniLM embeddings, 5-axis Role Focus, KeyBERT+MMR keywords, PCA-128, Ridge projector
  evaluate.py              # Offline retrieval & discrepancy benchmark (BM25 vs. Dense vs. Hybrid RRF)
web/
  src/search/
    bm25.ts                # Client-side BM25 lexical scorer
    vector.ts              # Client-side sparse-to-dense query projector + cosine similarity
    constraints.ts         # Profile-vs-JD constraint evaluator & Near-Miss blocker attribution
    engine.ts              # Reciprocal Rank Fusion (RRF), resume matching, and sentence-level span highlighting
  src/components/          # JobCard, JobDetailPane, ResumeModal, FaqModal
```

### Hybrid Retrieval & Browser-Native Embeddings
1. **Python Indexing (`pipeline/build_index.py`):**
   - Encodes every listing and individual JD sentence with `sentence-transformers/all-MiniLM-L6-v2` (384-d).
   - Computes 5-axis **Role focus** distributions (`Product & UI`, `Backend & APIs`, `Data & ML`, `Systems & Embedded`, `DevTools & Infra`) from sentence-to-prototype similarities.
   - Extracts 8 diversified **Resume keywords** per role via MiniLM cosine centrality + TF-IDF + Maximal Marginal Relevance (MMR).
   - Compresses vectors via PCA (`384 -> 128` dims, retaining `94.9%` variance) and fits a `Ridge` regression model mapping TF-IDF unigrams/bigrams (`900` terms) into the 128-d semantic space.
2. **Client-Side Execution (`web/src/search/`):**
   - Arbitrary user queries and resume text are projected into the 128-d semantic space in `< 1 ms` with zero network calls or ONNX model downloads.
   - Lexical BM25 and dense cosine similarity rankings are fused via Reciprocal Rank Fusion (`k = 20`).
   - Top matching JD sentences are highlighted per query.

## Running Locally

### 1. Refresh Live Handshake AI Roles, Rebuild Index & Evaluate
```bash
cd pipeline
uv sync
uv run python fetch_handshake_ashby.py
uv run python build_index.py
uv run python evaluate.py
```

### 2. Run Frontend & Tests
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

- **Architecture Choice:** Instead of deploying a Python ML backend that could cold-start or time out for reviewers, the Python pipeline (`pipeline/build_index.py`) precomputes `all-MiniLM-L6-v2` embeddings, compresses them to 128-d via PCA (`94.9%` variance), and exports a Ridge TF-IDF-to-128-d projection matrix to `web/src/data/index.json`. The React + TypeScript frontend runs BM25, dense cosine similarity, RRF, and constraint auditing entirely in the browser in `< 1 ms`.
- **Assumptions:** Because Handshake's authenticated student-portal search cannot be queried without a user session, the dataset pairs 7 real-style student-portal postings with 25 public Handshake roles from Ashby's job board API. Constraint extraction assumes English degree/visa phrasing in job descriptions.
- **AI Tools & Working Rules:** Built with coding-agent assistance for scaffolding the Python indexing pipeline, TypeScript search engine, and React components. Working rules: keep UI copy concise and free of debug clutter, verify every code change with `npm test` and `npm run build`, and inspect outputs against the real Handshake UI.
- **AI Output Kept, Changed, or Thrown Out:**
  - *Threw out:* An early dashboard layout with floating NDCG/MRR metrics, debug score numbers on every card, and a `Model info` modal, plus a proposed freeform AI chat box under each job—all replaced or dropped because they added visual clutter and risked ungrounded advice.
  - *Changed:* Converted the initial two-column card grid into Handshake's master-detail split layout with a `Filters` popover and a `Matches` / `Near misses` tab switcher.
  - *Kept:* The hybrid BM25 + 128-d dense RRF engine, single-constraint Near-Miss relaxation, and KeyBERT+MMR resume keyword extraction.

