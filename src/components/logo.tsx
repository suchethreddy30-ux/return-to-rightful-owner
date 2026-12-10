import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7", className)}>
      <path
        d="M10 5h17a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H10l-7-7v-8z"
        className="fill-primary"
      />
      <circle cx="10.5" cy="16" r="3" className="fill-background" />
      <path
        d="M17 12h8M17 16h8M17 20h5"
        className="stroke-accent"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-serif text-xl font-semibold tracking-tight text-foreground">
        FindBack
      </span>
    </span>
  );
}
