# Phase 4.1 v3.2 — Adversarial Security & Functional Closure Audit Report

**Repository**: `ronaldmorgan99-tech/windows-build-worker`  
**Baseline Commit**: `0d4e5b21b65614b64d8ff38d47770e6e149bb699` (PR #158)  
**Target Branch**: `phase-4/security-and-live-retrieval`

## 1. Executive Summary of Remediated Findings (Phase 4.1 v3.2)

### Finding 1 (v3.2 High): Nginx Upload-Session Recovery Route Omitted Nested `:sessionId` & Substring Marker Check Missed Partial Route Omissions
- **Defect**: The GitHub Actions Windows workflow queries `GET /api/worker/jobs/:jobId/upload-session/:sessionId` during chunked upload recovery, but the Nginx machine-to-machine location regex matched only `/api/worker/jobs/:jobId/upload-session`. In addition, `REQUIRED_NGINX_WORKER_ROUTE_MARKERS` checked `'worker/jobs/poll'` and `'upload-session'`, which could pass substring checks even if `:jobId/poll` (`|poll|`) or `upload-session/[^/]+` were missing from the regex.
- **Remediation**:
  1. Updated `CANONICAL_NGINX_WORKER_LOCATION_REGEX` in `server.ts` to include `upload-session|upload-session/[^/]+` and `|poll|`.
  2. Added `verifyNginxWorkerLocationConfig(nginxConfigContent)` which extracts the live `location ~ <regex>` rule, checks all `REQUIRED_NGINX_WORKER_ROUTE_MARKERS` (`'upload-session|upload-session/[^/]+'`, `'upload-session/[^/]+'`, `'worker/jobs/poll'`, `'|poll|'`, etc.), compiles the regex, and tests every concrete required path (`REQUIRED_NGINX_WORKER_CONCRETE_TEST_PATHS`, including `/api/worker/jobs/job-123/upload-session/sess-abc-999`, `/api/worker/jobs/poll`, and `/api/worker/jobs/job-123/poll`) and forbidden path (`FORBIDDEN_NGINX_WORKER_CONCRETE_TEST_PATHS`).
  3. Updated `ensureWorkerMachineApiNginxProxy()` to repair `/etc/nginx/nginx_auth.conf.include` whenever `verifyNginxWorkerLocationConfig` fails.

### Finding 2 (v3.2 High): Legacy 1-Click PowerShell Agent Incompatible with Job-Bound Header Authentication & OIDC Token Exchange
- **Defect**: `GET /api/worker/script.ps1` and `POST /api/worker/register` remained reachable and the UI (`WindowsBuilderModal.tsx`) still offered a 1-Click PowerShell Agent command (`WebClient.DownloadString('.../api/worker/script.ps1')`) that polled `/api/worker/jobs/poll` and posted to `/api/worker/jobs/:jobId/upload-artifact` without job-bound `source-download` or `worker-upload` header tokens.
- **Remediation**:
  1. Retired and disabled `ALL /api/worker/script.ps1` and `ALL /api/worker/register` in `server.ts`, returning `HTTP 410 Gone` with `{ error: 'ONE_CLICK_AGENT_DISABLED' }`.
  2. Removed the 1-Click PowerShell Agent tab and command from `src/components/WindowsBuilderModal.tsx`.
  3. Added `script\.ps1` and `worker/register` to `FORBIDDEN_NGINX_EXPORT_ROUTE_MARKERS` and `FORBIDDEN_NGINX_WORKER_CONCRETE_TEST_PATHS`.

### Finding 3 (v3.2 High): Client Source-Download Flows (`FilesTab`, `Copy Base64`, Chunked `source-zip` Download) Lacked Header Token Propagation
- **Defect**: After server-side source endpoints were locked down with `enforceSourceDownloadAuth`, browser client flows in `FilesTab.tsx`, `WindowsBuilderModal.tsx` (`handleCopyBase64`), and `desktopArtifactDownloader.ts` (`downloadBuildArtifact` for `source-zip` and `fetchLocalServerArtifactBufferChunked`) either called protected source routes without `Authorization: Bearer` / `X-Worker-Token` headers or risked falling back to local unverified ZIP generation on failure.
- **Remediation**:
  1. Created `src/utils/jobAuthTokenStore.ts` to keep job-bound `source-download` tokens strictly in volatile memory (`inMemoryJobTokens`), populated when `POST /api/project/upload-source` succeeds (`src/App.tsx`, `src/services/buildRunner.ts`, `src/components/WindowsBuilderModal.tsx`).
  2. Updated `src/components/tabs/FilesTab.tsx` to call `fetchJobSourceFilesAuthenticated` and display a clear user-facing error banner when the token is missing, expired, or rejected.
  3. Updated `handleCopyBase64()` in `src/components/WindowsBuilderModal.tsx` to call `fetchJobSourceBase64Authenticated` and display `base64Error` on auth failure.
  4. Updated `fetchLocalServerArtifactBufferChunked` and `downloadBuildArtifact` (`src/services/desktopArtifactDownloader.ts`) to require a valid job-bound `source-download` token for `source-zip` downloads, preserve `Authorization: Bearer` and `X-Worker-Token` headers across every chunk request and retry, reject `?token=` query credentials, and fail closed (`SOURCE_AUTH_REQUIRED` / `SOURCE_AUTH_FAILED`) without silent fallback.

### Finding 4 (v3.2 High): Unauthenticated Diagnostics Metadata & Token Disclosure on `/api/project/:jobId/diagnostics` & `/validate-zip`
- **Defect**: `GET /api/project/:jobId/diagnostics` (and its aliases) and `GET /api/project/:jobId/validate-zip` returned `sourceFiles` path lists, file counts, archive sizes, and newly generated token metadata without requiring authentication.
- **Remediation**:
  1. Enforced `enforceSourceDownloadAuth(req, res, jobId)` at the entry of all `/api/project/:jobId/diagnostics` aliases and `/api/project/:jobId/validate-zip`.
  2. Removed unauthenticated token minting from `/diagnostics`; it now validates the caller's existing header-supplied `source-download` token before reading job metadata.
  3. Updated `verifyZipOnServer()` in `src/components/WindowsBuilderModal.tsx` to use `fetchProjectDiagnosticsAuthenticated`.

### Finding 5 (v3.2 Medium): Nested Status Response Allowlists & Upload-Artifact Pre-Payload Auth Enforcement
- **Remediation**:
  1. Verified and tested strict nested allowlists in `buildSafeWorkerJobStatusResponse` (`sourceZipMeta`, `repositorySync`, `result`, `result.zipArtifact`, and `result.steps`) and applied the same sanitized `result` allowlist to `GET /api/jobs`.
  2. Updated `verifyArtifactUploadSessionAuth` (`server/workerManager.ts`) and `POST /api/worker/jobs/:jobId/upload-artifact` (`server.ts`) so unauthenticated, wrong-scope (`source-download`), and wrong-job tokens are rejected with `401`/`403` before inspecting upload payloads.

## 2. Verification Scope Distinction
- **Local Express vs. Real Nginx Reverse-Proxy**: Both direct Express HTTP tests and live Nginx reverse-proxy requests (through port 8080 / Cloud Run external ingress without browser cookies) were executed and verified.
- **Redis TLS Verification Scope**: `RedisOidcReplayStore` (`rediss://`) was verified using real Node `tls.connect()` sockets against an in-process `tls.createServer()` RESP server (`EmbeddedRedisRespServer`) with OpenSSL-generated X.509 CA and server certificates (testing trusted CA, untrusted CA rejection, hostname mismatch `ERR_TLS_CERT_ALTNAME_INVALID`, non-downgrade on plaintext port, and RESP `AUTH <username> <password>` ACL checks). Interoperability against an external standalone Redis 6+ server binary was not executed in-container because `redis-server` is not installed in the container image.
