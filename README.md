# ResumeCraft AI

[Live application](https://resume-generator-client.vercel.app/) · [Release checklist](docs/RELEASE_CHECKLIST.md) · [Day 1 review](docs/DAY_1.md)

ResumeCraft supports resume editing, public sharing and job tracking. ATS Reports uses a local rules engine and optional MiniLM embeddings. Other AI features still depend on external providers. Local development disables external AI and image uploads by default. Personal evidence retrieval runs locally. TecnoAI export and resume-based cover letters run locally.

## V2 local integration

Run the [Phase 2 staging checks](docs/PHASE_2_STAGING.md) to exercise the built website, Express API, disposable MongoDB, semantic matcher and offline TecnoAI compiler in Chrome. Hosted verification remains a separate release step.

The [cloud rehearsal](docs/PHASE_2_STAGING.md#cloud-rehearsal) runs behind an invitation with a dedicated Atlas staging database. Use synthetic accounts and documents only. Keep RC_STAGE_SESSION_KEY stable across Render restarts to preserve unexpired sign-ins. Run `python -m unittest scripts.test_cloud_stage` to check session keys and shutdown behavior.

The live link above serves the deployed version. V2 is a local review build. See the [release assessment](docs/RELEASE_ASSESSMENT.md) for test evidence, limitations and rollout gates.

### Local editor and repeat runs

- **Create Resume** opens TecnoAI locally. Start the matching service and prepare the offline TeX cache before exporting. Existing saved templates are unchanged. Hosted creation still uses Classic while hosted compilation is disabled.
- The public link shows a web layout. Use the downloaded PDF to check the actual TecnoAI typesetting.
- Running **Rank, tailor & save** again with the same inputs compares the current saved copy with its source. The copy keeps your edits. Reopen the editor to validate page fit after changes.
- For machines with limited memory, finish server tests and client builds before running the browser journey. Run the journey in a separate test workspace if your personal services occupy its ports.

[Landing page](docs/integration/home.png) · [Mobile sign-up](docs/integration/signup.png) · [Optimizer](docs/integration/optimizer.png) · [Tracker](docs/integration/tracker.png)

1. Open Master Profile, select your text PDFs together, review entries and click **Save profile**. Each distinct PDF filename creates one editable private TecnoAI draft under My Resumes. For an already saved profile, choose **Create missing drafts**. No external provider is needed.
2. In **ATS Reports → One-click tailoring**, paste a job description and choose **Rank, tailor & save**. Open **Edit TecnoAI version** to check the PDF, or **Prepare tailored application** to continue. The manual comparison and review modes remain available.
3. Check the selected version in Cover Letters. Draft and edit a letter if needed. **Review in tracker** opens a draft. **Save application** persists it. A URL pasted on Overview starts a saved job without fetching the site.
4. Change the stage after you apply. Open **Details** for the job description, letter and interview notes. The tracker does not submit applications.

### Automatic tailoring

Run the local API, matching service and offline TecnoAI compiler. The authenticated endpoint `POST /api/optimizer/automatic` accepts a job description in `description` and ranks 1–25 original resumes owned by the signed-in account. Generated versions stay out of the candidate pool. With more than 25 originals, use manual ranking.

For a complete alternate project description, use the Projects category and the format `Calendar: [Service reliability] Tested recovery after failed requests.` The project name must match an original. The bracketed focus becomes the project subtitle. Only the work description is used for retrieval. Verify the entry after review. One-click tailoring compares the strongest eligible alternative per project together and up to six individually against the ordinary drafts. A new private version can replace a description while preserving project links. The manual bullet review stays separate.

Review relevant imported entries in Master Profile and mark accurate ones **Verified**, then save the profile. For projects use the exact project name followed by a colon and the bullet. The automatic route can add a verified bullet for a project named in another original. Pending entries are never promoted. The baseline resume's existing content stays eligible independently of the import review status.

The service compares full and shorter versions using the same scoring model. Shorter versions may omit a technology list or lower-ranked project bullets. Project names, links and verified additions stay together. Ties favor the full version. The service confirms the score against the original and validates a one-page PDF before saving a private copy. If necessary it falls back to ordering alone or an unchanged copy. A higher score is never guaranteed. Repeating the same trimmed description in the same scoring month with unchanged sources and profile reopens the existing version, preserving edits. Review it before applying. Scores estimate alignment with the supplied text only.

## Local development

Use Node.js 24, npm and MongoDB Community Server 8.2 with mongod on PATH. Run the following in PowerShell from the repository root in a clean checkout without production environment files.

    npm.cmd ci --prefix server --ignore-scripts
    npm.cmd ci --prefix client --ignore-scripts
    New-Item -ItemType Directory -Force .local-data
    mongod --bind_ip 127.0.0.1 --port 27182 --dbpath .local-data

Keep MongoDB running. In two separate PowerShell terminals run the following commands.

    npm.cmd start --prefix server
    npm.cmd run dev --prefix client

Open [the local client](http://127.0.0.1:5173). The API listens on 127.0.0.1 port 5000 and uses the dedicated resumecraft_v2_dev database. Stop each process with Ctrl+C.

Use synthetic accounts. Development generates a fresh JWT signing key on restart unless you supply a dedicated local JWT_SECRET. Leave NODE_ENV unset for local use. The API rejects alternate development database URLs.

## Local ATS Reports

Follow the [matching service setup and scoring guide](matching/README.md) to install the CPU model and start FastAPI on loopback port 8014. Use Resume health, Job match, Rank resumes or Before and after with saved resumes. The estimates do not reproduce employer decisions. The local matcher works with generative providers disabled.

## Day 6 TecnoAI documents

Follow the [local compiler setup](matching/README.md#tecnoai-pdf-export) before opening the editor. In Resume Editor or the optimization preview, select **Preview TecnoAI PDF**. The preview uses the current fields, including unsaved edits. Changes rerender after a short pause. Save the resume separately to keep those edits. Use **Download PDF** for the checked A4 output or **Download LaTeX** for the editable source. The older browser print action is separate.

Each project supports repository, test suite and live demo URLs. Personal information includes an optional coding profile link. Use one work or project bullet per line. Check that the links and content are correct before applying. A short resume may leave free space. If no readable layout fits, shorten the longest bullets before exporting.

In **Cover letters**, select a saved version, company, role and job description. Review the original evidence under the draft, then edit, copy or download the text. Switching the source clears the draft. The local generator selects relevant examples and individual skills from grouped lists using term overlap and uses no ATS score or external API. Save an optimized copy before choosing it as the letter source.

## Day 5 personal evidence optimizer

1. Start the local app and matching service as described above. In Master Profile, import source material, review duplicates and save verified entries.
2. Use a single technology per Technical skills entry. For project or work bullets use the exact project or employer name, a colon and the statement, for example `Demo App: Built accessible React forms.` The importer groups wrapped lines, recognizes some linked project headings and keeps imported statements pending. Check the statement, numbers and project attribution before verifying. Reimporting does not remove old fragments.
3. Open ATS Reports, analyze a saved resume against pasted job text and choose **Optimize with evidence**. Review sources and the previous wording. Apply one change or all verified changes. Reject, reconsider or undo choices before saving. A warning appears if the estimated score decreases.
4. Choose **Save private copy** to create a separate editable resume. Version history reloads an existing saved copy as the starting point. Switching versions or leaving clears unsaved choices. The print action uses the current browser template. Check pagination before submission.

See the [matching guide](matching/README.md) for ranking limits, evidence rules and storage.

## Day 3 workspace

[Desktop overview](docs/workspace/overview.png) · [Mobile dark mode](docs/workspace/phone.png) · [Master Profile](docs/workspace/profile.png)

Screenshots use synthetic data.

Open /app after signing in. Use Ctrl+K or Cmd+K to search resume titles. Settings saves the theme and compact navigation on this browser. Dashboard totals come from saved records. Interview and offer counts reflect current job status.

- **New application** sends a resume selection and pasted job text to the existing ATS form for review. Pasting a job URL instead opens a job tracker draft. No external page is fetched. Save the job explicitly.
- **My Resumes** creates, uploads, renames and deletes resumes. Select a title to open the editor. Upload Existing requires an AI provider.
- **Master Profile** reads text PDFs locally. Extract archives first and select up to 30 PDFs per batch, at most 8 MB and 10 pages each. Short or unreadable documents are skipped. Scanned PDFs need OCR before import.
- **Review** groups matching text within the same section after normalizing case and whitespace. It retains source names and existing review decisions. Conflicts are heuristic flags for competing contact values or similar statements with different numbers. Check fragmented lines and section assignments manually. Verification is your decision, not an independent fact check.
- **Save profile** sends entries, filenames and review states to the account API. No PDF bytes are stored by this workflow. Unsaved edits stay in memory during workspace navigation. Leaving the profile cancels an unfinished import. A pending save keeps the profile locked until the request finishes. Save before reloading or leaving. The optimizer retrieves personal evidence after saving. ATS scoring uses the selected resume versions.

## Frontend TypeScript checks

The React entry point is `client/src/main.tsx`. Shared types live in `client/src/types.ts` and typed Redux hooks live in `client/src/app/hooks.ts`. The build checks types before bundling.

    npm.cmd run type-check --prefix client
    npm.cmd run lint --prefix client
    npm.cmd test --prefix client
    npm.cmd run build --prefix client

Use a disposable local database and synthetic accounts for browser checks. With providers disabled, authenticated AI requests should return HTTP 503. The API returns HTTP 502 when a provider supplies an invalid ATS, interview or bullet report.

For a client regression check, throttle the local API and edit a name while saving. The newer name must remain editable after the response arrives. Save again and reload to confirm persistence. Replace a local profile photo, verify both previews, and test copying generated text with clipboard permission denied. The app should report the failure without losing the generated text.

## Day 1 review

The review branches listed in the [release checklist](docs/RELEASE_CHECKLIST.md) have automatic Vercel Git deployments disabled in both project roots. Preview credentials and backups must be verified before enabling deployments. No production migration is included.

The editor waits for the saved resume before allowing changes. Both PDF imports use a bundled PDF.js worker. Extraction happens in the browser and the import request sends the resulting text to the API. LinkedIn fields are mapped into the resume schema, including current roles and year-only graduation dates.

## Verification

    npm.cmd test --prefix server
    npm.cmd test --prefix client
    npm.cmd run type-check --prefix server
    npm.cmd run lint --prefix client -- --max-warnings 0
    npm.cmd run build --prefix client

Tests start a temporary MongoDB instance. They require no development database or provider credentials. The API, test harness and tests use strict TypeScript. The server build compiles server/server.ts to server/dist/server.js. Tests compile separately into .test-build. Use npm start for a local build and startup.

## Architecture

The React client calls Express through Axios. Express authenticates requests, enforces ownership and persists documents with Mongoose. Resume and job edits accept selected fields only. Generated template HTML is sanitized and displayed in a sandboxed frame. Photo uploads use bounded memory and file signature checks. These checks do not decode or scan image content.

## API Reference

### Master Profile

Saving an import records the original order, skill labels and recognized project links alongside the evidence. The browser then requests drafts for the imported filenames. POST /api/profile/resumes takes a saved revision and up to 30 source filenames. It reads only the signed-in account's saved claims. A stale revision returns 409. New drafts return 201 and retries return 200. Existing drafts retain edits. A retry after a partially completed batch is safe.

Use a different filename for a different resume. Pending text is copied for review without verification. Excluded entries are omitted at creation. Later profile changes do not update existing copies. Older imports without layout metadata can lose ordering and hidden link targets. The parser targets TecnoAI-style headings and dates. Review contacts, project boundaries, education and dates before applying. Scanned images require OCR. The native editor preview and PDF use TecnoAI. Public web previews use the HTML fallback.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | /api/profile | Yes | Return the account's claims and revision, initially empty at revision zero |
| PUT | /api/profile | Yes | Replace up to 2,000 claims at the current revision. Return HTTP 400 for invalid data or duplicate entries and 409 for a stale revision |

### Authentication
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/users/register` | No | Register new user |
| POST | `/api/users/login` | No | Login user |
| GET | `/api/users/data` | Yes | Get current user |
| GET | `/api/users/resumes` | Yes | Get user's resumes |

### Resumes
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/resumes/create` | Yes | Create new resume |
| PUT | `/api/resumes/update` | Yes | Update resume + image upload |
| DELETE | `/api/resumes/delete/:id` | Yes | Delete resume |
| GET | `/api/resumes/get/:id` | Yes | Get resume (protected) |
| GET | `/api/resumes/public/:id` | No | Get resume (public) |

### AI Features
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/ai/enhance-pro-sum` | Yes | Enhance professional summary |
| POST | `/api/ai/enhance-job-desc` | Yes | Enhance job description |
| POST | `/api/ai/upload-resume` | Yes | Parse PDF resume with AI |
| POST | `/api/ai/cover-letter` | Yes | Legacy provider-backed letter API |
| POST | `/api/documents/render` | Yes | Compile current resume fields locally into PDF and LaTeX |
| POST | `/api/documents/letter` | Yes | Draft from a saved resume owned by this account |
| POST | `/api/optimizer` | Yes | Local evidence review, rescoring and optional private copy creation |
| POST | `/api/matching/analyze` | Yes | Local analysis using mode, resumeIds and description |
| POST | `/api/ai/analyze-ats` | Yes | Legacy provider-backed analysis, separate from local ATS Reports |
| POST | `/api/ai/generate-template` | Yes | Generate AI resume template |
| POST | `/api/ai/interview-questions` | Yes | Generate interview questions |
| POST | `/api/ai/suggest-bullets` | Yes | AI bullet point suggestions |
| POST | `/api/ai/import-linkedin` | Yes | Import LinkedIn PDF |

### Job Tracker

The dashboard uses GET /api/jobs/all?summary=true to omit private notes and document text. New records support saved, prepared, applied, assessment, interview, offer and rejected. Omitting the stage preserves the original applied default. The first stage beyond saved or prepared records the application timestamp.

Optional fields include description, coverLetter, originalResumeId, optimizedResumeId and matchScore. Links must refer to the account's own resumes when added. Links refer to editable records, so download your submitted files separately. The recorded 0–100 estimate is supplied by the client. Editing the description or changing linked resumes clears the estimate. The tracker never uses this field to calculate matches.

The tracker sends the current record version with edits and quick stage changes. A stale update returns HTTP 409. A failed initial history request can be retried without losing the incoming draft.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/jobs/all` | Yes | Get all job applications |
| POST | `/api/jobs/add` | Yes | Add new application |
| PUT | `/api/jobs/update` | Yes | Update application |
| DELETE | `/api/jobs/delete/:id` | Yes | Delete application |

---

## Response conventions

Account, resume and job creation return 201. Invalid input returns 400, invalid credentials 401, inaccessible resources 404, duplicate registration 409, oversized uploads 413, unsupported image types 415 and rate limits 429. Disabled providers and an unavailable database return 503. AI request failures return 502.

## 📄 License

This project is licensed under the MIT License.

---

## 👨‍💻 Author

**Vansh Pantawane**

- GitHub: [@pantawane](https://github.com/pantawane)
- LinkedIn: [Vansh Pantawane](https://linkedin.com/in/pantawane)
- Live App: [resume-generator-client.vercel.app](https://resume-generator-client.vercel.app/)

---
