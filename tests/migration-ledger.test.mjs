import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { discoverMigrations, validateHistory } from "../scripts/migration-ledger.mjs";

const hash = (s) => createHash("sha256").update(s).digest("hex");
test("discovers exact contiguous sequence and checksums; rejects duplicate or gapped sequence", async () => {
  const d=await mkdtemp(join(tmpdir(),"reklaio-ledger-unit-"));
  try {
    await writeFile(join(d,"001_init.sql"),"SELECT 1;\n");
    await writeFile(join(d,"002_second.sql"),"SELECT 2;");
    const a=await discoverMigrations(d);
    assert.deepEqual(a.map(({filename,sha256})=>({filename,sha256})),[
      {filename:"001_init.sql",sha256:hash("SELECT 1;\n")},
      {filename:"002_second.sql",sha256:hash("SELECT 2;")}
    ]);
    await writeFile(join(d,"004_gap.sql"),"SELECT 4;");
    await assert.rejects(discoverMigrations(d),/contiguous/);
    await rm(join(d,"004_gap.sql"));
    await writeFile(join(d,"002_duplicate.sql"),"SELECT 3;");
    await assert.rejects(discoverMigrations(d),/contiguous/);
  } finally {await rm(d,{recursive:true,force:true})}
});
test("history must be exact immutable contiguous prefix", () => {
 const files=[{filename:"001_first.sql",sha256:hash("a")},{filename:"002_second.sql",sha256:hash("b")}];
 assert.equal(validateHistory(files,[]),0);
 assert.equal(validateHistory(files,[files[0]]),1);
 assert.equal(validateHistory(files,files),2);
 assert.throws(()=>validateHistory(files,[files[1]]),/history/);
 assert.throws(()=>validateHistory(files,[{...files[0],sha256:hash("changed")}]),/history/);
 assert.throws(()=>validateHistory(files,[...files,{filename:"003_unknown.sql",sha256:hash("c")}]),/history/);
});
