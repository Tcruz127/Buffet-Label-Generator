// Server order sheets (a client-specific add-on to plated menus): which meal
// letters a server circles for each seat, worked out from the menu's entrées.
// Client-safe: no prisma or auth imports.

import type { MenuDishEntry, MenuSectionEntry } from "@/lib/menuContent";

export type MealCode = { code: string; label: string };

/** Every letter an order sheet can use, in the order they print. */
const CODES: { code: string; label: string; pattern: RegExp }[] = [
  { code: "B", label: "beef", pattern: /\b(beef|short ribs?|steak|filet|fillet|mignon|tenderloin|sirloin|prime rib|brisket|strip loin|ribeye|rib eye|wagyu|angus|burger|hamburger)\b/i },
  { code: "C", label: "chicken", pattern: /\b(chicken|poultry|hen)\b/i },
  { code: "F", label: "fish", pattern: /\b(fish|seafood|salmon|sea bass|bass|halibut|cod|sole|snapper|trout|tuna|swordfish|branzino|grouper|haddock|mahi|scallops?|shrimp|prawns?|lobster|crab|octopus)\b/i },
  { code: "L", label: "lamb", pattern: /\b(lamb)\b/i },
  { code: "P", label: "pork", pattern: /\b(pork|porchetta|bacon|blt)/i },
  { code: "D", label: "duck", pattern: /\b(duck)\b/i },
  { code: "T", label: "turkey", pattern: /\b(turkey)\b/i },
];

const VEG: MealCode = { code: "VEG", label: "vegetarian" };
const KIDS: MealCode = { code: "KM", label: "kids" };

/** Kids' meals live in the entrée list but are circled as KM. */
const KIDS_PATTERN = /\b(chicken fingers|chicken tenders|grilled cheese|pasta w\/ butter|buttered pasta|pasta with butter|sliders|kids?)\b/i;

/**
 * Which letters a dish's protein maps to when checked in this order, so a
 * "Prosciutto-Wrapped Chicken" is C and a "Filet + Lobster" is B.
 */
const PRIORITY = ["C", "B", "F", "L", "P", "D", "T"];

/** The letter for one entrée: matched on the name first, then the description. Anything meatless is VEG. */
export function mealCodeFor(dish: Pick<MenuDishEntry, "name" | "description">): string {
  if (KIDS_PATTERN.test(dish.name)) return KIDS.code;
  for (const text of [dish.name, dish.description]) {
    for (const code of PRIORITY) {
      const entry = CODES.find((c) => c.code === code)!;
      if (entry.pattern.test(text)) return code;
    }
  }
  return VEG.code;
}

/** The section whose dishes are the guest's choice (joined with "-OR-"). */
export function isEntreeSection(section: Pick<MenuSectionEntry, "name">) {
  return /entr[eé]e|main/i.test(section.name);
}

/** Letters for the menu's entrées in print order. VEG and KM are always included. */
export function mealCodesForMenu(sections: MenuSectionEntry[]): MealCode[] {
  const used = new Set<string>();
  for (const section of sections) {
    if (!isEntreeSection(section)) continue;
    for (const dish of section.dishes) used.add(mealCodeFor(dish));
  }
  return [
    ...CODES.filter((c) => used.has(c.code)).map(({ code, label }) => ({ code, label })),
    VEG,
    KIDS,
  ];
}
