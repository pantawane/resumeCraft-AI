# ResumeCraft AI V2 · Local release assessment

**Production on hold.** This review branch is for local validation. Main remains the recruiter-facing release. See the [release checklist](RELEASE_CHECKLIST.md) for deployment exclusions, approvals and recovery.

## System boundaries

```mermaid
flowchart LR
  PDF[Text PDF] -->|local extraction| UI[React workspace]
  UI -->|reviewed claims and resume fields| API[Express API]
  API -->|owner scoped| DB[(MongoDB)]
  API -->|structured resume and job| Match[Local FastAPI]
  Match --> Rules[Rules and skill aliases]
  Match --> Model[CPU MiniLM]
  DB -->|personal evidence| API
  API -->|candidate claims| Retrieve[Local retrieval]
  Retrieve --> Model
  Retrieve -->|verified suggestions for review| UI
  UI -->|save new private version| API
  API -->|structured fields| Tex[TecnoAI compiler]
  API -->|selected saved resume| Letter[Cover letter composer]
  UI -->|explicit save| Tracker[Application history API]
  Tracker --> DB
```

Match scoring uses extracted requirements, demonstrated experience, task similarity, education and structured fields. Missing signals affect coverage. Review the [scoring guide](../matching/README.md) and [calibration limitations](../matching/CALIBRATION.md). Semantic similarity cannot establish that a candidate has a skill. Personal claims require user verification before bulk acceptance. Style examples do not establish personal experience.

## Test evidence

The final local run passed 53 server tests, 9 client tests and 45 matching and document tests. Both TypeScript checks, client lint and builds passed. The browser check is separate from these 107 tests.

- Server tests use temporary MongoDB. The tracker tests include owner isolation, missing or invalid fields, zero scores, first application dates and summary projection.
- Client checks cover strict types, lint, build and evidence parsing. Heavy workspace routes load on demand.
- Run the Python suite with the local model installed and RC_TEST_TEX set to 1. Run benchmark.py in matching to check repeatability. A local three-run median was 12 ms for one synthetic resume and 131 ms for 23, excluding model startup and network overhead.
- Eleven representative role scenarios cover incomplete descriptions, eligibility, deadlines and skill overlap. They are fixtures. The separate private evaluation used ten selected PDF resumes and the five previously collected qualification excerpts in the calibration guide. All five rankings covering 50 resume and job pairs repeated identically with MiniLM, and 50 letters were checked for resume sourcing and independence from ATS values. A local adapter supplied structured fields. This does not test automatic reconstruction of arbitrary PDFs.
- Ten native TecnoAI renders each produced a single page with the expected section headings and link destinations. Measured fill was 95.1–96.8%. Short documents can leave whitespace. Review the result before submitting.

## Local browser regression

The [Windows Chrome test](../scripts/check_journey.py) passed with synthetic data. It uses the API to seed two saved resume versions, imports a text PDF in the browser, verifies Docker and compares versions. The example went from 41.8 to 53.6. A fresh match on the new private copy returned 53.6. The test exercises all four analysis modes, a simulated history outage and recovery, the cover letter, saved application after reload, score invalidation, PDF and LaTeX downloads, public page access and revocation, URL handoff, dark mode, mobile width, keyboard focus, deletion and logout.

Use the README setup with the matching virtual environment, cached model, local TeX dependencies and Chrome installed. Use Python 3.12 with Playwright and PyMuPDF available to the test runner. Stop local services first. The runner checks ports 27182, 5000, 5173 and 8014, starts its own temporary MongoDB and local processes and closes them after the run. It blocks external requests from the browser and disables external providers.

    npm.cmd run build --prefix server
    python -B -u scripts/check_journey.py

The synthetic browser check uses Vite development mode. The production bundle is checked separately by the client build. This run did not contact hosted AI or image services, Atlas or Vercel.

## Release gates and follow-up

1. Keep development and deployment credentials separate. Verify both Vercel project settings, deployment IDs and backup restoration before any preview. Recheck all CI jobs on the proposed head.
2. Provide a private matching service and isolated document worker or gate unavailable features in hosted builds. Verify preview origins, production-compatible links and provider integrations using authorized test accounts.
3. Run cross-browser, assistive technology and sustained-load checks. Review privacy and retention for job descriptions, notes, filenames and cover letters. The tracker stores references to editable resumes. Keep a copy of each submitted PDF.
4. Extend evaluation to independently reviewed job requirements, then consider immutable application snapshots, pagination and local structured resume import. Browser PDF evidence import and creating a saved editable resume are currently separate steps.
5. Obtain explicit approval before merging or deploying. Release the compatible API first. Recheck public links and sign-in after each step. Restore the previously recorded deployments on regression.
