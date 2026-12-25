import { createHash, createHmac } from "node:crypto";
import { after, NextResponse } from "next/server";
import { cancellationSchema, withdrawalSchema, noticeReceipt, type ConsumerNotice, type NoticeKind } from "@/lib/consumer-rights";
import { processConsumerOutbox } from "@/lib/consumer-outbox";
import { getDb, query } from "@/lib/db";
import { legalOperator } from "@/lib/legal";
import { isSameOrigin } from "@/lib/request-origin";
import { htmlError, htmlReview, htmlReceipt } from "@/lib/consumer-notice-html";
import { consumeRateLimit, requestFingerprint } from "@/lib/rate-limit";

const MAX_BYTES=16_384;
const response=(body:unknown,status:number,extra?:Record<string,string>)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store",...extra}});

async function readInput(request:Request){
  const media=(request.headers.get("content-type")??"").split(";")[0].trim().toLowerCase();
  const html=media==="application/x-www-form-urlencoded";
  if(!html&&media!=="application/json")return {status:415,html:false} as const;
  const maxBytes=html?49_152:MAX_BYTES;
  if(Number(request.headers.get("content-length")??0)>maxBytes)return {status:413,html} as const;
  if(!request.body)return {status:400,html} as const;
  const reader=request.body.getReader();
  let total=0; const chunks:Uint8Array[]=[];
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>maxBytes){await reader.cancel();return {status:413,html} as const}
      chunks.push(value);
    }
    const raw=Buffer.concat(chunks).toString("utf8");
    if(!html)return {value:JSON.parse(raw) as unknown,html:false,reviewOnly:false} as const;
    const params=new URLSearchParams(raw);
    const entries=[...params.entries()];
    if(new Set(entries.map(([name])=>name)).size!==entries.length)return {status:400,html} as const;
    const input=Object.fromEntries(entries);
    if(input.confirm!=="true"&&input.confirm!=="false")return {status:400,html} as const;
    return {value:{...input,confirm:true},html:true,reviewOnly:input.confirm==="false"} as const;
  }catch{return {status:400,html} as const}
}

type Existing={id:string;submitted_at:Date;payload_hash:string;confirmed_at:Date|null};
type ReceiptRow=Existing & {customer_id:string;operator_id:string};
function hashData(data:ConsumerNotice){
  return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}
function tableFor(kind:NoticeKind){return kind==="withdrawal"?"withdrawal_requests":"cancellation_requests"}
async function existingNotice(kind:NoticeKind,key:string){
  const result=await query<Existing>(`SELECT id,submitted_at,payload_hash,confirmed_at FROM ${tableFor(kind)} WHERE request_key=$1`,[key]);
  return result.rows[0];
}
function resultFor(kind:NoticeKind,data:ConsumerNotice,row:Existing,status:number,sent:boolean,html:boolean){
  const receipt=noticeReceipt(kind,data,row.id,row.submitted_at.toISOString());
  return html?htmlReceipt(kind,receipt,data.locale==="en",sent,status):response({receipt:{...receipt,deliveryStatus:sent?"sent":"queued"}},status);
}
export async function handleConsumerNotice(request:Request,kind:NoticeKind){
  if(!isSameOrigin(request))return response({error:"forbidden"},403);
  const body=await readInput(request);
  const errorResponse=(error:string,status:number,extra?:Record<string,string>)=>body.html?htmlError(kind,(request.headers.get("accept-language")??"").startsWith("en"),status):response({error},status,extra);
  if("status" in body)return errorResponse(body.status===413?"too_large":"invalid_request",body.status!);
  const parsed=(kind==="withdrawal"?withdrawalSchema:cancellationSchema).safeParse(body.value);
  if(!parsed.success)return errorResponse("invalid_fields",400);
  const data=parsed.data;
  if(body.reviewOnly)return kind==="withdrawal"?htmlReview(data):errorResponse("invalid_fields",400);
  const hash=hashData(data);
  try{
    const previous=await existingNotice(kind,data.requestKey);
    if(previous)return previous.payload_hash===hash?resultFor(kind,data,previous,200,Boolean(previous.confirmed_at),body.html):errorResponse("request_conflict",409);
    const secret=process.env.SESSION_SECRET;
    if(!secret)return errorResponse("service_unavailable",503);
    const addressKey=createHmac("sha256",secret).update("consumer-email:"+data.email).digest("hex");
    const globalKey=createHmac("sha256",secret).update("consumer-global").digest("hex");
    const limits=[
      {key:"consumer-global:"+globalKey,limit:1000,windowSeconds:600},
      {key:"consumer-ip:"+requestFingerprint(request,"consumer-rights"),limit:12,windowSeconds:600},
      {key:"consumer-email:"+addressKey,limit:8,windowSeconds:600}
    ];
    for(const limit of limits){
      const result=await consumeRateLimit(limit);
      if(!result.allowed)return errorResponse("rate_limited",429,{"Retry-After":String(result.retryAfterSeconds)});
    }

    const client=await getDb().connect();
    let row:ReceiptRow|undefined;
    let duplicate:Existing|undefined;
    try{
      await client.query("BEGIN");
      // Lock request key in this scope to make refresh/retry safe, including concurrent submissions.
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",[`consumer:${kind}:${data.requestKey}`]);
      const prior=await client.query<Existing>(`SELECT id,submitted_at,payload_hash,confirmed_at FROM ${tableFor(kind)} WHERE request_key=$1`,[data.requestKey]);
      duplicate=prior.rows[0];
      if(!duplicate){
        const inserted=kind==="withdrawal"&&"declaration" in data
          ? await client.query<Existing>(`INSERT INTO withdrawal_requests(request_key,payload_hash,name,email,identification,contract_reference,declaration,locale)
              VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,submitted_at,payload_hash,confirmed_at`,
              [data.requestKey,hash,data.name,data.email,data.identification,data.contractReference,data.declaration,data.locale])
          : "terminationType" in data
            ? await client.query<Existing>(`INSERT INTO cancellation_requests(request_key,payload_hash,name,email,identification,contract_reference,termination_type,reason,requested_end_date,locale)
                VALUES($1,$2,$3,$4,$5,$6,$7,NULLIF($8,''),NULLIF($9,'')::date,$10) RETURNING id,submitted_at,payload_hash,confirmed_at`,
                [data.requestKey,hash,data.name,data.email,data.identification,data.contractReference,data.terminationType,data.reason,data.endDate,data.locale])
            : null;
        const record=inserted?.rows[0];
        if(!record)throw new Error("notice_insert_failed");
        const receipt=noticeReceipt(kind,data,record.id,record.submitted_at.toISOString());
        // Both notifications commit with the declaration; neither can prevent the other.
        const outbox=await client.query<{id:string;audience:string}>(`INSERT INTO consumer_notice_outbox(withdrawal_id,cancellation_id,audience,recipient,subject,message_text)
          VALUES($1,$2,'customer',$3,$4,$5),($1,$2,'operator',$6,$7,$8)
          RETURNING id,audience`,[kind==="withdrawal"?record.id:null,kind==="cancellation"?record.id:null,data.email,receipt.title,receipt.text,process.env.CONTACT_RECIPIENT?.trim()||legalOperator.email,`[Reklaio] ${kind==="withdrawal"?"Widerruf":"Kündigung"} ${record.id}`,`Neuer Reklaio-Verbrauchervorgang. Referenz: ${record.id}\nBitte im geschützten Admin-Center prüfen.`]);
        row={...record,customer_id:outbox.rows.find(item=>item.audience==="customer")!.id,operator_id:outbox.rows.find(item=>item.audience==="operator")!.id};
      }
      await client.query("COMMIT");
    }catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error}
    finally{client.release()}
    if(duplicate)return duplicate.payload_hash===hash?resultFor(kind,data,duplicate,200,Boolean(duplicate.confirmed_at),body.html):errorResponse("request_conflict",409);
    if(!row)return errorResponse("service_unavailable",503);
    const stored=row;
    // The operator notification is independent of the customer and survives crashes via the durable outbox.
    after(async()=>{ await processConsumerOutbox([stored.operator_id]).catch(()=>undefined) });
    let sent=false;
    try { sent=(await processConsumerOutbox([stored.customer_id])).sent===1; } catch { /* worker retries */ }
    if(!sent){
      const confirmed=await existingNotice(kind,data.requestKey).catch(()=>undefined);
      sent=Boolean(confirmed?.confirmed_at);
    }
    return resultFor(kind,data,stored,201,sent,body.html);
  }catch{
    // Do not log request content, names or email addresses.
    console.error("Consumer declaration submission failed");
    return errorResponse("service_unavailable",503);
  }
}
