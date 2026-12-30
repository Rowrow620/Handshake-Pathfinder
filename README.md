# Handshake Pathfinder

Built for Handshake's **"Build Your Take on a Handshake Feature"** project for the Software Engineer Intern application.

**Live Demo:** https://rowrow620.github.io/Handshake-Pathfinder/

A hybrid job-search and qualification-audit prototype built for students navigating internship and early-career postings. It separates **work relevance** from **hard eligibility constraints**, surfaces **Near Misses** with one-click filter relaxation, and audits **Handshake profile-match badges** against the actual text of each job description.

## Why I Built This

Handshake makes it easy to filter by job title or location, but it is surprisingly hard to search by the actual engineering work—or tell when a qualification badge doesn't match the fine print.

While browsing internships, three things stood out:

1. **Qualification badges can be misleading:** A posting can show `"You match all qualifications. Nice!"` even when the job description restricts applicants to 3rd/4th-year undergraduates, requires U.S. citizenship or a security clearance, or says no visa sponsorship is available.
2. **Filters hide good roles without explaining why:** Turning on a filter like `Internships only` or strict degree/visa matching silently drops relevant roles, without showing which single requirement excluded them.
3. **Job titles hide what you'll actually do:** Two postings both titled `"Software Engineer Intern"` can be completely different—one frontend product work, another embedded firmware—while relevant roles with titles like `"Product Engineering Intern"` or `"Forward Deployed Engineer"` get missed by title-first search.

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

**Why run the search in the browser instead of a Python backend?**
Hosting a live Python ML server on a free tier often causes cold starts or timeouts when someone opens the demo. Instead, `pipeline/build_index.py` computes the `all-MiniLM-L6-v2` embeddings and a lightweight projection matrix offline and saves them to `web/src/data/index.json`. The React + TypeScript app then runs BM25, semantic matching, and requirement checks directly in the browser with zero backend latency.

**What assumptions did you make?**
Since Handshake's student-portal search requires logging in, the demo uses 7 real-style student-portal postings paired with 25 public Handshake roles from Ashby's job board API. The requirement checker also assumes job descriptions are written in English using standard degree and visa phrasing.

**What AI tools did you use, and what rules did you follow?**
I used an AI coding agent to help scaffold the Python indexing script, TypeScript search engine, and React UI. My main rules were keeping the interface clean without debug clutter, verifying every change with `npm test` and `npm run build`, and checking the layout side-by-side against Handshake's real dark-mode UI.

**What's one AI output you kept, changed, or threw out—and why?**
- **Threw out:** An early dashboard design with floating NDCG/MRR metric pills, debug scores on every card, and a `Model info` modal—plus a proposed AI chat box under each job—because they made the page feel like a developer console rather than a real Handshake screen.
- **Changed:** Rebuilt the initial two-column card grid into Handshake's master-detail split layout with a `Filters` popover and a `Matches` / `Near misses` tab switcher.
- **Kept:** The hybrid BM25 + embedding search, one-click Near-Miss filter relaxation, and resume keyword extraction.

