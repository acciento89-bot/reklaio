import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { processConsumerOutbox } from "@/lib/consumer-outbox";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  const secret=process.env.CRON_SECRET;
  const expected=Buffer.from(secret?"Bearer "+secret:"");
  const received=Buffer.from(request.headers.get("authorization")??"");
  if(!secret||expected.length!==received.length||!timingSafeEqual(expected,received))return NextResponse.json({error:"unauthorized"},{status:401});
  const result=await processConsumerOutbox();
  await query("DELETE FROM rate_limit_buckets WHERE (bucket_key LIKE 'consumer-ip:%' OR bucket_key LIKE 'consumer-email:%' OR bucket_key LIKE 'consumer-global:%') AND updated_at<NOW()-INTERVAL '24 hours'");
  const health=await query<{pending_confirmations:number;stale_declarations:number;withdrawal_review_count:number}>(`SELECT (SELECT COUNT(*)::int FROM consumer_notice_outbox WHERE sent_at IS NULL AND audience<>'operator' AND created_at<NOW()-INTERVAL '5 minutes') AS pending_confirmations,((SELECT COUNT(*) FROM withdrawal_requests WHERE processed_at IS NULL AND submitted_at<NOW()-INTERVAL '24 hours')+(SELECT COUNT(*) FROM cancellation_requests WHERE processed_at IS NULL AND submitted_at<NOW()-INTERVAL '24 hours'))::int AS stale_declarations,(SELECT COUNT(*)::int FROM withdrawal_requests WHERE processed_at IS NULL AND submitted_at<NOW()-INTERVAL '14 days') AS withdrawal_review_count`);
  return NextResponse.json({...result,...health.rows[0]},{status:result.configured?200:503,headers:{"Cache-Control":"no-store"}});
}
