import { randomUUID } from "node:crypto";
import { getDb, query } from "@/lib/db";
import { isMailConfigured, sendMail } from "@/lib/mail";
import { canonicalMailbox } from "@/lib/single-mailbox";

type OutboxJob = {
  id:string; withdrawal_id:string|null; cancellation_id:string|null; checkout_intent_id:string|null;
  audience:"customer"|"operator"|"completion"|"contract"; recipient:string; subject:string; message_text:string;
  attempts:number; lease_token:string;
};

// A short lease prevents concurrent workers from handling the same row. A crashed
// worker is retried after expiry. SMTP itself is at-least-once, with stable Message-ID.
async function claim(ids?:string[],limit=10){
  const lease=randomUUID();
  return query<OutboxJob>(`
    WITH due AS (
      SELECT id FROM consumer_notice_outbox
      WHERE sent_at IS NULL AND next_attempt_at<=NOW()
      AND (lease_until IS NULL OR lease_until<=NOW())
      AND ($1::uuid[] IS NULL OR id=ANY($1::uuid[]))
      ORDER BY (audience<>'operator') DESC, created_at
      LIMIT $2 FOR UPDATE SKIP LOCKED
    )
    UPDATE consumer_notice_outbox o SET lease_until=NOW()+INTERVAL '5 minutes',
       lease_token=$3, attempts=o.attempts+1
    FROM due WHERE o.id=due.id RETURNING o.*`,[ids??null,limit,lease]);
}

async function deliver(job:OutboxJob){
  try{
    const recipient=canonicalMailbox(job.recipient);
    if(!recipient)throw new Error("invalid_recipient");
    await sendMail({to:recipient,subject:job.subject,text:job.message_text,messageId:`<consumer-notice-${job.id}@reklaio.de>`});
  }catch{
    // Do not store provider responses, which may contain personal data.
    const delay=Math.min(3600,15*Math.pow(2,Math.min(job.attempts-1,8)));
    await query("UPDATE consumer_notice_outbox SET lease_until=NULL,lease_token=NULL,last_error='delivery_failed',next_attempt_at=NOW()+($3::int*INTERVAL '1 second') WHERE id=$1 AND lease_token=$2",[job.id,job.lease_token,delay]);
    return false;
  }
  const client=await getDb().connect();
  try{
    await client.query("BEGIN");
    const updated=await client.query("UPDATE consumer_notice_outbox SET sent_at=NOW(),lease_until=NULL,lease_token=NULL,last_error=NULL WHERE id=$1 AND lease_token=$2 AND sent_at IS NULL",[job.id,job.lease_token]);
    if(updated.rowCount && job.audience==="customer"){
      if(job.withdrawal_id) await client.query("UPDATE withdrawal_requests SET confirmed_at=COALESCE(confirmed_at,NOW()) WHERE id=$1",[job.withdrawal_id]);
      if(job.cancellation_id) await client.query("UPDATE cancellation_requests SET confirmed_at=COALESCE(confirmed_at,NOW()) WHERE id=$1",[job.cancellation_id]);
    }
    if(updated.rowCount && job.audience==="completion" && job.cancellation_id) await client.query("UPDATE cancellation_requests SET completion_confirmed_at=COALESCE(completion_confirmed_at,NOW()) WHERE id=$1",[job.cancellation_id]);
    if(updated.rowCount && job.audience==="contract" && job.checkout_intent_id){
      const intent=await client.query<{user_id:string;verified_stripe_subscription_id:string|null}>(`UPDATE billing_checkout_intents SET confirmation_sent_at=COALESCE(confirmation_sent_at,NOW())
        WHERE id=$1 AND contract_snapshot IS NOT NULL AND status='completed' AND payment_verified_at IS NOT NULL AND immediate_start_requested_at IS NOT NULL AND completion_expiry_acknowledged_at IS NOT NULL
        RETURNING user_id,verified_stripe_subscription_id`,[job.checkout_intent_id]);
      const record=intent.rows[0];
      if(record?.verified_stripe_subscription_id)await client.query(`UPDATE app_users SET plan_code='pro',subscription_status='active',updated_at=NOW()
        WHERE id=$1 AND stripe_subscription_id=$2 AND subscription_status='pending_confirmation'`,[record.user_id,record.verified_stripe_subscription_id]);
    }
    await client.query("COMMIT");
    return Boolean(updated.rowCount);
  }catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error}
  finally{client.release()}
}

export async function processConsumerOutbox(ids?:string[]) {
  if(!isMailConfigured()) return {claimed:0,sent:0,failed:0,configured:false};
  const {rows}=await claim(ids);
  const outcomes=await Promise.allSettled(rows.map(deliver));
  const sent=outcomes.filter(result=>result.status==="fulfilled"&&result.value).length;
  return {claimed:rows.length,sent,failed:rows.length-sent,configured:true};
}
