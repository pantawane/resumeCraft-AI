# Release checklist

The workflows only run checks. Vercel Git integrations can still deploy independently on push.

## Review without a deployment

Both application roots exclude develop, v2/development-setup, v2/security-and-imports, v2/quality-checks, v2/typescript-server, v2/typescript-client, v2/typescript-regression, v2/profile-api, v2/profile-workspace, v2/matching-engine, v2/local-matching, v2/personal-retrieval, v2/evidence-optimizer, v2/document-service, v2/tecnoai-documents, v2/application-history, v2/release-integration, v2/profile-resume-import, v2/account-editor-fixes, v2/degree-requirements and v2/verified-tailoring from automatic Vercel Git deployments. Confirm both files contain the exclusions at the exact head being published. A renamed branch or manual deployment is outside this safeguard. Never publish an unguarded copy while environments share credentials.

## Before enabling any preview or production release

- [ ] Check both Vercel projects, production branches, root directories, domains, build commands and Git triggers. Record both current deployment IDs.
- [ ] Confirm a restorable database backup and test restoration separately. Use preview credentials with no production database privileges.
- [ ] Set PREVIEW_MONGODB_URI and PREVIEW_JWT_SECRET on the preview server only. Set PREVIEW_API_URL on the preview client only. Check normalized hosts and database identities manually. The code detects identical strings, not equivalent aliases.
- [ ] Set CLIENT_ORIGIN on the server to the exact frontend origin without a trailing slash. Verify Vercel system variables, VERCEL_ENV=preview and NODE_ENV=production on the preview server.
- [ ] Review branch protections, preview access controls and sensitive files. Keep production secrets out of previews and CI.

- [ ] Keep the local matcher on loopback. Before hosted release, provide a private authenticated matching service and verify hosted report availability or hide that workflow.

- [ ] Keep document routes local until a private sandboxed worker is available. Test PDF links, one-page output, source downloads and ownership of cover letter inputs.

- [ ] Test automatic tailoring on an isolated deployment with reviewed and pending profile entries. Check version ownership, duplicate requests, one-page rendering and score regression handling. Verify the unique partial index on userId and automaticKey before admitting traffic.
- [ ] Verify both the import and automatic tailoring changes are in the reviewed release candidate. Keep the local-only gate until hosted matching, retrieval and document isolation pass.

## Before merging to main

- [ ] Verify recruiter links, public resumes, login and dashboard. Verify backward-compatible endpoints.
- [ ] Check production CLIENT_ORIGIN, MONGODB_URI, JWT_SECRET, client VITE_BASE_URL and provider settings. The updated server requires CLIENT_ORIGIN.
- [ ] Verify frontend preview calls only the preview backend. Test synthetic accounts, editing, sharing, revoking, uploads and job tracking. Test external providers separately with controlled credentials.
- [ ] Review dependencies and run both GitHub checks. Obtain explicit production approval. Avoid destructive data migrations.
- [ ] Release the compatible API first, then the client. Verify CORS, login and shared links immediately.

## Recovery

Stop rollout. Restore prior frontend and backend deployments using the recorded IDs. Recheck links and login. Database recovery is independent and requires a reviewed recovery plan.
