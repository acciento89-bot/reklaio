import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { getLocale } from "@/lib/i18n";
import { MarketingHome } from "@/components/marketing-home";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  if (locale === "en") return {
    title: "Create a complaint letter with AI | Reklaio",
    description: "Describe your problem and create a professional complaint letter with Reklaio. Keep evidence, communication and deadlines together in one clear case file.",
    alternates: { canonical: "/en", languages: { de: "/", en: "/en", "x-default": "/en" } },
    openGraph: { url: "/en", title: "Reklaio – Create complaint letters with AI", description: "Create complaints, collect evidence and keep track of deadlines in one clear digital case file." }
  };
  return {
  title: "Reklamation mit KI erstellen | Reklaio",
  description:
    "Beschreibe dein Problem und erstelle mit Reklaio ein professionelles Reklamationsschreiben. Belege, Kommunikation und Fristen bleiben anschließend übersichtlich in einer Fallakte gebündelt.",
  alternates: {
    canonical: "/"
  },
  openGraph: {
    url: "/",
    title: "Reklaio – Reklamationsschreiben mit KI erstellen",
    description:
      "Reklamation erstellen, Belege sammeln und Fristen im Blick behalten – alles in einer nachvollziehbaren digitalen Fallakte."
  }
  };
}

export default async function HomePage() {
  const locale = await getLocale();
  const user = await getCurrentUser();
  return <MarketingHome locale={locale} authenticated={Boolean(user)}/>;
}
