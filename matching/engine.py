"""ResumeCraft v1. All computations use the supplied month, never an implicit clock."""
import re
from functools import lru_cache

from job import Job, parse_job
from skills import skills, supported

WEIGHTS = {"Required skills": 30, "Applied experience and projects": 25,
           "Responsibility alignment": 15, "Preferred skills": 10,
           "Seniority": 10, "Education": 5, "Structured resume quality": 5}


def joined(row, *keys):
    return " ".join(str(row.get(k) or "").strip() for k in keys).strip()


def month(value):
    if not isinstance(value, str) or not re.fullmatch(r"(?:19|20)\d\d-(?:0[1-9]|1[0-2])", value):
        return None
    return int(value[:4]) * 12 + int(value[-2:])


def duration(rows, scope, as_of):
    months = set()
    for row in rows:
        if supported(scope, skills(joined(row, "position", "description"))) != scope:
            continue
        start = month(row.get("start_date"))
        end = as_of if row.get("is_current") else month(row.get("end_date"))
        if start is not None and end is not None and start <= end:
            months.update(range(start, min(end, as_of) + 1))
    return len(months)


def health(resume):
    checks = [
        (resume["hasName"], "Name", "Add your full name."),
        (resume["hasContact"], "Contact", "Add an email address or phone number."),
        (bool(resume["skills"]), "Skills", "Add a structured skills list."),
        (bool(resume["education"]), "Education", "Add education details if applicable."),
        (bool(resume["evidence"]), "Experience or projects", "Describe a project or a role."),
        (bool(resume["summary"]), "Summary", "Add a concise professional summary."),
    ]
    return round(100 * sum(bool(ok) for ok, _, _ in checks) / len(checks)), checks


def degree_level(text):
    for level, pattern in [(3, r"\bph\.?d\b"), (2, r"\b(master|m\.?tech|m\.?sc|mca)\b"),
                           (1, r"\b(bachelor|b\.?tech|b\.?e|b\.?sc|bca|bs|ba|beng)\b")]:
        if re.search(pattern, text, re.I):
            return level
    return 0


def minimum_degree(requirements):
    """Resolve degree alternatives without splitting unrelated commas or conjunctions."""
    levels = []
    for requirement in requirements:
        options = re.split(r"\bor\b|/", requirement, flags=re.I)
        for index, option in enumerate(options):
            # A list like "Bachelor's, Master's, or PhD" leaves two degrees
            # together before "or". Only expand a list ending in a degree.
            entries = option.rstrip(" ,").split(",")
            if (index + 1 < len(options) and degree_level(options[index + 1])
                    and all(degree_level(entry) for entry in entries)):
                levels.extend(degree_level(entry) for entry in entries)
            else:
                levels.append(degree_level(option))
    return min(filter(bool, levels), default=0)


def score(resume, job: Job | None, as_of, encode):
    quality, checks = health(resume)
    evidence = resume["evidence"]
    tags = skills(" ".join([*resume["skills"], resume["summary"], *evidence]))
    applied = set().union(*(skills(row) for row in evidence))
    eligibility = list(job.rules) if job else []
    advice = [tip for ok, _, tip in checks if not ok]
    report = dict(id=resume["id"], title=resume["title"], score=None, quality=quality,
                  eligibility=eligibility, advice=advice, factors=[], responsibilities=[],
                  missing=[], matched=[], preferredMissing=[], preferredMatched=[],
                  evidence=[], reason="", recommendation="Review manually")
    if not job:
        report["factors"] = [dict(label=label, score=100 if ok else 0, weight=1,
                                  reason="Present" if ok else tip) for ok, label, tip in checks]
        report["score"] = quality
        report["recommendation"] = "Review missing sections" if advice else "All checked sections present"
        return report

    if job.education and not resume["education"]:
        eligibility.append("Education evidence missing. " + job.education[0])
    for minimum, scope, original in job.years:
        count = duration(resume["experience"], scope, as_of)
        if count < minimum * 12:
            topic = " and ".join(sorted(scope)) or "experience"
            eligibility.append(f"Needs confirmation: {minimum}+ years of {topic}. Found {count} documented months. {original}")
    if job.reason:
        report["reason"] = job.reason
        return report
    if not tags and not evidence:
        report["reason"] = "No usable skills or project evidence. Complete this resume before matching."
        return report

    targets = job.required | job.preferred
    tags = supported(targets, tags)
    applied = supported(targets, applied)

    def factor(label, value, reason):
        report["factors"].append(dict(label=label, score=None if value is None else round(value, 1),
                                      weight=WEIGHTS[label], reason=reason))

    def coverage(label, wanted, available, empty):
        if not wanted:
            factor(label, None, empty)
            return
        found = wanted & available
        factor(label, 100 * len(found) / len(wanted),
               f"{len(found)} of {len(wanted)} supported. " + (", ".join(sorted(found)) or "No direct evidence."))

    report["matched"] = sorted(job.required & tags)
    report["missing"] = sorted(job.required - tags)
    report["preferredMatched"] = sorted(job.preferred & tags)
    report["preferredMissing"] = sorted(job.preferred - tags)
    coverage("Required skills", job.required, tags, "No explicit required technologies detected.")
    wanted = job.required or job.preferred
    coverage("Applied experience and projects", wanted, applied, "No target technologies.")
    for row in evidence:
        demonstrated = sorted(supported(wanted, skills(row)))
        if demonstrated:
            report["evidence"].append(dict(text=row[:360], skills=demonstrated))

    if not job.tasks or encode is None:
        factor("Responsibility alignment", None, "No duties extracted." if not job.tasks else "Local model unavailable.")
    elif not evidence:
        factor("Responsibility alignment", 0, "No project or work examples to compare.")
    else:
        vectors = [encode(row) for row in evidence]
        for task in job.tasks:
            target = encode(task)
            similarities = [float(target @ vector) for vector in vectors]
            best = max(similarities)
            report["responsibilities"].append(dict(task=task, text=evidence[similarities.index(best)][:360],
                                                     similarity=round(max(0.0, min(1.0, best)), 4)))
        value = 100 * sum(pair["similarity"] for pair in report["responsibilities"]) / len(job.tasks)
        factor("Responsibility alignment", value, "Mean best cosine similarity, clipped to 0–1. Similarity is not proof of experience.")
    coverage("Preferred skills", job.preferred, tags, "No preferred technologies detected.")

    ratios = []
    descriptions = []
    for minimum, scope, _ in job.years:
        count = duration(resume["experience"], scope, as_of)
        label = " and ".join(sorted(scope)) or "overall"
        descriptions.append(f"{label}: {count} of {minimum * 12} months documented")
        ratios.append(min(1, count / (minimum * 12)))
    factor("Seniority", 100 * min(ratios) if ratios else None,
           "; ".join(descriptions) or "No minimum years extracted.")

    degree = degree_level(" ".join(resume["education"]))
    minimum = minimum_degree(job.education)
    level = None
    education_reason = "No degree requirement extracted."
    if job.education:
        education_reason = " ".join(job.education)
        if minimum and degree:
            level = 100 if degree >= minimum else 0
            education_reason += " Compared degree level only. Confirm subject and completion."
        if level != 100 and resume["education"]:
            eligibility.append("Verify education or equivalent experience. " + education_reason)
    factor("Education", level, education_reason)
    factor("Structured resume quality", quality, "Present: " + ", ".join(label for ok, label, _ in checks if ok))
    if report["missing"]:
        advice.append("Add evidence only if accurate for " + ", ".join(report["missing"]) + ".")
    unsupported = sorted((tags & wanted) - applied)
    if unsupported:
        advice.append("Show how you used " + ", ".join(unsupported) + " in experience or projects.")
    if job.tasks and not evidence:
        advice.append("Add work examples tied to the listed responsibilities.")
    active = [row for row in report["factors"] if row["score"] is not None]
    total = sum(row["weight"] for row in active)
    report["score"] = round(sum(row["weight"] * row["score"] for row in active) / total, 1)
    if eligibility:
        report["recommendation"] = "Verify eligibility first"
    elif not job.required:
        report["recommendation"] = "Confirm mandatory qualifications"
    elif report["missing"]:
        report["recommendation"] = "Review required skill gaps"
    elif report["score"] >= 75:
        report["recommendation"] = "Consider applying"
    else:
        report["recommendation"] = "Review evidence before applying"
    return report


def analyze(mode, resumes, description, as_of, encoder):
    job = None if mode == "health" else parse_job(description)
    # Only reuse vectors inside this request. No cross-account text cache.
    encode = lru_cache(maxsize=600)(encoder) if encoder and job and job.tasks else None
    reports = [score(row, job, month(as_of), encode) for row in resumes]
    if mode == "rank":
        reports.sort(key=lambda row: (row["score"] is None, -(row["score"] or 0), row["title"].casefold(), row["id"]))
    delta = None
    if mode == "compare" and all(row["score"] is not None for row in reports):
        delta = round(reports[1]["score"] - reports[0]["score"], 1)
    return dict(mode=mode, version="1.1", asOf=as_of, reports=reports, delta=delta,
                model="all-MiniLM-L6-v2 · CPU" if any(row["responsibilities"] for row in reports) else "Rules only",
                warnings=job.warnings if job else [], tasks=job.tasks if job else [])
