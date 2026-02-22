import { TopNav } from "@/components/top-nav";
import { SiteFooter } from "@/components/site-footer";

export default function UseCasesPage() {
  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-5xl px-6 py-16">
        <h1 className="text-4xl font-semibold tracking-tight">Use Cases</h1>
        <ul className="mt-4 list-disc space-y-2 pl-6 text-muted-foreground">
          <li>Collections prioritization based on real settlement truth.</li>
          <li>Credit scoring from verified cash realization behavior.</li>
          <li>Finance compliance evidence for audits and tax workflows.</li>
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
