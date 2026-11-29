# AgriClaim Shield: Integration Gap Audit

**Date:** 29 Nov 2026. **Scope:** every subsystem (FastAPI backend, AI, IoT firmware and simulator, blockchain gateway and chaincode, React frontend, Docker and CI) and the joins between them.

## Outcome

| Check | Before | After |
|---|---|---|
| `pytest` (installed from `backend/requirements.txt`) | Could not start: `ModuleNotFoundError: pymysql` while loading conftest | **94 / 94 passed** |
| Live HTTP run (real uvicorn + simulator + injector) | not runnable | **24 / 24 checks passed** |
| `npm run build` / `npm run lint` | build OK | build OK with code-split chunks (max 377 kB), lint 0 warnings / 0 errors |
| JS CRC32 vs Python CRC32 vs firmware token | n/a (CRC never checked) | identical (`CRC32-1B3D3843` test vector) |
| Go chaincode | not compiled | **still not compiled** (no Go toolchain on this machine) |

Test distribution: Backend 66 · AI 13 · Blockchain 8 · IoT 7.

## Follow-up remediation (30 Nov 2026)

The issues raised after the first test pass were addressed:

- Only one account is bootstrapped (`techmastersinnovations@gmail.com`); no demo users, crops,
  policies, plots, devices, claims, telemetry or ledger rows are seeded.
- Telemetry ingestion is authenticated by default: `X-Device-Key` is mandatory, an unset
  `IOT_INGEST_API_KEY` disables ingestion (503), and unknown devices are rejected.
- Admin crop/policy/user screens are wired to the real APIs; frontend mock fallbacks and fake
  success paths were removed. Oxlint is clean (0 warnings) and the production bundle is split
  into React/router/charts/icons/vendor chunks (no chunk exceeds 500 kB).
- Ledger verification now covers all metadata columns and validates a secret-keyed HMAC;
  evidence uploads are served from `/uploads`; Alembic migrations are initialised.
- CI validates the Go chaincode build and Docker Compose configuration. Test setup is
  reproducible via `scripts/setup_dev.*`.

The browser pane remained disconnected in this session, so visual UI interaction was not
re-tested; frontend verification is lint/build plus API route-contract checks.

## Gaps found and fixed

Severity: **C** = blocks the system or is a security hole · **H** = wrong results · **M** = quality / robustness.

| # | Sev | Subsystem | Gap | Fix |
|---|---|---|---|---|
| 1 | C | Backend/DB | Default `DATABASE_URL` was MySQL with no driver installed. The "SQLite auto-fallback" in the README did not exist. | SQLite default, PyMySQL added, real fallback outside production (`db/session.py`). |
| 2 | C | Tests | `conftest` overrode `get_db` only; the app's lifespan still ran `create_all`/seed on the real DB. | Test DB URL set in env before import; teardown disposes engine. |
| 3 | C | Auth | Anyone could self-register as ADMIN, INSURER or AUDITOR, and the UI offered it. | Public registration is farmer-only. Added `POST /admin/users`. |
| 4 | C | Ledger | Block numbers hard-coded (`10430+id`, `10435+id`, `10500+id`) on a unique column. A second transition on any claim returned HTTP 500, and ids collided across event types. | `core/ledger.py`: sequential allocation with SAVEPOINT retry. |
| 5 | C | Claims | Claim number `CLM-2026-{100..999}` was random, so collisions caused unique-constraint 500s. | 24-bit hex suffix with an existence check. |
| 6 | C | Ledger/UI | The "blockchain" was rows with random hashes and no chaining. The UI "Verify Ledger Integrity" button was a `setTimeout` that always said PASSED, and ledger data was never loaded. | Persisted SHA-256 chain (previous/data/header hash), `GET /blockchain/verify`, UI calls it and shows tampering. |
| 7 | C | IoT | CRC32 was never verified: any non-empty string passed. The sequence number covered by the CRC was never sent. | Server recomputes the CRC (422 on mismatch), requires `sequence_number`, rejects replays (409), and binds each device to its plot (409). |
| 8 | H | Claims | Approval set `approved = claimed` and ignored the PMFBY formula, AI loss, deductible and coverage. | Formula payout on approval. An officer override is allowed but capped at the sum insured. |
| 9 | H | Claims | Claims were accepted without an enrollment or coverage, with no amount validation. A claim filed by an admin recorded the admin as the farmer. | Enrollment required, amount ≤ coverage, `farmer_id = plot owner`. |
| 10 | C | API | Unauthenticated: audit logs, telemetry reads, device list and create, blockchain, notification PATCH. | Auth on all of them; audit logs restricted to auditor/admin; farmers scoped to their own plots. |
| 11 | H | API | A farmer could run AI assessment on another farmer's claim and overwrite its metrics. | Shared tenancy guard on every claim endpoint. |
| 12 | H | FSM | The graph used 4 states missing from the `ClaimStatus` enum. `Under Review → Settlement` skipped approval. Auditors could close claims. | Enum completed with an import-time assertion. Settlement only reachable after Approved. Role and 403/422 split fixed. Farmer may only re-submit after "Additional Evidence Requested". |
| 13 | H | Frontend | Transition errors were swallowed and the UI showed success. The review page called the transition API twice. Farm and claim failures produced fabricated local records with fake claim numbers and tx hashes. | Errors propagate; single call; no fabricated records. |
| 14 | H | Frontend | Devices, ledger, notifications and audit logs were always empty. IoT charts showed mock data. | Loaded from the API; mock telemetry removed. |
| 15 | H | Frontend | The review page had its own state graph, which had drifted from the backend. | Uses `GET /claims/{id}/allowed-transitions`. |
| 16 | H | Deploy | Production bundle hard-coded `127.0.0.1:8000`, bypassing the nginx `/api/v1` proxy. | Relative `/api/v1` in production builds. |
| 17 | H | Deploy | The Docker IoT simulator posted to `127.0.0.1` inside its own container. | `AGRISHIELD_INGEST_URL=http://backend:8000/...`. |
| 18 | H | Firmware | Sequence not sent. Counter held in RTC RAM and lost on power loss. Deep sleep commented out, so only one frame per boot. Offline buffer deleted even when uploads failed. 4xx retried forever. | Sequence + battery sent, NVS-persisted counter, deep sleep enabled, partial-flush keeps failed frames, 4xx dropped. |
| 19 | H | Chaincode | `time.Now()` in chaincode is non-deterministic, so peers' endorsements cannot match. No state-graph check, no MSP authorisation, fake block numbers. | Tx timestamp, mirrored graph, `Org1MSP`/`Org2MSP` checks, approval bounds. |
| 20 | H | Gateway | `verify_ledger_integrity` never recomputed header hashes, so tampering with the tip block went undetected. | Header and data hash re-derived for every block, with a test. |
| 21 | M | AI | The Isolation Forest was trained but never used; `anomaly_score` was hard-coded 0.85/0.12. | Wired in as a statistical outlier screen (flags spoofed inputs). |
| 22 | M | AI | With no telemetry and no imagery the model still reported a confident loss (e.g. 43.6%). | Confidence capped at 0.35, "Insufficient evidence" advisory. |
| 23 | M | AI | Uploaded evidence photos were never analysed. | Assessment uses the newest valid evidence image (path-traversal checked). |
| 24 | M | AI | `(ExG+1)/2` scored brown, scorched canopy and bare soil as ~0.5 "green". | Chromatic ExG with a vegetation threshold (Woebbecke). Brown and grey now score 0.0. |
| 25 | M | AI | Models reloaded from disk on every request. | Process-wide cache. |
| 26 | M | Farms | Empty optional fields stored NULL, which made the relationship view return 500. | Column defaults preserved; area and lat/long validated. |
| 27 | M | Seed | README demo credentials did not exist. Seeding raced with `--workers 4`. | `seed_demo_users` (off in production); IntegrityError-safe seeding. |
| 28 | M | Misc | Health endpoint leaked exception text. Payout formula divided by zero at a 100% deductible. Enrollment duplicates were allowed via `/enrollments`. Verification statuses were free text. | All fixed. |

## Findings not fixed (need a decision or tooling)

1. **Go chaincode is not compiled or tested here.** There is no Go toolchain, `go.sum` is missing, and there is no Fabric network or connection profile. The backend ledger is an off-chain SHA-256 chain that mirrors the Fabric hashing scheme; it is not a Fabric network.
2. **No database migrations.** Alembic is listed in requirements but unused. Existing PostgreSQL volumes need `ALTER TABLE` for the new columns and `ALTER TYPE claimstatus ADD VALUE` for the four new states. Fresh databases are fine.
3. **AI evaluation is not meaningful on this data.** The classifier scores accuracy 1.0 on synthetic, cleanly separable classes. Fraud labels in `generate_benchmark_dataset.py` are injected at random and independent of the features, so the Isolation Forest's F1 (0.048) cannot improve. Real field data is needed.
4. **Dead Django project** in `backend/` (`accounts/`, `claims/`, `config/` …) with a hard-coded DB password. It is not used by Docker or CI. Recommend deleting it.
5. Smaller items: audit IP is always `127.0.0.1`; per-device key rotation is UI-only (one shared `IOT_INGEST_API_KEY`); rain-gauge pulses during deep sleep are not counted; crop cycle day is a fixed default; JWT is in localStorage with no refresh or rate limiting.
