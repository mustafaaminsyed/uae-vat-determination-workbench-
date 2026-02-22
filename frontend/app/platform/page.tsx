import { TopNav } from "@/components/top-nav";
import { SiteFooter } from "@/components/site-footer";

export default function PlatformPage() {
  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-5xl px-6 py-16">
        <h1 className="text-4xl font-semibold tracking-tight">Platform</h1>
        <p className="mt-4 text-muted-foreground">Unified settlement intelligence, tax signals, and embedded compliance controls for UAE finance operations.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
