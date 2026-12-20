"""Extract reviewable requirements from pasted job text. Never fetch a URL."""
import re
from dataclasses import dataclass, field

from skills import requirements, skills

OPTIONAL = re.compile(r"\b(preferred|desirable|bonus|nice[- ]to[- ]have|a plus|good to have|optional)\b", re.I)
REQUIRED = re.compile(r"\b(required|must|mandatory|minimum|basic qualifications|requirements?)\b", re.I)
TASK = re.compile(r"\b(build|develop|design|deliver|write|test|support|maintain|implement|deploy|train|optimize|collaborate|manage|monitor|analy[sz]e|debug|create|integrate|architect|troubleshoot)(?:s|ing)?\b", re.I)
YEARS = re.compile(r"\b(\d{1,2})(?:\s*\+|\s*(?:-|–|to)\s*\d+)?\s*(?:years?|yrs?)\b", re.I)
DEGREE = re.compile(r"\b(bachelor|master|ph\.?d|b\.?tech|b\.?e\.?(?=\s+(?:in|degree))|b\.?sc|m\.?tech|degree|graduate|graduation)\b", re.I)
STUDENT = re.compile(r"\b(currently (?:pursuing|enrolled|studying)|active student|current student|must be enrolled|enrolled in|pursuing (?:a |an )?(?:bachelor|master|degree))\b", re.I)
META = re.compile(r"^(?:company(?: name)?|role|title|location|job id|salary|stipend|ctc|apply link|employment type|last date|deadline)\s*:", re.I)


@dataclass
class Job:
    required: set[str] = field(default_factory=set)
    preferred: set[str] = field(default_factory=set)
    tasks: list[str] = field(default_factory=list)
    years: list[tuple[int, set[str], str]] = field(default_factory=list)
    education: list[str] = field(default_factory=list)
    rules: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    reason: str = ""


def parse_job(text: str) -> Job:
    job = Job()
    text = re.sub(r"https?://\S+", " ", text, flags=re.I)
    text = re.sub(r",\s*(?=(?:preferred|optional|nice to have|required)\s*:)", "\n", text, flags=re.I)
    deadlines = set()
    section = "required"
    for raw in re.split(r"[\n;•]+|(?<=[.!?])\s+", text):
        line = raw.strip(" \t-*–")
        if not line:
            continue
        if re.search(r"deadline|last date|apply by|closing date", line, re.I):
            deadlines.add(line.split(":")[-1].strip().lower())
            continue
        if META.match(line) or re.search(r"\bwe (?:may )?use\b.*\b(?:hiring|recruitment) process\b", line, re.I):
            continue
        head, colon, rest = line.partition(":")
        if len(head.split()) <= 5 and not rest.strip() and not skills(head) and not YEARS.search(head) and not DEGREE.search(head):
            if OPTIONAL.search(head):
                section = "preferred"
            elif REQUIRED.search(head) or re.search(r"qualifications|technical skills|^about you$", head, re.I):
                section = "required"
            elif re.search(r"responsibilities|duties|what you.ll do", head, re.I):
                section = "tasks"
                continue
        if colon and re.fullmatch(r"(?:required|minimum|basic)(?: skills| qualifications)?|requirements?", head, re.I):
            section = "required"
        inherited_preference = section == "preferred" and not (REQUIRED.search(line) or STUDENT.search(line))
        line = re.sub(r"\b(?:not required|not mandatory)\b", "optional", line, flags=re.I)
        optional = inherited_preference or bool(OPTIONAL.search(line))
        content = rest.strip() if colon and (section == "tasks" or re.search("responsibilities|duties", head, re.I)) else line
        # Degree subjects (e.g. AI in a list of eligible majors) are not technical requirements.
        academic = DEGREE.search(line)
        technical = line
        if academic and not YEARS.search(line):
            technical = re.split(r"\b(?:degree in|major in|graduation in)\b", line, flags=re.I)[0]
        tags = requirements(technical)
        if optional:
            job.preferred.update(tags)
            continue
        job.required.update(tags)
        if ((section == "tasks" or TASK.search(content)) and not academic
                and len(content.split()) >= 4 and not YEARS.search(content)):
            job.tasks.append(content[:500])
        for match in YEARS.finditer(line):
            if int(match[1]) and not re.search(r"duration|since|ago|established", line, re.I):
                if academic and not re.search(r"experience|working|development", line, re.I):
                    continue
                specific = re.search(r"(?:of\s+)?(?:experience\s+(?:in|with)\s+)?(.+)", line[match.end():].strip(), re.I)
                scope = requirements(specific[1].split(",")[0]) if specific else set()
                if not scope and "experience" in line.lower():
                    scope = requirements(line[:match.start()].split(",")[-1])
                job.years.append((int(match[1]), scope, line[:300]))
        if STUDENT.search(line):
            job.rules.append("Confirm active student status. " + line[:250])
        if DEGREE.search(line):
            job.education.append(line[:300])
        if re.search(r"graduation year|class of|graduating in|batch of|work authori[sz]ation|visa sponsorship|citizenship|security clearance", line, re.I):
            job.rules.append("Confirm eligibility. " + line[:250])
    if len(deadlines) > 1:
        job.rules.append("Conflicting deadlines. Verify the closing date with the employer.")
    job.preferred -= job.required
    job.tasks = list(dict.fromkeys(job.tasks))
    if len(job.tasks) > 12:
        job.warnings.append("Using the first 12 distinct responsibilities.")
        job.tasks = job.tasks[:12]
    if not job.required and job.preferred:
        job.warnings.append("Only preferred technologies were found. Confirm the mandatory requirements.")
    if not job.required and not job.preferred:
        job.reason = "No supported technical skills found. This may be a non-technical role or a partial description."
    elif len(text.split()) < 8 or not (job.tasks or job.years or len(job.required) >= 2):
        job.reason = "Not enough requirements to score. Paste the full job description, including skills and duties."
    if not text.strip() or len(text.split()) < 4:
        job.reason = "No usable job description. Paste the posting text rather than a link."
    return job
