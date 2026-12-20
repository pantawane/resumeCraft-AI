# Phase 2 · Private matching worker

The review stack ends at [PR #19](https://github.com/pantawane/resumeCraft-AI/pull/19). Work on `v2/private-matching-stage` is local. Both Vercel configurations exclude this branch. Keep the hosted application disabled for matching and exports until staging passes.

## Local staging check

Use the prepared Python model described in [matching setup](../matching/README.md), Docker Desktop with Linux containers, Python 3 and PowerShell. From the repository root run

    ./scripts/check_phase2.ps1

The first build requires internet access to fetch the Python image and packages. The build verifies the preinstalled MiniLM artifacts and fails if the model is unavailable. Only the files on the matching build allowlist are included. Never add resumes or environment files to that list.

The script creates a unique Compose project using `compose.phase2.yml` with an empty environment file. It generates a short-lived secret, starts a non-root matcher with a read-only filesystem, runs synthetic readiness and access checks and exercises ranking and retrieval from a separate Node client. It removes its test project on exit. No host ports are published. Do not use the legacy root Compose file for this test.

The worker exposes authenticated readiness, scoring and retrieval on a private network. It rejects browser-origin requests, invalid service credentials and oversized requests. The document renderer is absent. The existing local app retains the original development routes. The synthetic client verifies transport only. Production Express routing is unchanged.

## Local verification

- The split worker passed the private Docker probe, including authenticated Node requests, repeatable ranking, semantic retrieval, missing and wrong credentials, browser-origin rejection and absence of a render route. The read-only container used a temporary file-backed secret. The observed memory sample was 100.6 MiB after the probe, under a 768 MiB cap. This is not a peak-load measurement.
- The Python suite passed 49 tests with the offline TeX cache. The local synthetic Chrome journey also passed after the shared handlers moved. Chrome used the loopback app rather than the private worker.
- A separate Windows CPU benchmark measured 391 ms for model initialization, 10 ms median for one synthetic resume and 117 ms median for 23 across three repeatable runs. These measurements exclude network time and document compilation.

## Before hosted staging

1. Choose a hosting provider after measuring memory, latency and monthly cost. Keep the spending limit with the owner.
2. Provision a separate staging database and credentials. Test backup restoration using synthetic records. Never provide the worker with MongoDB credentials.
3. Add a sandboxed document worker with offline TeX dependencies, separate credentials and bounded CPU, storage and request duration. Test PDF readability, links, overflow and failure recovery.
4. Wire the staging API to both workers with authenticated private transport, explicit origins, timeouts and bounded retries. Keep production configuration separate. Check unavailability and invalid-response handling.
5. Run the two complete user journeys against an isolated frontend and API. Verify that existing public links and sign-in continue to work. Document deployment IDs, costs, rollback and monitoring before requesting any production approval.
