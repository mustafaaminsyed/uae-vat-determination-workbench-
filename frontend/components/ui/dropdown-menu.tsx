"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type Ctx = { open: boolean; setOpen: (v: boolean) => void };
const MenuCtx = React.createContext<Ctx | null>(null);

export function DropdownMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  return <MenuCtx.Provider value={{ open, setOpen }}>{children}</MenuCtx.Provider>;
}

export function DropdownMenuTrigger({ children }: { children: React.ReactElement }) {
  const ctx = React.useContext(MenuCtx)!;
  return React.cloneElement(children, {
    onClick: () => ctx.setOpen(!ctx.open),
    onBlur: () => setTimeout(() => ctx.setOpen(false), 120),
  });
}

export function DropdownMenuContent({ className, children }: { className?: string; children: React.ReactNode }) {
  const ctx = React.useContext(MenuCtx)!;
  if (!ctx.open) return null;
  return <div className={cn("absolute top-10 z-30 w-56 rounded-xl border bg-card p-2 shadow-soft", className)}>{children}</div>;
}

export function DropdownMenuItem({ children }: { children: React.ReactNode }) {
  return <div className="cursor-pointer rounded-lg px-3 py-2 text-sm hover:bg-muted">{children}</div>;
}
