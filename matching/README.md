# Local resume matching

The React ATS Reports page calls Express at `POST /api/matching/analyze`. Express authenticates the account, loads only owned resume IDs and sends a reduced payload to FastAPI on 127.0.0.1 port 8014. The service uses the UTC month supplied by Express to count employment marked as current. It requires no generative API credentials.

## Start on Windows

Use Python 3.12 and the normal local client, API and MongoDB setup from the root README. In another PowerShell window, starting at the repository root, run the following once.

    Set-Location matching
    python -m venv .venv
    .venv/Scripts/python.exe -m pip install --only-binary=:all: -r requirements.txt
    .venv/Scripts/python.exe model_files.py

The model installer verifies SHA-256 checksums for a pinned [all-MiniLM-L6-v2 revision](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41). It reads the existing local Hugging Face cache first. Missing artifacts download from the official repository. The virtual environment and downloaded model stay outside Git.

From the matching directory, run the service for each local session.

    .venv/Scripts/python.exe -m uvicorn app:app --host 127.0.0.1 --port 8014 --no-access-log

Use Ctrl+C to stop it. Restart after installing the model. A missing or checksum-mismatched model disables semantic scoring and the report explains the omitted weight. An unavailable service yields HTTP 503. Do not expose this Python service publicly. Its custom header is a browser request guard, not authentication. Only run trusted local processes. A hosted deployment needs its own authenticated service integration. Hosted Express requests currently return 503.

## Review a resume

Open ATS Reports while signed in. Use saved resume versions in My Resumes.

- **Resume health** checks name, contact method, skills, education, experience or projects, and summary. Each contributes one of six checks. It cannot assess visual PDF layout, reading order, or employer parseability.
- **Job match** compares one saved resume with pasted English job text. Unsupported, extremely short or link-only descriptions can produce an unscored report. Review extracted requirements before acting on a result.
- **Rank resumes** compares 2–25 selected resumes. Equal scores sort by title and ID. Unscored resumes appear last. Review eligibility independently.
- **Before and after** preserves the selected order and reports the second score minus the first. It does not change either resume or create an optimized version.

## Scoring version 1.1

| Factor | Base weight | Calculation |
|---|---:|---|
| Required skills | 30 | Fraction of recognized targets found in summary, skills or work evidence |
| Applied experience and projects | 25 | Fraction supported by work or project entries. Preferred terms are used if there are no required terms |
| Responsibility alignment | 15 | Mean best cosine similarity between each duty and the available work or project examples, clipped to 0–1 |
| Preferred skills | 10 | Fraction of optional terms supported |
| Seniority | 10 | Lowest documented fraction of stated minimum years, capped at 100%. Overlapping calendar months count once per requirement |
| Education | 5 | Recognized level compared with the lowest accepted degree in an alternative list such as “Bachelor’s, Master’s, or PhD”. Education requirements are excluded from responsibility matching. Check subject and completion manually |
| Structured resume quality | 5 | Resume health percentage |

Each active factor is scored from 0 to 100. Divide the sum of weighted factor scores by the active weights. Absent qualifications or unavailable inputs are marked unscored where appropriate. Missing skill evidence counts against coverage. A stated minimum with no documented months earns zero seniority credit and prompts review. Unknown degree levels trigger review. Active weights can differ across resumes, so compare the breakdowns. The 75-point application guidance threshold is an initial heuristic. No score estimates an acceptance probability.

Aliases and English section patterns are in skills.py and job.py. Adjacent alternatives such as “Python or Java” count once. Skill matches do not certify proficiency. Ambiguous requirements, abbreviations and company background can affect extraction. The service checks up to 12 responsibilities and 50 evidence entries per resume. Embeddings use a CPU quantized ONNX model with 256-token truncation, mean pooling and normalization. It caches repeated inputs within one request only. A role that mentions a skill may overstate the months spent using it. Dates missing a month are left out. Always check employment dates, student status, degree requirements and deadlines against the original posting.

The service does not fetch URLs, send content to generative providers or persist reports. The proxy omits direct contact fields, account identifiers and photos, but pasted text, titles and experience can still contain personal data. The legacy AI analysis route remains separate for compatibility.

See [calibration results and limitations](CALIBRATION.md) for the employer examples.

## Verification

From the matching directory run:

    .venv/Scripts/python.exe -m unittest -v
    .venv/Scripts/python.exe benchmark.py

The model-dependent test skips when artifacts are absent. The benchmark requires the model. Its 23 short synthetic resumes measure engine time only. The role scenarios are representative fixtures derived from job summaries, not validated employer outcomes. Run the Express and client suites from the repository root as documented in the main README.

## Personal evidence retrieval

Express loads the signed-in user's Master Profile and omits excluded claims and unrelated categories. Only eligible claim text and the job description go to /retrieve. For named project and employment bullets, the search omits the prefix so a name cannot supply a skill. Each required technology contributes four points and each preferred match two. Up to four shared words contribute a quarter point each. The optional local model adds up to one point of cosine similarity for the leading 128 candidates. Vectors live in a request-scoped memory cache. Only matching skills or a combined rank of at least 0.7 reach the recommendation stage.

The API maps indices back to the owner's source text. It shows up to 30 suggestions with verified options first. Pending, ambiguous and semantic-only matches require review. Similar claims with competing numbers are flagged using a numeric pattern check. This heuristic cannot detect every contradiction. Verification represents the user's approval. No external fact checking, generated metrics, job text or library examples supply resume wording.

The server applies selected IDs to a fresh private draft from the saved source. It copies a single verified summary, adds relevant skills and appends exact bullet text to a uniquely named project or employer. The same local scorer compares source and draft. Each review offers at most one approved bullet per named destination. The highest-ranked approved skill for each requirement takes priority over redundant alternatives. A lower score is possible. Profile revisions and source changes invalidate the review. A save creates a new resume with a private family identifier. History lists owned members of that family. These are ordinary editable resumes, so editing or deleting one changes what can be restored. Unsaved decisions stay in the current workspace only.

## TecnoAI PDF export

Install Tectonic 0.17 on PATH and use the same Python environment as the matcher. From the matching directory, refresh requirements and prepare the compiler once with a network connection. The preparation command uses synthetic content.

    .venv/Scripts/python.exe -m pip install --only-binary=:all: -r requirements.txt
    tectonic --version
    .venv/Scripts/python.exe documents.py

Start or restart the loopback service as described above. Compilation uses cached packages only. If your runtime uses a different cache, set TECTONIC_CACHE_DIR to the prepared directory before starting it. To run the integration tests with a prepared cache in PowerShell, use the following commands.

    $env:RC_TEST_TEX='1'
    .venv/Scripts/python.exe -m unittest

The template preamble contains formatting only. The renderer escapes structured content and builds its own source, using A4, 10 pt type, 0.45 inch vertical margins and 0.55 inch side margins. It removes exact duplicate skills and repeated bullet lines and tries bounded spacing profiles. It measures the bottom of the extracted text relative to usable page height. The target is 93–98%. Short content stays short. Automatic cuts or generated filler could change factual claims, so the user resolves remaining overflow.

The service rejects multiple pages, out-of-bounds text, substantial word collisions, missing or changed link destinations and missing glyph warnings. These checks cannot guarantee perfect visual layout. Always review the preview. Source downloads are intended for XeLaTeX-compatible tools. Another engine or package revision can change pagination.

Local rendering uses Tectonic in untrusted mode with a temporary working directory, reduced environment, offline resources, input/output bounds, a single concurrent job and compilation timeouts. Document content and output are not stored by the service. This is process isolation on a trusted laptop. Before enabling hosting, use a dedicated worker with an OS sandbox, network denial, filesystem allowlist, memory and CPU quotas and authenticated service access.
