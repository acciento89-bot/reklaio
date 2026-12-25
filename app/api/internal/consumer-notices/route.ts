import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processConsumerOutbox } from "@/lib/consumer-outbox";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  const secret=process.env.CRON_SECRET;
  const expected=Buffer.from(secret?"Bearer "+secret:"");
  const received=Buffer.from(request.headers.get("authorization")??"");
  if(!secret||expected.length!==received.length||!timingSafeEqual(expected,received))return NextResponse.json({error:"unauthorized"},{status:401});
  const result=await processConsumerOutbox();
  return NextResponse.json(result,{status:result.configured?200:503,headers:{"Cache-Control":"no-store"}});
}
