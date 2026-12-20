"""Controlled TecnoAI document rendering. No client-supplied TeX or paths."""
import base64
import os
import re
import shutil
import subprocess
import tempfile
import time
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

import pymupdf
from pydantic import BaseModel, Field

PREAMBLE = Path(__file__).with_name("tecnoai.tex").read_text(encoding="utf8")
SPECIAL = {"\\": r"\textbackslash{}", "~": r"\textasciitilde{}", "^": r"\textasciicircum{}",
           **{char: "\\" + char for char in "&%$#_{}"}}


class Document(BaseModel):
    personal_info: dict[str, str | None]
    professional_summary: str = ""
    skills: list[str] = Field(default_factory=list, max_length=200)
    project: list[dict[str, str | None]] = Field(default_factory=list, max_length=30)
    experience: list[dict[str, str | bool | None]] = Field(default_factory=list, max_length=30)
    achievements: list[dict[str, str | None]] = Field(default_factory=list, max_length=30)
    education: list[dict[str, str | None]] = Field(default_factory=list, max_length=20)


def clean(value):
    text = unicodedata.normalize("NFKC", str(value or ""))
    return " ".join(text.split()).replace("\u223c", "~")


def escape(value):
    return "".join(SPECIAL.get(c, c) for c in clean(value))


def join(*items, sep=r" \textbar{} "):
    return sep.join(item for item in items if item)


def link(value, label, email=False):
    url = str(value or "").strip()
    if not url:
        return ""
    if email:
        if not re.fullmatch(r"[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}", url):
            raise ValueError("Check the email address.")
        url = "mailto:" + url
    else:
        if re.match(r"^[a-z][a-z0-9+.\-]*:", url, re.I) and not re.match(r"^https?://", url, re.I):
            raise ValueError("Links must use HTTP or HTTPS.")
        if not re.match(r"^https?://", url, re.I):
            url = "https://" + url
        parsed = urlsplit(url)
        if not parsed.hostname or parsed.username or not re.fullmatch(r"[\w.:/?&=#+%~-]+", url, re.ASCII):
            raise ValueError("Use a valid HTTP or HTTPS link without credentials.")
    return r"\href{" + escape(url) + "}{" + escape(label) + "}"


def bullets(text):
    if text is not None and not isinstance(text, str):
        raise ValueError("Use text for each description.")
    lines = [clean(line).lstrip("• ") for line in (text or "").splitlines()]
    unique = list(dict.fromkeys(line for line in lines if line))
    if not unique:
        return ""
    return "\\begin{itemize}\n" + "\n".join(r"\item " + escape(line) for line in unique) + "\n\\end{itemize}"


def body(data):
    info = data.personal_info
    name = escape(info.get("full_name"))
    if not name:
        raise ValueError("Enter a name before exporting.")
    phone = clean(info.get("phone"))
    phone_link = escape(phone)
    if re.fullmatch(r"[+()\d .-]+", phone):
        dial = re.sub(r"[^\d+]", "", phone)
        phone_link = r"\href{tel:" + dial + "}{" + escape(phone) + "}"
    contact = join(phone_link, link(info.get("email"), info.get("email"), True),
                   link(info.get("linkedin"), "LinkedIn"), link(info.get("website"), "Portfolio"),
                   link(info.get("coding_profile"), "Coding profile"), escape(info.get("location")))
    subtitle = join(escape(info.get("profession")), contact, sep=r" \\ ")
    out = [r"\begin{center}", r"{\LARGE \textbf{" + name + "}}",
           r"\\ " + subtitle if subtitle else "", r"\end{center}", r"\vspace{-10pt}", r"\justifying"]

    def section(title, rows):
        entries = [row for row in rows if row.strip()]
        if entries:
            out.extend([r"\section*{" + title + "}", *entries])

    def heading(left, right):
        return join(r"\textbf{" + left + "}" if left else "", right, sep=r" \hfill ")

    section("Summary", [escape(data.professional_summary)])
    skills = list(dict.fromkeys(clean(s) for s in data.skills if clean(s)))
    if any(":" in skill for skill in skills):
        groups = []
        for skill in skills:
            title, colon, text = skill.partition(":")
            groups.append(r"\textbf{" + escape(title) + ":} " + escape(text) if colon else escape(skill))
        section("Technical Skills", [r" \\ ".join(groups)])
    else:
        section("Technical Skills", [", ".join(map(escape, skills))])
    projects = []
    for row in data.project:
        links = join(link(row.get("tests_url"), "Tests"), link(row.get("demo"), "Live Demo"),
                     link(row.get("repository"), "GitHub"))
        title = join(escape(row.get("name")), escape(row.get("type")), sep=" --- ")
        projects.append(join(heading(title, links), bullets(row.get("description")), sep="\n"))
    section("Projects", projects)
    section("Achievements", [bullets("\n".join(join(clean(r.get("title")), clean(r.get("description")), sep=": ")
                                               for r in data.achievements))])
    experience = []
    for row in data.experience:
        dates = join(escape(row.get("start_date")), "Present" if row.get("is_current") else escape(row.get("end_date")), sep=" -- ")
        title = join(escape(row.get("position")), escape(row.get("company")), sep=" --- ")
        experience.append(join(heading(title, dates), bullets(row.get("description")), sep="\n"))
    section("Experience", experience)
    education = []
    for row in data.education:
        degree = join(escape(row.get("degree")), escape(row.get("field")), sep=", ")
        gpa = "GPA " + escape(row["gpa"]) if row.get("gpa") else ""
        education.append(join(heading(escape(row.get("institution")), escape(row.get("graduation_date"))),
                              join(degree, gpa), sep=r" \\ "))
    section("Education", education)
    if len(out) == 6:
        raise ValueError("Add resume sections before exporting.")
    return "\n\\par\n".join(["\n".join(out[:6])] + out[6:])


def source(content, spacing):
    # Maintain the original 10pt body, page geometry and section rules.
    before, after, leading, gap = spacing
    style = rf"""
\titlespacing*{{\section}}{{0pt}}{{{before}pt}}{{{after}pt}}
\setlength{{\parskip}}{{{gap}pt}}
\setlength{{\emergencystretch}}{{2em}}
\begin{{document}}
\fontsize{{10}}{{{leading}}}\selectfont
"""
    return PREAMBLE + style + content + "\n\\end{document}\n"


PROFILES = [(2, 1, 10.6, 0), (3, 2, 11.2, 1), (5, 3, 12, 3), (6, 4, 12.5, 4), (8, 5, 13, 6)]


def inspect_pdf(pdf, expected_links):
    with pymupdf.open(stream=pdf, filetype="pdf") as doc:
        if len(doc) != 1:
            return None
        page = doc[0]
        words = page.get_text("words")
        if not words or not page.get_text().strip():
            raise ValueError("PDF text extraction failed.")
        width, height = page.rect.width, page.rect.height
        if abs(width - 595) > 1 or abs(height - 842) > 1:
            raise ValueError("Unexpected page size.")
        if any(x < 36 or right > width - 36 or y < 23 or bottom > height - 23
               for x, y, right, bottom, *_ in words):
            return None
        # Word rectangles include font ascenders. Only reject substantial intersections.
        active = []
        for x, y, right, bottom, *_ in sorted(words, key=lambda word: word[1]):
            active = [box for box in active if box[3] > y + 4]
            if any(min(right, b[2]) - max(x, b[0]) > 2 for b in active):
                return None
            active.append((x, y, right, bottom))
        actual = Counter(ln["uri"] for ln in page.get_links() if ln.get("uri"))
        if Counter(expected_links) - actual:
            raise ValueError("A PDF link is missing or changed. Check the contact and project URLs.")
        return round((max(w[3] for w in words) - 32.4) / (height - 64.8) * 100, 1)


def render(data, warm=False):
    content = body(data)
    destinations = [re.sub(r"\\([#%&_])", r"\1", url) for url in re.findall(r"\\href\{([^{}]+)\}", content)]
    if len(destinations) != content.count(r"\href{"):
        raise ValueError("Unsupported URL character. Use a percent-encoded URL.")
    if len(content) > 24000 or len(data.model_dump_json()) > 48000:
        raise ValueError("Resume too large. Shorten the content before exporting.")
    compiler = shutil.which("tectonic")
    if not compiler:
        raise RuntimeError("Install Tectonic and prepare its offline cache.")
    deadline = time.monotonic() + 45
    # A throttled staging container can need longer for one pass. All passes
    # still share the same 45-second budget.
    pass_limit = 30 if os.getenv("WORKER_NAME") == "renderer" else 15
    best = None
    index = 2
    attempted = set()
    with tempfile.TemporaryDirectory(prefix="rc-doc-") as folder:
        work = Path(folder)
        while 0 <= index < len(PROFILES) and index not in attempted:
            attempted.add(index)
            tex = source(content, PROFILES[index])
            (work / "resume.tex").write_text(tex, encoding="utf8")
            args = [compiler, "--untrusted", "--keep-logs", "--reruns", "0"]
            if not warm:
                args.append("--only-cached")
            args.append("resume.tex")
            env = {k: v for k, v in os.environ.items() if k.upper() in {
                "PATH", "SYSTEMROOT", "USERPROFILE", "HOME", "APPDATA", "LOCALAPPDATA",
                "TECTONIC_CACHE_DIR", "TEMP", "TMP", "WINDIR", "FONTCONFIG_PATH"}}
            result = subprocess.run(args, cwd=work, env=env, stdin=subprocess.DEVNULL,
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                    timeout=180 if warm else max(0.1, min(pass_limit, deadline - time.monotonic())))
            if result.returncode:
                raise RuntimeError("Compilation failed. Check the offline TeX cache and supported characters.")
            log = (work / "resume.log").read_text(encoding="utf8", errors="replace")
            if "Missing character:" in log:
                raise ValueError("Remove unsupported symbols from your content.")
            pdf = (work / "resume.pdf").read_bytes()
            if len(pdf) > 2_000_000:
                raise ValueError("PDF exceeds the local size limit.")
            fill = inspect_pdf(pdf, destinations)
            if fill is None:
                if best:
                    break
                index -= 1
                continue
            if best and abs(best["fill"] - 95) <= abs(fill - 95):
                break
            best = dict(fill=fill, pdf=pdf, tex=tex)
            if warm or 93 <= fill <= 98 or index < 2:
                break
            if fill > 98:
                index -= 1
                continue
            index += 2 if fill < 75 and index == 2 else 1
    if not best:
        raise ValueError("Cannot fit safely on one A4 page. Shorten long lines or remove lower-priority bullets.")
    with pymupdf.open(stream=best["pdf"], filetype="pdf") as doc:
        preview = doc[0].get_pixmap(matrix=pymupdf.Matrix(2, 2)).tobytes("png")
    best["preview"] = base64.b64encode(preview).decode("ascii")
    best["pdf"] = base64.b64encode(best["pdf"]).decode("ascii")
    return best


if __name__ == "__main__":
    sample = Document(personal_info={"full_name": "Sample Developer", "website": "example.org"},
                      project=[{"name": "Demo", "description": "Built accessible forms."}])
    render(sample, warm=True)
    print("Offline TecnoAI resources prepared.")
