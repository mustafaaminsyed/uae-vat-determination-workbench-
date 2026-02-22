"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpenCheck, FileSpreadsheet, FlaskConical, Settings, Scale, Upload, WandSparkles } from "lucide-react";
import { LogoMark } from "@/components/logo-mark";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const items = [
  { href: "/app/dashboard", label: "Dashboard", icon: BarChart3 },
  { href: "/app/invoices", label: "Invoices", icon: FileSpreadsheet },
  { href: "/app/upload", label: "Upload", icon: Upload },
  { href: "/app/matching", label: "Matching", icon: WandSparkles },
  { href: "/app/vat-determination", label: "VAT Determination", icon: Scale },
  { href: "/app/validation-guide", label: "Validation Guide", icon: BookOpenCheck },
  { href: "/app/sample-generator", label: "Sample Generator", icon: FlaskConical },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

export function AppLayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="min-h-screen bg-background">
      <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[260px_1fr]">
        <aside className="border-r bg-card p-4 lg:p-6">
          <LogoMark />
          <nav className="mt-8 space-y-2">
            {items.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3 py-2 text-sm",
                  pathname === i.href ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                )}
              >
                <i.icon className="h-4 w-4" /> {i.label}
              </Link>
            ))}
          </nav>
        </aside>
        <main>
          <header className="flex h-16 items-center justify-between border-b px-5">
            <Badge className="bg-card">Production / UAE</Badge>
            <ThemeToggle />
          </header>
          <div className="p-5 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
