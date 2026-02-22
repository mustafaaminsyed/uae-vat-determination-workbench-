import { TopNav } from "@/components/top-nav";
import { SiteFooter } from "@/components/site-footer";

export default function TermsPage() {
  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-5xl px-6 py-16">
        <h1 className="text-4xl font-semibold tracking-tight">Terms</h1>
        <p className="mt-4 text-muted-foreground">Use of this platform requires authorized business use and compliance with data governance, tax, and regulatory obligations.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
