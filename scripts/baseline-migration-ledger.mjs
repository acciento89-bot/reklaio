import path from "node:path";
import {readFile,lstat} from "node:fs/promises";
import pg from "pg";
import {discoverMigrations,MigrationError} from "./migration-ledger.mjs";
import {inspectExistingBaseline,adoptBaseline} from "./migration-baseline.mjs";
const [mode,manifestPath,...extra]=process.argv.slice(2);
const url=process.env.DATABASE_URL;
if(!url||extra.length||!(mode==="--inspect"&&!manifestPath||mode==="--adopt-reviewed"&&manifestPath)){
 console.error("Usage: configured DATABASE_URL, baseline-migration-ledger.mjs --inspect | --adopt-reviewed <protected manifest>");
 process.exit(1);
}
const client=new pg.Client({connectionString:url});
try{
 const files=await discoverMigrations(path.join(process.cwd(),"db"));
 await client.connect();
 const pgDump=process.env.PG_DUMP_BIN??"pg_dump";
 if(mode==="--inspect"){
  console.log(JSON.stringify(await inspectExistingBaseline(client,url,pgDump)));
 }else{
  const stat=await lstat(manifestPath);
  if(!stat.isFile()||(stat.mode&0o077)!==0||stat.size>65536)throw new MigrationError("baseline manifest must be a protected regular file");
  let manifest;
  try{manifest=JSON.parse(await readFile(manifestPath,"utf8"))}catch{throw new MigrationError("invalid reviewed baseline manifest")}
  const count=await adoptBaseline(client,files,manifest,url,pgDump);
  console.log("Reviewed baseline committed; historical SQL not executed; entries:",count);
 }
}catch(error){
 console.error("Baseline failed:",error instanceof MigrationError?error.code:"database or evidence operation failed");
 process.exitCode=1;
}finally{await client.end().catch(()=>undefined)}
