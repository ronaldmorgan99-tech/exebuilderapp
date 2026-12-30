# Phase 4.1 v3.2 — Security Hardening, Functional Closure & Source-Code Exposure Remediation

**Repository**: `ronaldmorgan99-tech/windows-build-worker`  
**Verified Base Commit (`main`)**: `0d4e5b21b65614b64d8ff38d47770e6e149bb699` (Merged PR #158)  
**Target Feature Branch**: `phase-4/security-and-live-retrieval`  
**Package Version**: `Phase 4.1 v3.2`

---

## 1. Summary of Functional Closure & Security Corrections (Phase 4.1 v3.2)

### 1. Fixed Nginx Upload-Session Recovery & Full Route Verification (`server.ts`)
- Updated `CANONICAL_NGINX_WORKER_LOCATION_REGEX` and `ensureWorkerMachineApiNginxProxy()` to support both:
  - `POST /api/worker/jobs/:jobId/upload-session`
  - `GET /api/worker/jobs/:jobId/upload-session/:sessionId` (`upload-session|upload-session/[^/]+`)
- Added `verifyNginxWorkerLocationConfig(nginxConfigContent)` which extracts the actual `location ~ <regex>` rule from `/etc/nginx/nginx_auth.conf.include`, validates all `REQUIRED_NGINX_WORKER_ROUTE_MARKERS` (including `'upload-session|upload-session/[^/]+'`, `'upload-session/[^/]+'`, `'worker/jobs/poll'`, and `'|poll|'`), compiles the regex, and tests every concrete required path (`REQUIRED_NGINX_WORKER_CONCRETE_TEST_PATHS`) and forbidden path (`FORBIDDEN_NGINX_WORKER_CONCRETE_TEST_PATHS`).
- `ensureWorkerMachineApiNginxProxy()` repairs the Nginx config whenever any individual route (such as nested `/upload-session/:sessionId` or job-specific `/api/worker/jobs/:jobId/poll`) is missing, even if other substring markers exist.

### 2. Retired & Disabled the Legacy 1-Click PowerShell Agent (`server.ts`, `src/components/WindowsBuilderModal.tsx`)
- Because a standalone one-line PowerShell download command (`WebClient.DownloadString('.../api/worker/script.ps1')`) cannot satisfy header-only `source-download` polling authentication, GitHub Actions OIDC token exchange, or run-bound `worker-upload` session authorization without weakening the security model, the legacy 1-Click PowerShell Agent has been retired and disabled:
  - `ALL /api/worker/script.ps1` returns `HTTP 410 Gone` (`error: 'ONE_CLICK_AGENT_DISABLED'`).
  - `ALL /api/worker/register` returns `HTTP 410 Gone` (`error: 'ONE_CLICK_AGENT_DISABLED'`).
  - Removed the 1-Click PowerShell Agent tab and command from `src/components/WindowsBuilderModal.tsx`.
  - Excluded `script.ps1` and `worker/register` from the Nginx machine-to-machine location regex (`FORBIDDEN_NGINX_EXPORT_ROUTE_MARKERS`).

### 3. Repaired Client Source-Download Authentication (`src/utils/jobAuthTokenStore.ts`, `FilesTab.tsx`, `WindowsBuilderModal.tsx`, `ArtifactTab.tsx`, `desktopArtifactDownloader.ts`)
- Created `src/utils/jobAuthTokenStore.ts` to store short-lived, job-bound `source-download` tokens strictly in volatile JS memory (`inMemoryJobTokens` Map), populated when `POST /api/project/upload-source` completes (`src/App.tsx`, `src/services/buildRunner.ts`, `src/components/WindowsBuilderModal.tsx`). Tokens are never persisted to `localStorage`, URLs, query strings, or console logs.
- **Files Tab (`src/components/tabs/FilesTab.tsx`)**: Uses `fetchJobSourceFilesAuthenticated(job.id, { fallbackToken: job.sourceDownloadToken })` to supply `Authorization: Bearer` and `X-Worker-Token` headers to `GET /api/worker/jobs/:jobId/source`, and renders a clear user-facing `Source Authorization Required` banner if the token is missing, expired, or rejected.
- **Copy Base64 (`src/components/WindowsBuilderModal.tsx`)**: `handleCopyBase64()` uses `fetchJobSourceBase64Authenticated(jobId, { fallbackToken: downloadToken })` to supply header-only authentication to `GET /api/project/:jobId/source.base64` and displays a user-facing `base64Error` banner on missing/expired/rejected tokens.
- **Source Build Package Downloads (`src/services/desktopArtifactDownloader.ts`, `src/components/tabs/ArtifactTab.tsx`, `src/components/WindowsBuilderModal.tsx`)**:
  - `fetchLocalServerArtifactBufferChunked(endpointUrl, options)` forwards `options.headers` (`Authorization: Bearer` and `X-Worker-Token`) on the initial request and every subsequent chunk request and retry, and rejects query-string credentials via `assertUrlHasNoQueryCredentials`.
  - `downloadBuildArtifact({ artifactType: 'source-zip' })` requires a valid job-bound `source-download` token, fails closed with `failureCode: 'SOURCE_AUTH_REQUIRED'` / `'SOURCE_AUTH_FAILED'` when missing, expired, or rejected (`401`/`403`), and **never** silently falls back to generating an unauthenticated local ZIP or treating an error response as a valid download.

### 4. Closed Diagnostics Metadata Disclosure (`server.ts`, `src/components/WindowsBuilderModal.tsx`)
- Enforced `enforceSourceDownloadAuth(req, res, jobId)` on all `/api/project/:jobId/diagnostics` aliases (`/api/project/:jobId/diagnostics`, `/api/project/:jobId/source.zip/diagnostics`, `/project/:jobId/diagnostics`, `/project/:jobId/source.zip/diagnostics`) and `/api/project/:jobId/validate-zip`.
- Unauthenticated requests return `HTTP 401 SOURCE_AUTH_REQUIRED` before reading or returning private source file paths (`sourceFiles`), file counts, or archive sizes, and `/diagnostics` no longer mints fresh tokens for unauthenticated callers.
- Updated `verifyZipOnServer()` in `src/components/WindowsBuilderModal.tsx` to use `fetchProjectDiagnosticsAuthenticated`.

---

## 2. Complete Endpoint Authorization Table (All Source-Content, Diagnostics & Worker Routes)

| Endpoint | Returns Source / Metadata? | Required Token Scope | Accepted Headers | Missing Auth | Query `?token=` | Wrong Scope / Wrong Job |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/project/:jobId/source.zip` (+ `/bundle.zip`, `/download-zip`, `/project/:jobId/...`) | Yes (ZIP archive, chunk/Range supported) | `source-download` | `Authorization: Bearer`, `X-Worker-Token` | `401 SOURCE_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `GET /api/project/:jobId/source.base64` (+ `/bundle-base64`) | Yes (Base64 ZIP) | `source-download` | `Authorization: Bearer`, `X-Worker-Token` | `401 SOURCE_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `GET /api/project/:jobId/diagnostics` (+ `/source.zip/diagnostics`, `/project/:jobId/...`) | Yes (`sourceFiles` paths, archive metrics) | `source-download` | `Authorization: Bearer`, `X-Worker-Token` | `401 SOURCE_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `GET /api/project/:jobId/validate-zip` | Yes (ZIP entry paths & integrity) | `source-download` | `Authorization: Bearer`, `X-Worker-Token` | `401 SOURCE_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `GET /api/worker/jobs/:jobId/source` | Yes (`sourceFiles` map) | `source-download` | `Authorization: Bearer`, `X-Worker-Token` | `401 SOURCE_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `GET /api/worker/jobs/:jobId/sources` | Yes (`sourceFiles` map) | `source-download` | `Authorization: Bearer`, `X-Worker-Token` | `401 SOURCE_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `GET /api/worker/jobs/:jobId/status?includeFiles=true` | Yes (`job.sourceFiles`) | `source-download` | `Authorization: Bearer`, `X-Worker-Token` | `401 SOURCE_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `GET /api/worker/jobs/:jobId/status` (default) | **No** (explicit top-level & nested allowlist) | None | N/A | `200` (allowlisted metadata only) | `401 QUERY_TOKEN_PROHIBITED` | N/A |
| `GET /api/worker/jobs/poll` (+ `/api/worker/jobs/:jobId/poll`) | Yes (job-bound `job.sourceFiles`) | `source-download` | `Authorization: Bearer`, `X-Worker-Token` | `401 SOURCE_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `GET /api/artifact/download/:jobId/source` (and uncompiled `/zip`) | Yes (ZIP archive) | `source-download` | `Authorization: Bearer`, `X-Worker-Token` | `401 SOURCE_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `GET /api/project/:jobId/info` | **No** (`downloadToken` omitted unless authenticated) | Optional `source-download` | `Authorization: Bearer`, `X-Worker-Token` | `200` (no token/source) | `401 QUERY_TOKEN_PROHIBITED` | Omits `downloadToken` |
| `POST /api/worker/jobs/:jobId/auth/token-exchange` | No (issues scoped token) | GitHub Actions OIDC JWT | `Authorization: Bearer <OIDC>` | `401 OIDC_TOKEN_MISSING` | `401 QUERY_TOKEN_PROHIBITED` | `403` claim/job/run mismatch |
| `POST /api/worker/jobs/:jobId/upload-session` | No | `worker-upload` or OIDC JWT | `Authorization: Bearer`, `X-Worker-Token` | `401 WORKER_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `GET /api/worker/jobs/:jobId/upload-session/:sessionId` | No (resumable byte offsets) | Upload session token | `Authorization: Bearer`, `X-Upload-Session-Token` | `401 UPLOAD_AUTHORIZATION_MISSING` | `401 QUERY_TOKEN_PROHIBITED` | `403` session/job/scope mismatch |
| `PUT /api/worker/jobs/:jobId/upload-chunk` | No | Upload session token | `Authorization: Bearer`, `X-Upload-Session-Token` | `401 UPLOAD_AUTHORIZATION_MISSING` | `401 QUERY_TOKEN_PROHIBITED` | `403` session/job/scope mismatch |
| `POST /api/worker/jobs/:jobId/upload-complete` | No | Upload session token | `Authorization: Bearer`, `X-Upload-Session-Token` | `401 UPLOAD_AUTHORIZATION_MISSING` | `401 QUERY_TOKEN_PROHIBITED` | `403` session/job/scope mismatch |
| `POST /api/worker/jobs/:jobId/upload-artifact` | No | `worker-upload` or OIDC JWT | `Authorization: Bearer`, `X-Worker-Token` | `401 WORKER_AUTH_REQUIRED` | `401 QUERY_TOKEN_PROHIBITED` | `403 SCOPE_MISMATCH` / `403 JOB_ID_MISMATCH` |
| `ALL /api/worker/script.ps1`, `ALL /api/worker/register` | Retired (`410 Gone`) | Disabled | N/A | `410 ONE_CLICK_AGENT_DISABLED` | `410 ONE_CLICK_AGENT_DISABLED` | `410 ONE_CLICK_AGENT_DISABLED` |

---

## 3. GitHub Transfer & PR Instructions

```bash
git checkout main
git pull origin main
# Verify main HEAD is 0d4e5b21b65614b64d8ff38d47770e6e149bb699
git checkout -b phase-4/security-and-live-retrieval

# Extract archive in repo root
unzip -o phase-4-1-v3-2-security-and-functional-closure.zip -x "PHASE4-1-README.md" "SECURITY-REVIEW.md" "VERIFICATION-RESULTS.md" "MANIFEST.json" "SHA256SUMS.txt"

# Run full verification suite
npx tsx tests/test-source-zip.ts
npx tsx tests/test-phase4-1-security-and-oidc.ts
npx tsx tests/test-phase4-github-release-delivery.ts
npx tsx tests/test-artifact-quota-and-release-fallback.ts
npx tsx tests/test-double-zip-download.ts
npx tsc --noEmit
npm run build
```
