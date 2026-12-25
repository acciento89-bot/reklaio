# Reklaio migration ledger and repeat-safe deployment

## Intent
A Git-driven release must never silently replay historical data mutations. Preserve every existing SQL file and billing/account behavior. Stop safely when an existing database cannot be proven to match the recorded migration history. This separate reviewed change must not alter the already approved consumer-rights release.

## Approaches
1. Keep the existing manual scoped release workflow and disable automatic stack polling. Strong immediate safety, but every later migration requires manual coordination.
2. Adopt a migration ledger with explicit reviewed legacy adoption, transactional checksums and locking. Make upload initialization repeat-safe and nonrecursive. Recommended for durable safe migration and normal future release preparation.
3. Treat IF NOT EXISTS statements as evidence all SQL can be replayed. Rejected: existing historical files update app_users and modify triggers.

## Scope and invariants
- Never edit existing db/001–010 SQL; checksum exact file bytes with SHA-256. Reject unknown, changed, duplicated, reordered or gapped applied entries. New migrations append in numeric order only.
- On a genuinely empty public application schema initialize ledger and apply all SQL in one transaction. Existing nonempty schema without the ledger fails closed with no writes, even if its objects resemble current schema.
- Acquire a project-specific PostgreSQL transaction advisory lock, set bounded lock and statement timeouts; ledger records file name, SHA-256, applies timestamp, provenance (executed vs explicit reviewed baseline). Every SQL statement and its ledger entry commit atomically. Retry after failed transaction or interrupted process runs only pending files. Suppress SQL contents, connection strings and row values in routine logs.
- Legacy adoption is a distinct, operator-authorized action, not an automatic path in the migrator. Verify exact completed migration image/files/checksums/logs and target database continuity, reviewed schema equivalence against fresh scratch, and verified backup/restore. Record only the proven contiguous migration prefix by exact file hashes in one transaction, using the same advisory lock. Include reviewed evidence identifier/provenance, do not claim scripts were freshly executed. Reject any failure, drift, existing history mismatch or unproven prefix. No arbitrary environment switch that marks every current file.
- Current rollout must separately prove 009/010: exact SQL hashes, atomic DB execution, online app/reminder revision and post-migration schema fingerprint; a verified operator can adopt these only after their successful execution, not before.
- Replace recursive upload permission changes with root directory-only initialization preserving all existing files and ownership; fresh volume root 1001:1001 mode 700. Fail safe if root is invalid; any existing inaccessible children are a separately reviewed repair, not auto-recursed. No production permission edits in this development task.
- GitOps remains paused during adoption/release. Re-enable only after explicit review of actual stack update policy, exact image/migration rollback, ongoing worker and backup health, CI/migration test proof. Ledger reduces destructive migration risk; it does not prove all-service automatic redeployment is scoped to the changed services.
- Separate local candidate only; no push, merge, production migrations, Portainer setting changes, credentials or customer data. Test on scratch PostgreSQL with synthetic data.

## Acceptance
Fresh setup succeeds and rerun performs no historical SQL; existing unledgered DB fails without mutation; reviewed adoption does not rewrite existing data and only marks exact proven prefix; drift, checksum mismatch, unknown history, partial failure and concurrent runners safely stop or serialize; approved new append migration executes exactly once. Existing billing/store trigger behavior stays unchanged; staged upload-init repeat preserves child mode/owner/content. Docker builds and current regression suite pass with isolated database.
