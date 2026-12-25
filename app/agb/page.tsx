import { LegalLayout } from "@/components/legal-layout";
import { TermsContent } from "@/components/terms-content";
import { AGB_VERSION } from "@/lib/legal-documents";
import { getLocale } from "@/lib/i18n";
export default async function AgbPage(){
 const locale=await getLocale();const en=locale==="en";
 return <LegalLayout eyebrow={en?"Contract rules":"Vertragliche Regeln"} title={en?"Terms and Conditions":"Allgemeine Geschäftsbedingungen (AGB)"} updated={AGB_VERSION}><TermsContent locale={locale}/></LegalLayout>
}
