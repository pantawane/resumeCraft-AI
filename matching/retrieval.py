"""Rank claim indices. The authenticated API owns claim text and approval decisions."""
import re
from functools import lru_cache

from job import parse_job
from skills import skills, supported


def words(text):
    return set(re.findall(r"[\w+#.]{3,}", text.casefold())) - {
        "the", "for", "with", "and", "our", "are", "from", "required", "skills",
        "experience", "preferred", "will", "you", "have", "using", "must", "that",
    }


def retrieve(description, claims, encoder):
    job = parse_job(description)
    if job.reason:
        return {"error": job.reason}
    targets = job.required | job.preferred
    query = " ".join(sorted(targets)) + " " + " ".join(job.tasks)
    terms = words(description)
    rows = []
    for index, text in enumerate(claims):
        matched = supported(targets, skills(text))
        lexical = len(terms & words(text))
        base = 4 * len(matched & job.required) + 2 * len(matched & job.preferred)
        rows.append(dict(index=index, matches=sorted(matched), rank=base + min(lexical, 4) / 4))
    rows.sort(key=lambda row: -row["rank"])
    # Bound CPU and memory on laptops. Never persist or share personal vectors.
    if encoder:
        encode = lru_cache(maxsize=129)(encoder)
        vector = encode(query)
        for row in rows[:128]:
            similarity = float(vector @ encode(claims[row["index"]]))
            row["rank"] += max(0, similarity)
        rows.sort(key=lambda row: -row["rank"])
    return {"rows": [row for row in rows if row["matches"] or row["rank"] >= 0.7],
            "semantic": bool(encoder), "limited": bool(encoder and len(rows) > 128)}
