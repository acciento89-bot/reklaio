import Link from "next/link";
import Image from "next/image";
import { getLocalizedCaseTypes } from "@/lib/case-types";
import { localizedPath, type Locale } from "@/lib/i18n-shared";
import { seoGuides } from "@/lib/seo-guides";
import { CaseTypeIcon } from "@/components/case-type-icon";
import { HomeSeoJsonLd } from "@/components/home-seo-json-ld";
import { MarketingNav } from "@/components/marketing-nav";

const APPLE_URL = "https://apps.apple.com/de/app/reklaio/id6799375798";
const PLAY_URL = "https://play.google.com/store/apps/details?id=de.kamilunavo.reklaio";

type IconName = "folder" | "document" | "calendar" | "check" | "arrow" | "phone" | "clock" | "shield";
function Icon({name,size=22}: {name:IconName; size?:number}) {
  const paths = {folder:<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>,document:<><path d="M6 3h8l4 4v14H6Z"/><path d="M14 3v5h5M9 12h6M9 16h6"/></>,calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M8 14h2M14 14h2M8 18h2"/></>,check:<path d="m5 12 4 4L19 6"/>,arrow:<path d="M4 12h15m-6-6 6 6-6 6"/>,phone:<><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18h4"/></>,clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,shield:<><path d="m12 3 8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></>};
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const COPY = {
  de: {
    kicker:"Reklamation · Rückzahlung · Kündigung", title:"Was ist passiert?", intro:"Reklaio hilft dir, deinen Verbraucherfall zu organisieren, ein Schreiben vorzubereiten und Fristen im Blick zu behalten.",
    cta:"Kostenlos starten", newCase:"Fall anlegen", pricing:"Free und Pro vergleichen", noCard:"Keine Kreditkarte erforderlich", noAdvice:"Keine Rechtsberatung",
    chooser:["Rückzahlung fehlt","Lieferung fehlt","Ware defekt oder falsch","Kündigung ignoriert"], details:["Retoure oder Storno","Bestellung nicht erhalten","Mangel oder Falschlieferung","Vertrag läuft weiter"],
    note:"Dein Fall. Deine Frist. Dein Überblick.", showcase:"Ein Fall. Alles an einem Ort.", showcaseBody:"Von der ersten Notiz bis zum fertigen Schreiben: Du behältst den Überblick über deine Belege, Kommunikation und Fristen.",
    example:"Beispiel-Fallakte", exampleTitle:"Defektes Produkt", exampleStatus:"In Bearbeitung", exampleOnly:"Illustrative Ansicht · Keine echten Falldaten", timeline:"Was bisher passiert ist", documents:"Dokumente", letters:"Schreiben", deadline:"Fristen", evidence:"Beleg hinzugefügt", first:"Fall erfasst", draft:"Schreiben vorbereitet", sampleFile:"Rechnungsbeleg.pdf", draftFile:"Reklamationsschreiben", review:"Vor dem Versand prüfen", due:"Frist im Blick", open:"Offen",
    features:[["Dokumente & Fristen","Rechnungen, E-Mails und Fotos geschützt ablegen. Automatische Fristerinnerungen nach bestätigter E-Mail."] ,["Schreiben vorbereiten","Vorlagen gehören zu Free. Individuelle KI-Entwürfe sind optional mit Reklaio Pro."]],
    overviewLabel:"Dein Fall, deine Entscheidungen", overview:"Alle wichtigen Angaben im Blick", overviewBody:"Jede Fallart führt durch die relevanten Angaben und zeigt, welche Nachweise für die weitere Bearbeitung hilfreich sind.", selectCase:"Fallart auswählen",
    workTitle:"Vom Problem zum nächsten Schritt", workBody:"Der Fallassistent zeigt fehlende Informationen und hilft beim nächsten Schritt. Er ersetzt kein juristisches Urteil.",
    steps:[["Fall erfassen","Situation auswählen und die wichtigsten Eckdaten festhalten."],["Nachweise sammeln","Rechnungen, E-Mails, Fotos und weitere Dokumente geschützt speichern."],["Fristen verfolgen","Offene Termine zentral sehen und automatische Erinnerungen erhalten."],["Nächsten Schritt sehen","Der Fallassistent prüft Vollständigkeit; du entscheidest über das weitere Vorgehen."]],
    guideTitle:"Den nächsten Schritt sachlich vorbereiten", guideBody:"Kostenlose Checklisten und neutrale Formulierungshilfen für typische Reklamationssituationen.", guideAll:"Alle Ratgeber", guideOpen:"Ratgeber öffnen", faqTitle:"Klarheit vor dem ersten Fall",
    faq:[["Kann ich Reklaio kostenlos nutzen?","Ja. Fallakten, Belege, Fristen, Aufgaben, Vorlagen, E-Mail-Versand, Fallassistent und PDF-Export gehören zum Free-Tarif. Freiwillige KI-Funktionen sind Reklaio Pro vorbehalten."],["Erstellt Reklaio ein Reklamationsschreiben?","Reklaio stellt bewährte Vorlagen bereit und kann im Pro-Tarif aus deinen bestätigten Falldaten einen individuellen Entwurf vorbereiten. Du prüfst und versendest jedes Schreiben selbst."],["Ist Reklaio eine Rechtsberatung?","Nein. Reklaio organisiert Informationen und unterstützt bei sachlichen Formulierungen, prüft aber nicht verbindlich, ob ein Anspruch besteht oder welcher rechtliche Schritt im Einzelfall erforderlich ist."],["Wo werden meine Dokumente gespeichert?","Deine Fallakten und privaten Dokumente werden auf der Reklaio-Infrastruktur in Deutschland gespeichert und sind nicht öffentlich erreichbar."]],
    finalTitle:"Dein Fall. Dein nächster Schritt.", finalBody:"Reklamation vorbereiten, Beweise sichern und den Verlauf übersichtlich weiterverfolgen.", store:"Auch als App verfügbar", help:"Hilfe und Fragen", footer:"Digitale Organisation von Verbraucherfällen · Keine Rechtsberatung.",
  },
  en: {
    kicker:"Complaints · Refunds · Cancellations", title:"What happened?", intro:"Reklaio helps you organise your consumer case, prepare a letter and keep track of deadlines.",
    cta:"Start for free",newCase:"Create a case",pricing:"Compare Free and Pro",noCard:"No credit card required",noAdvice:"No legal advice",
    chooser:["Refund missing","Delivery missing","Product faulty or incorrect","Cancellation ignored"],details:["Return or cancellation","Order not received","Defect or incorrect item","Contract still running"],
    note:"Your case. Your deadline. Your overview.",showcase:"One case. Everything in one place.",showcaseBody:"From the first note to the finished letter: keep track of evidence, communication and deadlines.",
    example:"Example case file",exampleTitle:"Faulty product",exampleStatus:"In progress",exampleOnly:"Illustrative view · No real case data",timeline:"What has happened so far",documents:"Documents",letters:"Letters",deadline:"Deadlines",evidence:"Evidence added",first:"Case created",draft:"Letter prepared",sampleFile:"Invoice.pdf",draftFile:"Complaint letter",review:"Review before sending",due:"Deadline in view",open:"Open",
    features:[["Documents & deadlines","Store invoices, emails and photos securely. Automatic deadline reminders after confirming your email."],["Prepare letters","Templates are included in Free. Individual AI drafts are optional with Reklaio Pro."]],
    overviewLabel:"Your case, your decisions",overview:"Keep the important details in view",overviewBody:"Each case type guides you through the relevant details and shows which evidence can help.",selectCase:"Select case type",
    workTitle:"From the problem to your next step",workBody:"The case assistant checks completeness and suggests the next step. It does not replace legal advice.",
    steps:[["Create a case","Choose the situation and record the key details."],["Collect evidence","Store invoices, emails, photos and other documents securely."],["Track deadlines","See open dates in one place and receive automatic reminders."],["See the next step","The case assistant checks completeness. You decide what to do next."]],
    guideTitle:"Prepare the next step clearly",guideBody:"Practical checklists and neutral wording for common consumer cases. The existing guides are in German.",guideAll:"All guides",guideOpen:"Read guide",faqTitle:"Clarity before your first case",
    faq:[["Can I use Reklaio for free?","Yes. Case files, evidence, deadlines, tasks, templates, email, the case assistant and PDF export are included with Free. Optional AI features require Reklaio Pro."],["Does Reklaio create complaint letters?","Reklaio provides proven templates and, with Pro, can prepare an individual draft from the case details you confirm. You review and send every letter yourself."],["Is Reklaio legal advice?","No. Reklaio organises information and helps with clear wording, but it does not make a binding assessment of your claim or the legal action required in an individual case."],["Where are my documents stored?","Your private case files and documents are stored on Reklaio infrastructure in Germany and are not publicly accessible."]],
    finalTitle:"Your case. Your next step.",finalBody:"Prepare your complaint, save evidence and keep the case organised.",store:"Also available as an app",help:"Help and questions",footer:"Digital organisation for consumer cases · No legal advice.",
  }
} as const;

function SectionHeading({kicker,title,body}: {kicker?:string; title:string; body?:string}) {return <div className="rk-section-heading">{kicker&&<span className="rk-kicker">{kicker}</span>}<h2>{title}</h2>{body&&<p>{body}</p>}</div>}

export function MarketingHome({locale,authenticated}: {locale:Locale; authenticated:boolean}) {
  const t=COPY[locale], en=locale==="en";
  const cases=getLocalizedCaseTypes(locale);
  const href=(path:string)=>localizedPath(path,locale);
  const start=href(authenticated?"/neuer-fall":"/registrieren");
  const caseHref=(slug:string)=>authenticated?`${href("/neuer-fall")}?typ=${slug}`:start;
  return (
    <main className="rk-home">
      {!en && <HomeSeoJsonLd/>}
      <div className="rk-dark-stage">
        <MarketingNav locale={locale} authenticated={authenticated}/>
        <section className="rk-container rk-hero" id={en?"case-types":"fallarten"} aria-labelledby="rk-hero-title">
          <span className="rk-kicker rk-kicker-dark">{t.kicker}</span>
          <h1 id="rk-hero-title">{t.title}<span aria-hidden="true"/></h1>
          <p className="rk-hero-intro">{t.intro}</p>
          <div className="rk-case-chooser" aria-label={en?"Choose your case type":"Wähle deine Fallart"}>
            {cases.map((item,index)=><Link className="rk-case-choice" key={item.slug} data-case-choice={item.slug} href={caseHref(item.slug)}><span className="rk-choose-icon"><CaseTypeIcon type={item.dbValue}/></span><span className="rk-choice-text"><strong>{t.chooser[index]}</strong><small>{t.details[index]}</small></span><Icon name="arrow" size={21}/></Link>)}
          </div>
          <div className="rk-hero-actions"><Link className="rk-button rk-button-primary" href={start}>{authenticated?t.newCase:t.cta}<Icon name="arrow" size={19}/></Link><Link className="rk-button rk-button-outline" href={href("/preise")}>{t.pricing}</Link></div>
          <div className="rk-hero-proof">{!authenticated&&<span><Icon name="check" size={15}/>{t.noCard}</span>}<span><Icon name="shield" size={15}/>{t.noAdvice}</span></div>
        </section>
      </div>
      <section className="rk-container rk-section rk-showcase" aria-labelledby="rk-showcase-title">
        <div className="rk-section-heading"><span className="rk-kicker">{t.note}</span><h2 id="rk-showcase-title">{t.showcase}</h2><p>{t.showcaseBody}</p></div>
        <div className="rk-showcase-grid">
          <figure className="rk-example" data-case-example="true">
            <div className="rk-example-top"><div className="rk-example-brand"><span className="rk-brand-mark" aria-hidden="true"/><strong>Reklaio</strong></div><span className="rk-example-label"><Icon name="folder" size={15}/>{t.example}</span></div>
            <div className="rk-example-main"><div className="rk-example-title"><div><span>{t.example}</span><h3>{t.exampleTitle}</h3></div><span className="rk-status">{t.exampleStatus}</span></div>
              <div className="rk-timeline" aria-label={t.timeline}>{[t.first,t.evidence,t.draft].map((label,index)=><div key={label} className={index===2?"rk-timeline-step pending":"rk-timeline-step"}><span>{index===2?"3":<Icon name="check" size={15}/>}</span><strong>{label}</strong></div>)}</div>
              <div className="rk-example-records"><div><Icon name="document"/><span><small>{t.documents}</small><strong>{t.sampleFile}</strong></span></div><div><Icon name="document"/><span><small>{t.letters}</small><strong>{t.draftFile}</strong></span></div><div><Icon name="calendar"/><span><small>{t.deadline}</small><strong>{t.due}</strong></span><span className="rk-status rk-status-warm">{t.open}</span></div></div>
            </div><figcaption>{t.exampleOnly}</figcaption>
          </figure>
          <div className="rk-feature-stack">{t.features.map(([title,description],index)=><article className="rk-feature" key={title}><span className="rk-feature-icon"><Icon name={index===0?"calendar":"document"} size={29}/></span><h3>{title}</h3><p>{description}</p></article>)}</div>
        </div>
        <div className="rk-showcase-store"><div className="rk-app-preview"><figure><Image unoptimized src="/reklaio-app-fristen.jpg" alt={en?"Original Reklaio app screenshot: deadlines":"Original Reklaio App-Ansicht: Fristen"} width={221} height={480} loading="lazy" /></figure><div><span className="rk-kicker">{en?"Original app view":"Originale App-Ansicht"}</span><strong>{t.store}</strong><small>{en?"Keep an eye on deadlines on the go.":"Fristen auch unterwegs im Blick."}</small></div></div><div className="rk-store-destinations"><a href={APPLE_URL} target="_blank" rel="noreferrer" className="rk-store-link">App Store <span aria-hidden="true">↗</span></a><a href={PLAY_URL} target="_blank" rel="noreferrer" className="rk-store-link">Google Play <span aria-hidden="true">↗</span></a><Link href={href("/hilfe")} className="rk-inline-link">{t.help} <Icon name="arrow" size={15}/></Link></div></div>
      </section>
      <section className="rk-container rk-section rk-overview"><SectionHeading kicker={t.overviewLabel} title={t.overview} body={t.overviewBody}/><div className="rk-overview-grid">{cases.map(item=><article key={item.slug} className="rk-overview-card"><span className="rk-choose-icon"><CaseTypeIcon type={item.dbValue}/></span><h3>{item.title}</h3><p>{item.description}</p><ul>{item.checklist.slice(0,2).map(entry=><li key={entry}><Icon name="check" size={16}/>{entry}</li>)}</ul><Link href={caseHref(item.slug)}>{t.selectCase}<Icon name="arrow" size={17}/></Link></article>)}</div></section>
      <section className="rk-flow-surface" id={en?"how-it-works":"so-funktionierts"}><div className="rk-container rk-section"><SectionHeading kicker={en?"How it works":"So funktioniert’s"} title={t.workTitle} body={t.workBody}/><ol className="rk-steps">{t.steps.map(([title,description],index)=><li key={title}><span>{String(index+1).padStart(2,"0")}</span><h3>{title}</h3><p>{description}</p></li>)}</ol></div></section>
      <section className="rk-container rk-section" id="ratgeber"><SectionHeading kicker={en?"Free guides":"Kostenlose Ratgeber"} title={t.guideTitle} body={t.guideBody}/><div className="rk-guide-grid">{seoGuides.map(guide=><Link className="rk-guide-card" href={href(`/${guide.slug}`)} key={guide.slug}><span>{guide.eyebrow}</span><strong>{guide.title}</strong><p>{guide.metaDescription}</p><small>{t.guideOpen}<Icon name="arrow" size={15}/></small></Link>)}</div><Link className="rk-inline-link rk-more-guides" href={href("/ratgeber")}>{t.guideAll}<Icon name="arrow" size={17}/></Link></section>
      <section className="rk-container rk-section rk-faq"><SectionHeading kicker="FAQ" title={t.faqTitle}/><div className="rk-faq-grid">{t.faq.map(([question,answer])=><details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div></section>
      <section className="rk-container rk-final"><div><span className="rk-kicker rk-kicker-dark">Reklaio</span><h2>{t.finalTitle}</h2><p>{t.finalBody}</p></div><div><Link className="rk-button rk-button-primary" href={start}>{authenticated?t.newCase:t.cta}<Icon name="arrow" size={18}/></Link><Link className="rk-button rk-button-outline" href={href("/preise")}>{t.pricing}</Link></div></section>
      <footer className="rk-container rk-home-footer"><Link className="rk-brand" href={href("/")}><span className="rk-brand-mark" aria-hidden="true"/><span><strong>Reklaio</strong><small>by Kamilunavo</small></span></Link><span>{t.footer}</span></footer>
    </main>
  );
}
