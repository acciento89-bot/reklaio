import { randomUUID } from "node:crypto";
import { LegalLayout } from "@/components/legal-layout";
import { ConsumerNoticeForm } from "@/components/consumer-notice-form";
import { getLocale } from "@/lib/i18n";
import { legalOperator } from "@/lib/legal";

export default async function CancellationPage(){
 const locale=await getLocale();const en=locale==="en";
 return <LegalLayout eyebrow={en?"Your Reklaio contract":"Dein Reklaio-Vertrag"} title={en?"Cancel contracts here":"Verträge hier kündigen"} updated="2026-12-25">
   <ConsumerNoticeForm kind="cancellation" locale={locale} contactEmail={legalOperator.email} initialRequestKey={randomUUID()}/>
   <section><h2>{en?"After submitting your cancellation":"Nach Abgabe der Kündigung"}</h2><p>{en?"You can save the declaration with the date and time after submitting it. We send an electronic receipt to the email address you provide. We check the contract and the effective date, and follow up without relying on an automatic change to your account.":"Nach dem Absenden kannst du die Erklärung mit Datum und Uhrzeit speichern. Wir senden eine elektronische Eingangsbestätigung an die angegebene E-Mail-Adresse. Wir prüfen den Vertrag und den wirksamen Beendigungszeitpunkt und melden uns dazu; dein Konto wird nicht automatisch geändert."}</p><p>{en?"For mobile-store subscriptions, Apple or Google provide their own subscription management. Your statutory rights remain unaffected.":"Bei Mobilstore-Abonnements stellen Apple oder Google eigene Abonnement-Verwaltungsfunktionen zur Verfügung. Gesetzliche Rechte bleiben unberührt."}</p></section>
 </LegalLayout>
}
