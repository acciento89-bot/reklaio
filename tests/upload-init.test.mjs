import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
test("upload init changes only mounted root directory; no recursive permission mutation",async()=>{
 const stack=await readFile(new URL("../portainer-stack.yml",import.meta.url),"utf8");
 const block=stack.split("  reklaio-upload-init:")[1].split("\n  reklaio:")[0];
 assert.match(block,/mkdir -p \/uploads && chown 1001:1001 \/uploads && chmod 700 \/uploads/);
 assert.doesNotMatch(block,/\b(chown|chmod)\s+-R\b/);
});
