"""Offline evaluation of BM25, Projected-Dense, and Hybrid RRF retrieval + constraint auditing."""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

import numpy as np
from rank_bm25 import BM25Okapi


EVAL_QUERIES: list[dict[str, Any]] = [
    {
        "query": "React TypeScript student-facing web product",
        "relevant": ["hs-12243430", "hs-12156342", "ashby-5e0ad7cf"],
    },
    {
        "query": "Python backend APIs distributed systems PostgreSQL",
        "relevant": ["hs-12156342", "hs-11730261", "ashby-0c8bf209"],
    },
    {
        "query": "LLM post-training evaluation coding machine learning",
        "relevant": ["hs-12275208", "ashby-5fd7dcf2", "ashby-fb47a304", "ashby-08651bf1"],
    },
    {
        "query": "embedded C++ firmware hardware real-time",
        "relevant": ["hs-12300688", "hs-12123215", "hs-11350142"],
    },
    {
        "query": "analytics engineering data pipelines SQL",
        "relevant": ["ashby-eb3b47f7", "hs-12123215", "hs-12156342"],
    },
    {
        "query": "forward deployed engineer enterprise AI",
        "relevant": ["ashby-c91b7ebf", "ashby-e2625047"],
    },
]


def tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9\+\#]+", text.lower())


def project_query(query: str, projector: dict[str, Any]) -> np.ndarray:
    vocab: list[str] = projector["vocab"]
    idf: list[float] = projector["idf"]
    weights = np.asarray(projector["weights"], dtype=np.float32)
    intercept = np.asarray(projector["intercept"], dtype=np.float32)

    vocab_idx = {term: i for i, term in enumerate(vocab)}
    tokens = tokenize(query)
    terms = list(tokens) + [f"{tokens[i]} {tokens[i + 1]}" for i in range(len(tokens) - 1)]

    tf_counts: dict[int, float] = {}
    for term in terms:
        if term in vocab_idx:
            idx = vocab_idx[term]
            tf_counts[idx] = tf_counts.get(idx, 0.0) + 1.0

    vec = np.zeros(len(vocab), dtype=np.float32)
    for idx, cnt in tf_counts.items():
        vec[idx] = (1.0 + math.log(cnt)) * idf[idx]

    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec /= norm

    proj = vec @ weights + intercept
    p_norm = float(np.linalg.norm(proj))
    if p_norm > 0:
        proj /= p_norm
    return proj


def metrics_at_k(ranked_ids: list[str], relevant: set[str], k: int = 5) -> dict[str, float]:
    top_k = ranked_ids[:k]
    hits = [1.0 if doc_id in relevant else 0.0 for doc_id in top_k]

    mrr = 0.0
    for i, h in enumerate(hits):
        if h > 0:
            mrr = 1.0 / (i + 1)
            break

    recall = sum(hits) / max(1, len(relevant))
    dcg = sum(h / math.log2(i + 2) for i, h in enumerate(hits))
    ideal_hits = min(len(relevant), k)
    idcg = sum(1.0 / math.log2(i + 2) for i in range(ideal_hits))
    ndcg = dcg / idcg if idcg > 0 else 0.0

    return {"mrr@5": mrr, "recall@5": recall, "ndcg@5": ndcg}


def rrf_fuse(rank_a: list[str], rank_b: list[str], k_rrf: int = 20) -> list[str]:
    scores: dict[str, float] = {}
    for idx, doc_id in enumerate(rank_a):
        scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k_rrf + idx + 1)
    for idx, doc_id in enumerate(rank_b):
        scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k_rrf + idx + 1)
    return [doc_id for doc_id, _ in sorted(scores.items(), key=lambda kv: kv[1], reverse=True)]


def main() -> None:
    root = Path(__file__).resolve().parent
    index_path = root.parent / "web" / "src" / "data" / "index.json"
    eval_out_pipeline = root / "eval_results.json"
    eval_out_web = root.parent / "web" / "src" / "data" / "eval.json"

    with index_path.open("r", encoding="utf-8") as f:
        index = json.load(f)

    listings = index["listings"]
    projector = index["projector"]

    corpus_tokens = [
        tokenize(f"{item['title']} {item['company']} {item['description']}")
        for item in listings
    ]
    bm25 = BM25Okapi(corpus_tokens)
    doc_ids = [item["id"] for item in listings]
    doc_embs = np.asarray([item["doc_embedding"] for item in listings], dtype=np.float32)

    agg: dict[str, list[dict[str, float]]] = {
        "bm25": [],
        "dense_projected": [],
        "hybrid_rrf": [],
    }

    for case in EVAL_QUERIES:
        q = case["query"]
        rel = set(case["relevant"])

        bm25_scores = bm25.get_scores(tokenize(q))
        bm25_ranked = [doc_ids[i] for i in np.argsort(bm25_scores)[::-1]]

        q_vec = project_query(q, projector)
        dense_scores = doc_embs @ q_vec
        dense_ranked = [doc_ids[i] for i in np.argsort(dense_scores)[::-1]]

        hybrid_ranked = rrf_fuse(bm25_ranked, dense_ranked)

        agg["bm25"].append(metrics_at_k(bm25_ranked, rel, 5))
        agg["dense_projected"].append(metrics_at_k(dense_ranked, rel, 5))
        agg["hybrid_rrf"].append(metrics_at_k(hybrid_ranked, rel, 5))

    summary: dict[str, dict[str, float]] = {}
    for method, rows in agg.items():
        summary[method] = {
            metric: round(sum(r[metric] for r in rows) / len(rows), 4)
            for metric in ["mrr@5", "recall@5", "ndcg@5"]
        }

    real_listings = [l for l in listings if l["source"] == "handshake_real"]
    flagged_discrepancies = [
        {
            "id": l["id"],
            "company": l["company"],
            "title": l["title"],
            "discrepancies": l["constraints"]["discrepancies"],
        }
        for l in real_listings
        if l["constraints"]["discrepancies"]
    ]

    result = {
        "query_count": len(EVAL_QUERIES),
        "listing_count": len(listings),
        "real_listing_count": len(real_listings),
        "retrieval_metrics": summary,
        "badge_discrepancies_detected": len(flagged_discrepancies),
        "flagged_examples": flagged_discrepancies,
    }

    for path in (eval_out_pipeline, eval_out_web):
        with path.open("w", encoding="utf-8") as f:
            json.dump(result, f, indent=2)

    print("Evaluation summary:")
    print(json.dumps(summary, indent=2))
    print(f"Badge discrepancies detected on real listings: {len(flagged_discrepancies)} / {len(real_listings)}")


if __name__ == "__main__":
    main()
