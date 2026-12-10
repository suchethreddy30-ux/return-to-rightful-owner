import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { PageHeading } from "@/components/dashboard-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { reportItemFn } from "@/lib/flow.functions";
import { categoryLabel } from "@/lib/labels";
import { CATEGORIES, reportSchema } from "@/lib/report-schema";

const areasQuery = queryOptions({
  queryKey: ["areas"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("locations")
      .select("id, name")
      .eq("kind", "area")
      .order("name");
    if (error) throw error;
    return data;
  },
});

export const Route = createFileRoute("/_authenticated/report")({
  validateSearch: z.object({ kind: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Report an item — FindBack" },
      { name: "description", content: "Tell the help desk what you lost or found." },
      { property: "og:title", content: "Report an item — FindBack" },
      { property: "og:description", content: "Tell the help desk what you lost or found." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(areasQuery);
  },
  component: ReportPage,
  errorComponent: () => <p className="text-destructive">The report form could not be loaded.</p>,
  notFoundComponent: () => <p>Page not found.</p>,
});

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring md:text-sm";
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

function ReportPage() {
  const { me } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: areas } = useSuspenseQuery(areasQuery);
  const kind = search.kind === "found" ? "found" : "lost";
  const today = new Date().toISOString().slice(0, 10);

  const [values, setValues] = useState({
    category: "other",
    title: "",
    colour: "",
    areaId: "",
    happenedOn: today,
    identifyingMarks: "",
    contents: "",
    serialNumber: "",
    exactSpot: "",
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) =>
    setValues((prev) => ({ ...prev, [key]: event.target.value }));

  const report = useServerFn(reportItemFn);
  const mutation = useMutation({
    mutationFn: async () => {
      let photoPath: string | null = null;
      if (photo) {
        const ext = (photo.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        photoPath = `${me.userId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("item-photos").upload(photoPath, photo);
        if (error) throw new Error("The photo could not be uploaded.");
      }
      return report({ data: { kind, ...values, photoPath } });
    },
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await queryClient.invalidateQueries();
      toast.success(
        kind === "found"
          ? `Thank you. Please hand it in at the help desk and quote ${result.tagNo}.`
          : result.matches > 0
            ? `Saved as ${result.tagNo}. Something at the desk looks similar.`
            : `Saved as ${result.tagNo}. We'll tell you if something similar is handed in.`,
      );
      void navigate({ to: "/dashboard" });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Your report could not be saved."),
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = reportSchema.safeParse({ kind, ...values, photoPath: null });
    const next: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        next[key] ??= issue.message;
      }
    }
    if (values.happenedOn > today) next["happenedOn"] = "The date can't be in the future.";
    if (photo && photo.size > MAX_PHOTO_BYTES) next["photo"] = "The photo must be smaller than 5 MB.";
    setErrors(next);
    if (Object.keys(next).length === 0) mutation.mutate();
  }

  const lost = kind === "lost";
  const fieldError = (key: string) =>
    errors[key] ? (
      <p role="alert" className="mt-1 text-sm text-destructive">
        {errors[key]}
      </p>
    ) : null;

  return (
    <>
      <PageHeading
        eyebrow={lost ? "Lost report" : "Found report"}
        title={lost ? "What did you lose?" : "What did you find?"}
        intro={
          lost
            ? "The more you tell us, the easier it is to match and to prove it's yours."
            : "Describe it, then hand it in at the help desk. The desk gives it a tag number."
        }
      />
      <p className="mt-3 text-sm">
        <Link to="/report" search={{ kind: lost ? "found" : "lost" }} className="text-primary underline">
          {lost ? "I found something instead" : "I lost something instead"}
        </Link>
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 grid max-w-3xl gap-10 md:grid-cols-2">
        <fieldset className="space-y-4">
          <legend className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Shown on the tag
          </legend>
          <div>
            <Label htmlFor="title">What is it?</Label>
            <Input
              id="title"
              value={values.title}
              onChange={set("title")}
              placeholder="Grey canvas backpack"
              maxLength={80}
              className="mt-1"
            />
            {fieldError("title")}
          </div>
          <div>
            <Label htmlFor="category">Type</Label>
            <select id="category" value={values.category} onChange={set("category")} className={`mt-1 ${selectClass}`}>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {categoryLabel[category]}
                </option>
              ))}
            </select>
            {values.category === "id_card" || values.category === "valuable" ? (
              <p className="mt-1 text-sm text-muted-foreground">
                ID cards and valuables need the desk lead's approval before they are handed back.
              </p>
            ) : null}
          </div>
          <div>
            <Label htmlFor="colour">Colour</Label>
            <Input id="colour" value={values.colour} onChange={set("colour")} maxLength={30} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="areaId">{lost ? "Roughly where did you lose it?" : "Roughly where did you find it?"}</Label>
            <select id="areaId" value={values.areaId} onChange={set("areaId")} className={`mt-1 ${selectClass}`}>
              <option value="">Choose a place</option>
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </select>
            {fieldError("areaId")}
          </div>
          <div>
            <Label htmlFor="happenedOn">When?</Label>
            <Input
              id="happenedOn"
              type="date"
              max={today}
              value={values.happenedOn}
              onChange={set("happenedOn")}
              className="mt-1"
            />
            {fieldError("happenedOn")}
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Private. Only you and desk staff see this
          </legend>
          <div>
            <Label htmlFor="identifyingMarks">Marks, stickers, scratches, engravings</Label>
            <Textarea
              id="identifyingMarks"
              value={values.identifyingMarks}
              onChange={set("identifyingMarks")}
              maxLength={500}
              rows={3}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="contents">What's inside or attached?</Label>
            <Textarea
              id="contents"
              value={values.contents}
              onChange={set("contents")}
              maxLength={500}
              rows={2}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="serialNumber">Serial or card number</Label>
            <Input
              id="serialNumber"
              value={values.serialNumber}
              onChange={set("serialNumber")}
              maxLength={80}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="exactSpot">Exact spot</Label>
            <Input
              id="exactSpot"
              value={values.exactSpot}
              onChange={set("exactSpot")}
              maxLength={200}
              placeholder="Second floor, window desks"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="photo">Photo (optional)</Label>
            <Input
              id="photo"
              type="file"
              accept="image/*"
              onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
              className="mt-1"
            />
            {fieldError("photo")}
          </div>
        </fieldset>

        <div className="md:col-span-2">
          <Button type="submit" size="lg" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : lost ? "Save lost report" : "Save found report"}
          </Button>
        </div>
      </form>
    </>
  );
}
