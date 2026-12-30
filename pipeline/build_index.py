"""Build hybrid search index, sentence embeddings, work-mix scores, and browser query projection."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
from sentence_transformers import SentenceTransformer
from sklearn.decomposition import PCA
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import Ridge

from extract_constraints import extract_constraints

MODEL_NAME = "all-MiniLM-L6-v2"
PCA_DIMS = 128

WORK_AXES: dict[str, list[str]] = {
    "Product & UI": [
        "Build responsive React and TypeScript user-facing web interfaces and design-system components",
        "Partner with designers and product managers on interactive frontend workflows",
    ],
    "Backend & APIs": [
        "Design and build scalable backend services, REST or GraphQL APIs, and relational databases",
        "Develop distributed systems, microservices in Go, Python, or Ruby on Rails",
    ],
    "Data & ML": [
        "Build machine learning pipelines, LLM evaluation harnesses, RAG retrieval, and PyTorch models",
        "Develop ETL data pipelines, analytics warehouses, and feature tables",
    ],
    "Systems & Embedded": [
        "Develop low-level embedded firmware in C and C++ for hardware, radar, or real-time control",
        "Evaluate hardware and software interfaces, operating systems, and system integration",
    ],
    "DevTools & Infra": [
        "Build CLI developer tools, CI/CD pipelines, container orchestration, and observability dashboards",
        "Improve cloud deployment automation, Kubernetes autoscaling, and monitoring",
    ],
}

# Curated query bank used alongside JD sentences to fit the sparse-to-dense Ridge projector
QUERY_BANK: list[str] = [
    "React TypeScript frontend student portal",
    "Python backend APIs FastAPI PostgreSQL",
    "Go distributed systems microservices",
    "Ruby on Rails full stack web application",
    "LLM RAG evaluation machine learning PyTorch",
    "embedded C++ firmware hardware real time",
    "developer tools CLI CI CD dashboards",
    "data pipelines SQL analytics ETL",
    "search ranking retrieval relevance",
    "cloud infrastructure AWS Docker Kubernetes",
    "solutions engineering customer API integration",
    "accessibility design systems UI components",
    "radar defense simulation security clearance",
    "software engineer intern summer 2027",
    "new grad software engineer full time",
]


def compute_work_mix(
    sentence_embs: np.ndarray,
    axis_embs: dict[str, np.ndarray],
) -> dict[str, float]:
    """Compute normalized work-mix distribution across the 5 axes from sentence embeddings."""
    if len(sentence_embs) == 0:
        return {k: round(1.0 / len(axis_embs), 3) for k in axis_embs}

    raw_scores: dict[str, float] = {}
    for axis, proto_vecs in axis_embs.items():
        # Max similarity of each sentence to axis prototypes, then take top-3 mean
        sims = sentence_embs @ proto_vecs.T  # (n_sent, n_proto)
        sent_max = sims.max(axis=1)
        top_k = np.sort(sent_max)[-min(3, len(sent_max)) :]
        raw_scores[axis] = float(np.maximum(0.0, top_k.mean()))

    # Softmax-like sharpening so dominant tracks stand out cleanly
    vals = np.array(list(raw_scores.values()), dtype=np.float64)
    exp_vals = np.exp((vals - vals.max()) * 8.0)
    probs = exp_vals / exp_vals.sum()
    return {
        axis: round(float(p), 3)
        for axis, p in zip(raw_scores.keys(), probs)
    }


GENERIC_TERMS = {
    "role", "team", "work", "working", "experience", "skills", "ability",
    "strong", "required", "preferred", "qualifications", "responsibilities",
    "including", "related", "field", "degree", "bachelor", "master", "phd",
    "year", "years", "student", "students", "intern", "internship", "position",
    "opportunity", "opportunities", "company", "join", "help", "support",
    "build", "building", "develop", "developing", "design", "using", "use",
    "new", "great", "equal", "employer", "candidates", "apply", "application",
    "posting", "based", "level", "fast", "paced", "environment", "problems",
    "solutions", "technical", "technology", "technologies", "projects",
}


def extract_resume_keywords(
    model: SentenceTransformer,
    doc_texts: list[str],
    doc_embs_384: np.ndarray,
    top_n: int = 8,
) -> list[list[str]]:
    """Extract top-N diversified resume keywords per listing via MiniLM + TF-IDF + MMR."""
    kw_vec = TfidfVectorizer(
        ngram_range=(1, 2),
        max_features=1200,
        stop_words="english",
        token_pattern=r"(?u)\b[a-zA-Z0-9\+\#\/\-]{2,}\b",
    )
    tfidf_mat = kw_vec.fit_transform(doc_texts)
    terms = kw_vec.get_feature_names_out()

    # Filter candidate vocabulary once and encode with MiniLM
    valid_indices = [
        i
        for i, t in enumerate(terms)
        if not any(part in GENERIC_TERMS for part in t.split())
        and not t.isdigit()
        and len(t) >= 2
    ]
    valid_terms = [terms[i] for i in valid_indices]
    term_embs = np.asarray(
        model.encode(valid_terms, normalize_embeddings=True), dtype=np.float32
    )
    term_sim_mat = term_embs @ term_embs.T  # (n_valid, n_valid)

    results: list[list[str]] = []
    for doc_idx in range(len(doc_texts)):
        row = tfidf_mat[doc_idx].toarray().ravel()
        # Score candidates present in this document
        candidates: list[tuple[int, float]] = []
        for local_i, vocab_i in enumerate(valid_indices):
            tfidf_val = float(row[vocab_i])
            if tfidf_val <= 0:
                continue
            doc_sim = float(term_embs[local_i] @ doc_embs_384[doc_idx])
            score = 0.65 * doc_sim + 0.35 * min(1.0, tfidf_val * 2.5)
            candidates.append((local_i, score))

        candidates.sort(key=lambda x: x[1], reverse=True)
        pool = candidates[:28]

        # Maximal Marginal Relevance (MMR) for diverse, non-overlapping keywords
        selected_local: list[int] = []
        selected_terms: list[str] = []
        lam = 0.72

        while pool and len(selected_terms) < top_n:
            best_pos = 0
            best_mmr = -1e9
            for pos, (cand_i, rel_score) in enumerate(pool):
                cand_term = valid_terms[cand_i]
                # Skip substring overlap with already selected terms
                if any(
                    cand_term in s or s in cand_term
                    for s in selected_terms
                ):
                    continue
                if not selected_local:
                    mmr = rel_score
                else:
                    max_red = max(float(term_sim_mat[cand_i, s_i]) for s_i in selected_local)
                    mmr = lam * rel_score - (1.0 - lam) * max_red
                if mmr > best_mmr:
                    best_mmr = mmr
                    best_pos = pos

            if best_mmr < -1e8:
                break
            chosen_i, _ = pool.pop(best_pos)
            selected_local.append(chosen_i)
            selected_terms.append(valid_terms[chosen_i])

        results.append(selected_terms)

    return results


def main() -> None:
    root = Path(__file__).resolve().parent
    raw_path = root / "raw_listings.json"
    out_path = root.parent / "web" / "src" / "data" / "index.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    with raw_path.open("r", encoding="utf-8") as f:
        raw_listings: list[dict[str, Any]] = json.load(f)

    print(f"Loading {MODEL_NAME}...")
    model = SentenceTransformer(MODEL_NAME)

    # Encode axis prototypes
    axis_embs: dict[str, np.ndarray] = {}
    for axis, protos in WORK_AXES.items():
        vecs = model.encode(protos, normalize_embeddings=True)
        axis_embs[axis] = np.asarray(vecs, dtype=np.float32)

    all_sentences: list[str] = []
    processed: list[dict[str, Any]] = []

    for item in raw_listings:
        extracted = extract_constraints(item)
        sentences = extracted["sentences"]
        all_sentences.extend(sentences)
        processed.append({**item, **extracted})

    # Encode all listing full texts and all individual sentences
    doc_texts = [
        f"{p['title']} at {p['company']}. {p['description']}" for p in processed
    ]
    doc_embs_384 = np.asarray(
        model.encode(doc_texts, normalize_embeddings=True), dtype=np.float32
    )
    sent_embs_384 = np.asarray(
        model.encode(all_sentences, normalize_embeddings=True), dtype=np.float32
    )
    query_embs_384 = np.asarray(
        model.encode(QUERY_BANK, normalize_embeddings=True), dtype=np.float32
    )

    print("Extracting diversified ML resume keywords per listing...")
    all_resume_keywords = extract_resume_keywords(model, doc_texts, doc_embs_384, top_n=8)

    # Fit PCA (384 -> 128) on combined corpus embeddings for compact browser vectors
    combined_384 = np.vstack([doc_embs_384, sent_embs_384, query_embs_384])
    pca = PCA(n_components=min(PCA_DIMS, combined_384.shape[0]), random_state=42)
    pca.fit(combined_384)
    explained = float(pca.explained_variance_ratio_.sum())
    print(f"PCA {doc_embs_384.shape[1]} -> {pca.n_components_} dims (explained variance: {explained:.3f})")

    def project_and_norm(vecs: np.ndarray) -> np.ndarray:
        proj = pca.transform(vecs)
        norms = np.linalg.norm(proj, axis=1, keepdims=True) + 1e-9
        return (proj / norms).astype(np.float32)

    doc_embs_128 = project_and_norm(doc_embs_384)
    sent_embs_128 = project_and_norm(sent_embs_384)
    query_embs_128 = project_and_norm(query_embs_384)

    # Fit Sparse-to-Dense Ridge Projector: TF-IDF (unigrams+bigrams) -> 128-d semantic space
    train_texts = doc_texts + all_sentences + QUERY_BANK
    train_targets = np.vstack([doc_embs_128, sent_embs_128, query_embs_128])

    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2),
        max_features=900,
        sublinear_tf=True,
        stop_words="english",
        token_pattern=r"(?u)\b[a-zA-Z0-9\+\#]{2,}\b",
    )
    X_sparse = vectorizer.fit_transform(train_texts)
    ridge = Ridge(alpha=1.0, random_state=42)
    ridge.fit(X_sparse, train_targets)

    vocab = vectorizer.get_feature_names_out().tolist()
    idf = vectorizer.idf_.tolist()
    # Weight matrix shape: (vocab_size, 128), rounded to 4 decimals for compact JSON
    W = np.round(ridge.coef_.T, 4).tolist()
    intercept = np.round(ridge.intercept_, 4).tolist()

    # Assemble exported listings
    exported_listings: list[dict[str, Any]] = []
    sent_cursor = 0
    for idx, p in enumerate(processed):
        n_sent = len(p["sentences"])
        s_384 = sent_embs_384[sent_cursor : sent_cursor + n_sent]
        s_128 = sent_embs_128[sent_cursor : sent_cursor + n_sent]
        sent_cursor += n_sent

        work_mix = compute_work_mix(s_384, axis_embs)
        top_tags = [
            axis
            for axis, score in sorted(work_mix.items(), key=lambda kv: kv[1], reverse=True)
            if score >= 0.18
        ][:2]

        exported_listings.append(
            {
                "id": p["id"],
                "source": p["source"],
                "url": p["url"],
                "company": p["company"],
                "industry": p["industry"],
                "title": p["title"],
                "job_type": p["job_type"],
                "employment_type": p["employment_type"],
                "work_mode": p["work_mode"],
                "locations": p["locations"],
                "pay_display": p["pay_display"],
                "pay_min_hourly": p["pay_min_hourly"],
                "pay_max_hourly": p["pay_max_hourly"],
                "dates": p["dates"],
                "deadline": p["deadline"],
                "posted_at": p.get("posted_at", "Posted recently"),
                "is_recent": bool(p.get("is_recent", False)),
                "posted_days_ago": int(p.get("posted_days_ago", 30)),
                "handshake_badge": p["handshake_badge"],
                "header_work_auth": p["header_work_auth"],
                "description": p["description"],
                "constraints": {
                    "degree_levels": p["degree_levels"],
                    "degree_evidence": p["degree_evidence"],
                    "grad_window": p["grad_window"],
                    "grad_evidence": p["grad_evidence"],
                    "auth_status": p["auth_status"],
                    "auth_evidence": p["auth_evidence"],
                    "clearance_required": p["clearance_required"],
                    "discrepancies": p["discrepancies"],
                },
                "work_mix": work_mix,
                "work_tags": top_tags,
                "resume_keywords": all_resume_keywords[idx],
                "doc_embedding": np.round(doc_embs_128[idx], 4).tolist(),
                "sentences": [
                    {
                        "text": s_text,
                        "embedding": np.round(s_128[s_i], 4).tolist(),
                    }
                    for s_i, s_text in enumerate(p["sentences"])
                ],
            }
        )

    payload = {
        "meta": {
            "model": MODEL_NAME,
            "pca_dims": int(pca.n_components_),
            "pca_explained_variance": round(explained, 4),
            "vocab_size": len(vocab),
            "listing_count": len(exported_listings),
            "work_axes": list(WORK_AXES.keys()),
        },
        "projector": {
            "vocab": vocab,
            "idf": [round(float(x), 4) for x in idf],
            "weights": W,
            "intercept": intercept,
        },
        "listings": exported_listings,
    }

    with out_path.open("w", encoding="utf-8") as f:
        json.dump(payload, f)

    size_kb = out_path.stat().st_size / 1024.0
    print(f"Exported {len(exported_listings)} listings to {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
