import { checkoutGate, digest, priceLabel, type CheckoutOffer } from "@/lib/consumer-checkout-policy";
import { getStripeMode, isStripeConfigured, getProPriceLabel } from "@/lib/billing";
import { isMailConfigured } from "@/lib/mail";
import { legalOperator, legalAddressLines } from "@/lib/legal";
import { AGB_VERSION, PRIVACY_VERSION, WITHDRAWAL_VERSION, withdrawalInstructionText, withdrawalFormText } from "@/lib/legal-documents";
import { legalTermsText } from "@/lib/terms-copy";
import { canonicalMailbox } from "@/lib/single-mailbox";
import { defaultAiLimit } from "@/lib/ai-quota";

export function consumerCheckoutConfig(){
 const env=process.env;
 const gate=checkoutGate({
  enabled:env.REKLAIO_CONSUMER_CHECKOUT_ENABLED,phone:legalOperator.businessPhone,
  smtpReady:isMailConfigured()&&env.REKLAIO_CONSUMER_SMTP_VERIFIED==="true",
  legalVersion:AGB_VERSION,reviewedLegalVersion:env.REKLAIO_CONSUMER_LEGAL_REVIEW_VERSION,
  providerReview:env.REKLAIO_CONSUMER_PROVIDER_REVIEW,priceId:env.STRIPE_PRICE_PRO_MONTHLY,
  grossMinor:env.REKLAIO_CONSUMER_GROSS_CENTS,mode:getStripeMode(),stripeReady:isStripeConfigured(),
  verifiedPriceLabel:getProPriceLabel(),businessEmail:canonicalMailbox(legalOperator.email)??""
 });
 // Minimum update period, compatibility/interoperability and reviewed digital-product information must be explicit, not invented.
 const digitalDe=env.REKLAIO_CONSUMER_DIGITAL_INFO_DE?.trim();
 const digitalEn=env.REKLAIO_CONSUMER_DIGITAL_INFO_EN?.trim();
 if(!digitalDe||!digitalEn||digitalDe.length>10000||digitalEn.length>10000){gate.reasons.push("reviewed_digital_product_information");gate.enabled=false}
 const reviewDigest=gate.offer&&digitalDe&&digitalEn?digest({de:checkoutDocument("de",gate.offer,digitalDe),en:checkoutDocument("en",gate.offer,digitalEn)}):null;
 if(!reviewDigest||env.REKLAIO_CONSUMER_LEGAL_REVIEW_DIGEST!==reviewDigest){gate.reasons.push("exact_reviewed_contract_document_digest");gate.enabled=false}
 return {...gate,digitalDe,digitalEn,reviewDigest};
}
export function checkoutConsentTexts(locale:"de"|"en"){
 return locale==="en"?[
  `I accept the Terms and Conditions, version ${AGB_VERSION}, included in the contract document.`,
  `I have taken note of the Privacy Policy, version ${PRIVACY_VERSION}.`,
  `I have received and taken note of the withdrawal information and model form, version ${WITHDRAWAL_VERSION}.`,
  "I expressly request that Reklaio Pro start before the expiry of the 14-day withdrawal period. I understand that a reasonable proportionate amount may be owed for services already provided if the statutory requirements are met.",
  "I acknowledge that the right of withdrawal for paid services may expire upon complete performance, subject to the statutory prerequisites. This is not a blanket waiver of withdrawal rights."
 ]:[
  `Ich akzeptiere die im Vertragsdokument enthaltenen AGB in der Version ${AGB_VERSION}.`,
  `Ich habe die Datenschutzerklärung in der Version ${PRIVACY_VERSION} zur Kenntnis genommen.`,
  `Ich habe die Widerrufsbelehrung und das Muster-Widerrufsformular in der Version ${WITHDRAWAL_VERSION} erhalten und zur Kenntnis genommen.`,
  "Ich verlange ausdrücklich, dass Reklaio Pro vor Ablauf der 14-tägigen Widerrufsfrist bereitgestellt wird. Mir ist bekannt, dass bei einem Widerruf ein angemessener anteiliger Betrag für die bis dahin erbrachte Leistung anfallen kann, soweit die gesetzlichen Voraussetzungen erfüllt sind.",
  "Ich bestätige meine Kenntnis, dass das Widerrufsrecht bei entgeltlichen Dienstleistungen unter den gesetzlichen Voraussetzungen mit vollständiger Vertragserfüllung erlöschen kann. Dies ist kein pauschaler Verzicht auf das Widerrufsrecht."
 ];
}
function limits(locale:"de"|"en"){
 const one=(value:number)=>value===-1?(locale==="en"?"unlimited":"unbegrenzt"):String(value);
 return locale==="en"?`Monthly AI limit: ${one(defaultAiLimit("document_analysis"))} document analyses and ${one(defaultAiLimit("letter_draft"))} AI letters.`:`Monatliche KI-Kontingente: ${one(defaultAiLimit("document_analysis"))} Dokumentanalysen und ${one(defaultAiLimit("letter_draft"))} KI-Schreiben.`;
}
function englishWithdrawal(){
 return [
  "WITHDRAWAL INFORMATION — version "+WITHDRAWAL_VERSION,
  "You have the right to withdraw from this contract within fourteen days without giving any reason. The withdrawal period is fourteen days from the date of contract conclusion.",
  "To exercise this right, inform "+legalAddressLines().join(", ")+" by a clear declaration. Email: "+legalOperator.email+". Public withdrawal function: https://reklaio.de/en/widerruf. You may also use the model form but it is not mandatory.",
  "To meet the withdrawal deadline, it is sufficient to send the notice before the period expires.",
  "If you withdraw, we will reimburse all payments received from you without undue delay and no later than fourteen days from receipt of your withdrawal. We use the same means of payment unless agreed otherwise.",
  "If you expressly requested that the service begin during the withdrawal period, a reasonable proportionate amount may be owed for services already provided, insofar as the legal requirements are met.",
  "",
  "MODEL WITHDRAWAL FORM",
  "To: "+legalAddressLines().join(", ")+", "+legalOperator.email,
  "I/we hereby withdraw from the concluded contract for Reklaio Pro.",
  "Ordered on:\nName:\nAddress:\nReklaio account email:\nDate:\nSignature (only on paper):"
 ].join("\n\n");
}
export function checkoutDocument(locale:"de"|"en",offer:CheckoutOffer,digitalInfo:string){
 const en=locale==="en";
 const text=[
  en?"REKLAIO PRO — PRECONTRACT DOCUMENT":"REKLAIO PRO — VORVERTRAGLICHES VERTRAGSDOKUMENT",
  (en?"Terms version: ":"AGB-Version: ")+AGB_VERSION,
  (en?"Privacy version: ":"Datenschutz-Version: ")+PRIVACY_VERSION,
  (en?"Withdrawal version: ":"Widerruf-Version: ")+WITHDRAWAL_VERSION,
  ...legalAddressLines(),
  "E-Mail: "+legalOperator.email,
  (en?"Business phone: ":"Geschäftliche Telefonnummer: ")+legalOperator.businessPhone,
  "",
  (en?"Service: ":"Leistung: ")+(en?"All Free features plus optional AI analysis of documents and individual AI letters.":"Alle Free-Funktionen plus freiwillige KI-Dokumentanalyse und individuelle KI-Schreiben."),
  limits(locale),
  (en?"Total gross price, all applicable tax included: ":"Gesamtpreis brutto einschließlich aller anwendbaren Steuern: ")+priceLabel(offer.grossMinor,locale),
  en?"Initial term: one month. Billed monthly. Thereafter the contract continues indefinitely and can be cancelled at any time on no more than one month's notice. No additional fixed annual renewal period.":"Anfängliche Laufzeit: ein Monat. Monatliche Abrechnung. Anschließend unbefristete Fortsetzung; jederzeit mit höchstens einem Monat Frist kündbar. Keine zusätzliche feste Jahresverlängerung.",
  en?"Payment provider: Stripe; available payment methods are displayed during checkout.":"Zahlungsanbieter: Stripe; verfügbare Zahlungsmethoden werden bei der Bestellung angezeigt.",
  en?"Public cancellation function: https://reklaio.de/en/kuendigen":"Öffentliche Kündigungsschaltfläche: https://reklaio.de/kuendigen",
  en?"You have statutory rights concerning digital content and digital services.":"Es bestehen gesetzliche Rechte bei digitalen Inhalten und digitalen Dienstleistungen.",
  digitalInfo,
  (en?"Support / complaints: ":"Support / Beschwerden: ")+legalOperator.email,
  (en?"Privacy policy: https://reklaio.de/en/datenschutz":"Datenschutzerklärung: https://reklaio.de/datenschutz"),
  "",
  en?"TERMS AND CONDITIONS":"ALLGEMEINE GESCHÄFTSBEDINGUNGEN",
  legalTermsText(locale),
  "",
  en?englishWithdrawal():withdrawalInstructionText()+"\n\n"+withdrawalFormText()
 ].join("\n");
 const consentTexts=checkoutConsentTexts(locale);
 return {text,consentTexts,offerHash:digest({locale,offer,text,consentTexts,termsVersion:AGB_VERSION,privacyVersion:PRIVACY_VERSION,withdrawalVersion:WITHDRAWAL_VERSION})};
}
