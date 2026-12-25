import assert from "node:assert/strict";
import { test } from "node:test";
import {fileURLToPath} from "node:url";
import pg from "pg";
import {discoverMigrations, runMigrations} from "../scripts/migration-ledger.mjs";
import {inspectExistingBaseline, adoptBaseline} from "../scripts/migration-baseline.mjs";
const url=process.env.REKLAIO_LEDGER_TEST_DATABASE_URL;
assert.ok(/^postgresql:\/\/[^@]+@localhost:\d+\/reklaio_ledger_scratch\?host=%2Ftmp%2Freklaio-ledger-qa\.[A-Za-z0-9]+%2Fsocket$/.test(url??"")||url==="postgresql://ledgerqa:synthetic-only@ledger-db:5432/reklaio_ledger_scratch","scratch only");
const pgDump=process.env.REKLAIO_LEDGER_PG_DUMP??"pg_dump";
test("reviewed legacy adoption validates identity/schema/checksums without replaying historical SQL",async()=>{
 const client=new pg.Client({connectionString:url}); await client.connect();
 try{
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  const files=await discoverMigrations(fileURLToPath(new URL("../db",import.meta.url)));
  await client.query("BEGIN");
  for(const file of files.slice(0,8))await client.query(file.sql);
  await client.query("COMMIT");
  await client.query("INSERT INTO app_users(email) VALUES('qa@example.invalid')");
  const before=await client.query("SELECT email,plan_code,plan_source,subscription_status FROM app_users");
  const inspected=await inspectExistingBaseline(client,url,pgDump);
  const manifest={version:1,databaseIdentity:inspected.databaseIdentity,schemaSha256:inspected.schemaSha256,backupSha256:"a".repeat(64),evidenceRef:"synthetic-verified-proof",migrations:files.slice(0,8).map(({filename,sha256})=>({filename,sha256}))};
  for(const bad of [{...manifest,databaseIdentity:"b".repeat(64)},{...manifest,schemaSha256:"b".repeat(64)},{...manifest,migrations:manifest.migrations.slice(1)},{...manifest,backupSha256:"missing"}]){
    await assert.rejects(adoptBaseline(client,files,bad,url,pgDump));
    assert.equal((await client.query("SELECT to_regclass('public.reklaio_schema_migrations') name")).rows[0].name,null);
  }
  await client.query("CREATE TABLE schema_drift (n int)");
  await assert.rejects(adoptBaseline(client,files,manifest,url,pgDump),/schema fingerprint mismatch/);
  await client.query("DROP TABLE schema_drift");
  assert.equal(await adoptBaseline(client,files,manifest,url,pgDump),8);
  assert.deepEqual((await client.query("SELECT email,plan_code,plan_source,subscription_status FROM app_users")).rows,before.rows);
  const history=await client.query("SELECT provenance,evidence_ref FROM reklaio_schema_migrations ORDER BY filename");
  assert.equal(history.rows.length,8);
  assert.ok(history.rows.every(x=>x.provenance==="baseline-reviewed"&&x.evidence_ref===manifest.evidenceRef));
  await assert.rejects(adoptBaseline(client,files,manifest,url,pgDump),/already present/);
  assert.deepEqual(await runMigrations(client,files),files.slice(8).map(x=>x.filename));
  assert.deepEqual(await runMigrations(client,files),[]);
  assert.equal((await client.query("SELECT count(*)::int n FROM reklaio_schema_migrations WHERE provenance='executed'")).rows[0].n,2);
 }finally{await client.end()}
});
