import { z } from "zod";

export const CATEGORIES = [
  "bag",
  "electronics",
  "clothing",
  "keys",
  "id_card",
  "valuable",
  "book",
  "bottle",
  "other",
] as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => (value ? value : null));

/** A lost or found report as the form sends it. */
export const reportSchema = z.object({
  kind: z.enum(["lost", "found"]),
  category: z.enum(CATEGORIES),
  title: z.string().trim().min(3, "Say what it is in a few words.").max(80),
  colour: optionalText(30),
  areaId: z.string().uuid("Pick a place from the list."),
  happenedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  identifyingMarks: optionalText(500),
  contents: optionalText(500),
  serialNumber: optionalText(80),
  exactSpot: optionalText(200),
  photoPath: optionalText(200),
});

export type ReportFormValues = z.input<typeof reportSchema>;
