import {createHash} from "node:crypto";
import {spawn} from "node:child_process";
import {createInterface} from "node:readline";
import {MigrationError, transaction, ledgerExists, hasPublicObjects, createLedger, addLedgerEntry, validateHistory} from "./migration-ledger.mjs";
const fail=code=>{throw new MigrationError(code)};
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const validHash=value=>typeof value==="string"&&/^[a-f0-9]{64}$/.test(value);

async function fingerprint(client,databaseUrl,pgDump){
 const result=await client.query(`SELECT system_identifier::text, current_database() db,
  (SELECT oid::text FROM pg_database WHERE datname=current_database()) db_oid, pg_export_snapshot() snapshot
  FROM pg_control_system()`);
 const row=result.rows[0];
 if(!row?.system_identifier||!row?.snapshot)fail("database identity unavailable");
 const identity=hash(JSON.stringify([row.system_identifier,row.db,row.db_oid]));
 // pg_dump joins this transaction's exported snapshot. No DSN in process args,
 // no schema or database values in logs. Operator must use matching major client
 // and keep application schema maintenance frozen throughout adoption.
 const parsed=new URL(databaseUrl);
 const allowed=new Set(["host","port","sslmode","sslrootcert","sslcert","sslkey"]);
 if([...parsed.searchParams.keys()].some(key=>!allowed.has(key)))fail("unsupported baseline connection option");
 const env={PATH:process.env.PATH??"",LC_ALL:"C",
  PGHOST:parsed.searchParams.get("host")??parsed.hostname,
  PGPORT:parsed.searchParams.get("port")??(parsed.port||"5432"),
  PGUSER:decodeURIComponent(parsed.username),PGPASSWORD:decodeURIComponent(parsed.password),
  PGDATABASE:decodeURIComponent(parsed.pathname.slice(1))};
 for(const [key,name] of [["sslmode","PGSSLMODE"],["sslrootcert","PGSSLROOTCERT"],["sslcert","PGSSLCERT"],["sslkey","PGSSLKEY"]]){
  const value=parsed.searchParams.get(key);if(value!==null)env[name]=value;
 }
 const child=spawn(pgDump,["--schema-only","--no-owner","--no-acl","--snapshot",row.snapshot],{
   env,stdio:["ignore","pipe","ignore"]
 });
 const done=new Promise((resolve,reject)=>{
  child.once("error",()=>reject(new MigrationError("schema fingerprint operation failed")));
  child.once("close",code=>code===0?resolve():reject(new MigrationError("schema fingerprint operation failed")));
 });
 // Install rejection handler immediately even if the child fails before stdout closes.
 done.catch(()=>undefined);
 const digest=createHash("sha256");
 for await(const line of createInterface({input:child.stdout,crlfDelay:Infinity})){
   if(/^\\(?:un)?restrict /.test(line)||/^--/.test(line)||/^\s*$/.test(line))continue;
   digest.update(line+"\n");
 }
 await done;
 return {databaseIdentity:identity,schemaSha256:digest.digest("hex")};
}

export async function inspectExistingBaseline(client,databaseUrl,pgDump="pg_dump"){
 return transaction(client,async()=>{
  if(await ledgerExists(client))fail("migration ledger already present");
  if(!await hasPublicObjects(client))fail("database is empty; normal migration is required");
  return fingerprint(client,databaseUrl,pgDump);
 });
}

function validateManifest(files,manifest){
 if(!manifest||manifest.version!==1||!validHash(manifest.databaseIdentity)||!validHash(manifest.schemaSha256)||!validHash(manifest.backupSha256)||
    typeof manifest.evidenceRef!=="string"||!/^[-A-Za-z0-9_.]{8,128}$/.test(manifest.evidenceRef)||
    !Array.isArray(manifest.migrations)||manifest.migrations.length===0)fail("invalid reviewed baseline manifest");
 return validateHistory(files,manifest.migrations);
}

export async function adoptBaseline(client,files,manifest,databaseUrl,pgDump="pg_dump"){
 const count=validateManifest(files,manifest);
 return transaction(client,async()=>{
  if(await ledgerExists(client))fail("migration ledger already present");
  if(!await hasPublicObjects(client))fail("database is empty; normal migration is required");
  const proof=await fingerprint(client,databaseUrl,pgDump);
  if(proof.databaseIdentity!==manifest.databaseIdentity)fail("database identity mismatch");
  if(proof.schemaSha256!==manifest.schemaSha256)fail("schema fingerprint mismatch");
  await createLedger(client);
  for(const file of files.slice(0,count))await addLedgerEntry(client,file,"baseline-reviewed",manifest.evidenceRef);
  return count;
 });
}
