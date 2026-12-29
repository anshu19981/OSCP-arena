#!/usr/bin/env python3
"""Build the 532-question OSCP Arena bank from curated scenario facts.

Every fact produces two different scenario-based questions:
  A. identify -> given a field situation, choose the best term/tool/command
  B. decide   -> given a follow-up situation, choose the best action/takeaway

All questions are grounded in OSCP+ exam scope as of late 2026 and exclude
out-of-scope topics such as buffer overflows, cloud, client-side/phishing,
and prohibited spoofing/poisoning techniques.

Run: python3 tools/generate_questions.py
"""
from __future__ import annotations

import json
import random
import sys
from collections import Counter
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
ROOT = TOOLS_DIR.parent
sys.path.insert(0, str(TOOLS_DIR))

from facts import ad, linux, password, pivot, recon, reporting, sqli, tooling, web, windows  # noqa: E402

CATEGORY_SPECS = [
    ("recon", "Recon & Enumeration", "Host discovery, Nmap, DNS, SMB/RPC, SNMP, SMTP, and practical web enumeration workflows.", recon, 48),
    ("web", "Web Application Attacks", "XSS, traversal, LFI/RFI, uploads, command injection and filter bypasses, and practical web workflows.", web, 74),
    ("sqli", "SQL Injection", "Manual SQLi techniques, UNION, blind inference, MSSQL command execution, and MySQL file abuse.", sqli, 32),
    ("password", "Password Attacks & Hashes", "Online guessing, hash identification, cracking modes, Kerberos cracking, spraying, and credentials.", password, 52),
    ("linux", "Linux Privilege Escalation", "Sudo, SUID, capabilities, cron, systemd, credentials, NFS, containers, and kernel paths.", linux, 68),
    ("windows", "Windows Privilege Escalation", "Token privileges, service abuse, DLL hijacking, credentials, ACLs, scheduled tasks, and enumeration.", windows, 74),
    ("ad", "Active Directory Attacks", "AD enumeration, Kerberos abuse, ACLs, delegation, and lateral movement.", ad, 90),
    ("pivot", "Pivoting, Tunneling & Port Redirection", "SSH forwarding, SOCKS, proxychains, socat, Chisel, sshuttle, Ligolo-ng, and shell direction.", pivot, 42),
    ("tooling", "Exploits, Tooling & Metasploit", "Public exploit workflow, exploit modification, payloads, and Metasploit exam restrictions.", tooling, 30),
    ("reporting", "Exam Essentials & Reporting", "2026 exam structure, scaled scoring, proof rules, modified-exploit documentation, and report upload.", reporting, 22),
]

TERM_OFFSETS = (1, 5, 11)
ACTION_OFFSETS = (2, 7, 13)
DIFF_MAP = {"e": "easy", "m": "medium", "h": "hard"}


def pick_other(values: list[str], index: int, offsets: tuple[int, ...]) -> list[str]:
    """Pick three distinct values from the same category, nearest-first."""
    total = len(values)
    correct = values[index]
    picked: list[str] = []
    seen_offsets: set[int] = set()
    for offset in list(offsets) + list(range(1, total)):
        offset %= total
        if offset == 0 or offset in seen_offsets:
            continue
        seen_offsets.add(offset)
        candidate = values[(index + offset) % total]
        if candidate == correct or candidate in picked:
            continue
        picked.append(candidate)
        if len(picked) == 3:
            break
    if len(picked) != 3:
        raise ValueError(f"Could not pick 3 distractors for index {index}")
    return picked


def make_question(*, qid, fact_id, category, category_name, difficulty, question, correct, wrongs, explanation):
    rng = random.Random(f"{qid}|{question}")
    options = [correct, *wrongs]
    rng.shuffle(options)
    answer = options.index(correct)
    if len(set(options)) != 4:
        raise ValueError(f"Duplicate option in {qid}: {options}")
    return {
        "id": qid,
        "fact": fact_id,
        "category": category,
        "categoryName": category_name,
        "difficulty": difficulty,
        "type": "scenario",
        "question": question,
        "options": options,
        "answer": answer,
        "explanation": explanation,
    }


def main() -> None:
    categories = []
    questions = []

    for cat_index, (cat_id, cat_name, blurb, module, expected_count) in enumerate(CATEGORY_SPECS):
        facts = getattr(module, "FACTS", None)
        if facts is None:
            raise ValueError(f"{module.__name__} has no FACTS list")
        expected_facts = expected_count // 2
        if expected_count % 2 != 0:
            raise ValueError(f"{cat_id}: expected_count must be even")
        if len(facts) != expected_facts:
            raise ValueError(f"{cat_id}: expected {expected_facts} facts, found {len(facts)}")

        parsed = []
        for row in facts:
            if len(row) != 7:
                raise ValueError(f"{cat_id}: each fact must have 7 fields, got {row!r}")
            fact_id, diff, term, action, stem_a, stem_b, explain = row
            if diff not in DIFF_MAP:
                raise ValueError(f"{cat_id}/{fact_id}: bad difficulty {diff!r}")
            values = (term, action, stem_a, stem_b, explain)
            for field_name, value in zip(("term", "action", "stem_a", "stem_b", "explain"), values):
                if not isinstance(value, str) or not value.strip():
                    raise ValueError(f"{cat_id}/{fact_id}: empty {field_name}")
            if not stem_a.strip().endswith("?") or not stem_b.strip().endswith("?"):
                raise ValueError(f"{cat_id}/{fact_id}: both scenario stems must end with '?'")
            parsed.append(
                (
                    fact_id,
                    DIFF_MAP[diff],
                    term.strip(),
                    action.strip(),
                    stem_a.strip(),
                    stem_b.strip(),
                    explain.strip(),
                )
            )

        if len({p[0] for p in parsed}) != len(parsed):
            raise ValueError(f"{cat_id}: duplicate fact ids")
        if len({p[2] for p in parsed}) != len(parsed):
            raise ValueError(f"{cat_id}: duplicate terms")
        if len({p[3] for p in parsed}) != len(parsed):
            raise ValueError(f"{cat_id}: duplicate actions")
        if len({p[4] for p in parsed}) != len(parsed):
            raise ValueError(f"{cat_id}: duplicate stem_a")
        if len({p[5] for p in parsed}) != len(parsed):
            raise ValueError(f"{cat_id}: duplicate stem_b")

        terms = [p[2] for p in parsed]
        action_options = [f"{p[2]} — {p[3].rstrip('. ')}" for p in parsed]

        for index, (fact_id, difficulty, term, action, stem_a, stem_b, explain) in enumerate(parsed):
            # Scenario A: identify the best term/tool/command/technique.
            q_a = make_question(
                qid=f"{fact_id}-a",
                fact_id=fact_id,
                category=cat_id,
                category_name=cat_name,
                difficulty=difficulty,
                question=stem_a,
                correct=term,
                wrongs=pick_other(terms, index, TERM_OFFSETS),
                explanation=f"Best fit: {term}. {explain}",
            )
            questions.append(q_a)

            # Scenario B: choose the best term + action/conclusion/takeaway.
            answer = action_options[index]
            q_b = make_question(
                qid=f"{fact_id}-b",
                fact_id=fact_id,
                category=cat_id,
                category_name=cat_name,
                difficulty=difficulty,
                question=stem_b,
                correct=answer,
                wrongs=pick_other(action_options, index, ACTION_OFFSETS),
                explanation=f"Best answer: {answer}. {explain}",
            )
            questions.append(q_b)

        categories.append({
            "id": cat_id,
            "name": cat_name,
            "blurb": blurb,
            "count": len(parsed) * 2,
        })

    # ---------------- Validation ----------------
    errors = []
    if len(categories) != 10:
        errors.append(f"Expected 10 categories, got {len(categories)}")
    if len(questions) != 532:
        errors.append(f"Expected 532 questions, got {len(questions)}")

    ids = [q["id"] for q in questions]
    if len(set(ids)) != len(ids):
        errors.append("Duplicate question IDs found")

    stems = [q["question"] for q in questions]
    if len(set(stems)) != len(stems):
        dupes = [s for s, c in Counter(stems).items() if c > 1]
        errors.append(f"Duplicate question stems found: {dupes[:3]}")

    for q in questions:
        opts = q["options"]
        if len(opts) != 4:
            errors.append(f"{q['id']}: expected 4 options, got {len(opts)}")
        if len(set(opts)) != len(opts):
            errors.append(f"{q['id']}: duplicate options")
        if not isinstance(q["answer"], int) or not 0 <= q["answer"] < len(opts):
            errors.append(f"{q['id']}: invalid answer index")
        if q["type"] != "scenario":
            errors.append(f"{q['id']}: expected scenario type, got {q['type']}")
        if not q["explanation"].strip():
            errors.append(f"{q['id']}: empty explanation")

    cat_counts = Counter(q["category"] for q in questions)
    for cat in categories:
        expected = next(spec[4] for spec in CATEGORY_SPECS if spec[0] == cat["id"])
        if cat_counts[cat["id"]] != expected:
            errors.append(f"{cat['id']}: expected {expected} questions, got {cat_counts[cat['id']]}")

    diff_counts = Counter(q["difficulty"] for q in questions)
    if len(diff_counts) != 3 or diff_counts.get("hard", 0) < 28:
        errors.append(f"Difficulty mix looks wrong: {dict(diff_counts)}")

    if errors:
        print("VALIDATION FAILED:")
        for error in errors:
            print(" -", error)
        raise SystemExit(1)

    # ---------------- Output ----------------
    out_path = ROOT / "js" / "questions.js"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    payload = (
        "// Auto-generated by tools/generate_questions.py — do not edit manually.\n"
        "// Unofficial OSCP+ 2026-aligned practice bank; not affiliated with OffSec.\n"
        "// Every question is scenario-based and written for this trainer, not real exam content.\n"
        f"window.OSCP_CATEGORIES = {json.dumps(categories, ensure_ascii=False, indent=2)};\n\n"
        f"window.OSCP_QUESTIONS = {json.dumps(questions, ensure_ascii=False, indent=2)};\n"
    )
    out_path.write_text(payload, encoding="utf-8")

    type_counts = Counter(q["type"] for q in questions)
    answer_dist = Counter(q["answer"] for q in questions)
    print(f"[+] Generated {len(questions)} questions across {len(categories)} categories")
    print(f"    types: {dict(type_counts)}")
    print(f"    difficulty: {dict(diff_counts)}")
    print(f"    answer-index distribution: {dict(sorted(answer_dist.items()))}")
    print(f"    per category: {dict(cat_counts)}")
    print(f"    wrote: {out_path} ({out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
