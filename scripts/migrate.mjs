import path from "node:path";
import pg from "pg";
import { discoverMigrations, runMigrations, MigrationError } from "./migration-ledger.mjs";

const databaseUrl=process.env.DATABASE_URL;
if(!databaseUrl){
  console.error("DATABASE_URL is required");
  process.exit(1);
}
const client=new pg.Client({connectionString:databaseUrl});
try{
  const files=await discoverMigrations(path.join(process.cwd(),"db"));
  await client.connect();
  const applied=await runMigrations(client,files);
  for(const filename of applied)console.log("Applied migration:",filename);
  console.log("Reklaio database migrations completed; pending applied:",applied.length);
}catch(error){
  console.error("Migration failed:",error instanceof MigrationError?error.code:"database operation failed");
  process.exitCode=1;
}finally{
  await client.end().catch(()=>undefined);
}
