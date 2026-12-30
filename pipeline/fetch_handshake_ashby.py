"""Fetch live Handshake & Handshake AI job postings from Handshake's public Ashby API."""

from __future__ import annotations

import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ASHBY_URL = "https://api.ashbyhq.com/posting-api/job-board/handshake"

PORTAL_POSTED_MAP: dict[str, tuple[str, bool, int]] = {
    "hs-12243430": ("Posted 1 week ago", True, 7),
    "hs-12300688": ("Posted 1 day ago", True, 1),
    "hs-12275208": ("Posted 1 week ago", True, 7),
    "hs-12156342": ("Posted 3 weeks ago", False, 21),
    "hs-12123215": ("Posted 3 weeks ago", False, 21),
    "hs-11350142": ("Posted 4 months ago", False, 120),
    "hs-11730261": ("Posted 2 months ago", False, 60),
}


def format_published_at(iso_str: str | None) -> tuple[str, bool, int]:
    if not iso_str:
        return ("Posted recently", True, 7)
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        days = max(0, (datetime.now(timezone.utc) - dt).days)
        is_recent = days <= 14
        if days == 0:
            return ("Posted today", True, 0)
        if days == 1:
            return ("Posted 1 day ago", True, 1)
        if days < 14:
            return (f"Posted {days} days ago", True, days)
        weeks = days // 7
        if weeks < 8:
            return (f"Posted {weeks} week{'s' if weeks > 1 else ''} ago", False, days)
        months = max(1, days // 30)
        return (f"Posted {months} month{'s' if months > 1 else ''} ago", False, days)
    except ValueError:
        return ("Posted recently", True, 7)

TECH_KEYWORDS = (
    "engineer",
    "ai",
    "ml",
    "data",
    "intern",
    "technical",
    "coding",
    "research",
    "trainer",
    "post-training",
    "analytics",
    "software",
)


def map_ashby_job(job: dict[str, Any]) -> dict[str, Any]:
    title = job.get("title", "Untitled Role").strip()
    dept = job.get("department") or "Handshake AI"
    loc = job.get("location") or "San Francisco, CA"
    is_remote = bool(job.get("isRemote"))
    work_mode = "Remote" if is_remote or "remote" in loc.lower() else "Hybrid"

    emp_raw = (job.get("employmentType") or "FullTime").lower()
    if "intern" in title.lower() or "intern" in emp_raw:
        job_type = "Internship"
    else:
        job_type = "Full-time Job"

    comp_summary = ""
    comp = job.get("compensation") or {}
    if isinstance(comp, dict) and comp.get("compensationTierSummary"):
        comp_summary = str(comp["compensationTierSummary"])

    desc = (job.get("descriptionPlain") or "").strip()
    # Keep description concise (first ~2800 chars) to avoid bloated JSON while preserving all requirements
    if len(desc) > 2800:
        desc = desc[:2800].rsplit("\n", 1)[0]

    posted_at, is_recent, posted_days_ago = format_published_at(job.get("publishedAt"))

    return {
        "id": f"ashby-{str(job['id'])[:8]}",
        "source": "handshake_ashby",
        "url": job.get("jobUrl") or "https://jobs.ashbyhq.com/handshake",
        "company": f"Handshake ({dept})",
        "industry": dept,
        "title": title,
        "job_type": job_type,
        "employment_type": "Contract" if "contract" in emp_raw else "Full-time",
        "work_mode": work_mode,
        "locations": [loc],
        "pay_display": comp_summary or "See posting",
        "pay_min_hourly": None,
        "pay_max_hourly": None,
        "dates": "2027 / Open",
        "deadline": "Rolling",
        "posted_at": posted_at,
        "is_recent": is_recent,
        "posted_days_ago": posted_days_ago,
        "handshake_badge": {
            "status": "External Ashby posting (no student badge)",
            "matched_items": [],
        },
        "header_work_auth": "See job description",
        "description": desc,
    }


def main() -> None:
    root = Path(__file__).resolve().parent
    raw_path = root / "raw_listings.json"

    with raw_path.open("r", encoding="utf-8") as f:
        existing: list[dict[str, Any]] = json.load(f)

    # Keep the 7 real student-portal listings pasted by the user
    portal_real = []
    for item in existing:
        if item.get("source") == "handshake_real":
            posted_at, is_recent, posted_days_ago = PORTAL_POSTED_MAP.get(
                item["id"], ("Posted recently", True, 7)
            )
            portal_real.append(
                {
                    **item,
                    "posted_at": posted_at,
                    "is_recent": is_recent,
                    "posted_days_ago": posted_days_ago,
                }
            )

    req = urllib.request.Request(ASHBY_URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    ashby_jobs = payload.get("jobs", [])

    # Score by technical/AI relevance so we surface the strongest AI/SWE roles
    def relevance_key(j: dict[str, Any]) -> tuple[int, int]:
        t = j.get("title", "").lower()
        dept = j.get("department", "")
        kw_hits = sum(1 for kw in TECH_KEYWORDS if kw in t)
        is_hs_ai = 1 if dept in ("Handshake AI", "AI Trainer", "Enterprise") else 0
        return (is_hs_ai, kw_hits)

    filtered = [
        j for j in ashby_jobs
        if j.get("isListed", True) and relevance_key(j)[1] > 0 and j.get("descriptionPlain")
    ]
    filtered.sort(key=relevance_key, reverse=True)
    selected = [map_ashby_job(j) for j in filtered[:25]]

    combined = portal_real + selected
    with raw_path.open("w", encoding="utf-8") as f:
        json.dump(combined, f, indent=2)

    print(
        f"Saved {len(combined)} real listings "
        f"({len(portal_real)} student-portal + {len(selected)} live Handshake Ashby roles)"
    )


if __name__ == "__main__":
    main()
