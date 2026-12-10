import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type Tone = "green" | "mustard" | "clay" | "ink";

const toneClass: Record<Tone, string> = {
  green: "border-primary text-primary",
  mustard: "border-accent-foreground/40 bg-accent text-accent-foreground",
  clay: "border-destructive text-destructive",
  ink: "border-muted-foreground/60 text-muted-foreground",
};

/** Rubber-stamp style status label. */
export function StatusStamp({
  children,
  tone = "ink",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-block -rotate-2 rounded-xs border-[1.5px] px-2 py-0.5 font-mono text-[0.68rem] font-medium uppercase tracking-[0.12em]",
        toneClass[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface ClaimTagProps {
  tagNo: string;
  kind: "lost" | "found" | "claim";
  title: string;
  /** Short public facts only: category, colour, rough area, date. */
  lines?: { label: string; value: string }[];
  stamp?: string;
  tone?: Tone;
  note?: string;
  /** Buttons or links for what can be done with this item. */
  action?: ReactNode;
  className?: string;
}

const kindLabel = { lost: "Lost", found: "Found", claim: "Claim" } as const;

/** Item card styled like a paper claim tag. */
export function ClaimTag({ tagNo, kind, title, lines, stamp, tone, note, action, className }: ClaimTagProps) {
  return (
    <article className={cn("tag-clip bg-border p-px", className)}>
      <div className="tag-clip relative h-full bg-tag py-4 pl-9 pr-4 text-tag-foreground">
        <span
          aria-hidden="true"
          className="absolute left-3 top-1/2 size-3 -translate-y-1/2 rounded-full border border-border bg-background"
        />
        <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-border pb-2">
          <span className="font-mono text-sm font-medium tracking-wide">{tagNo}</span>
          <span className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
            {kindLabel[kind]}
          </span>
        </div>
        <h3 className="mt-3 text-lg leading-snug">{title}</h3>
        {lines && lines.length > 0 ? (
          <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-sm">
            {lines.map((line) => (
              <div key={line.label} className="contents">
                <dt className="text-muted-foreground">{line.label}</dt>
                <dd className="truncate">{line.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {note ? <p className="mt-2 text-sm text-muted-foreground">{note}</p> : null}
        {stamp ? (
          <div className="mt-3">
            <StatusStamp tone={tone ?? "ink"}>{stamp}</StatusStamp>
          </div>
        ) : null}
        {action ? <div className="mt-3 flex flex-wrap gap-2">{action}</div> : null}
      </div>
    </article>
  );
}
