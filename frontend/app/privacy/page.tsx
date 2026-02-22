import { TopNav } from "@/components/top-nav";
import { SiteFooter } from "@/components/site-footer";

export default function PrivacyPage() {
  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-5xl px-6 py-16">
        <h1 className="text-4xl font-semibold tracking-tight">Privacy</h1>
        <p className="mt-4 text-muted-foreground">We process invoice and bank data solely for compliance, settlement intelligence, and authorized finance workflows.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
