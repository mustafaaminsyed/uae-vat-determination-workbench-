import Link from "next/link";
import { TopNav } from "@/components/top-nav";
import { SiteFooter } from "@/components/site-footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function SignInPage() {
  return (
    <div>
      <TopNav />
      <main className="mx-auto max-w-7xl px-6 py-16">
        <Card className="mx-auto max-w-md">
          <CardHeader><CardTitle>Sign In</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <input className="w-full rounded-xl border bg-card px-3 py-2 text-sm" placeholder="Email" />
            <input className="w-full rounded-xl border bg-card px-3 py-2 text-sm" placeholder="Password" type="password" />
            <Link href="/app/dashboard"><Button className="w-full">Continue</Button></Link>
          </CardContent>
        </Card>
      </main>
      <SiteFooter />
    </div>
  );
}
