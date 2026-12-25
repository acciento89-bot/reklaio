"use client";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { localizedPath, type Locale } from "@/lib/i18n-shared";
import type { NoticeKind } from "@/lib/consumer-rights";

type Receipt={id:string;submittedAt:string;title:string;text:string;deliveryStatus:"sent"|"queued"};
type Values=Record<string,string>;
export function ConsumerNoticeForm({kind,locale,contactEmail,initialRequestKey}:{kind:NoticeKind;locale:Locale;contactEmail:string;initialRequestKey:string}){
 const en=locale==="en";
 const cancel=kind==="cancellation";
 const [values,setValues]=useState<Values>({});
 const [review,setReview]=useState(false);
 const [type,setType]=useState("ordinary");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [receipt,setReceipt]=useState<Receipt|null>(null);
 const attempt=useRef<{serialized:string;key:string}|null>(null);
 const inFlight=useRef(false);
 const reviewHeading=useRef<HTMLHeadingElement>(null);
 const endpoint=cancel?"/api/cancellation":"/api/withdrawal";
 const defaultDeclaration=en?"I hereby withdraw from the Reklaio contract specified above.":"Hiermit widerrufe ich den oben bezeichneten Reklaio-Vertrag.";
 function readValues(form:HTMLFormElement){
   const formData=new FormData(form);
   const fields=["name","email","identification","contractReference","website",...(cancel?["terminationType","reason","endDate"]:["declaration"])];
   return Object.fromEntries(fields.map(key=>[key,String(formData.get(key)??"")]));
 }
 async function transmit(data:Values){
   if(inFlight.current)return;
   inFlight.current=true;setBusy(true);setError("");
   const serialized=JSON.stringify(data);
   try{
     if(attempt.current?.serialized!==serialized)attempt.current={serialized,key:attempt.current?crypto.randomUUID():initialRequestKey};
     const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...data,locale,requestKey:attempt.current.key,confirm:true}),cache:"no-store"});
     const result=await response.json();
     if(!response.ok){
       const messages:Record<string,string>={
         invalid_fields:en?"Please check all required fields.":"Bitte prüfe alle Pflichtfelder.",
         rate_limited:en?"Too many requests. Please try again later or send your declaration by email.":"Zu viele Anfragen. Bitte versuche es später erneut oder sende deine Erklärung per E-Mail.",
         request_conflict:en?"The data could not be matched to the original attempt. Please review and contact us if necessary.":"Die Angaben entsprechen nicht dem ursprünglichen Versuch. Bitte prüfe sie und kontaktiere uns bei Bedarf.",
         service_unavailable:en?"Receipt could not be verified. Retry with the same details or contact us by email.":"Der Eingang konnte nicht bestätigt werden. Versuche es mit denselben Angaben erneut oder kontaktiere uns per E-Mail."
       };
       setError(messages[result.error]??(en?"Submission failed. Please retry or use email.":"Die Übermittlung ist fehlgeschlagen. Bitte erneut versuchen oder per E-Mail senden."));
       return;
     }
     if(!result.receipt?.text||!result.receipt?.id)throw new Error("receipt_missing");
     setReceipt(result.receipt);
   }catch{
     setError(en?"Receipt could not be verified. Retry with the same details or use the email option below.":"Der Eingang konnte nicht bestätigt werden. Bitte mit denselben Angaben erneut versuchen oder die E-Mail-Alternative nutzen.");
   }finally{inFlight.current=false;setBusy(false)}
 }
 function firstSubmit(event:FormEvent<HTMLFormElement>){
   event.preventDefault();
   const data=readValues(event.currentTarget);
   setValues(data);setError("");
   if(cancel)void transmit(data);
   else{setReview(true);requestAnimationFrame(()=>reviewHeading.current?.focus())}
 }
 function download(){
   if(!receipt)return;
   const href=URL.createObjectURL(new Blob([receipt.text],{type:"text/plain;charset=utf-8"}));
   const link=document.createElement("a");link.href=href;link.download=`reklaio-${kind}-${receipt.id}.txt`;document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(href),10_000);
 }
 const alternate=<p className="consumer-alternative">{en?"You may also send your declaration directly by email to ":"Du kannst deine Erklärung alternativ direkt per E-Mail senden an "}<a href={`mailto:${contactEmail}`}>{contactEmail}</a>.</p>;
 if(receipt)return <section className="consumer-receipt" aria-labelledby="consumer-receipt-heading">
   <h2 id="consumer-receipt-heading" tabIndex={-1}>{receipt.title}</h2>
   <div className="notice-card" role="status"><strong>{en?"Your declaration has been received.":"Deine Erklärung ist eingegangen."}</strong><span>{receipt.deliveryStatus==="sent"?(en?"The confirmation was sent to your specified email address.":"Die Eingangsbestätigung wurde an deine angegebene E-Mail-Adresse versandt."):(en?"Email delivery is pending and will be retried automatically. Save your receipt now.":"Die E-Mail-Zustellung steht noch aus und wird automatisch erneut versucht. Speichere jetzt deinen Nachweis.")}</span></div>
   <pre className="consumer-receipt-text">{receipt.text}</pre>
   <div className="consumer-actions"><button type="button" className="button button-primary" onClick={download}>{en?"Save declaration (.txt)":"Erklärung speichern (.txt)"}</button><button type="button" className="button button-secondary" onClick={()=>window.print()}>{en?"Print / save PDF":"Drucken / als PDF speichern"}</button></div>
   {alternate}
 </section>;
 if(review)return <section className="consumer-panel" aria-labelledby="consumer-review-heading">
   <h2 id="consumer-review-heading" tabIndex={-1} ref={reviewHeading}>{en?"Confirm withdrawal":"Widerruf bestätigen"}</h2>
   <p>{en?"Review your information. Your declaration will only be submitted when you activate the confirmation button.":"Prüfe deine Angaben. Erst durch die Bestätigungsschaltfläche wird deine Widerrufserklärung übermittelt."}</p>
   <dl className="consumer-review">
     <div><dt>{en?"Full name":"Name"}</dt><dd>{values.name}</dd></div>
     <div><dt>{en?"Confirmation email":"Bestätigungs-E-Mail"}</dt><dd>{values.email}</dd></div>
     <div><dt>{en?"Identification":"Identifikation"}</dt><dd>{values.identification}</dd></div>
     <div><dt>{en?"Contract":"Vertrag"}</dt><dd>{values.contractReference}</dd></div>
     <div><dt>{en?"Declaration":"Erklärung"}</dt><dd>{values.declaration}</dd></div>
   </dl>
   {error&&<div className="form-error" role="alert">{error}</div>}
   <form action={endpoint} method="post" onSubmit={event=>{event.preventDefault();void transmit(values)}} className="consumer-actions">
     <input type="hidden" name="confirm" value="true"/>
     <button className="button button-secondary" type="button" disabled={busy} onClick={()=>{setReview(false);setError("")}}>{en?"Edit details":"Angaben ändern"}</button>
     <button className="button button-primary" type="submit" disabled={busy}>{en?"Confirm withdrawal":"Widerruf bestätigen"}</button>
   </form>
   {busy&&<p role="status">{en?"Submitting…":"Erklärung wird übermittelt…"}</p>}{alternate}
 </section>;
 return <section className="consumer-panel" aria-labelledby="notice-details">
   <h2 id="notice-details">{cancel?(en?"Cancellation confirmation page":"Bestätigungsseite zur Kündigung"):(en?"Submit a withdrawal online":"Vertrag widerrufen")}</h2>
   <p>{en?"No account sign-in is required. Do not enter passwords, keys, or full payment details.":"Eine Anmeldung ist nicht erforderlich. Bitte keine Passwörter, Schlüssel oder vollständigen Zahlungsdaten eintragen."}</p>
   {cancel&&<p>{en?"This form is for contracts with Reklaio, not cancellations addressed to other companies. If you did not specify an end date, your declaration requests the earliest possible date.":"Dieses Formular betrifft Verträge mit Reklaio, nicht Kündigungen gegenüber anderen Unternehmen. Ohne Datumsangabe erklärst du die Kündigung zum frühestmöglichen Zeitpunkt."}</p>}
   {error&&<div className="form-error" role="alert">{error}</div>}
   <form className="withdrawal-form consumer-form" action={endpoint} method="post" onSubmit={firstSubmit}>
    <input type="hidden" name="confirm" value={cancel?"true":"false"}/><input type="hidden" name="locale" value={locale}/><input type="hidden" name="requestKey" value={initialRequestKey}/>
    <label className="field">{en?"Full name":"Vor- und Nachname"}<input name="name" type="text" maxLength={120} minLength={2} defaultValue={values.name??""} required autoComplete="name"/></label>
    <label className="field">{en?"Email for immediate confirmation":"E-Mail für die sofortige Eingangsbestätigung"}<input name="email" type="email" maxLength={254} defaultValue={values.email??""} required autoComplete="email"/></label>
    <label className="field">{en?"Your identification (account email, customer ID, or equivalent)":"Deine Identifikation (Konto-E-Mail, Kundennummer oder vergleichbare Angabe)"}<input name="identification" type="text" minLength={2} maxLength={254} defaultValue={values.identification??""} required/></label>
    <label className="field">{en?"Contract / part of contract to identify":"Vertrag / Vertragsteil, der eindeutig bezeichnet werden soll"}<input name="contractReference" type="text" minLength={3} maxLength={240} placeholder={en?"e.g. Reklaio Pro, order date, invoice / contract no.":"z. B. Reklaio Pro, Bestelldatum, Rechnungs- / Vertragsnummer"} defaultValue={values.contractReference??""} required /></label>
    {cancel?<><fieldset className="consumer-type"><legend>{en?"Type of cancellation":"Art der Kündigung"}</legend><label className="auth-consent-row"><input type="radio" name="terminationType" value="ordinary" checked={type==="ordinary"} onChange={()=>setType("ordinary")}/>{en?"Ordinary cancellation":"Ordentliche Kündigung"}</label><label className="auth-consent-row"><input type="radio" name="terminationType" value="extraordinary" checked={type==="extraordinary"} onChange={()=>setType("extraordinary")}/>{en?"Extraordinary cancellation":"Außerordentliche Kündigung"}</label></fieldset>
    <label className="field">{en?"Reason for extraordinary cancellation":"Kündigungsgrund bei außerordentlicher Kündigung"} {type==="ordinary"&&<span>{en?"(optional)":"(optional)"}</span>}<textarea name="reason" rows={4} maxLength={3000} minLength={type==="extraordinary"?2:undefined} required={type==="extraordinary"} defaultValue={values.reason??""}/></label>
    <label className="field">{en?"Requested contract end date (optional)":"Gewünschter Beendigungszeitpunkt (optional)"}<input name="endDate" type="date" defaultValue={values.endDate??""}/><small>{en?"Leave blank to request the earliest possible date.":"Leer lassen für den frühestmöglichen Zeitpunkt."}</small></label></>:<label className="field">{en?"Withdrawal declaration":"Widerrufserklärung"}<textarea name="declaration" rows={5} minLength={20} maxLength={3000} defaultValue={values.declaration??defaultDeclaration} required /></label>}
    <label className="contact-honeypot" aria-hidden="true">Website<input name="website" type="text" tabIndex={-1} autoComplete="off"/></label>
    <p>{en?"We process the provided information to receive, document, confirm and handle your declaration. See our ":"Wir verarbeiten die Angaben zum Empfang, Nachweis, zur Bestätigung und Bearbeitung deiner Erklärung. Siehe unsere "}<Link href={localizedPath("/datenschutz",locale)}>{en?"privacy policy":"Datenschutzerklärung"}</Link>.</p>
    {cancel&&<p className="consumer-declaration">{en?"I hereby cancel the specified contract with Reklaio.":"Hiermit kündige ich den bezeichneten Vertrag gegenüber Reklaio."}</p>}
    <button className="button button-primary" type="submit" disabled={busy}>{cancel?(en?"Cancel now":"jetzt kündigen"):(en?"Review details":"Angaben prüfen")}</button>
   </form>
   {busy&&<p role="status">{en?"Submitting…":"Erklärung wird übermittelt…"}</p>}
   <noscript><p>{en?"This form also works without JavaScript. You can save the receipt after confirmation.":"Das Formular funktioniert auch ohne JavaScript. Den Nachweis kannst du nach Bestätigung speichern."}</p></noscript>
   {alternate}
 </section>;
}
