"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { LogoMark } from "@/components/logo-mark";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

function Menu({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="relative">
      <DropdownMenu>
        <DropdownMenuTrigger>
          <button className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            {label} <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {items.map((item) => (
            <DropdownMenuItem key={item}>{item}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function TopNav() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <LogoMark />
        <nav className="hidden items-center gap-6 lg:flex">
          <Menu label="Platform" items={["Settlement Intelligence", "VAT Signals", "Risk Alerts"]} />
          <Menu label="Use Cases" items={["AR Teams", "Credit Teams", "Treasury"]} />
          <Menu label="Resources" items={["Docs", "Guides", "FAQ"]} />
          <Link className="text-sm text-muted-foreground hover:text-foreground" href="/platform">Customers</Link>
          <Link className="text-sm text-muted-foreground hover:text-foreground" href="/use-cases">Why Us</Link>
          <Link className="text-sm text-muted-foreground hover:text-foreground" href="/signin">Sign In</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/app/dashboard"><Button variant="outline">Open App</Button></Link>
          <Button>Book a demo</Button>
        </div>
      </div>
    </header>
  );
}
