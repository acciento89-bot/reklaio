import assert from "node:assert/strict";
import { randomUUID, createHash, randomBytes } from "node:crypto";
import { Client } from "pg";
import { readFile, writeFile } from "node:fs/promises";
const origin=process.env.REKLAIO_TEST_ORIGIN;
const databaseUrl=process.env.REKLAIO_SCRATCH_DATABASE_URL;
const sinkDir=process.env.REKLAIO_TEST_SMTP_DIR;
const cron=process.env.REKLAIO_TEST_CRON_SECRET;
assert.equal(origin,"http://127.0.0.1:3120","test requires isolated preview");
assert.match(databaseUrl??"",/^postgresql:\/\/[^@]+@127\.0\.0\.1:55432\/reklaio_consumer_scratch$/,"test requires dedicated scratch DB");
assert.match(sinkDir??"",/^\/tmp\/reklaio-consumer-rights-qa-20261225$/);
const db=new Client({connectionString:databaseUrl});
await db.connect();
const headers={"content-type":"application/json","origin":origin, "accept-language":"de-DE","x-forwarded-for":"192.0.2."+Math.ceil(Math.random()*250)};
const post=(route,data,extra={})=>fetch(origin+route,{method:"POST",headers:{...headers,...extra},body:JSON.stringify(data),redirect:"manual"});
const page=async (route,locale="de")=>{
 const response=await fetch(origin+route,{headers:{"accept-language":locale==="de"?"de-DE,de;q=0.9":"en-GB,en;q=0.9"},redirect:"manual"});
 assert.equal(response.status,200,route);return response.text();
};
const invalidEmail="customer-"+randomUUID().slice(0,8)+"@example.invalid";
const accountEmail="account@example.invalid";
const contractReference="Synthetischer Reklaio Pro Vertrag 2026-12-01 · Test";
const base={name:"Testperson Muster",email:invalidEmail,identification:accountEmail,contractReference,locale:"de",website:"",confirm:true};
const cancellation={...base,requestKey:randomUUID(),terminationType:"ordinary",reason:"",endDate:""};
const withdrawal={...base,requestKey:randomUUID(),declaration:"Hiermit widerrufe ich den oben bezeichneten synthetischen Vertrag."};
try {
 for(const [prefix,locale] of [["","de"],["/en","en"]]){
   const home=await page(prefix||"/",locale);
   assert.match(home, new RegExp('href="'+prefix+'/kuendigen"'),"public cancellation link");
   assert.match(home,locale==="de"?/Verträge hier kündigen/:/Cancel contracts here/);
   assert.match(home,locale==="de"?/Vertrag widerrufen/:/Withdraw from contract/);
   const cancel=await page(prefix+"/kuendigen",locale);
   assert.match(cancel,locale==="de"?/jetzt kündigen/:/Cancel now/);
   assert.match(cancel,/name="contractReference"/);
   assert.match(cancel,/name="terminationType"/);
   const withdraw=await page(prefix+"/widerruf",locale);
   assert.match(withdraw,locale==="de"?/Angaben prüfen/:/Review details/);
   assert.match(withdraw,/name="contractReference"/);
 }
 // Requests with untrusted origin, missing final confirmation, invalid date, honeypot, or extraordinary cancellation with no reason must NOT persist.
 assert.equal((await post("/api/cancellation",cancellation,{origin:"https://evil.example"})).status,403);
 assert.equal((await post("/api/withdrawal",{...withdrawal,confirm:false})).status,400);
 assert.equal((await post("/api/cancellation",{...cancellation,terminationType:"extraordinary"})).status,400);
 assert.equal((await post("/api/cancellation",{...cancellation,endDate:"2027-02-31"})).status,400);
 assert.equal((await post("/api/withdrawal",{...withdrawal,website:"spam"})).status,400);
 assert.equal((await post("/api/withdrawal",{...withdrawal,contractReference:""})).status,400);
 assert.equal((await post("/api/withdrawal",{...withdrawal,declaration:"x".repeat(20000)})).status,413);
 assert.equal((await db.query("SELECT COUNT(*)::int AS count FROM withdrawal_requests WHERE email=$1",[invalidEmail])).rows[0].count,0);
 assert.equal((await db.query("SELECT COUNT(*)::int AS count FROM cancellation_requests WHERE email=$1",[invalidEmail])).rows[0].count,0);

 // Simulate operator-mail rejection while customer remains independently deliverable.
 await writeFile(sinkDir+"/reject-operator","yes");
 const noticeIds=[];
 for(const [route,data] of [["/api/withdrawal",withdrawal],["/api/cancellation",cancellation]]){
   const response=await post(route,data);
   assert.equal(response.status,201,await response.clone().text().then(x=>x.slice(0,80)));
   const result=await response.json();
   noticeIds.push(result.receipt.id);
   assert.equal(response.headers.get("cache-control"),"no-store");
   assert.match(result.receipt.text,/Testperson Muster/);
   assert.match(result.receipt.text,/Synthetischer Reklaio Pro Vertrag/);
   assert.match(result.receipt.text,new RegExp(result.receipt.id));
   assert.ok(Number.isFinite(Date.parse(result.receipt.submittedAt)));
   assert.equal(result.receipt.deliveryStatus,"sent");
   if(route.endsWith("cancellation"))assert.match(result.receipt.text,/frühestmöglichen Zeitpunkt/);
   const table=route.endsWith("cancellation")?"cancellation_requests":"withdrawal_requests";
   assert.equal((await db.query("SELECT COUNT(*)::int AS count FROM "+table+" WHERE email=$1",[invalidEmail])).rows[0].count,1);
   const duplicate=await post(route,data);
   assert.equal(duplicate.status,200);
   assert.equal((await duplicate.json()).receipt.id,result.receipt.id);
   assert.equal((await post(route,{...data,name:"Different person"})).status,409);
   assert.equal((await db.query("SELECT COUNT(*)::int AS count FROM "+table+" WHERE email=$1",[invalidEmail])).rows[0].count,1);
 }
 let outbox;
 for(let i=0;i<30;i++){
   outbox=(await db.query("SELECT audience,sent_at,attempts,last_error FROM consumer_notice_outbox WHERE withdrawal_id=ANY($1::uuid[]) OR cancellation_id=ANY($1::uuid[])",[noticeIds])).rows;
   if(outbox.length===4 && outbox.filter(x=>x.audience==="operator"&&x.attempts>=1).length===2)break;
   await new Promise(r=>setTimeout(r,200));
 }
 assert.equal(outbox.filter(x=>x.audience==="customer"&&x.sent_at).length,2,"customer confirmations succeeded despite operator SMTP rejection");
 assert.equal(outbox.filter(x=>x.audience==="operator"&&!x.sent_at&&x.attempts>=1).length,2,"operator queued for retry");
 const sinkMessages=(await readFile(sinkDir+"/messages.jsonl","utf8")).split("\n").filter(Boolean).map(JSON.parse);
 assert.equal(sinkMessages.filter(m=>m.to.includes(invalidEmail)).length,2);
 assert.ok(sinkMessages.filter(m=>m.to.includes(invalidEmail)).every(m=>m.data.includes(accountEmail)));
 await writeFile(sinkDir+"/reject-operator","no");
 await db.query("UPDATE consumer_notice_outbox SET next_attempt_at=NOW() WHERE recipient='operator@example.invalid' AND sent_at IS NULL AND (withdrawal_id=ANY($1::uuid[]) OR cancellation_id=ANY($1::uuid[]))",[noticeIds]);
 assert.equal((await fetch(origin+"/api/internal/consumer-notices",{method:"POST"})).status,401);
 const retry=await fetch(origin+"/api/internal/consumer-notices",{method:"POST",headers:{authorization:"Bearer "+cron}});
 assert.equal(retry.status,200);
 assert.equal((await db.query("SELECT COUNT(*)::int AS count FROM consumer_notice_outbox WHERE recipient='operator@example.invalid' AND sent_at IS NULL AND (withdrawal_id=ANY($1::uuid[]) OR cancellation_id=ANY($1::uuid[]))",[noticeIds])).rows[0].count,0);
 const cancelId=(await db.query("SELECT id FROM cancellation_requests WHERE email=$1",[invalidEmail])).rows[0].id;
 const forbidden=await fetch(origin+"/api/admin/cancellations/"+cancelId+"/resolve",{method:"POST",headers:{origin},body:new URLSearchParams({identityVerified:"on",resolutionNote:"Test",effectiveEndDate:"2027-01-01"}),redirect:"manual"});
 assert.equal(forbidden.status,303);
 assert.match(forbidden.headers.get("location"),/anmelden/);
 assert.equal((await db.query("SELECT processed_at FROM cancellation_requests WHERE id=$1",[cancelId])).rows[0].processed_at,null);
 const token=randomBytes(32).toString("base64url");
 const admin=(await db.query("INSERT INTO app_users(email,display_name,role,email_verified_at) VALUES($1,'Synthetic Admin','admin',NOW()) RETURNING id",["admin-"+randomUUID().slice(0,8)+"@example.invalid"])).rows[0];
 await db.query("INSERT INTO auth_sessions(user_id,token_hash,expires_at) VALUES($1,$2,NOW()+INTERVAL '1 hour')",[admin.id,createHash("sha256").update(token).digest("hex")]);
 const adminHeaders={origin,cookie:"reklaio_session="+token};
 const adminPage=await fetch(origin+"/admin",{headers:{cookie:adminHeaders.cookie,"accept-language":"de-DE"}});
 assert.equal(adminPage.status,200);
 assert.match(await adminPage.text(),/Verbraucherkündigungen/);
 const resolved=await fetch(origin+"/api/admin/cancellations/"+cancelId+"/resolve",{method:"POST",headers:adminHeaders,body:new URLSearchParams({identityVerified:"on",resolutionNote:"Synthetische Prüfung, keine externe Aktion",effectiveEndDate:"2027-01-01",verifiedRecipient:invalidEmail,verifiedContractReference:"Verified synthetic test contract"}),redirect:"manual"});
 assert.equal(resolved.status,303);
 assert.ok((await db.query("SELECT processed_at FROM cancellation_requests WHERE id=$1",[cancelId])).rows[0].processed_at);
 assert.equal((await db.query("SELECT effective_end_date::text AS end FROM cancellation_requests WHERE id=$1",[cancelId])).rows[0].end,"2027-01-01");
 // Both deliveries rejected: receipt must still be retrievable and customer confirmation must become sent on retry.
 await writeFile(sinkDir+"/reject-operator","yes");
 const customerFailure=await post("/api/withdrawal",{...withdrawal,requestKey:randomUUID(),email:"operator@example.invalid"});
 assert.equal(customerFailure.status,201);
 const queued=(await customerFailure.json()).receipt;
 assert.equal(queued.deliveryStatus,"queued");
 assert.match(queued.text,/Testperson Muster/);
 assert.equal((await db.query("SELECT confirmed_at FROM withdrawal_requests WHERE id=$1",[queued.id])).rows[0].confirmed_at,null);
 for(let i=0;i<30;i++){
   const pending=(await db.query("SELECT COUNT(*)::int AS count FROM consumer_notice_outbox WHERE withdrawal_id=$1 AND attempts>=1 AND lease_until IS NULL AND sent_at IS NULL",[queued.id])).rows[0].count;
   if(pending===2)break;
   await new Promise(r=>setTimeout(r,200));
 }
 await writeFile(sinkDir+"/reject-operator","no");
 await db.query("UPDATE consumer_notice_outbox SET next_attempt_at=NOW() WHERE withdrawal_id=$1 AND sent_at IS NULL",[queued.id]);
 assert.equal((await fetch(origin+"/api/internal/consumer-notices",{method:"POST",headers:{authorization:"Bearer "+cron}})).status,200);
 assert.ok((await db.query("SELECT confirmed_at FROM withdrawal_requests WHERE id=$1",[queued.id])).rows[0].confirmed_at);
 console.log("PASS: public DE/EN, origin, content limits, validation, durable receipts, idempotency, operator SMTP failure independence, retry, admin authentication and manually documented resolution");
} finally { await db.end(); }
