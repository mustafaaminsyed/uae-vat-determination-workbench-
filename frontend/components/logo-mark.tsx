"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

type LogoMarkProps = {
  className?: string;
  size?: "sm" | "lg";
  showText?: boolean;
  linked?: boolean;
};

export function LogoMark({ className, size = "sm", showText = true, linked = true }: LogoMarkProps) {
  const icon = (
    <>
      <span className={cn("inline-flex items-center justify-center overflow-hidden rounded-xl border bg-white", size === "sm" ? "h-11 w-11" : "h-16 w-16")}>
        <img
          src="/tctip-logo.png"
          alt="UAE Core Tax Intelligence Platform"
          className={cn("object-contain", size === "sm" ? "h-9 w-9" : "h-12 w-12")}
          onError={(event) => {
            event.currentTarget.onerror = null;
            event.currentTarget.src = "/tctip-logo.svg";
          }}
        />
      </span>
      {showText && (
        <div className="block">
          <p className={cn("font-semibold leading-5 text-slate-900", size === "sm" ? "text-sm" : "text-lg")}>UAE Core Tax Intelligence Platform</p>
          <p className={cn("text-slate-500", size === "sm" ? "text-xs" : "text-sm")}>Enterprise-grade financial infrastructure</p>
        </div>
      )}
    </>
  );

  if (!linked) {
    return <div className={cn("flex items-center gap-3", className)}>{icon}</div>;
  }

  return (
    <Link href="/" className={cn("flex items-center gap-3", className)}>
      {icon}
    </Link>
  );
}
