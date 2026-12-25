import { createHash } from "node:crypto";

export type CheckoutOffer={priceId:string;grossMinor:number;currency:"eur";interval:"month";intervalCount:1;mode:"test"|"live"};
export type GateInput={enabled?:string;phone:string;smtpReady:boolean;legalVersion:string;reviewedLegalVersion?:string;providerReview?:string;priceId?:string;grossMinor?:string;mode:string;stripeReady:boolean;verifiedPriceLabel:string;businessEmail:string};
const plainSpace=(value:string)=>value.replace(/[\u00a0\u202f]/g," ").trim();
export function priceLabel(grossMinor:number,locale:"de"|"en"){
 const amount=plainSpace(new Intl.NumberFormat(locale==="de"?"de-DE":"en-GB",{style:"currency",currency:"EUR"}).format(grossMinor/100));
 return amount+(locale==="de"?" pro Monat":" per month");
}
export function checkoutGate(config:GateInput):{enabled:boolean;reasons:string[];offer:CheckoutOffer|null}{
 const reasons:string[]=[];
 const minor=Number(config.grossMinor);
 const priceId=config.priceId??"";
 const validOffer=/^price_[a-zA-Z0-9_]+$/.test(priceId)&&Number.isSafeInteger(minor)&&minor>0&&minor<=1000000&&(config.mode==="live"||config.mode==="test");
 const offer=validOffer?{priceId,grossMinor:minor,currency:"eur" as const,interval:"month" as const,intervalCount:1 as const,mode:config.mode as "test"|"live"}:null;
 if(config.enabled!=="true")reasons.push("new_checkout_disabled");
 if(!config.phone)reasons.push("verified_business_phone");
 if(!config.smtpReady)reasons.push("smtp_confirmation_and_retry_unverified");
 if(config.reviewedLegalVersion!==config.legalVersion)reasons.push("legal_review");
 if(!config.stripeReady||!offer)reasons.push("verified_monthly_provider_offer");
 if(!offer||config.providerReview!==`${offer.priceId}:${offer.grossMinor}:eur:month:1:${config.legalVersion}`)reasons.push("provider_checkout_review");
 if(!offer||plainSpace(config.verifiedPriceLabel)!==priceLabel(offer.grossMinor,"de"))reasons.push("displayed_price_mismatch");
 if(!/^[^\s<>,;]+@[^\s<>,;]+$/.test(config.businessEmail))reasons.push("business_contact");
 return {enabled:reasons.length===0,reasons,offer};
}
type ProviderPrice={id?:unknown;active?:unknown;type?:unknown;currency?:unknown;unit_amount?:unknown;livemode?:unknown;tax_behavior?:unknown;billing_scheme?:unknown;recurring?:{interval?:unknown;interval_count?:unknown;usage_type?:unknown;trial_period_days?:unknown}|null;transform_quantity?:unknown;custom_unit_amount?:unknown;product?:{active?:unknown}|null};
export function providerPriceMatches(price:ProviderPrice,offer:CheckoutOffer|null){
 return Boolean(offer&&price.id===offer.priceId&&price.active===true&&price.type==="recurring"&&price.currency===offer.currency&&price.unit_amount===offer.grossMinor&&price.livemode===(offer.mode==="live")&&price.tax_behavior==="inclusive"&&price.billing_scheme==="per_unit"&&price.recurring?.interval==="month"&&price.recurring.interval_count===1&&price.recurring.usage_type==="licensed"&&!price.recurring.trial_period_days&&!price.transform_quantity&&!price.custom_unit_amount&&price.product?.active===true);
}
export type ConsentChoices={terms:boolean;privacy:boolean;withdrawal:boolean;immediateStart:boolean;completionExpiry:boolean};
export type ContractSnapshot={offer:CheckoutOffer;locale:"de"|"en";legalVersion:string;privacyVersion:string;withdrawalVersion:string;documentText:string;consentTexts:string[];acceptedAt:string;customerEmail:string;consents:ConsentChoices};
const stable=(value:unknown):string=>{
 if(Array.isArray(value))return "["+value.map(stable).join(",")+"]";
 if(value&&typeof value==="object")return "{"+Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([key,data])=>JSON.stringify(key)+":"+stable(data)).join(",")+"}";
 return JSON.stringify(value);
};
export const digest=(data:unknown)=>createHash("sha256").update(stable(data)).digest("hex");
export function contractSnapshot(data:ContractSnapshot){
 if(!Object.values(data.consents).every(value=>value===true)||Object.keys(data.consents).length!==5||!data.documentText||data.consentTexts.length!==5||!Number.isFinite(Date.parse(data.acceptedAt)))throw new Error("explicit_consents_required");
 return {data,hash:digest(data)};
}
export function verifyContractSnapshot(data:unknown,hash:string|null):data is ContractSnapshot{
 try{
  if(!hash||typeof data!=="object"||data===null)return false;
  const snapshot=data as ContractSnapshot;
  if(!snapshot.offer||!snapshot.customerEmail||!(snapshot.locale==="de"||snapshot.locale==="en"))return false;
  return contractSnapshot(snapshot).hash===hash;
 }catch{return false}
}
export function contractConfirmation(snapshot:ContractSnapshot,event:{reference:string;completedAt:string}){
 const en=snapshot.locale==="en";
 return [
  en?"REKLAIO PRO CONTRACT CONFIRMATION":"VERTRAGSBESTÄTIGUNG REKLAIO PRO",
  (en?"Contract reference: ":"Vertragsreferenz: ")+event.reference,
  (en?"Consumer account: ":"Verbraucherkonto: ")+snapshot.customerEmail,
  (en?"Contract concluded (UTC): ":"Vertragsschluss (UTC): ")+event.completedAt,
  (en?"Acceptance/request time (UTC): ":"Zeitpunkt der Einwilligungen / des Verlangens (UTC): ")+snapshot.acceptedAt,
  "",
  snapshot.documentText,
  "",
  en?"Explicit declarations confirmed before ordering:":"Vor der Bestellung ausdrücklich bestätigte Erklärungen:",
  ...snapshot.consentTexts.map(line=>"✓ "+line),
  "",
  (en?"Snapshot SHA-256: ":"Vertragssnapshot SHA-256: ")+digest(snapshot)
 ].join("\n");
}

export type SnapshotIntent={
 id:string; user_id:string; stripe_session_id:string|null;stripe_price_id:string;
 contract_snapshot:unknown;contract_snapshot_hash:string|null;
 terms_accepted_at:Date|string|null;privacy_acknowledged_at:Date|string|null;withdrawal_acknowledged_at:Date|string|null;immediate_start_requested_at:Date|string|null;completion_expiry_acknowledged_at:Date|string|null;
 terms_version:string;privacy_version:string;withdrawal_version:string
};
export function checkoutCompletionMatches(intent:SnapshotIntent,session:Record<string,unknown>,livemode:unknown){
 const snapshot=intent.contract_snapshot;
 if(!verifyContractSnapshot(snapshot,intent.contract_snapshot_hash))return false;
 const metadata=session.metadata as Record<string,unknown>|null;
 const storedTimes=[intent.terms_accepted_at,intent.privacy_acknowledged_at,intent.withdrawal_acknowledged_at,intent.immediate_start_requested_at,intent.completion_expiry_acknowledged_at];
 const accepted=new Date(snapshot.acceptedAt).getTime();
 return Boolean(intent.stripe_session_id&&intent.stripe_session_id===session.id&&intent.user_id===session.client_reference_id&&metadata?.user_id===intent.user_id&&metadata.checkout_intent_id===intent.id&&metadata.contract_snapshot_hash===intent.contract_snapshot_hash&&
  session.payment_status==="paid"&&session.status==="complete"&&session.mode==="subscription"&&typeof session.customer==="string"&&session.customer.startsWith("cus_")&&typeof session.subscription==="string"&&session.subscription.startsWith("sub_")&&session.amount_total===snapshot.offer.grossMinor&&session.currency===snapshot.offer.currency&&livemode===(snapshot.offer.mode==="live")&&intent.stripe_price_id===snapshot.offer.priceId&&
  intent.terms_version===snapshot.legalVersion&&intent.privacy_version===snapshot.privacyVersion&&intent.withdrawal_version===snapshot.withdrawalVersion&&storedTimes.every(value=>value!==null&&new Date(value).getTime()===accepted)
 );
}
