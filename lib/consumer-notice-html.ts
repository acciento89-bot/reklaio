import { escapeHtml } from "@/lib/mail";
import { legalOperator } from "@/lib/legal";
import type { NoticeKind, ConsumerNotice } from "@/lib/consumer-rights";

const esc=escapeHtml;
function page(title:string,body:string,en:boolean,status:number){
 return new Response(`<!doctype html><html lang="${en?"en":"de"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} | Reklaio</title><style>
 *{box-sizing:border-box}body{margin:0;background:#f4f6fa;color:#19253e;font:16px/1.6 system-ui,sans-serif}
 header{background:#101b35;color:#fff;padding:19px max(16px,calc((100% - 780px)/2));font-weight:800}main{width:min(780px,calc(100% - 32px));margin:28px auto 55px;padding:clamp(18px,4vw,36px);background:white;border:1px solid #d5dce7;border-radius:20px}
 h1{font-size:clamp(1.65rem,5vw,2.5rem);line-height:1.12}a{color:#1746bc;text-underline-offset:3px}button,.action{display:inline-block;padding:12px 18px;font:inherit;font-weight:750;border:0;border-radius:9px;background:#2456d5;color:white;cursor:pointer;text-decoration:none}a:focus-visible,button:focus-visible{outline:3px solid #102542;outline-offset:3px}dl div{padding:10px 0;border-bottom:1px solid #d9e0eb}dt{font-weight:750}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;border:1px solid #d5dce7;border-radius:10px;padding:16px}.actions{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-block:20px}@media print{header,.actions,.alternate{display:none}main{width:100%;margin:0;padding:0;border:0}}
 </style></head><body><header>Reklaio · Kamilunavo</header><main><h1>${esc(title)}</h1>${body}</main></body></html>`,{status,headers:{
   "Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow, noarchive","Referrer-Policy":"same-origin",
   "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
 }});
}
const alternative=(en:boolean)=>`<p class="alternate">${en?"You may also notify us by email:":"Du kannst uns deine Erklärung auch per E-Mail übermitteln:"} <a href="mailto:${esc(legalOperator.email)}">${esc(legalOperator.email)}</a>.</p>`;
export function htmlError(kind:NoticeKind,en:boolean,status:number){
 const route=(en?"/en":"")+(kind==="withdrawal"?"/widerruf":"/kuendigen");
 const title=en?"Submission could not be confirmed":"Übermittlung konnte nicht bestätigt werden";
 return page(title,`<p>${en?"Please check your information. If receipt is unclear, retry with the same details or contact us directly.":"Bitte prüfe deine Angaben. Falls der Eingang unklar ist, versuche es mit denselben Angaben erneut oder kontaktiere uns direkt."}</p><p><a href="${route}">${en?"Return to form":"Zurück zum Formular"}</a></p>${alternative(en)}`,en,status)
}
export function htmlReview(data:ConsumerNotice){
 const en=data.locale==="en";
 const fields:Record<string,string>={...data,confirm:"true"} as Record<string,string>;
 const inputs=Object.entries(fields).map(([name,value])=>`<input type="hidden" name="${esc(name)}" value="${esc(String(value))}">`).join("");
 const labels:Array<[string,string]>=[
  [en?"Name":"Name",data.name],
  [en?"Confirmation email":"Bestätigungs-E-Mail",data.email],
  [en?"Identification":"Identifikation",data.identification],
  [en?"Contract":"Vertrag",data.contractReference],
  [en?"Declaration":"Erklärung","declaration" in data?data.declaration:""]
 ];
 const title=en?"Confirm withdrawal":"Widerruf bestätigen";
 const rows=labels.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("");
 return page(title,`<p>${en?"Review the information. Your declaration is not sent until you press the confirmation button.":"Prüfe deine Angaben. Die Erklärung wird erst mit der Bestätigungsschaltfläche übermittelt."}</p><dl>${rows}</dl><form method="post" action="/api/withdrawal">${inputs}<div class="actions"><button type="submit">${title}</button><a href="${en?"/en":""}/widerruf">${en?"Edit details":"Angaben ändern"}</a></div></form>${alternative(en)}`,en,200)
}
export function htmlReceipt(kind:NoticeKind,receipt:{id:string;title:string;text:string},en:boolean,sent:boolean,status:number){
 const note=sent?(en?"The receipt was sent to your specified email address.":"Die Eingangsbestätigung wurde an deine angegebene E-Mail-Adresse versandt."):(en?"Email delivery is pending and will be retried automatically. Save the receipt now.":"Die E-Mail-Zustellung steht aus und wird automatisch erneut versucht. Speichere jetzt den Nachweis.");
 const dataUrl="data:text/plain;charset=utf-8;base64,"+Buffer.from(receipt.text,"utf8").toString("base64");
 return page(receipt.title,`<p>${esc(note)}</p><pre>${esc(receipt.text)}</pre><div class="actions"><a class="action" download="reklaio-${kind}-${receipt.id}.txt" href="${dataUrl}">${en?"Save declaration (.txt)":"Erklärung speichern (.txt)"}</a><span>${en?"Or print this page / save as PDF using your browser.":"Alternativ diese Seite über den Browser drucken / als PDF speichern."}</span></div>${alternative(en)}`,en,status)
}
