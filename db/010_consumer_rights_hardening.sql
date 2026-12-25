ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS verified_recipient TEXT;
ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS verified_contract_reference TEXT;
ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS completion_confirmed_at TIMESTAMPTZ;
ALTER TABLE cancellation_requests ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE billing_checkout_intents ADD COLUMN IF NOT EXISTS contract_snapshot JSONB;
ALTER TABLE billing_checkout_intents ADD COLUMN IF NOT EXISTS contract_snapshot_hash CHAR(64);
ALTER TABLE billing_checkout_intents ADD COLUMN IF NOT EXISTS privacy_acknowledged_at TIMESTAMPTZ;
ALTER TABLE billing_checkout_intents ADD COLUMN IF NOT EXISTS completion_expiry_acknowledged_at TIMESTAMPTZ;
ALTER TABLE billing_checkout_intents ADD COLUMN IF NOT EXISTS confirmation_sent_at TIMESTAMPTZ;
ALTER TABLE consumer_notice_outbox ADD COLUMN IF NOT EXISTS checkout_intent_id UUID REFERENCES billing_checkout_intents(id) ON DELETE CASCADE;
ALTER TABLE consumer_notice_outbox DROP CONSTRAINT IF EXISTS consumer_notice_outbox_audience_check;
ALTER TABLE consumer_notice_outbox ADD CONSTRAINT consumer_notice_outbox_audience_check CHECK(audience IN ('customer','operator','completion','contract'));
ALTER TABLE consumer_notice_outbox DROP CONSTRAINT IF EXISTS consumer_notice_outbox_check;
ALTER TABLE consumer_notice_outbox ADD CONSTRAINT consumer_notice_outbox_check CHECK (
  (CASE WHEN withdrawal_id IS NULL THEN 0 ELSE 1 END +
   CASE WHEN cancellation_id IS NULL THEN 0 ELSE 1 END +
   CASE WHEN checkout_intent_id IS NULL THEN 0 ELSE 1 END)=1
);
CREATE UNIQUE INDEX IF NOT EXISTS consumer_outbox_checkout_audience ON consumer_notice_outbox(checkout_intent_id,audience) WHERE checkout_intent_id IS NOT NULL;
-- Existing unsent operator alerts contain no consumer details after upgrade.
UPDATE consumer_notice_outbox
 SET message_text='Neuer Reklaio-Verbrauchervorgang. Referenz: '||COALESCE(withdrawal_id,cancellation_id)::text||E'\nBitte im geschützten Admin-Center prüfen.'
 WHERE audience='operator' AND sent_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_new_checkout_single_pending
 ON billing_checkout_intents(user_id)
 WHERE contract_snapshot IS NOT NULL AND status IN ('created','redirected');
ALTER TABLE billing_checkout_intents ADD COLUMN IF NOT EXISTS verified_stripe_subscription_id TEXT;
ALTER TABLE billing_checkout_intents ADD COLUMN IF NOT EXISTS verified_stripe_customer_id TEXT;
ALTER TABLE billing_checkout_intents ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ;
-- Only new immutable contract evidence survives deletion of a closed consumer account.
-- The old cascade semantics remain for legacy intents, and the retained new user link is nulled.
ALTER TABLE billing_checkout_intents ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE billing_checkout_intents DROP CONSTRAINT IF EXISTS billing_checkout_intents_user_id_fkey;
ALTER TABLE billing_checkout_intents ADD CONSTRAINT billing_checkout_intents_user_id_fkey
 FOREIGN KEY(user_id) REFERENCES app_users(id) ON DELETE SET NULL;
CREATE OR REPLACE FUNCTION delete_legacy_intents_on_account_removal()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM billing_checkout_intents WHERE user_id=OLD.id AND contract_snapshot IS NULL;
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS trg_delete_legacy_intents_on_account_removal ON app_users;
CREATE TRIGGER trg_delete_legacy_intents_on_account_removal BEFORE DELETE ON app_users
FOR EACH ROW EXECUTE FUNCTION delete_legacy_intents_on_account_removal();
