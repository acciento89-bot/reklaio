import Link from "next/link";
import { LanguageSwitcher } from "@/components/language-switcher";
import { localizedPath, type Locale } from "@/lib/i18n-shared";

export function MarketingNav({ locale, authenticated = false, secondary = false }: {locale: Locale; authenticated?: boolean; secondary?: boolean}) {
  const en = locale === "en";
  const home = localizedPath("/", locale);
  const link = (path: string) => localizedPath(path, locale);
  const section = (anchor: string) => `${secondary ? home : ""}#${anchor}`;
  const links = [
    [section(en ? "case-types" : "fallarten"), en ? "Case types" : "Fallarten"],
    [section(en ? "how-it-works" : "so-funktionierts"), en ? "How it works" : "Funktionen"],
    [link("/ratgeber"), en ? "Guides" : "Ratgeber"],
    [link("/preise"), en ? "Pricing" : "Preise"],
    [link("/kontakt"), en ? "Contact" : "Kontakt"],
  ];
  // Reuse the same route destinations for desktop and mobile layouts.
  const accountLinks = authenticated ? <Link className="rk-nav-cta" href={link("/dashboard")}>{en ? "Dashboard" : "Dashboard"}</Link> : <><Link className="rk-sign-in" href={link("/anmelden")}>{en ? "Sign in" : "Anmelden"}</Link><Link className="rk-nav-cta" href={link("/registrieren")}>{en ? "Start for free" : "Kostenlos starten"}</Link></>;
  return (
    <header className={secondary ? "rk-public-header rk-secondary-header" : "rk-public-header"} data-public-navigation="true">
      <div className="rk-container rk-header-inner">
        <Link className="rk-brand" href={home} aria-label={en ? "Reklaio home" : "Reklaio Startseite"}><span className="rk-brand-mark" aria-hidden="true"/><span><strong>Reklaio</strong><small>by Kamilunavo</small></span></Link>
        <nav className="rk-desktop-nav" aria-label={en ? "Main navigation" : "Hauptnavigation"}>{links.map(([href,title])=><Link key={href} href={href}>{title}</Link>)}</nav>
        <div className="rk-header-actions"><div className="rk-desktop-account">{accountLinks}</div><LanguageSwitcher locale={locale}/><details className="rk-mobile-menu"><summary aria-label={en ? "Open menu" : "Menü öffnen"}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></summary><nav aria-label={en ? "Mobile navigation" : "Mobile Navigation"}>{links.map(([href,title])=><Link key={href} href={href}>{title}</Link>)}{accountLinks}</nav></details></div>
      </div>
    </header>
  );
}
