import Link from "next/link";
import { cn } from "@/lib/utils";

/** The Linx School mark and name. `light` is for dark brand backgrounds. */
export function Logo({ href = "/", light = false }: { href?: string; light?: boolean }) {
  const dot = cn("absolute h-2 w-2 rounded-full", light ? "bg-brand-600" : "bg-white");
  return (
    <Link href={href} className={cn("flex items-center gap-2.5", light && "text-white")}>
      <span className={cn("relative flex h-9 w-9 items-center justify-center rounded-full", light ? "bg-white" : "bg-brand-600")}>
        <span className={cn(dot, "top-[9px]")} />
        <span className={cn(dot, "bottom-[9px] left-[9px]")} />
        <span className={cn(dot, "right-[9px] bottom-[9px]")} />
      </span>
      <span className="text-lg font-bold tracking-tight">Linx School</span>
    </Link>
  );
}
