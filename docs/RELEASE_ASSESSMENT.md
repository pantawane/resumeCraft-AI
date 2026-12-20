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

## One-click tailoring follow-up

The local working tree adds automatic ranking, verified additions, score comparison and single-page validation. The Phase 1 checks below supersede older test totals for this checkout.

## Phase 1 integration review

The PRs form a single chain from `develop` through #15. Each local branch head matched its GitHub head and each subsequent PR's base matched the preceding head. Both Vercel configuration files excluded the respective base and head at every step. The working files also exclude `v2/profile-resume-import`. These checks do not establish the actual hosted project settings.

| PR | Head | Review focus | GitHub Actions runs returned |
|---|---|---|---|
| [#1](https://github.com/pantawane/resumeCraft-AI/pull/1) | `c4c27e57` | Development setup and isolated test database | No runs returned |
| [#2](https://github.com/pantawane/resumeCraft-AI/pull/2) | `79ad2333` | Ownership checks, résumé imports and editor loading | No runs returned |
| [#3](https://github.com/pantawane/resumeCraft-AI/pull/3) | `adf9b865` | Client and API checks and release documentation | Client and server passed |
| [#4](https://github.com/pantawane/resumeCraft-AI/pull/4) | `1c544f3a` | Server TypeScript migration and response validation | Client and server passed |
| [#5](https://github.com/pantawane/resumeCraft-AI/pull/5) | `b843d6b5` | Client migration and editor state | Client and server passed |
| [#6](https://github.com/pantawane/resumeCraft-AI/pull/6) | `37f57a64` | Profile owner and revision handling | Client and server passed |
| [#7](https://github.com/pantawane/resumeCraft-AI/pull/7) | `c94765e0` | Workspace routing and imported evidence | Client and server passed |
| [#8](https://github.com/pantawane/resumeCraft-AI/pull/8) | `7fc65d99` | Degree parsing, skills and semantic scoring | Client and server passed |
| [#9](https://github.com/pantawane/resumeCraft-AI/pull/9) | `d44d9c71` | Comparison results and resume selection | Client and server passed |
| [#10](https://github.com/pantawane/resumeCraft-AI/pull/10) | `642a1184` | Profile retrieval and saved copies | Client and server passed |
| [#11](https://github.com/pantawane/resumeCraft-AI/pull/11) | `4f3d4053` | Evidence review and source links | Client and server passed |
| [#12](https://github.com/pantawane/resumeCraft-AI/pull/12) | `2891ee69` | PDF layout validation and sourced letters | Client and server passed |
| [#13](https://github.com/pantawane/resumeCraft-AI/pull/13) | `02792850` | Preview controls and download behavior | Client and server passed |
| [#14](https://github.com/pantawane/resumeCraft-AI/pull/14) | `762e93a1` | Application ownership, editing and score invalidation | Client and server passed |
| [#15](https://github.com/pantawane/resumeCraft-AI/pull/15) | `1b7e373f` | Login, release safeguards and end-to-end integration | Client and server passed |

The review covered the stack's diffs and selected code paths in the integrated tree. The checks below ran on that tree including local edits. Individual historical heads were not rebuilt. The Actions query returned no matching-service runs. Confirm matching CI separately on the proposed release commit.

- Server TypeScript checks and build passed. All 69 tests passed with disposable MongoDB when run separately. Two tests timed out during simultaneous browser and build work. Run these jobs sequentially on memory-constrained machines.
- The client passed 10 tests, lint, TypeScript and the Vite production build. All 47 Python tests passed with real offline TeX compilation using the prepared cache.
- The expanded Chrome journey passed with synthetic accounts, a temporary MongoDB directory and alternate loopback ports in a temporary test configuration. It exercised import retries, owner-private copies, repeat tailoring and comparison, PDF and source downloads, sharing and revocation, tracking and logout. It used Vite development mode and disabled external providers.
- Local blank resumes start in TecnoAI. A repeat one-click request compares the edited copy without overwriting it or claiming a fresh page measurement. Public pages use a labeled web rendering and request no caching. Public PDF fidelity remains open.
- The local import, optimizer, matcher fixes and Phase 1 changes still need reviewed commits. Verify the five new files under `server/controllers` and `server/__tests__` are included. Do not deploy the local snapshot directly.

A ten-document local comparison with pending profile evidence preserved the winning score after reordering. A second fixture with one confirmed project statement improved the estimate. Automatic tailoring reuses approved text and does not reproduce manual rewrites. Profiles need review before daily use. Do not treat a match estimate as a hiring outcome.

## Release gates and follow-up

1. Keep development and deployment credentials separate. Verify both Vercel project settings, deployment IDs and backup restoration before any preview. Recheck all CI jobs on the proposed head.
2. Provide a private matching service and isolated document worker or gate unavailable features in hosted builds. Verify preview origins, production-compatible links and provider integrations using authorized test accounts.
3. Run cross-browser, assistive technology and sustained-load checks. Review privacy and retention for job descriptions, notes, filenames and cover letters. The tracker stores references to editable resumes. Keep a copy of each submitted PDF.
4. Extend evaluation to independently reviewed job requirements, then consider immutable application snapshots and pagination. The follow-up local import supports editable TecnoAI drafts from Master Profile. Review extraction errors for other layouts.
5. Obtain explicit approval before merging or deploying. Release the compatible API first. Recheck public links and sign-in after each step. Restore the previously recorded deployments on regression.
