import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getBillingAccount, hasManagedSubscription } from "@/lib/billing";
import { legalOperator, legalAddressLines } from "@/lib/legal";
import { AGB_VERSION, PRIVACY_VERSION, WITHDRAWAL_VERSION } from "@/lib/legal-documents";
import { consumerCheckoutConfig, checkoutDocument, checkoutConsentTexts } from "@/lib/consumer-contract";
import { priceLabel } from "@/lib/consumer-checkout-policy";
import { getLocale, localizedPath } from "@/lib/i18n";
type CheckoutPageProps={searchParams:Promise<{error?:string}>};
export default async function ProCheckoutPage({searchParams}:CheckoutPageProps){
 const user=await requireUser();const messages=await searchParams;const locale=await getLocale();const en=locale==="en";
 const billing=await getBillingAccount(user.id);
 if(billing.planCode==="pro"||hasManagedSubscription(billing))redirect(localizedPath("/preise",locale));
 const config=consumerCheckoutConfig();
 const digitalInfo=en?config.digitalEn:config.digitalDe;
 const doc=config.offer&&digitalInfo?checkoutDocument(locale,config.offer,digitalInfo):null;
 const ready=config.enabled&&!!doc;
 const price=config.offer?priceLabel(config.offer.grossMinor,locale):(en?"Not yet approved":"Noch nicht freigegeben");
 const fields=["acceptTerms","acknowledgePrivacy","acknowledgeWithdrawal","immediateStart","acknowledgeCompletionExpiry"];
 return <main className="checkout-page container">
  <header className="checkout-header"><Link className="brand" href={localizedPath("/",locale)}><span className="brand-mark">R</span><span>Reklaio</span></Link><Link className="text-link" href={localizedPath("/preise",locale)}>← {en?"Plans":"Tarife"}</Link></header>
  <section className="checkout-hero"><span className="eyebrow">{en?"Order overview":"Bestellübersicht"}</span><h1>{en?"Order Reklaio Pro":"Reklaio Pro verbindlich bestellen"}</h1><p>{en?"Review the service, complete price, renewal and withdrawal details before continuing to Stripe.":"Prüfe Leistung, Gesamtpreis, Verlängerung und Widerrufsangaben, bevor du zu Stripe wechselst."}</p></section>
  {messages.error?<div className="form-error checkout-message" role="alert">{messages.error}</div>:null}
  <div className="checkout-grid">
   <section className="checkout-card checkout-order-summary"><span className="eyebrow">{en?"Your order":"Deine Bestellung"}</span><h2>Reklaio Pro</h2>
    <dl><div><dt>{en?"Service":"Leistung"}</dt><dd>{en?"All Free features plus optional AI document analysis and individual AI letters.":"Alle Free-Funktionen plus freiwillige KI-Dokumentanalyse und individuelle KI-Schreiben."}</dd></div><div><dt>{en?"Total price incl. taxes":"Gesamtpreis inkl. Steuern"}</dt><dd><strong>{price}</strong></dd></div><div><dt>{en?"Initial term":"Anfängliche Laufzeit"}</dt><dd>{en?"One month; monthly billing":"Ein Monat; monatliche Abrechnung"}</dd></div><div><dt>{en?"Renewal":"Verlängerung"}</dt><dd>{en?"Indefinite, cancel at any time with no more than one month notice":"Unbefristet, jederzeit mit höchstens einem Monat Frist kündbar."}</dd></div><div><dt>{en?"Payment provider":"Zahlungsanbieter"}</dt><dd>Stripe</dd></div></dl>
    <h3>{en?"Provider and contact":"Anbieter und Kontakt"}</h3><div className="legal-address">{legalAddressLines().map(line=><span key={line}>{line}</span>)}<span>E-Mail: {legalOperator.email}</span>{legalOperator.businessPhone?<span>{en?"Business phone: ":"Geschäftliche Telefonnummer: "}{legalOperator.businessPhone}</span>:null}</div>
    <p><Link className="text-link" href={localizedPath("/kuendigen",locale)}>{en?"Cancel contracts here":"Verträge hier kündigen"}</Link> · <Link className="text-link" href={localizedPath("/widerruf",locale)}>{en?"Withdraw from contract":"Vertrag widerrufen"}</Link></p>
    {doc?<details className="consumer-contract-document"><summary>{en?"Complete contract document incl. terms and withdrawal instructions":"Vollständiges Vertragsdokument einschließlich AGB und Widerrufsbelehrung"}</summary><pre className="consumer-receipt-text">{doc.text}</pre></details>:null}
   </section>
   <section className="checkout-card checkout-consent-card"><span className="eyebrow">{en?"Confirmation":"Bestätigung"}</span><h2>{en?"Contract details and explicit consent":"Vertragsangaben und ausdrückliche Einwilligungen"}</h2>
    <form className="checkout-consent-form" action="/api/billing/checkout" method="post">
     <input type="hidden" name="termsVersion" value={AGB_VERSION}/><input type="hidden" name="privacyVersion" value={PRIVACY_VERSION}/><input type="hidden" name="withdrawalVersion" value={WITHDRAWAL_VERSION}/><input type="hidden" name="locale" value={locale}/><input type="hidden" name="offerHash" value={doc?.offerHash??""}/>
     {(doc?.consentTexts??checkoutConsentTexts(locale)).map((line,index)=><label className="checkout-check" key={fields[index]}><input name={fields[index]} type="checkbox" required disabled={!ready}/><span>{line}</span></label>)}
     <p><Link href={localizedPath("/agb",locale)}>{en?"Terms":"AGB"}</Link> · <Link href={localizedPath("/datenschutz",locale)}>{en?"Privacy":"Datenschutz"}</Link> · <Link href={localizedPath("/widerruf",locale)}>{en?"Withdrawal":"Widerrufsbelehrung"}</Link></p>
     <div className="checkout-final-summary"><strong>{price}</strong><span>{en?"Monthly billing · indefinite renewal · cancellation within at most one month":"Monatliche Abrechnung · unbefristete Fortsetzung · Kündigungsfrist höchstens ein Monat"}</span></div>
     <button className="button button-primary checkout-pay-button" type="submit" disabled={!ready}>{en?"Subscribe with obligation to pay":"Zahlungspflichtig abonnieren"}</button>
     {!ready?<p className="checkout-disabled">{en?"New web orders are not currently enabled. Existing contracts and store subscriptions are unaffected.":"Neue Web-Bestellungen sind derzeit nicht freigegeben. Bestehende Verträge und Store-Abonnements bleiben unberührt."}</p>:null}
     {ready?<p className="checkout-provider-note">{en?"After clicking, you will proceed to Stripe to complete payment.":"Nach dem Klick wechselst du zu Stripe, um die Zahlung abzuschließen."}</p>:null}
    </form>
   </section>
  </div>
 </main>
}
