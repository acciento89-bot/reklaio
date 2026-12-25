# Migration ledger Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace replay-every-file migration with fail-closed, strictly ordered transactional ledger and reviewed one-time existing schema adoption.

**Architecture:** Keep db/001–010 byte-identical; scripts/migrate.mjs becomes lock/ledger-driven runner, with distinct operator-only legacy adoption accepting only validated evidence after backup/restore. Portainer upload-init changes root only; automatic polling policy remains separately controlled.

**Tech Stack:** Node 22, pg, PostgreSQL 17, Docker Compose, node:test.
**Spec:** docs/superpowers/specs/2026-12-25-migration-ledger-design.md

## Global Constraints
- Local isolated workspace only; no public push, live deployment, production migration or credentials.
- Immutable historical migration SQL and all existing billing/auth/store logic.
- Inputs are SHA256 of exact file bytes, ordered number/name. Unknown/change/gap -> fail closed; no automatic adoption.
- All history writes and SQL within transaction advisory lock; bounded timeout; sanitized results.
- Real scratch PostgreSQL integration, synthetic fixtures only.

## Review Focus
- Existing DB with no ledger, including unexpectedly nonempty object schema: fail closed before writes.
- Changed or removed SQL / unknown ledger row / missing prefix: no work; distinguish legitimate next append.
- Interrupted migration between SQL and record, concurrent processes, retry: no partial record or duplicate data transform.
- Existing legacy DB proof mismatch or app schema changed during baseline: reject before inserting any ledger entries.
- Upload tree contains existing private files: repeated initialization must not alter child inode owner/mode/content.
- Correct old app/current data unaffected by rollback (never destructive down migration).

### 1. Migration discovery and history engine
Files: scripts/migration-ledger.mjs (new), tests/migration-ledger.test.mjs (new), scripts/migrate.mjs (modify).
- [ ] Write test for contiguous filenames and exact SHA-256; reject duplicate prefix, changed digest, unknown/missing/reordered history.
- [ ] Verify tests fail against existing behavior.
- [ ] Implement discover/validate and lock transaction with ledger table storing filename, sha256, applied_at, provenance and evidence_ref. Validate full recorded prefix before executing any pending file.
- [ ] Real scratch test fresh SQL apply 001–010 then rerun; assert no second historical DML, existing synthetic users/subscriptions unchanged.
- [ ] Real scratch test appended harmless SQL success once; intentional error rolls back schema+ledger. Concurrent separate processes serialize. Check sanitized failure logs.
- [ ] Commit task after PASS.

### 2. Reviewed adoption
Files: scripts/baseline-migration-ledger.mjs (new, not used by automatic startup), tests/migration-baseline.test.mjs (new), operator runbook (new).
- [ ] Tests: pre-existing unledgered DB blocks regular migrate with no ledger/data writes. Invalid evidence and noncontiguous checksum list rejected.
- [ ] Design operator evidence manifest tied to exact DB identity and normalized schema fingerprint; evidence includes successful completed migration logs, immutable SQL hashes, same database target and continuity verification, actual backup/restore. The baseline invocation must verify existing schema fingerprint against the approved expected fingerprint and fail if adoption evidence is stale or drifted; execution must occur in controlled maintenance window with same advisory lock. Do not copy secret settings or schema contents into Git/public output.
- [ ] Implement explicit reviewed contiguous prefix adoption, recording provenance 'baseline-reviewed'; no historical SQL reexecution and no new SQL automatic in this step.
- [ ] Real scratch legacy 001–008 with synthetic existing data, audit adoption exact prefix; verify no change to row values, trigger, schema except ledger. Then run regular migrator applying 009/010 exact pending and prove once-only; test schema drift, mismatch, interruption and unknown existing ledger.
- [ ] Document production adoption requirements, actual commit+hashes separately retained privately. Scope operator local plan; no production action.
- [ ] Commit after PASS.

### 3. Repeat-safe upload initialization and release gating
Files: portainer-stack.yml (modify), shared shell/test fixture as required, tests/upload-init.test.mjs (new).
- [ ] Test fresh volume root shape 1001:1001/700 and existing seeded nested files with differing mode/owner contents remain unchanged across repeat.
- [ ] Replace recursive chmod/chown by root-only directory initialization; existing invalid child permissions not silently remediated.
- [ ] Test Docker Compose config, real isolated volume twice, then app startup on fresh synthetic DB. Validate worker + backup health and schema migration retry. Document deliberate automatic stack update approval policy and rollback preserving ledger/data.
- [ ] Run current regressions, full npm build and isolated fresh/legacy tests, review exact diff, no secrets. Do not change current approved release or push.
