import Link from "next/link";
import { cn } from "@/lib/cn";

export function Logo({ inverted, compact }: { inverted?: boolean; compact?: boolean }) {
  return (
    <Link href="/documents" className="inline-flex items-center gap-2.5" aria-label="Ajaia Docs home">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill={inverted ? "#fff" : "#2557e6"} />
        <path d="M10 8h8l5 5v11a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" fill={inverted ? "#2557e6" : "#fff"} />
        <path d="M18 8v5h5" fill="#bfd3ff" />
        <rect x="12" y="16" width="8" height="1.6" rx=".8" fill={inverted ? "#fff" : "#2557e6"} />
        <rect x="12" y="19.5" width="6" height="1.6" rx=".8" fill={inverted ? "#fff" : "#2557e6"} />
      </svg>
      {!compact && (
        <span className={cn("text-[17px] font-semibold tracking-tight", inverted ? "text-white" : "text-slate-900")}>
          Ajaia <span className={inverted ? "text-brand-100" : "text-brand-600"}>Docs</span>
        </span>
      )}
    </Link>
  );
}
