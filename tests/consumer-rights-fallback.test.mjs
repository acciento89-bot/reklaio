import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
const origin=process.env.REKLAIO_TEST_ORIGIN;
const databaseUrl=process.env.REKLAIO_SCRATCH_DATABASE_URL;
assert.equal(origin,"http://127.0.0.1:3120");
assert.match(databaseUrl??"",/^postgresql:\/\/[^@]+@127\.0\.0\.1:55432\/reklaio_consumer_scratch$/);
const db=new Client({connectionString:databaseUrl});await db.connect();
const requestKey=randomUUID(),email="fallback-"+requestKey.slice(0,8)+"@example.invalid";
const data={requestKey,name:"Synthetic Fallback <script>alert(1)</script>",email,identification:"account@example.invalid",contractReference:"Synthetic Reklaio Pro / 1",locale:"en",website:"",confirm:"false",declaration:"I hereby withdraw from the specified contract."};
const form=(route,values)=>fetch(origin+route,{method:"POST",headers:{origin,"accept-language":"en-US","x-forwarded-for":"192.0.2."+Math.ceil(Math.random()*250)},body:new URLSearchParams(values)});
try {
 const review=await form("/api/withdrawal",data);
 assert.equal(review.status,200,"Native form reveals a confirmation page, not a JSON error");
 const html=await review.text();
 assert.match(html,/Confirm withdrawal/);assert.match(html,/Synthetic Fallback/);assert.ok(!html.includes("<script>"));assert.match(html,/&lt;script&gt;/);
 assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM withdrawal_requests WHERE email=$1",[email])).rows[0].n,0);
 const submit=await form("/api/withdrawal",{...data,confirm:"true"});
 assert.equal(submit.status,201);const receipt=await submit.text();
 assert.match(receipt,/Receipt of withdrawal/);assert.match(receipt,/Save declaration/);assert.match(receipt,/download=/);
 assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM withdrawal_requests WHERE email=$1",[email])).rows[0].n,1);
 const cancelKey=randomUUID();
 const cancel=await form("/api/cancellation",{requestKey:cancelKey,name:"Synthetic Fallback",email,identification:"account@example.invalid",contractReference:"Synthetic Reklaio Pro / 2",locale:"en",website:"",confirm:"true",terminationType:"extraordinary",reason:"Synthetic extraordinary cause",endDate:"2027-01-21"});
 assert.equal(cancel.status,201);
 const cancelReceipt=await cancel.text();
 assert.match(cancelReceipt,/Extraordinary/);assert.match(cancelReceipt,/2027-01-21/);assert.match(cancelReceipt,/Save declaration/);
 console.log("PASS: native HTML forms without client JS, two-stage withdrawal, immediate downloadable receipt, cancellation date/reason");
}finally{await db.end()}
