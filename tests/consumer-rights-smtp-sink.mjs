import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
const moduleDir=process.env.SMTP_SERVER_MODULE;
if(!moduleDir)throw new Error("SMTP_SERVER_MODULE must point to the temporary smtp-server package");
const smtp=await import(pathToFileURL(createRequire(import.meta.url).resolve(moduleDir)).href);
const {SMTPServer}=smtp.default??smtp;
const dir=process.env.REKLAIO_TEST_SMTP_DIR;
if(dir!=="/tmp/reklaio-consumer-rights-qa-20261225")throw new Error("Dedicated local scratch SMTP directory required");
const sink=new SMTPServer({
 secure:true, key:fs.readFileSync(path.join(dir,'local-smtp.key')),cert:fs.readFileSync(path.join(dir,'local-smtp.crt')),authOptional:true,
 onRcptTo(address,_session,callback){
  if(!address.address.endsWith('@example.invalid')) return callback(new Error('synthetic recipients only'));
  if((address.address==='operator@example.invalid' && fs.existsSync(path.join(dir,'reject-operator')) && fs.readFileSync(path.join(dir,'reject-operator'),'utf8')==='yes') || (fs.existsSync(path.join(dir,'reject-address')) && fs.readFileSync(path.join(dir,'reject-address'),'utf8').trim()===address.address)) {
   const err=new Error('Synthetic operator rejection');err.responseCode=451;return callback(err);
  }
  callback();
 },
 onData(stream,session,callback){
  const chunks=[];stream.on('data',c=>chunks.push(c));stream.on('end',()=>{fs.appendFileSync(path.join(dir,'messages.jsonl'),JSON.stringify({to:session.envelope.rcptTo.map(x=>x.address),data:Buffer.concat(chunks).toString('utf8')})+'\n');callback();});
 }
});
sink.on('error',e=>console.error(e));sink.listen(25262,'127.0.0.1');
