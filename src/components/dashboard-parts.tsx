import type { ReactNode } from "react";

export function PageHeading({ eyebrow, title, intro }: { eyebrow: string; title: string; intro?: string }) {
  return (
    <div className="max-w-2xl">
      <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>
      <h1 className="mt-2 text-3xl sm:text-4xl">{title}</h1>
      {intro ? <p className="mt-2 text-muted-foreground">{intro}</p> : null}
    </div>
  );
}

export function StatRow({ stats }: { stats: { label: string; value: number }[] }) {
  return (
    <dl className="mt-8 grid grid-cols-2 border-l border-t border-border sm:grid-cols-4">
      {stats.map((stat) => (
        <div key={stat.label} className="border-b border-r border-border bg-card px-4 py-3">
          <dt className="text-sm text-muted-foreground">{stat.label}</dt>
          <dd className="mt-1 font-mono text-2xl">{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Section({
  title,
  count,
  empty,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-10">
      <div className="flex items-baseline gap-3 border-b border-border pb-2">
        <h2 className="text-xl">{title}</h2>
        <span className="font-mono text-sm text-muted-foreground">{count}</span>
      </div>
      {count === 0 ? (
        <p className="mt-4 text-muted-foreground">{empty}</p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
      )}
    </section>
  );
}
