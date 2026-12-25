import assert from "node:assert/strict";
import { test } from "node:test";
import { isSameOrigin } from "../lib/request-origin.ts";
test("allows only deployed Reklaio first-party origins",()=>{
 process.env.BASE_URL="https://reklaio.de";
 const make=(origin,site="same-origin")=>new Request("https://reklaio.de/api/withdrawal",{method:"POST",headers:{origin,"sec-fetch-site":site}});
 assert.equal(isSameOrigin(make("https://reklaio.de")),true);
 assert.equal(isSameOrigin(make("https://www.reklaio.de")),true);
 assert.equal(isSameOrigin(make("https://evil.reklaio.de")),false);
 assert.equal(isSameOrigin(make("http://reklaio.de")),false);
 assert.equal(isSameOrigin(make("https://reklaio.de","cross-site")),false);
 process.env.BASE_URL="http://127.0.0.1:3120";
 assert.equal(isSameOrigin(make("http://127.0.0.1:3120")),true);
 assert.equal(isSameOrigin(make("https://reklaio.de")),false);
 assert.equal(isSameOrigin(new Request("http://127.0.0.1:3120/api/withdrawal",{method:"POST"})),false);
});
