import { TopNav } from "@/components/top-nav";
import { SiteFooter } from "@/components/site-footer";

export default function ResourcesPage() {
  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-5xl px-6 py-16">
        <h1 className="text-4xl font-semibold tracking-tight">Resources</h1>
        <p className="mt-4 text-muted-foreground">Implementation playbooks, API references, and operational guides for UAE Core Tax Intelligence Platform.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
