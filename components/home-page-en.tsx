import { MarketingHome } from "@/components/marketing-home";

export function HomePageEn({ authenticated }: { authenticated: boolean }) {
  return <MarketingHome locale="en" authenticated={authenticated}/>;
}
