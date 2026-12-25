import assert from "node:assert/strict";
import { randomUUID,randomBytes,createHash,createHmac } from "node:crypto";
import { Client } from "pg";
import { readFile } from "node:fs/promises";
const origin=process.env.REKLAIO_TEST_ORIGIN;
const databaseUrl=process.env.REKLAIO_SCRATCH_DATABASE_URL;
const sink=process.env.REKLAIO_TEST_SMTP_DIR;
assert.equal(origin,"http://127.0.0.1:3120");
assert.match(databaseUrl??"",/^postgresql:\/\/[^@]+@127\.0\.0\.1:55432\/reklaio_consumer_scratch$/);
assert.equal(sink,"/tmp/reklaio-consumer-rights-qa-20261225");
const db=new Client({connectionString:databaseUrl});await db.connect();
const requestKey=randomUUID(),email="hardening-"+requestKey.slice(0,8)+"@example.invalid";
const verifiedEmail="verified-"+requestKey.slice(0,8)+"@example.invalid";
const base={requestKey,name:"Synthetic Consumer Private Detail",email,identification:"account-private@example.invalid",contractReference:"Synthetic confidential contract",locale:"en",website:"",confirm:true,terminationType:"ordinary",reason:"",endDate:""};
const headers={origin,"content-type":"application/json","x-forwarded-for":"192.0.2."+Math.ceil(Math.random()*250)};
const post=(data)=>fetch(origin+"/api/cancellation",{method:"POST",headers,body:JSON.stringify(data)});
try{
 const results=await Promise.all([post(base),post(base),post(base)]);
 assert.equal(results.filter(x=>x.status===201).length,1);
 assert.equal(results.filter(x=>x.status===200).length,2);
 const receipts=await Promise.all(results.map(x=>x.json()));
 const id=receipts[0].receipt.id;assert.ok(receipts.every(x=>x.receipt.id===id));
 const adminKey=randomBytes(32).toString("base64url");
 const admin=(await db.query("INSERT INTO app_users(email,display_name,role,email_verified_at) VALUES($1,'Synthetic Admin','admin',NOW()) RETURNING id",["admin-"+randomUUID().slice(0,8)+"@example.invalid"])).rows[0];
 await db.query("INSERT INTO auth_sessions(user_id,token_hash,expires_at) VALUES($1,$2,NOW()+INTERVAL '1 hour')",[admin.id,createHash("sha256").update(adminKey).digest("hex")]);
 const adminHeaders={origin,cookie:"reklaio_session="+adminKey};
 const resolve=(data)=>fetch(origin+"/api/admin/cancellations/"+id+"/resolve",{method:"POST",headers:adminHeaders,body:new URLSearchParams(data),redirect:"manual"});
 const unverified=await resolve({identityVerified:"on",resolutionNote:"Missing actual end",effectiveEndDate:""});
 assert.equal(unverified.status,303);
 assert.equal((await db.query("SELECT processed_at FROM cancellation_requests WHERE id=$1",[id])).rows[0].processed_at,null,"No final closure before verified effective date");
 const badMailbox=await resolve({identityVerified:"on",resolutionNote:"Verified synthetic contract",effectiveEndDate:"2027-01-21",verifiedRecipient:"Someone <"+verifiedEmail+">",verifiedContractReference:"Verified synthetic ref"});
 assert.equal(badMailbox.status,303);
 assert.equal((await db.query("SELECT processed_at FROM cancellation_requests WHERE id=$1",[id])).rows[0].processed_at,null);
 const complete=await resolve({identityVerified:"on",resolutionNote:"Verified synthetic contract",effectiveEndDate:"2027-01-21",verifiedRecipient:verifiedEmail,verifiedContractReference:"Verified synthetic ref"});
 assert.equal(complete.status,303);
 const row=(await db.query("SELECT effective_end_date::text AS end,verified_recipient,verified_contract_reference,completion_confirmed_at FROM cancellation_requests WHERE id=$1",[id])).rows[0];
 assert.equal(row.end,"2027-01-21");assert.equal(row.verified_recipient,verifiedEmail);assert.ok(row.completion_confirmed_at);
 const outbox=(await db.query("SELECT audience,recipient,message_text,sent_at FROM consumer_notice_outbox WHERE cancellation_id=$1",[id])).rows;
 const operator=outbox.find(x=>x.audience==="operator");assert.ok(operator.message_text.includes(id));assert.ok(!operator.message_text.includes("Synthetic Consumer")&&!operator.message_text.includes(email)&&!operator.message_text.includes("confidential"));
 const completion=outbox.find(x=>x.audience==="completion");assert.equal(completion.recipient,verifiedEmail);assert.match(completion.message_text,/2027-01-21/);assert.ok(completion.sent_at);
 await resolve({identityVerified:"on",resolutionNote:"Repeated close",effectiveEndDate:"2027-02-01",verifiedRecipient:verifiedEmail,verifiedContractReference:"Verified synthetic ref"});
 assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM consumer_notice_outbox WHERE cancellation_id=$1 AND audience='completion'",[id])).rows[0].n,1);
 assert.equal((await db.query("SELECT effective_end_date::text AS end FROM cancellation_requests WHERE id=$1",[id])).rows[0].end,"2027-01-21");
 const sinkMessages=(await readFile(sink+"/messages.jsonl","utf8")).split("\n").filter(Boolean).map(JSON.parse);
 assert.equal(sinkMessages.filter(x=>x.to.includes(verifiedEmail)).length,1);
 for(const mailbox of ["Display <single@example.invalid>","one@example.invalid,two@example.invalid","group:one@example.invalid;","one@example.invalid\r\nBcc: other@example.invalid"]){
  const res=await post({...base,requestKey:randomUUID(),email:mailbox});assert.equal(res.status,400);
 }
 // Verify global limit centrally, even if IP and mailbox are new. Restore only this scratch bucket.
 const key="consumer-global:"+createHmac("sha256","synthetic-local-session-secret-only-not-production").update("consumer-global").digest("hex");
 const saved=(await db.query("SELECT * FROM rate_limit_buckets WHERE bucket_key=$1",[key])).rows[0];
 try{
   await db.query("INSERT INTO rate_limit_buckets(bucket_key,window_started_at,request_count,updated_at) VALUES($1,NOW(),100000,NOW()) ON CONFLICT(bucket_key) DO UPDATE SET window_started_at=NOW(),request_count=100000,updated_at=NOW()",[key]);
   assert.equal((await post({...base,requestKey:randomUUID(),email:"new-"+randomUUID().slice(0,8)+"@example.invalid"})).status,429);
 }finally{
   if(saved)await db.query("UPDATE rate_limit_buckets SET window_started_at=$2,request_count=$3,updated_at=$4 WHERE bucket_key=$1",[key,saved.window_started_at,saved.request_count,saved.updated_at]);
   else await db.query("DELETE FROM rate_limit_buckets WHERE bucket_key=$1",[key]);
 }
 const page=await fetch(origin+"/admin?cancellationPage=1",{headers:{cookie:adminHeaders.cookie,"accept-language":"de-DE"}});
 assert.match(await page.text(),/Älteste offene Vorgänge zuerst/);
 console.log("PASS: parallel idempotency, verified termination/closure mail, privacy-minimal operator ping, strict mailbox, global abuse limit, admin FIFO");
}finally{await db.end()}
