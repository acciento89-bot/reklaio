import assert from 'node:assert/strict';
import test from 'node:test';
const origin=process.env.REKLAIO_TEST_ORIGIN ?? 'http://127.0.0.1:3167';
const canonical='https://reklaio.de/retoure-rueckzahlung-fehlt';
const headers={'Accept-Language':'de-DE,de;q=0.9'};
async function get(path){const r=await fetch(origin+path,{headers,redirect:'manual'});assert.equal(r.status,200,path);return r.text();}
function meta(html,name){return [...html.matchAll(/<meta\b[^>]*>/g)].map(x=>x[0]).find(x=>x.includes(`name="${name}"`)||x.includes(`property="${name}"`));}
function data(html){return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].flatMap(x=>JSON.parse(x[1]));}
test('specific intent-first search snippet, canonical and opening',async()=>{
 const html=await get('/retoure-rueckzahlung-fehlt');
 assert.match(html,/<title>Retoure: Keine Rückzahlung, keine Antwort\? Muster \| Reklaio<\/title>/);
 assert.ok(meta(html,'description').includes('kostenlose Textvorlage'));
 assert.ok(meta(html,'og:title').includes('Keine Rückzahlung, keine Antwort?'));
 assert.ok(meta(html,'twitter:title').includes('Keine Rückzahlung, keine Antwort?'));
 assert.ok(html.includes(`<link rel="canonical" href="${canonical}"`));
 assert.match(html,/<h1>Retoure zurückgeschickt: Keine Rückzahlung und keine Antwort\?<\/h1>/);
 assert.ok(html.includes('Schreibe dem Händler noch einmal schriftlich'));
});
test('fictional worked example and freely readable reusable template',async()=>{
 const html=await get('/retoure-rueckzahlung-fehlt');
 assert.match(html,/<h2>Fiktives Beispiel: Retoure über 49,90 Euro<\/h2>/);
 assert.ok(html.includes('Dieses Beispiel ist erfunden'));
 assert.ok(html.includes('Bestellung [Bestellnummer]'));
 assert.ok(html.includes('Eine Rückzahlung in Höhe von [Betrag] Euro'));
 assert.match(html,/<h2>Kostenlose Textvorlage: Rückzahlung anfragen<\/h2>/);
 assert.ok(html.includes('Keine Rechtsberatung'));
 assert.ok(html.includes('https://www.gesetze-im-internet.de/bgb/__357.html'));
});
test('updated Article metadata and sitemap agree without changing other guides',async()=>{
 const html=await get('/retoure-rueckzahlung-fehlt');const article=data(html).find(x=>x['@type']==='Article'&&x.url===canonical);
 assert.equal(article.datePublished,'2026-09-03');assert.equal(article.dateModified,'2026-12-27');assert.equal(article.inLanguage,'de-DE');
 assert.match(html,/<time dateTime="2026-12-27">27\. Dezember 2026<\/time>/);
 const sitemap=await get('/sitemap.xml');const entries=[...sitemap.matchAll(/<url>(.*?)<\/url>/gs)].map(x=>x[1]);
 assert.ok(entries.find(x=>x.includes(`<loc>${canonical}</loc>`)).includes('2026-12-27'));
 assert.ok(entries.find(x=>x.includes('<loc>https://reklaio.de/paket-nicht-angekommen</loc>')).includes('2026-09-03'));
 assert.ok(!entries.some(x=>x.includes('https://reklaio.de/en/retoure-rueckzahlung-fehlt')));
 const other=await get('/paket-nicht-angekommen');assert.ok(!other.includes('Fiktives Beispiel: Retoure über 49,90 Euro'));assert.ok(other.includes('3. September 2026'));
 const robots=await get('/robots.txt');assert.ok(robots.includes('https://reklaio.de/sitemap.xml'));
});
