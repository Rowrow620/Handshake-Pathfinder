"""Structured constraint and badge-discrepancy extraction for job listings."""

from __future__ import annotations

import re
from typing import Any


def split_sentences(text: str) -> list[str]:
    """Split job description text into clean, non-empty sentences/bullets."""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    sentences: list[str] = []
    for line in lines:
        cleaned = re.sub(r"^[\*\-\u2022]\s*", "", line).strip()
        # Split on sentence-ending punctuation followed by whitespace + capital/digit
        parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", cleaned)
        for part in parts:
            s = part.strip()
            if len(s) >= 15 and not s.endswith(":"):
                sentences.append(s)
    return sentences


def _find_evidence(sentences: list[str], patterns: list[str]) -> str | None:
    for s in sentences:
        low = s.lower()
        for pat in patterns:
            if re.search(pat, low):
                return s
    return None


def extract_constraints(listing: dict[str, Any]) -> dict[str, Any]:
    """Extract hard constraints, evidence quotes, and Handshake badge discrepancies."""
    text = listing["description"]
    low = text.lower()
    header_auth = listing.get("header_work_auth", "").lower()
    sentences = split_sentences(text)

    # 1. Degree level extraction
    mentions_bachelor = bool(re.search(r"\b(bachelor'?s?|undergraduate|bs|b\.s\.)\b", low))
    mentions_master = bool(re.search(r"\b(master'?s?|graduate|ms|m\.s\.)\b", low))
    mentions_phd = bool(re.search(r"\b(phd|ph\.d\.|doctorate)\b", low))

    strict_undergrad_ev = _find_evidence(
        sentences,
        [
            r"currently enrolled in an undergraduate",
            r"third or fourth year of a relevant bachelor",
            r"undergraduate bachelor'?s program",
            r"pursuing a bachelor'?s degree",
        ],
    )

    degree_levels: list[str] = []
    if mentions_bachelor:
        degree_levels.append("Bachelors")
    if mentions_master and not (strict_undergrad_ev and not re.search(r"bachelor'?s?\s+or\s+master'?s?|master'?s?\s+or\s+bachelor'?s?|bs\s+or\s+ms|master'?s?\s+degree", low)):
        degree_levels.append("Masters")
    if mentions_phd:
        degree_levels.append("PhD")
    if not degree_levels:
        degree_levels = ["Bachelors", "Masters"]

    degree_evidence = _find_evidence(
        sentences,
        [r"bachelor", r"master", r"undergraduate", r"phd", r"enrolled in"],
    )

    # 2. Graduation window extraction
    grad_window: str | None = None
    grad_evidence = _find_evidence(
        sentences,
        [r"graduat", r"spring 2027", r"2028", r"recent graduate", r"third or fourth year"],
    )
    if re.search(r"spring 2027\s*(?:and|to|-)\s*spring 2028", low):
        grad_window = "Spring 2027 - Spring 2028"
    elif re.search(r"december 2027\s*(?:and|to|-)\s*june 2028", low):
        grad_window = "Dec 2027 - Jun 2028"
    elif "graduating in 2028" in low:
        grad_window = "2028"
    elif "recent graduate" in low or "0-2 years" in low:
        grad_window = "Recent Grad (0-2 yrs)"

    # 3. Work authorization / sponsorship / citizenship
    clearance_required = bool(re.search(r"security clearance", low))
    citizenship_ev = _find_evidence(
        sentences,
        [r"u\.?s\.?\s+citizenship", r"us citizens", r"security clearance"],
    )
    no_sponsor_ev = _find_evidence(
        sentences,
        [
            r"must not require sponsorship",
            r"without current or future sponsorship",
            r"no sponsorship",
        ],
    )
    sponsor_ok_ev = _find_evidence(
        sentences,
        [r"visa sponsorship available", r"eligible for visa sponsorship", r"cpt", r"opt"],
    )

    if clearance_required or re.search(r"\bu\.?s\.?\s+citizenship\b", low):
        auth_status = "us_citizen_or_clearance"
        auth_evidence = citizenship_ev or listing.get("header_work_auth", "")
    elif "keeps some of its jobs for us citizens" in low or "unknown" in header_auth:
        auth_status = "ambiguous_citizenship"
        auth_evidence = citizenship_ev or listing.get("header_work_auth", "")
    elif "no sponsorship" in header_auth or no_sponsor_ev:
        auth_status = "no_sponsorship"
        auth_evidence = no_sponsor_ev or listing.get("header_work_auth", "")
    elif "visa sponsorship" in header_auth or "opt" in header_auth or "cpt" in header_auth or sponsor_ok_ev:
        auth_status = "sponsorship_or_cpt_ok"
        auth_evidence = sponsor_ok_ev or listing.get("header_work_auth", "")
    elif "not required" in header_auth:
        auth_status = "auth_not_required"
        auth_evidence = listing.get("header_work_auth", "")
    else:
        auth_status = "us_work_auth_required"
        auth_evidence = listing.get("header_work_auth", "")

    # 4. Handshake badge discrepancy audit (for a Masters CS student needing/checking details)
    badge = listing.get("handshake_badge", {})
    badge_status = badge.get("status", "")
    badge_items = [item.lower() for item in badge.get("matched_items", [])]
    discrepancies: list[dict[str, str]] = []

    if "match all qualifications" in badge_status.lower():
        if "Masters" not in degree_levels:
            discrepancies.append(
                {
                    "field": "Degree Level",
                    "badge_claim": badge_status + (f" ({', '.join(badge.get('matched_items', []))})" if badge_items else ""),
                    "jd_reality": degree_evidence or "Posting specifies undergraduate / Bachelor's enrollment only.",
                }
            )
        if auth_status == "us_citizen_or_clearance":
            discrepancies.append(
                {
                    "field": "Citizenship / Clearance",
                    "badge_claim": badge_status,
                    "jd_reality": auth_evidence or "Requires U.S. citizenship and security clearance.",
                }
            )
        elif auth_status == "ambiguous_citizenship":
            discrepancies.append(
                {
                    "field": "Work Authorization",
                    "badge_claim": badge_status,
                    "jd_reality": auth_evidence or "Employer restricts some roles to U.S. citizens.",
                }
            )
        elif auth_status == "no_sponsorship":
            discrepancies.append(
                {
                    "field": "Sponsorship",
                    "badge_claim": badge_status,
                    "jd_reality": auth_evidence or "Candidates must not require sponsorship now or in the future.",
                }
            )

    return {
        "degree_levels": degree_levels,
        "degree_evidence": degree_evidence,
        "grad_window": grad_window,
        "grad_evidence": grad_evidence,
        "auth_status": auth_status,
        "auth_evidence": auth_evidence,
        "clearance_required": clearance_required,
        "discrepancies": discrepancies,
        "sentences": sentences,
    }
