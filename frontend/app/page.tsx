import { TopNav } from "@/components/top-nav";
import { Hero } from "@/components/hero";
import { LandingSections } from "@/components/landing-sections";
import { SiteFooter } from "@/components/site-footer";

export default function HomePage() {
  return (
    <div>
      <TopNav />
      <Hero />
      <main className="mx-auto max-w-7xl px-6">
        <LandingSections />
      </main>
      <SiteFooter />
    </div>
  );
}
