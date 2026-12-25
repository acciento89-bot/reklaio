import Link from "next/link";
import { CookieSettingsButton } from "@/components/cookie-settings-button";
import { localizedPath, type Locale } from "@/lib/i18n-shared";

export function GlobalLegalLinks({ locale }: { locale: Locale }) {
  return (
    <nav className="global-legal-links" aria-label={locale === "en" ? "Legal information" : "Rechtliche Informationen"}>
      <Link href={localizedPath("/kontakt", locale)}>{locale === "en" ? "Contact" : "Kontakt"}</Link>
      <Link href={localizedPath("/preise", locale)}>{locale === "en" ? "Pricing" : "Preise"}</Link>
      <Link href={localizedPath("/impressum", locale)}>{locale === "en" ? "Legal notice" : "Impressum"}</Link>
      <Link href={localizedPath("/datenschutz", locale)}>{locale === "en" ? "Privacy" : "Datenschutz"}</Link>
      <CookieSettingsButton locale={locale} />
      <Link href={localizedPath("/agb", locale)}>{locale === "en" ? "Terms" : "AGB"}</Link>
      <Link className="consumer-right-link" href={localizedPath("/widerruf", locale)}>{locale === "en" ? "Withdraw from contract" : "Vertrag widerrufen"}</Link>
      <Link className="consumer-right-link" href={localizedPath("/kuendigen", locale)}>{locale === "en" ? "Cancel contracts here" : "Verträge hier kündigen"}</Link>
      <Link href={localizedPath("/hilfe", locale)}>{locale === "en" ? "Help" : "Hilfe"}</Link>
    </nav>
  );
}

export function ConsumerRightsLinks({locale}:{locale:Locale}) {
  const en=locale==="en";
  return <nav className="consumer-rights-nav" aria-label={en?"Consumer rights for Reklaio contracts":"Verbraucherrechte für Reklaio-Verträge"}>
    <Link href={localizedPath("/widerruf",locale)}>{en?"Withdraw from contract":"Vertrag widerrufen"}</Link>
    <Link href={localizedPath("/kuendigen",locale)}>{en?"Cancel contracts here":"Verträge hier kündigen"}</Link>
  </nav>
}
