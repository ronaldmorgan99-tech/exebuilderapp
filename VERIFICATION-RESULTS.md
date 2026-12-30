# Phase 4.1 v3.2 — Complete Verification Results

All 7 mandatory verification commands were executed in `/app/applet` against the Phase 4.1 v3.2 implementation:

| # | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| 1 | `npx tsx tests/test-source-zip.ts` | **PASS (589/589)** | Includes updated `TEST 3` verifying `401`/`403`/`200` access controls on `/api/project/:jobId/diagnostics`, authenticated `TEST 95`, and expanded `TEST 96` covering all source-exposure routes, retired `/api/worker/script.ps1` & `/api/worker/register` (`410 ONE_CLICK_AGENT_DISABLED`), and authenticated `/api/project/:jobId/validate-zip`. |
| 2 | `npx tsx tests/test-phase4-1-security-and-oidc.ts` | **PASS (24/24 groups)** | Includes **Test 22** (real `tls.connect()` Redis TLS `rediss://` socket + RESP protocol tests against `EmbeddedRedisRespServer` with OpenSSL X.509 certificates), **Test 23** (Nginx worker polling, OIDC polling token trace & job binding, removed export routes `404`), and **Test 24** (all 10 Phase 4.1 v3.2 functional closure & regression items). |
| 3 | `npx tsx tests/test-phase4-github-release-delivery.ts` | **PASS (20/20)** | Strict Release-to-job matching, private Release asset octet-stream retrieval, PE32+ validation, SHA-256 verification, and delivery states. |
| 4 | `npx tsx tests/test-artifact-quota-and-release-fallback.ts` | **PASS (18/18)** | Quota fallback, chunked binary transport, GCS signed URLs, and uncompiled source package auth isolation. |
| 5 | `npx tsx tests/test-double-zip-download.ts` | **PASS (79/79)** | Double-ZIP outer/inner SHA-256 preservation, PE validation, and chunked download parity. |
| 6 | `npx tsc --noEmit` | **PASS (0 errors)** | Full TypeScript typecheck across client, server, and test suites. |
| 7 | `npm run build` | **PASS** | Production Vite bundle compiled cleanly (`dist/index.html` + assets). |

---

## Verification Scope & Environment Notes

1. **Local Express HTTP Tests vs. Live Nginx Reverse-Proxy Verification**:
   - **Local Express HTTP Tests**: Executed directly against ephemeral `http.createServer(app)` loopback listeners in `test-source-zip.ts` and `test-phase4-1-security-and-oidc.ts`.
   - **Live Nginx Reverse-Proxy Verification**: Executed against `/etc/nginx/nginx_auth.conf.include` and the external Cloud Run / Nginx reverse-proxy endpoint (`https://ais-dev-46xb2woy55xcpfu34algls-26704796627.us-west1.run.app`) without browser cookies:
     - `GET /api/worker/jobs/job-live-test/upload-session/sess-live-test` -> `HTTP/2 401` JSON from Express (`{"success":false,"error":"Upload authorization token is required."}`).
     - `GET /api/worker/jobs/poll` -> `HTTP/2 401` JSON from Express (`{"error":"SOURCE_AUTH_REQUIRED",...}`).
     - `GET /api/worker/jobs/job-live-test/poll` -> `HTTP/2 401` JSON from Express (`{"error":"SOURCE_AUTH_REQUIRED",...}`).
     - `GET /api/project/job-live-test/diagnostics` -> `HTTP/2 401` JSON from Express (`{"error":"SOURCE_AUTH_REQUIRED",...}`).
     - `GET /api/worker/script.ps1` -> `HTTP 410 Gone` (`{"error":"ONE_CLICK_AGENT_DISABLED",...}`).
     - `POST /api/worker/register` -> `HTTP 410 Gone` (`{"error":"ONE_CLICK_AGENT_DISABLED",...}`).
2. **Redis TLS (`rediss://`) Verification Scope**:
   - **Executed in Test 22**: Real Node `tls.connect()` client sockets against an in-process `tls.createServer()` RESP protocol server (`EmbeddedRedisRespServer`) using OpenSSL-generated CA and server certificates (testing trusted CA handshake, untrusted CA rejection, hostname mismatch `ERR_TLS_CERT_ALTNAME_INVALID`, non-downgrade when connecting `rediss://` to a plaintext TCP port, RESP `AUTH <username> <password>` ACL validation, and atomic `SET key val PX ttl NX` replay protection).
   - **Not Executed in Container**: Interoperability against an external standalone Redis 6+ server binary (`redis-server`), because the Redis server binary is not installed in this container environment.

---

## Phase 4.1 v3.2 Regression Matrix (Section 5 Items 1–10)

| # | Regression Item | Expected Behavior | Verified Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Nginx matching `/upload-session/:sessionId` | Matches both `/api/worker/jobs/:jobId/upload-session` and `/api/worker/jobs/:jobId/upload-session/:sessionId` | `verifyNginxWorkerLocationConfig` & live Nginx proxy returned Express JSON | PASS |
| 2 | Nginx repair when only nested `upload-session/[^/]+` is missing | `verifyNginxWorkerLocationConfig` detects missing nested path and `ensureWorkerMachineApiNginxProxy` repairs it | Detected `/api/worker/jobs/job-123/upload-session/sess-abc-999` & repaired | PASS |
| 3 | Nginx repair when only job-specific `:jobId/poll` is missing | `verifyNginxWorkerLocationConfig` detects missing `:jobId/poll` even when `/api/worker/jobs/poll` is present and repairs it | Detected `/api/worker/jobs/job-123/poll` & repaired | PASS |
| 4 | 1-Click PowerShell Agent retired/disabled | `/api/worker/script.ps1` & `/api/worker/register` return `410 ONE_CLICK_AGENT_DISABLED`; UI tab/command removed | `410 Gone` verified; `WindowsBuilderModal.tsx` contains no `script.ps1` | PASS |
| 5 | Files tab authenticated retrieval (`FilesTab.tsx`) | Supplies `Authorization: Bearer` & `X-Worker-Token` via `fetchJobSourceFilesAuthenticated`; surfaces clear error on `401`/`403` | `401` missing/expired, `403` wrong-scope/wrong-job, `200` valid token | PASS |
| 6 | Copy Base64 authenticated retrieval (`WindowsBuilderModal.tsx`) | Supplies header-only `source-download` token via `fetchJobSourceBase64Authenticated`; surfaces `base64Error` on `401`/`403` | `401` missing, `403` wrong-scope/wrong-job, `200` valid Base64 ZIP (`PK\x03\x04`) | PASS |
| 7 | Chunked source archive downloads (`desktopArtifactDownloader.ts`) | Preserves `Authorization: Bearer` & `X-Worker-Token` across every chunk request and retry; no silent local ZIP fallback | Verified across 70+ chunks + simulated 502 retry; missing/wrong token fails closed | PASS |
| 8 | Diagnostics metadata access controls | `/api/project/:jobId/diagnostics` (all aliases) & `/validate-zip` require `source-download` header token | `401` unauth/query token, `403` wrong-scope/wrong-job, `200` valid token | PASS |
| 9 | Status-response nested allowlists | `sourceZipMeta`, `repositorySync`, `result`, `result.zipArtifact`, and `result.steps` strip unapproved nested fields | All injected secret/source fields stripped in `/status` and `/api/jobs` | PASS |
| 10 | Wrong-job and wrong-scope rejection across all worker routes | Every source route rejects `worker-upload` (`403`) & wrong job (`403`); every upload route rejects `source-download` (`403`) & wrong job (`403`) | Verified across 11 source routes and 5 upload routes | PASS |
