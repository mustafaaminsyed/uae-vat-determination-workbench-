"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { LogoMark } from "@/components/logo-mark";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

function Menu({ label, items }: { label: string; items: string[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>
        <button className="inline-flex items-center gap-1 text-base font-medium text-slate-700 transition hover:text-slate-900">
          {label}
          <ChevronDown className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56 rounded-xl border-slate-200 bg-white">
        {items.map((item) => (
          <DropdownMenuItem key={item}>{item}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TopNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="border-b border-slate-200 bg-[#281256] px-6 py-2 text-center text-sm text-white">
        Built for the UAE digital tax era: settlement intelligence across PINT-AE and Open Finance.
      </div>
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6">
        <LogoMark />
        <nav className="hidden items-center gap-8 lg:flex">
          <Menu label="Platform" items={["Settlement Intelligence", "VAT Determination", "Validation Guide"]} />
          <Menu label="Use Cases" items={["CFO", "Finance Controllers", "Tax Teams"]} />
          <Menu label="Resources" items={["Documentation", "Sample Generator", "Rules Catalog"]} />
          <Link className="text-base font-medium text-slate-700 hover:text-slate-900" href="/platform">Customers</Link>
          <Link className="text-base font-medium text-slate-700 hover:text-slate-900" href="/use-cases">Why Us</Link>
          <Link className="text-base font-medium text-slate-700 hover:text-slate-900" href="/signin">Sign In</Link>
        </nav>
        <div className="flex items-center gap-3">
          <Link href="/app/dashboard"><Button variant="outline" className="rounded-full border-slate-300 px-6">Open App</Button></Link>
          <Button className="rounded-full bg-[#101935] px-6 hover:bg-[#162140]">Book a demo</Button>
        </div>
      </div>
    </header>
  );
}
