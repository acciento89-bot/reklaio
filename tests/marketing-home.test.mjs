import assert from 'node:assert/strict';
import test from 'node:test';

const origin = process.env.REKLAIO_TEST_ORIGIN ?? 'http://127.0.0.1:3108';
const slugs = ['refund-missing','delivery-missing','product-problem','cancellation-ignored'];
const storeLinks = ['https://apps.apple.com/de/app/reklaio/id6799375798','https://play.google.com/store/apps/details?id=de.kamilunavo.reklaio'];

async function get(path, language = 'de') {
  const response = await fetch(origin + path, {headers: {'Accept-Language': language === 'de' ? 'de-DE,de;q=0.9' : 'en-GB,en;q=0.9'}});
  assert.equal(response.status, 200, path);
  return response.text();
}
function anchorTags(html) { return [...html.matchAll(/<a\b[^>]*>/g)].map(m=>m[0]); }
function linkTo(html, href) { return anchorTags(html).some(tag=>tag.includes(`href="${href}"`)); }

for (const locale of ['de','en']) {
  const prefix=locale==='en'?'/en':'';
  test(`${locale}: actionable four-case chooser and distinct auth links`, async()=>{
    const html=await get(prefix||'/', locale);
    assert.match(html, /class="rk-home"/);
    for (const slug of slugs) {
      const matches=anchorTags(html).filter(tag=>tag.includes(`data-case-choice="${slug}"`));
      assert.equal(matches.length,1,slug);
      assert.ok(matches[0].includes(`href="${prefix}/registrieren"`),slug);
    }
    assert.ok(linkTo(html,`${prefix}/anmelden`));
    assert.ok(linkTo(html,`${prefix}/registrieren`));
    assert.ok(linkTo(html,`${prefix}/preise`));
    assert.ok(linkTo(html,`${prefix}/kontakt`));
    assert.ok(linkTo(html,`${prefix}/ratgeber`));
    assert.ok(linkTo(html,`${prefix}/hilfe`));
    for(const url of storeLinks) assert.ok(linkTo(html,url),url);
  });
  test(`${locale}: example case uses truthful feature copy`, async()=>{
    const html=await get(prefix||'/',locale);
    assert.match(html,/data-case-example="true"/);
    assert.ok(html.includes('/reklaio-app-fristen.jpg'),'original public app screenshot');
    const screenshot=await fetch(origin+'/reklaio-app-fristen.jpg');
    assert.equal(screenshot.status,200);
    assert.match(screenshot.headers.get('content-type'),/image\/jpeg/);
    assert.match(html,locale==='en'?/Example case file/:/Beispiel-Fallakte/);
    assert.match(html,locale==='en'?/Optional AI features require Reklaio Pro/:/Freiwillige KI-Funktionen sind Reklaio Pro vorbehalten/);
    assert.match(html,locale==='en'?/You review and send every letter yourself/:/Du prüfst und versendest jedes Schreiben selbst/);
    assert.match(html,locale==='en'?/No legal advice/:/Keine Rechtsberatung/);
    for(const route of ['/agb','/datenschutz','/widerruf','/impressum']) assert.ok(linkTo(html,prefix+route),route);
  });
  test(`${locale}: existing public forms and legal destinations remain reachable`, async()=>{
    const [signIn,registration,withdrawal,pricing,contact,help,privacy,terms,imprint] = await Promise.all(['/anmelden','/registrieren','/widerruf','/preise','/kontakt','/hilfe','/datenschutz','/agb','/impressum'].map(p=>get(prefix+p,locale)));
    for(const page of [signIn,registration,withdrawal,pricing,contact,help,privacy,terms,imprint]) {
      assert.ok(page.includes('data-reklaio-theme="editorial"'),'redesign theme root');
      assert.ok(page.includes('data-public-navigation="true"'),'shared public navigation');
    }
    assert.match(signIn,/action="\/api\/auth\/login"/);
    assert.match(registration,/action="\/api\/auth\/register"/);
    assert.match(registration,/name="acceptTerms"/);
    assert.match(withdrawal,/action="\/api\/withdrawal"/);
    assert.match(withdrawal,/name="confirm"/);
    assert.match(pricing,/Reklaio Free/); assert.match(pricing,/Reklaio Pro/);
    assert.match(contact,/action="\/api\//); assert.match(help,/Reklaio/);
    assert.match(privacy,/Reklaio/); assert.match(terms,/Reklaio/); assert.match(imprint,/Kamilunavo/);
  });
}

test('seven publicly available guides are not removed from German homepage',async()=>{
  const html=await get('/');
  for(const path of ['/reklamation-schreiben','/defekte-ware-reklamieren','/rueckzahlung-fordern','/paket-nicht-angekommen','/retoure-rueckzahlung-fehlt','/falsche-lieferung-reklamieren','/kuendigung-wird-ignoriert']) {
    assert.ok(linkTo(html,path),path); await get(path);
  }
});

for(const locale of ['de','en']) {
  test(`${locale}: protected routes do not permit anonymous access`,async()=>{
    for (const p of ['/dashboard','/neuer-fall','/einstellungen','/dokumente','/fristen','/onboarding','/admin']) {
      const prefix=locale==='en'?'/en':'';
      const html=await get(prefix+p,locale);
      assert.match(html,/action="\/api\/auth\/login"/,p);
    }
  });
}

for (const locale of ['de','en']) {
  test(`${locale}: business telephone and Sona privacy are reachable with email alternative`,async()=>{
    const prefix=locale==='en'?'/en':'';
    for (const route of ['/impressum','/kontakt','/datenschutz','/widerruf']) {
      const html=await get(prefix+route,locale);
      assert.match(html,/\+49 211 97533316/);
      assert.match(html,/@kamilunavo\.com/);
      const phoneLinks=[...html.matchAll(/href="tel:([^"]+)"/g)].map(x=>x[1]);
      assert.ok(phoneLinks.every(x=>x==='+4921197533316'));
      if(route==='/datenschutz') {
        assert.match(html,/sipgate GmbH/);
        assert.match(html,/sona\.sipgate\.de\/unterauftragnehmer/);
        assert.match(html,locale==='en'?/weekly/:/wöchentlich/);
      }
    }
  });
}
