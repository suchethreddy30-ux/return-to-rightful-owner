// What may be shown about an item to someone who is not its reporter or desk staff.
import { categoryLabel, shortDate } from "@/lib/labels";

export interface PublicFacts {
  category: string;
  colour: string | null;
  area: string | null;
  date: string;
}

interface ItemLike {
  category: keyof typeof categoryLabel;
  colour: string | null;
  happened_on: string;
  area?: { name: string } | null;
}

/** Type, colour, rough area and date only. Titles, marks, contents and serial numbers stay private. */
export function publicFacts(item: ItemLike): PublicFacts {
  return {
    category: categoryLabel[item.category],
    colour: item.colour,
    area: item.area?.name ?? null,
    date: shortDate(item.happened_on),
  };
}
