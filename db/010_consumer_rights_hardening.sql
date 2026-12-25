-- Additive rights-only review and independent receipt queue.
ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS verified_recipient TEXT;
ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS verified_contract_reference TEXT;
ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS completion_confirmed_at TIMESTAMPTZ;
ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE consumer_notice_outbox DROP CONSTRAINT IF EXISTS consumer_notice_outbox_audience_check;
ALTER TABLE consumer_notice_outbox ADD CONSTRAINT consumer_notice_outbox_audience_check CHECK(audience IN ('customer','operator','completion'));
UPDATE consumer_notice_outbox SET message_text='Neuer Reklaio-Verbrauchervorgang. Referenz: '||COALESCE(withdrawal_id,cancellation_id)::text||E'\nBitte im geschützten Admin-Center prüfen.' WHERE audience='operator' AND sent_at IS NULL;
