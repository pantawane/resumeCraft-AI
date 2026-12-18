# Release checklist

The workflows only run checks. Vercel Git integrations can still deploy independently on push.

## Before publishing a branch

- [ ] Check both Vercel projects, production branches, root directories, domains, build commands and Git triggers. Record both current deployment IDs.
- [ ] Confirm a restorable database backup and test restoration separately. Use preview credentials with no production database privileges.
- [ ] Set PREVIEW_MONGODB_URI and PREVIEW_JWT_SECRET on the preview server only. Set PREVIEW_API_URL on the preview client only. Check normalized hosts and database identities manually. The code detects identical strings, not equivalent aliases.
- [ ] Set CLIENT_ORIGIN on the server to the exact frontend origin without a trailing slash. Verify Vercel system variables, VERCEL_ENV=preview and NODE_ENV=production on the preview server.
- [ ] Review branch protections, preview access controls and sensitive files. Keep production secrets out of previews and CI.

## Before merging to main

- [ ] Verify recruiter links, public resumes, login and dashboard. Verify backward-compatible endpoints.
- [ ] Check production CLIENT_ORIGIN, MONGODB_URI, JWT_SECRET, client VITE_BASE_URL and provider settings. The updated server requires CLIENT_ORIGIN.
- [ ] Verify frontend preview calls only the preview backend. Test synthetic accounts, editing, sharing, revoking, uploads and job tracking. Test external providers separately with controlled credentials.
- [ ] Review dependencies and run both GitHub checks. Obtain explicit production approval. Avoid destructive data migrations.
- [ ] Release the compatible API first, then the client. Verify CORS, login and shared links immediately.

## Recovery

Stop rollout. Restore prior frontend and backend deployments using the recorded IDs. Recheck links and login. Database recovery is independent and requires a reviewed recovery plan.
