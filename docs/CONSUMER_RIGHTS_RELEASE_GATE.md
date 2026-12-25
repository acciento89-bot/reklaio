# Consumer declarations – deployment gate (draft, 25 December 2026)

This implements a technical workflow for the public Reklaio web contract withdrawal and cancellation functions. It is not a legal compliance opinion.

Official wording consulted:
- https://www.gesetze-im-internet.de/bgb/__356a.html
- https://www.gesetze-im-internet.de/bgb/__312k.html
- https://www.gesetze-im-internet.de/bgbeg/art_246a__1.html

Before publishing or accepting paid web contracts with these changes:

1. Provide and verify the actual business telephone number. Populate `LEGAL_BUSINESS_PHONE` in the deployment environment; it appears in the legal notice and order information when supplied. **No private or fictional phone is inserted. Do not release until the verified business telephone number is available**, and review the complete required pre-contract information with a qualified advisor. Verify service characteristics, complete total price including taxes, billing period, update period, any statutory digital conformity information, renewal, termination, provider and contact information, and correct withdrawal instructions. The previous checkout summary, required consent version fields and billing metadata are retained; revised legal versions apply to new orders only. Check for in-flight checkout intents from before this version change and reconcile their original accepted terms and confirmation documents before switching the legal-version constants; do not relabel past consent records.
2. Run migration `009_consumer_rights_outbox.sql` as part of the existing migration service before the new application starts. Back up the database according to existing procedure. Migration is additive; prior withdrawal records are retained. Historical unconfirmed withdrawals have no reliable new outbox payload, so examine and resolve them individually; do not generate or resend old confirmations blindly.
3. Configure and verify real SMTP and customer-reply routing (`SMTP_HOST`, `MAIL_FROM`, credentials, TLS, `CONTACT_RECIPIENT`); confirm the existing reminder container runs the new independent outbox loop every 60 s and protect `CRON_SECRET`. Set `BASE_URL` to the canonical HTTPS origin; ingress must sanitize forwarded client IP headers and must not expose the app directly.
4. Verify the public **Vertrag widerrufen** and **Verträge hier kündigen** entries are immediately reachable on both desktop and mobile, with and without login, in DE/EN. Verify receipt service under real operational conditions with an approved test recipient, without changing any payment/subscription or actual consumer account.
5. Assign an operator to monitor the admin queue and failed email deliveries and follow up promptly. Incoming declarations are recorded transactionally with separate customer/operator mail jobs. Customer mail is attempted immediately; operator mail is queued independently, and delivery retries persist after restart. Sent means SMTP accepted the message, not inbox delivery. SMTP has at-least-once semantics (stable Message-ID; a process crash immediately after SMTP acceptance may produce a repeat); monitor persistent failures and bounce handling. Never treat a receipt or unverified declaration as permission to refund, change subscriptions, disclose account data, or cancel a third-party contract.
6. Determine identity, contract and effective end date manually using trusted subscription records and authorized communications; requested end date or the earliest possible date is recorded and acknowledged without inventing a final termination date. Record the verified outcome and any further communication in the admin workflow. For an actual payment, provider action and final customer notification, follow the applicable contractual/legal process. Review data retention and existing privacy/terms copy.

Tests used synthetic *.invalid recipients, an isolated local TLS SMTP sink, an isolated PostgreSQL cluster and no real Stripe credentials. Development preview must never be connected to production.


## Repeat isolated verification

The HTTP test runner deliberately refuses a non-loopback origin and any database other than the dedicated scratch cluster. Create a fresh local PostgreSQL cluster on 55432, database `reklaio_consumer_scratch`; apply all migrations. Never modify a shared or production database.

Create the private test directory `/tmp/reklaio-consumer-rights-qa-20261225` (mode 700), install `smtp-server` into that directory, and generate a temporary local TLS certificate with SAN localhost / 127.0.0.1. Start `tests/consumer-rights-smtp-sink.mjs` with `REKLAIO_TEST_SMTP_DIR` pointing to that directory, and `SMTP_SERVER_MODULE` to its smtp-server module. The sink refuses all recipient addresses outside example.invalid. It is not a production dependency.

Start a local app on 127.0.0.1:3120 using an empty environment plus only explicit local values: BASE_URL=http://127.0.0.1:3120, DATABASE_URL=postgresql://<local-user>@127.0.0.1:55432/reklaio_consumer_scratch, synthetic SESSION_SECRET and CRON_SECRET, SMTP_HOST=127.0.0.1, SMTP_PORT=25262, SMTP_SECURE=true, MAIL_FROM=noreply@example.invalid, CONTACT_RECIPIENT=operator@example.invalid, LEGAL_EMAIL=operator@example.invalid, NODE_EXTRA_CA_CERTS pointing to the local TLS certificate, and a scratch UPLOAD_DIR. Do not copy any real keys or secrets.

Run:
- `node --test tests/request-origin.test.mjs`
- `REKLAIO_TEST_ORIGIN=http://127.0.0.1:3120 node --test tests/marketing-home.test.mjs`
- `node tests/consumer-rights.test.mjs` (also set REKLAIO_TEST_ORIGIN, REKLAIO_SCRATCH_DATABASE_URL, REKLAIO_TEST_SMTP_DIR, REKLAIO_TEST_CRON_SECRET to the local test values).
- `node tests/consumer-rights-fallback.test.mjs` (same local origin and scratch database URL).
- `npm run build` and `npm run lint`.
