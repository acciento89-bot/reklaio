import {createHash} from "node:crypto";
import {readdir,readFile} from "node:fs/promises";
import {join} from "node:path";

export const ledgerTable="public.reklaio_schema_migrations";
const digest=(bytes)=>createHash("sha256").update(bytes).digest("hex");
export class MigrationError extends Error {
  constructor(code){super(code);this.code=code}
}
const fail=(code)=>{throw new MigrationError(code)};

export async function discoverMigrations(directory){
  const files=(await readdir(directory,{withFileTypes:true})).filter(file=>file.name.endsWith(".sql")).sort((a,b)=>a.name.localeCompare(b.name,"en"));
  if(!files.length)fail("no migration files");
  return Promise.all(files.map(async(file,i)=>{
    const m=/^(\d{3})_[a-z0-9_]+\.sql$/.exec(file.name);
    if(!file.isFile()||!m||Number(m[1])!==i+1)fail("migration sequence not contiguous");
    const bytes=await readFile(join(directory,file.name));
    return {filename:file.name,sha256:digest(bytes),sql:bytes.toString("utf8")};
  }));
}

export function validateHistory(files,history){
  if(history.length>files.length)fail("migration history unknown");
  for(let i=0;i<history.length;i++){
    if(history[i].filename!==files[i].filename||history[i].sha256!==files[i].sha256)fail("migration history mismatch");
  }
  return history.length;
}

export async function transaction(client,work){
  await client.query("BEGIN");
  try{
    await client.query("SET LOCAL lock_timeout='15s'");
    await client.query("SET LOCAL statement_timeout='5min'");
    await client.query("SET LOCAL search_path=public,pg_catalog");
    await client.query("SELECT pg_advisory_xact_lock(1284828244,20261225)");
    const result=await work();
    await client.query("COMMIT");
    return result;
  }catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error}
}

export async function ledgerExists(client){
  return Boolean((await client.query("SELECT to_regclass($1) IS NOT NULL AS present",[ledgerTable])).rows[0].present);
}

export async function hasPublicObjects(client){
  return Boolean((await client.query(`SELECT EXISTS(
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
    UNION ALL SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
    UNION ALL SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public'
    UNION ALL SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE n.nspname='public'
  ) AS present`)).rows[0].present);
}
export async function createLedger(client){
 await client.query(`CREATE TABLE ${ledgerTable}(
  filename text PRIMARY KEY CHECK(filename ~ '^[0-9]{3}_[a-z0-9_]+[.]sql$'),
  sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
  applied_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  provenance text NOT NULL CHECK(provenance IN ('executed','baseline-reviewed')),
  evidence_ref text,
  CHECK((provenance='baseline-reviewed')=(evidence_ref IS NOT NULL))
 )`);
}
export async function addLedgerEntry(client,file,provenance,evidenceRef=null){
 await client.query(`INSERT INTO ${ledgerTable}(filename,sha256,provenance,evidence_ref) VALUES($1,$2,$3,$4)`,[file.filename,file.sha256,provenance,evidenceRef]);
}

export async function runMigrations(client,files){
 return transaction(client,async()=>{
  if(!await ledgerExists(client)){
    if(await hasPublicObjects(client))fail("existing database requires reviewed baseline adoption");
    await createLedger(client);
  }
  const history=(await client.query(`SELECT filename,sha256 FROM ${ledgerTable} ORDER BY filename`)).rows;
  if(history.length===0&&await hasApplicationObjects(client))fail("migration history empty on existing application database");
  const count=validateHistory(files,history);
  const applied=[];
  for(const file of files.slice(count)){
    // Historical files are trusted reviewed repository migrations, never request input.
    await client.query(file.sql);
    await addLedgerEntry(client,file,"executed");
    applied.push(file.filename);
  }
  return applied;
 });
}

async function hasApplicationObjects(client){
 return Boolean((await client.query(`SELECT EXISTS(
  SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname NOT IN ('reklaio_schema_migrations','reklaio_schema_migrations_pkey')
  UNION ALL SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
  UNION ALL SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typname NOT IN ('reklaio_schema_migrations','_reklaio_schema_migrations')
  UNION ALL SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE n.nspname='public'
 ) AS present`)).rows[0].present);
}
