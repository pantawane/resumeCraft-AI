# Day 1 engineering record

Base commit 0c3dd41. Local branches form a stack. Review each against the preceding branch to avoid duplicate diffs. The two Vercel configuration files disable Git deployments for the four named review branches. Review the release checklist before any deployment. Merge in order, retargeting later reviews to develop after their prerequisites land.

## Development and test isolation

**Proposed PR title** — Isolate development services and run API tests on disposable MongoDB

**Branch** — v2/development-setup into develop

**Purpose** — Separate integration tests from user data. A test process owns a temporary loopback MongoDB instance. Suites receive random database names, check the connection before clearing collections and disconnect on exit. The API does not listen on a fixed port in tests.

**Verification** — The original 17 tests passed with the new runner. The final stack uses port 27182 for daily development and an OS-assigned port for tests. Run the commands in the README.

**Compatibility and rollback** — Requires mongod on PATH. The former test watch command was removed. Reverting restores unsafe legacy test cleanup, so keep tests disabled until an equivalent isolation mechanism exists.

## Private data and provider boundaries

**Proposed PR title** — Protect resume and job ownership, validate uploads and sandbox template previews

**Branch** — v2/security-and-imports into v2/development-setup

**Purpose** — Limit mutable fields, authenticate before parsing images, cap file sizes and sanitize generated HTML before preview or export. Remove diagnostic callbacks and stop tracking old logs. Express 5 forwards rejected controller promises to the common error middleware. Parsing and provider boundaries handle expected failures locally.

**Verification** — Added seven API boundary tests and six import and image regression cases. Together they cover private/public transitions, cross-account access, job validation, upload limits, bad JSON, link protocols and provider isolation. Client lint passed with zero warnings and the build succeeded. Run the README checks and separately review generated template fidelity in a controlled browser.

**Compatibility and rollback** — The README lists changed status codes. Preview requires dedicated settings and hosted servers require CLIENT_ORIGIN. No schema migration. Restore matching client and server builds together if rollback is needed. Untracking logs leaves prior Git history intact.

## CI and operating instructions

**Proposed PR title** — Run client and API checks on development PRs and document the release process

**Branch** — v2/quality-checks into v2/security-and-imports

**Purpose** — Use a dedicated development MongoDB port, replace outdated setup instructions and add read-only CI checks for both main and develop. CI does not need deployment credentials.

**Verification** — Parsed both workflow YAML files locally. Checked the app route, local API base, CORS and MongoDB connectivity with temporary data. Verified rejection of an alternate development URI, a development database in test mode and missing preview settings. GitHub-hosted jobs are pending.

**Compatibility and rollback** — Existing application data stays unchanged. Restoring prior workflows reintroduces gaps in test coverage. Review the release checklist first.

## Current verification boundaries

| Area | Local evidence | Outstanding work |
| --- | --- | --- |
| Accounts | Registration, logout, login, current user and authentication errors | Browser session expiry |
| Resumes | Browser edit, delayed load, persistence, public sharing, revocation, PDF printing, text extraction and API deletion | Provider-backed import with isolated credentials |
| Job tracker | Browser creation, edit, reload, deletion and API ownership checks | Accessibility review |
| Template generation | Client build and isolation controls | Browser preview and download fidelity |
| AI tools | External requests disabled by default. Synthetic provider responses verified all nine handlers and image upload | Provider-enabled ATS, writing, interview, LinkedIn and bullet workflows |
| Deployment | Local startup checks and workflow syntax | Vercel settings, database backup, production URLs and rollback rehearsal |

PDF extraction dynamically loads PDF.js and uses the matching bundled worker for resume and LinkedIn imports. The local main bundle measured about 466 kB before compression. The TypeScript implementation is still separate from the live JavaScript entry point. Carry these protections into the migration and rerun the tests against the selected runtime.
