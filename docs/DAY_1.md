# Day 1 engineering record

Base commit 0c3dd41. Local branches form a stack. Review each against the preceding branch to avoid duplicate diffs. Publish only after the release checklist permits pushing. Merge in order, retargeting later reviews to develop after their prerequisites land.

## Development and test isolation

**Proposed PR title** — Isolate development services and run API tests on disposable MongoDB

**Branch** — chore/development-setup into develop

**Purpose** — Separate integration tests from user data. A test process owns a temporary loopback MongoDB instance. Suites receive random database names, check the connection before clearing collections and disconnect on exit. The API does not listen on a fixed port in tests.

**Verification** — The original 17 tests passed with the new runner. The final stack uses port 27182 for daily development and an OS-assigned port for tests. Run the commands in the README.

**Compatibility and rollback** — Requires mongod on PATH. The former test watch command was removed. Reverting restores unsafe legacy test cleanup, so keep tests disabled until an equivalent isolation mechanism exists.

## Private data and provider boundaries

**Proposed PR title** — Protect resume and job ownership, validate uploads and sandbox template previews

**Branch** — fix/security-hardening into chore/development-setup

**Purpose** — Limit mutable fields, authenticate before parsing images, cap file sizes and sanitize generated HTML before preview or export. Remove diagnostic callbacks and stop tracking old logs. Express 5 forwards rejected controller promises to the common error middleware. Parsing and provider boundaries handle expected failures locally.

**Verification** — Added seven API tests. They cover private/public transitions, cross-account access, job validation, upload limits, bad JSON, link protocols and provider isolation. Client lint passed with zero warnings and the build succeeded. Run the README checks and separately review generated template fidelity in a controlled browser.

**Compatibility and rollback** — The README lists changed status codes. Preview requires dedicated settings and hosted servers require CLIENT_ORIGIN. No schema migration. Restore matching client and server builds together if rollback is needed. Untracking logs leaves prior Git history intact.

## CI and operating instructions

**Proposed PR title** — Run client and API checks on development PRs and document the release process

**Branch** — chore/quality-checks into fix/security-hardening

**Purpose** — Use a dedicated development MongoDB port, replace outdated setup instructions and add read-only CI checks for both main and develop. CI does not need deployment credentials.

**Verification** — Parsed both workflow YAML files locally. Checked the app route, local API base, CORS and MongoDB connectivity with temporary data. Verified rejection of an alternate development URI, a development database in test mode and missing preview settings. GitHub-hosted jobs are pending.

**Compatibility and rollback** — Existing application data stays unchanged. Restoring prior workflows reintroduces gaps in test coverage. Review the release checklist first.

## Current verification boundaries

| Area | Local evidence | Outstanding work |
| --- | --- | --- |
| Accounts | Registration, login, current user and authentication errors | Browser session expiry |
| Resumes | Create, read, update, delete, share, private access | Browser editing, PDF upload and download |
| Job tracker | Create, edit, validate, owner-only deletion | Browser workflow |
| Template generation | Client build and isolation controls | Browser preview and download fidelity |
| AI tools | Authenticated requests blocked with providers disabled | Provider-enabled ATS, writing, interview, LinkedIn and bullet workflows |
| Deployment | Local startup checks and workflow syntax | Vercel settings, database backup, production URLs and rollback rehearsal |

The client build warns about a main bundle larger than 500 kB. Track route-level splitting for the frontend migration. The TypeScript implementation is still separate from the live JavaScript entry point. Carry these protections into the migration and rerun the tests against the selected runtime.
