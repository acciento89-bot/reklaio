-- Additive: old withdrawals and their original confirmation timestamps are preserved.
ALTER TABLE withdrawal_requests ADD COLUMN IF NOT EXISTS request_key UUID UNIQUE;
ALTER TABLE withdrawal_requests ADD COLUMN IF NOT EXISTS payload_hash CHAR(64);
ALTER TABLE withdrawal_requests ADD COLUMN IF NOT EXISTS identification TEXT;
ALTER TABLE withdrawal_requests ADD COLUMN IF NOT EXISTS locale TEXT NOT NULL DEFAULT 'de';
ALTER TABLE withdrawal_requests ADD COLUMN IF NOT EXISTS resolution_note TEXT;

CREATE TABLE IF NOT EXISTS cancellation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key UUID NOT NULL UNIQUE,
  payload_hash CHAR(64) NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  identification TEXT NOT NULL,
  contract_reference TEXT NOT NULL,
  termination_type TEXT NOT NULL CHECK (termination_type IN ('ordinary','extraordinary')),
  reason TEXT,
  requested_end_date DATE,
  locale TEXT NOT NULL CHECK (locale IN ('de','en')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ,
  effective_end_date DATE,
  resolution_note TEXT,
  processed_at TIMESTAMPTZ,
  processed_by UUID REFERENCES app_users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_cancellation_requests_submitted ON cancellation_requests(submitted_at DESC);

CREATE TABLE IF NOT EXISTS consumer_notice_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  withdrawal_id UUID REFERENCES withdrawal_requests(id) ON DELETE CASCADE,
  cancellation_id UUID REFERENCES cancellation_requests(id) ON DELETE CASCADE,
  audience TEXT NOT NULL CHECK (audience IN ('customer','operator')),
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  message_text TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lease_until TIMESTAMPTZ,
  lease_token UUID,
  last_error TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((withdrawal_id IS NOT NULL) <> (cancellation_id IS NOT NULL)),
  UNIQUE (withdrawal_id,audience),
  UNIQUE (cancellation_id,audience)
);
CREATE INDEX IF NOT EXISTS idx_consumer_outbox_due ON consumer_notice_outbox(next_attempt_at) WHERE sent_at IS NULL;
