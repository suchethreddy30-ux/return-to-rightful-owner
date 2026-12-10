import { createFileRoute, Link } from "@tanstack/react-router";

import { ClaimTag } from "@/components/claim-tag";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FindBack — campus lost and found" },
      {
        name: "description",
        content:
          "Lost something on campus? Found something? Report it, hand it to the help desk, and it goes back to its owner after a few checks.",
      },
      { property: "og:title", content: "FindBack — campus lost and found" },
      {
        property: "og:description",
        content: "Report a lost or found item and get it back through a staffed help desk.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const steps = [
  { title: "Report it", text: "Say what it is, roughly where and when. Add a photo if you have one." },
  { title: "Hand it in", text: "Found items go to the help desk. The desk gives each one a tag number." },
  { title: "We look for a match", text: "Lost and found reports are compared by photo, description, place and time." },
  { title: "Prove it's yours", text: "You answer a few questions only the owner would know. Desk staff check the answers." },
  { title: "Collect it", text: "You get a one-time code. Show it at the desk and take your item home." },
];

const promises = [
  "A match on its own never releases an item. A person at the desk always approves it.",
  "Serial numbers, contents and other identifying details are never shown publicly.",
  "The owner and the finder never see each other's contact details.",
  "ID cards and valuables need a second sign-off from the desk lead.",
  "Every time an item changes hands, it is written down.",
];

function Index() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <section className="mx-auto grid max-w-5xl gap-10 px-5 pb-14 pt-10 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:gap-14 md:pt-16">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">
              Campus and event lost and found
            </p>
            <h1 className="mt-4 text-4xl leading-[1.08] sm:text-5xl">
              Things get left behind.
              <br />
              <span className="underline decoration-accent decoration-4 underline-offset-[6px]">
                We help them get back.
              </span>
            </h1>
            <p className="mt-5 max-w-md text-lg text-muted-foreground">
              Tell the help desk what you lost or found. We match the reports, check who it belongs
              to, and hand it over in person.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link to="/report" search={{ kind: "lost" }}>Lost something?</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/report" search={{ kind: "found" }}>I found something</Link>
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">You'll be asked to sign in first.</p>
          </div>

          <div aria-label="Example claim tags" className="relative md:pt-6">
            <p className="mb-3 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">
              Example tags
            </p>
            <div className="space-y-4">
              <ClaimTag
                className="md:-rotate-1"
                tagNo="FB-00412"
                kind="found"
                title="Grey backpack"
                lines={[
                  { label: "Where", value: "Library" },
                  { label: "When", value: "Tuesday" },
                ]}
                stamp="Held at desk"
                tone="green"
              />
              <ClaimTag
                className="md:ml-8 md:rotate-1"
                tagNo="FB-00398"
                kind="lost"
                title="Blue steel water bottle"
                lines={[
                  { label: "Where", value: "Sports centre" },
                  { label: "When", value: "Last Friday" },
                ]}
                stamp="Ready for pickup"
                tone="mustard"
              />
            </div>
          </div>
        </section>

        <section className="border-t border-border">
          <div className="mx-auto grid max-w-5xl gap-8 px-5 py-14 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
            <h2 className="text-2xl sm:text-3xl">How it works</h2>
            <ol className="divide-y divide-border border-y border-border">
              {steps.map((step, index) => (
                <li key={step.title} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 py-4">
                  <span className="font-mono text-sm text-muted-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="text-lg">{step.title}</h3>
                    <p className="mt-1 text-muted-foreground">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-t border-border bg-secondary/50">
          <div className="mx-auto grid max-w-5xl gap-8 px-5 py-14 md:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
            <div>
              <h2 className="text-2xl sm:text-3xl">What we promise</h2>
              <ul className="mt-6 space-y-3">
                {promises.map((promise) => (
                  <li key={promise} className="border-l-2 border-accent pl-4">
                    {promise}
                  </li>
                ))}
              </ul>
            </div>
            <div className="self-start border border-border bg-card p-5">
              <h3 className="text-lg">Just want a look around?</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                The sign-in page has demo accounts with made-up items, so you can see how the desk
                works.
              </p>
              <Button asChild variant="accent" className="mt-4">
                <Link to="/auth">Open the demo</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto max-w-5xl px-5 py-6 text-sm text-muted-foreground">
          FindBack. Lost and found, handled by people at a desk.
        </div>
      </footer>
    </div>
  );
}
