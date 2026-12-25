import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getBillingAccount,hasManagedSubscription,stripeRequest,stripeGet } from "@/lib/billing";
import { query } from "@/lib/db";
import { AGB_VERSION, PRIVACY_VERSION, WITHDRAWAL_VERSION } from "@/lib/legal-documents";
import { consumerCheckoutConfig,checkoutDocument } from "@/lib/consumer-contract";
import { providerPriceMatches,priceLabel,contractSnapshot } from "@/lib/consumer-checkout-policy";
import { canonicalMailbox } from "@/lib/single-mailbox";
import { publicUrl } from "@/lib/public-url";
import { consumeRateLimit } from "@/lib/rate-limit";
import { isSameOrigin } from "@/lib/request-origin";
export const runtime="nodejs";
const schema=z.object({
 acceptTerms:z.literal(true),acknowledgePrivacy:z.literal(true),acknowledgeWithdrawal:z.literal(true),immediateStart:z.literal(true),acknowledgeCompletionExpiry:z.literal(true),
 termsVersion:z.literal(AGB_VERSION),privacyVersion:z.literal(PRIVACY_VERSION),withdrawalVersion:z.literal(WITHDRAWAL_VERSION),
 locale:z.enum(["de","en"]),offerHash:z.string().regex(/^[0-9a-f]{64}$/)
});
function checkoutError(message:string,locale:"de"|"en"="de"){
 const url=publicUrl(locale==="en"?"/en/preise/checkout":"/preise/checkout");url.searchParams.set("error",message);return NextResponse.redirect(url,303)
}
export async function POST(request:Request){
 if(!isSameOrigin(request))return NextResponse.json({error:"forbidden"},{status:403});
 const cookieLocale=request.headers.get("cookie")?.match(/(?:^|;\s*)reklaio_locale=(en|de)(?:;|$)/)?.[1];
 const earlyLocale=(cookieLocale??(request.headers.get("accept-language")?.toLowerCase().startsWith("en")?"en":"de"))==="en"?"en":"de";
 const earlyEn=earlyLocale==="en";
 const user=await getCurrentUser();
 if(!user)return NextResponse.redirect(publicUrl(earlyEn?"/en/anmelden":"/anmelden"),303);
 const config=consumerCheckoutConfig();
 if(!config.enabled||!config.offer)return checkoutError(earlyEn?"New web orders are not currently enabled.":"Neue Web-Bestellungen sind derzeit nicht freigegeben.",earlyLocale);
 const offer=config.offer;
 const rate=await consumeRateLimit({key:`billing-checkout:${user.id}`,limit:5,windowSeconds:900});
 if(!rate.allowed)return checkoutError(earlyEn?"Too many checkout attempts. Please wait a few minutes.":"Zu viele Checkout-Versuche. Bitte warte einige Minuten.",earlyLocale);
 if(Number(request.headers.get("content-length")??0)>8192)return checkoutError(earlyEn?"Invalid order details.":"Ungültige Bestellangaben.",earlyLocale);
 const formData=await request.formData();
 const parsed=schema.safeParse({
  acceptTerms:formData.get("acceptTerms")==="on",acknowledgePrivacy:formData.get("acknowledgePrivacy")==="on",acknowledgeWithdrawal:formData.get("acknowledgeWithdrawal")==="on",immediateStart:formData.get("immediateStart")==="on",acknowledgeCompletionExpiry:formData.get("acknowledgeCompletionExpiry")==="on",
  termsVersion:formData.get("termsVersion"),privacyVersion:formData.get("privacyVersion"),withdrawalVersion:formData.get("withdrawalVersion"),locale:formData.get("locale"),offerHash:formData.get("offerHash")
 });
 if(!parsed.success)return checkoutError(earlyEn?"Review the contract details and explicitly confirm each separate declaration.":"Bitte prüfe alle Vertragsangaben und bestätige die gesonderten Einwilligungen ausdrücklich.",earlyLocale);
 const locale=parsed.data.locale;
 const en=locale==="en";
 const reviewed=checkoutDocument(locale,offer,(en?config.digitalEn:config.digitalDe)!);
 if(reviewed.offerHash!==parsed.data.offerHash)return checkoutError(en?"Contract information changed; review it again.":"Vertragsangaben wurden aktualisiert. Bitte erneut prüfen.",locale);
 const verified=(await query<{email:string;email_verified_at:Date|null}>("SELECT email,email_verified_at FROM app_users WHERE id=$1",[user.id])).rows[0];
 const customerEmail=canonicalMailbox(verified?.email);
 if(!customerEmail||!verified?.email_verified_at)return checkoutError(en?"A verified single email address is required.":"Eine verifizierte einzelne E-Mail-Adresse ist erforderlich.",locale);
 const billing=await getBillingAccount(user.id);
 if(billing.planCode==="pro"||hasManagedSubscription(billing))return NextResponse.redirect(publicUrl(locale==="en"?"/en/preise":"/preise"),303);
 // Only a manually approved monthly, gross, fixed-price provider configuration can reach this network call.
 try{
  const verifiedPrice=await stripeGet(`prices/${encodeURIComponent(offer.priceId)}?expand[]=product`);
  if(!verifiedPrice.ok||!providerPriceMatches(await verifiedPrice.json(),offer))return checkoutError(en?"Payment offer is not verified.":"Zahlungsangebot ist nicht verifiziert.",locale);
 }catch{return checkoutError(en?"Payment offer is unavailable.":"Zahlungsangebot ist derzeit nicht verfügbar.",locale)}
 const acceptedAt=new Date().toISOString();
 const snapshot=contractSnapshot({offer,locale,legalVersion:AGB_VERSION,privacyVersion:PRIVACY_VERSION,withdrawalVersion:WITHDRAWAL_VERSION,documentText:reviewed.text,consentTexts:reviewed.consentTexts,acceptedAt,customerEmail,consents:{terms:true,privacy:true,withdrawal:true,immediateStart:true,completionExpiry:true}});
 let intentId:string;
 try{
  const result=await query<{id:string}>(`INSERT INTO billing_checkout_intents(user_id,stripe_price_id,displayed_price,terms_version,privacy_version,withdrawal_version,terms_accepted_at,privacy_acknowledged_at,withdrawal_acknowledged_at,immediate_start_requested_at,completion_expiry_acknowledged_at,status,contract_snapshot,contract_snapshot_hash)
  VALUES($1,$2,$3,$4,$5,$6,$7,$7,$7,$7,$7,'created',$8::jsonb,$9) RETURNING id`,[user.id,offer.priceId,priceLabel(offer.grossMinor,locale),AGB_VERSION,PRIVACY_VERSION,WITHDRAWAL_VERSION,acceptedAt,JSON.stringify(snapshot.data),snapshot.hash]);
  intentId=result.rows[0].id;
 }catch{return checkoutError(en?"An order may already be pending. Contact support before trying again.":"Eine Bestellung könnte bereits offen sein. Bitte Support kontaktieren, bevor du es erneut versuchst.",locale)}
 const successUrl=publicUrl(en?"/en/preise":"/preise");successUrl.searchParams.set("checkout","success");successUrl.searchParams.set("session_id","{CHECKOUT_SESSION_ID}");
 const cancelUrl=publicUrl(en?"/en/preise/checkout":"/preise/checkout");cancelUrl.searchParams.set("error",en?"Checkout was cancelled. No new subscription was activated.":"Der Stripe-Checkout wurde abgebrochen. Es wurde kein Pro-Abonnement aktiviert.");
 const body=new URLSearchParams();
 body.set("mode","subscription");body.set("submit_type","subscribe");body.set("line_items[0][price]",offer.priceId);body.set("line_items[0][quantity]","1");body.set("client_reference_id",user.id);body.set("success_url",successUrl.toString());body.set("cancel_url",cancelUrl.toString());body.set("allow_promotion_codes","false");body.set("billing_address_collection","auto");body.set("consent_collection[terms_of_service]","required");
 body.set("custom_text[submit][message]",en?"Completing this order creates a paid monthly subscription, continuing indefinitely after the initial month.":"Mit dem Abschluss bestellst du ein kostenpflichtiges Monatsabonnement mit anschließender unbefristeter Fortsetzung.");
 body.set("metadata[user_id]",user.id);body.set("metadata[checkout_intent_id]",intentId);body.set("metadata[terms_version]",AGB_VERSION);body.set("metadata[withdrawal_version]",WITHDRAWAL_VERSION);body.set("metadata[contract_snapshot_hash]",snapshot.hash);body.set("subscription_data[metadata][user_id]",user.id);body.set("subscription_data[metadata][checkout_intent_id]",intentId);
 if(billing.stripeCustomerId)body.set("customer",billing.stripeCustomerId);else body.set("customer_email",customerEmail);
 try{
  const response=await stripeRequest("checkout/sessions",body);
  const data=await response.json() as {id?:string;url?:string};
  if(!response.ok||!data.url||!data.id||!data.id.startsWith("cs_")||new URL(data.url).origin!=="https://checkout.stripe.com"){
   // Ambiguous provider failures are manually reconciled; do not silently free a potentially active paid session.
   console.error("New consumer checkout response requires reconciliation");
   return checkoutError(en?"Payment checkout could not start.":"Der Checkout konnte nicht gestartet werden.",locale)
  }
  await query("UPDATE billing_checkout_intents SET stripe_session_id=$2,status='redirected' WHERE id=$1",[intentId,data.id]);
  return NextResponse.redirect(data.url,303)
 }catch{
  // Preserve the reserved intent on uncertain network outcome; an operator must reconcile before another order.
  console.error("New consumer checkout request requires reconciliation");
  return checkoutError(en?"Checkout status is uncertain. Contact support before another order.":"Der Checkout-Status ist unklar. Bitte kontaktiere den Support vor einer weiteren Bestellung.",locale)
 }
}
