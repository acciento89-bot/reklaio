import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import pg from "pg";
import {fileURLToPath} from "node:url";
import { discoverMigrations, runMigrations } from "../scripts/migration-ledger.mjs";
const url=process.env.REKLAIO_LEDGER_TEST_DATABASE_URL;
const guard=/^postgresql:\/\/[^@]+@localhost:\d+\/reklaio_ledger_scratch\?host=%2Ftmp%2Freklaio-ledger-qa\.[A-Za-z0-9]+%2Fsocket$/;
assert.ok(guard.test(url??"")||url==="postgresql://ledgerqa:synthetic-only@ledger-db:5432/reklaio_ledger_scratch","requires unique isolated migration test PG");
const h=s=>createHash("sha256").update(s).digest("hex");
const f=(filename,sql)=>({filename,sql,sha256:h(sql)});
const connect=async()=>{const c=new pg.Client({connectionString:url});await c.connect();return c};
const reset=async(c)=>{await c.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public")};
test("actual historical fresh migrations apply once; concurrent append and failed SQL rollback",async()=>{
 const c=await connect(), b=await connect();
 try{
  await reset(c);
  const files=await discoverMigrations(fileURLToPath(new URL("../db",import.meta.url)));
  assert.equal((await runMigrations(c,files)).length,10);
  assert.deepEqual(await runMigrations(c,files),[]);
  await c.query("INSERT INTO app_users(email) VALUES('qa@example.invalid')");
  const before=await c.query("SELECT email,plan_code,plan_source,subscription_status FROM app_users");
  const extra=f("011_synthetic_test.sql","CREATE TABLE ledger_test_counter(n int); INSERT INTO ledger_test_counter VALUES(1);");
  const both=await Promise.all([runMigrations(c,[...files,extra]),runMigrations(b,[...files,extra])]);
  assert.deepEqual(both.map(x=>x.length).sort(),[0,1]);
  assert.equal((await c.query("SELECT n FROM ledger_test_counter")).rows[0].n,1);
  assert.deepEqual((await c.query("SELECT email,plan_code,plan_source,subscription_status FROM app_users")).rows,before.rows);
  const bad=f("012_synthetic_fail.sql","UPDATE ledger_test_counter SET n=9; SELECT missing_no_such_column;");
  await assert.rejects(runMigrations(c,[...files,extra,bad]));
  assert.equal((await c.query("SELECT n FROM ledger_test_counter")).rows[0].n,1);
  assert.equal((await c.query("SELECT count(*)::int n FROM reklaio_schema_migrations")).rows[0].n,11);
  const fixed=f("012_synthetic_fail.sql","UPDATE ledger_test_counter SET n=2;");
  assert.equal((await runMigrations(c,[...files,extra,fixed])).length,1);
  assert.deepEqual(await runMigrations(c,[...files,extra,fixed]),[]);
  const modified=[{...files[0],sha256:h("changed")},...files.slice(1),extra,fixed];
  await assert.rejects(runMigrations(c,modified),/history mismatch/);
 }finally{await b.end();await c.end()}
});
test("existing unledgered database fails closed and never creates ledger or changes sentinel",async()=>{
 const c=await connect();
 try{
  await reset(c);
  await c.query("CREATE TABLE preexisting(n INT); INSERT INTO preexisting VALUES(7)");
  const files=[f("001_init.sql","UPDATE preexisting SET n=99;")];
  await assert.rejects(runMigrations(c,files),/reviewed baseline/);
  assert.equal((await c.query("SELECT n FROM preexisting")).rows[0].n,7);
  assert.equal((await c.query("SELECT to_regclass('public.reklaio_schema_migrations') name")).rows[0].name,null);
 }finally{await c.end()}
});
