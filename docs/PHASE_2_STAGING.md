# Phase 2 staging

This is a disposable local release rehearsal on the review branch. The API binds to 127.0.0.1:15008 on the host. The test frontend uses 127.0.0.1:15178. Use synthetic accounts only. The normal local account, production database and Vercel deployments are outside this stack.

## Reproduce on Windows

Use PowerShell 7.2+, Docker Desktop in Linux x86-64 mode, Chrome, Node with client dependencies installed, and Python with Playwright and PyMuPDF. Follow the [model and Tectonic instructions](../matching/README.md) to install the model and warm the v33 package cache. Run both commands from the repository root after each change.

    pwsh -File scripts/prepare_stage.ps1
    pwsh -File scripts/check_phase2.ps1

Preparation downloads Tectonic 0.17.0 for Linux, verifies its SHA-256, copies the public package cache and builds the frontend for the staging API. Keep the ignored .local-data/texstage directory dedicated to those tools. The first Docker build needs internet for dependencies. Only the compiler preparation step runs with networking disabled at build time.

The check creates a unique Compose project and five temporary secrets. Use compose.phase2.yml exclusively. External AI and image providers are disabled. The API rejects inherited JWT or Mongo credentials in staging. MongoDB uses temporary storage and a database-scoped readWrite account. Only MongoDB receives the admin password. A separate collection receives the restore so source records stay intact.

The API connects to each worker over a separate internal Docker network using distinct bearer credentials. Neither worker publishes a port or joins the database network. Each runs without root or Linux capabilities, with read-only root, 768 MiB memory, two CPUs and 96 processes maximum. The renderer uses a 128 MiB temporary filesystem, the bundled template, untrusted offline Tectonic and one active compile. Readiness requires a real sample render. The local Docker networks use HTTP. Use authenticated encrypted transport across hosts.

## What to verify

- Run the worker probes for request validation, credentials, ranking, retrieval and offline PDF generation.
- Exercise registration, login, evidence import, editing, matching, tailoring, tracking, sharing and downloads in isolated headless Chrome. The browser blocks other sites. The tracker test deliberately simulates one failed request. Inspect the one-page PDF text and five links and check LaTeX source.
- Back up the synthetic resumes collection, restore into a new collection and compare sorted records. This checks documents only. A full hosted recovery rehearsal also needs indexes, users, jobs, profiles and retention checks.
- Stop both workers and require HTTP 503 on matching and rendering while login and resume reads work. Restart them and require HTTP 200 on both routes. External AI must remain disabled.
- Cleanup removes the named project, temporary volumes, secrets and project images. If interrupted, use the printed project name to inspect only that project's containers and networks. Never run a global prune.

## Cost and release decision

An initial Docker snapshot after the browser journey measured API 51 MiB, matcher 101 MiB, renderer 98 MiB and MongoDB 384 MiB. This excludes host overhead and peak load. Do not size production from a single sample.

| Option | Indicative monthly spend before taxes |
| --- | --- |
| Existing laptop | No extra hosting fee. Suitable for private checks. |
| [Railway](https://docs.railway.com/pricing) | Hobby minimum USD 5 toward usage. RAM USD 10 per GB-month, CPU USD 20 per vCPU-month. Holding 0.65 GB all month would cost USD 6.50 for RAM alone. |
| [Amazon Lightsail](https://aws.amazon.com/lightsail/pricing/) | Linux with public IPv4 and 2 GB RAM costs USD 12. Include extra snapshot and transfer fees as applicable. |
| [MongoDB Atlas M0](https://www.mongodb.com/pricing) | Free 512 MB tier without managed backup. Separate database option for synthetic tests. Compute still needs hosting. |

Keep the INR 500 ceiling. At an illustrative INR 90 per USD, the Railway RAM example is INR 585 and Lightsail is INR 1080. Actual billing depends on exchange rate, tax, usage and region. Evaluate sleeping services with synthetic data before choosing a paid plan.

## Cloud rehearsal

Build from the repository root with `docker build -f Dockerfile.stage -t rc-cloud:check .`. The Dockerfile-specific allowlist excludes local credentials, exports and model caches. The build fetches the pinned encoder and compiler and prepares TeX packages with synthetic content. Package names in matching/tecnoai.prefetch accelerate the first build.

Use one Free Render Docker web service named rc-v2-stage from v2/private-matching-stage. Set Dockerfile Path to ./Dockerfile.stage and disable automatic deploys. Keep production projects and domains separate. Confirm there is no payment method and enough shared free quota before deploying.

Set RC_STAGE_ATLAS_HOST to the bare rc-v2-stage Atlas hostname. The rc_stage account should have readWrite only on resumecraft_stage. Store RC_STAGE_PASSWORD and an unrelated random RC_STAGE_INVITE in Render's secret environment settings. Never pass credentials in URLs or build arguments. Restrict Atlas ingress to approved staging egress ranges. Keep private data out of this environment.

Open the service and enter the invitation. The Secure, HttpOnly cookie expires after eight hours. Use Generate in the staging service environment to create an independent RC_STAGE_SESSION_KEY (at least 32 random characters) before deploying. Missing, short or reused values stop startup. Keep it stable across restarts. Rotating it signs everyone out. Worker tokens still rotate at startup. To verify continuity, sign in, save a synthetic draft, restart the same revision, reload the editor and save again without logging in. The invitation still expires independently. GET /api/stage-ready checks the database and both workers. Check the invitation wall, login, save/reload, scoring, export and logout after each deploy. A working homepage alone does not verify connectivity.

The workers use separate Linux users, tokens and loopback ports in a shared container. This setup lacks the network and filesystem isolation of the dedicated local containers. Keep the stronger isolation for production. Suspend the staging service and revoke its dedicated credentials and IP entries when testing ends.

### Hosted rehearsal checks

Test the cloud launcher with Docker's `--cap-drop=KILL` and synthetic settings. Stop the container after both workers report ready. Expect exit code 0 and a shutdown log confirming three processes reaped. On restricted hosts the launcher retries denied signals as the target service user without passing any environment secrets. After deploying, restart the new revision and inspect the retiring instance's logs separately from the previous revision.

Use GET /api/stage-ready for the Render health check. It has a separate 60-per-minute limit in cloud staging. Sharing the application budget caused HTTP 429, restarts and session loss. Observe at least 15 minutes of continuous checks and confirm a signed-in session can still save a draft.

For a synthetic comparison, save two distinct originals and one verified skill. Rank both, tailor the winner, open the editable copy and repeat the same job. Confirm the original scores are unchanged and the second run finds the existing version. Verify upload separately from manual entry. Renew temporary Atlas network entries only while rehearsal access is needed.

## Hosted release gate

Verify production routing separately. Run both journeys, test earlier share links using fixtures, monitor errors, worker timeouts and peak memory under load, verify backup recovery and record deployment IDs. Roll back by restoring the previous API and frontend versions together. Keep schema changes backward compatible and rehearse restoration into a separate database. Leave main and production unchanged pending approval.
