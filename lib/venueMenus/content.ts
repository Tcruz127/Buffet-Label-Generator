/**
 * Restaurant menus (currently the Crystal Tavern at Crystal Springs).
 *
 * A menu's look (page size, frame, fonts, heading artwork) is fixed by its
 * template; its content is what the Tavern managers edit. Each menu is
 * stored separately: editing one never changes another.
 */

export type Badge = "V" | "GF" | "S" | "N";

export const BADGES: Badge[] = ["V", "GF", "S", "N"];

export type MenuItem = {
  id: string;
  name: string;
  /** Free text so "24 | 48" and "Small 8 Large 18" work. */
  price: string;
  /** Line breaks are kept, so managers can break lines where they want. */
  description: string;
  badges: Badge[];
};

/** "stacked": plain spaced capitals ("SEAFOOD / AND / RAW BAR"). "flourish": –§ MAIN §–. */
export type HeadingStyle = "stacked" | "flourish";

export type MenuSection = {
  id: string;
  kind: "section";
  /** One line per heading line; a line reading "and" is set small. */
  title: string;
  headingStyle: HeadingStyle;
  /** Bold line under the heading ("USDA Certified Prime"). */
  subtitle: string;
  /** Plain line under that ("served with house made steak sauce…"). */
  note: string;
  items: MenuItem[];
};

export type MenuDivider = { id: string; kind: "divider" };

export type MenuBlock = MenuSection | MenuDivider;

/**
 * Text size adjustments, as multipliers of the original sizes. Kept within
 * 85–115% so a menu can't drift far from the Tavern's look.
 */
export type TextSizes = { name: number; description: number; heading: number };

export const DEFAULT_TEXT_SIZES: TextSizes = { name: 1, description: 1, heading: 1 };
export const TEXT_SIZE_MIN = 0.85;
export const TEXT_SIZE_MAX = 1.15;

/** Content of the Tavern "Supper"-style page: two columns, a Sides band and the allergen footer. */
export type TavernPageContent = {
  sizes: TextSizes;
  title: string;
  left: MenuBlock[];
  right: MenuBlock[];
  sides: { title: string; left: MenuItem[]; right: MenuItem[] };
  legend: Record<Badge, string>;
  allergyNote: string;
  feeNote: string;
};

export type VenueMenuTemplate = {
  id: string;
  name: string;
  /** Page size in inches. */
  width: number;
  height: number;
};

export const VENUE_MENU_TEMPLATES: Record<string, VenueMenuTemplate> = {
  "tavern-supper": { id: "tavern-supper", name: "Crystal Tavern — Supper (11 × 17)", width: 11, height: 16.99 },
};

let counter = 0;
export function newId(prefix = "m") {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const item = (name: string, price: string, description: string, badges: Badge[] = []): MenuItem => ({
  id: newId("i"),
  name,
  price,
  description,
  badges,
});

const section = (
  title: string,
  headingStyle: HeadingStyle,
  items: MenuItem[],
  extra: { subtitle?: string; note?: string } = {}
): MenuSection => ({
  id: newId("s"),
  kind: "section",
  title,
  headingStyle,
  subtitle: extra.subtitle ?? "",
  note: extra.note ?? "",
  items,
});

const divider = (): MenuDivider => ({ id: newId("d"), kind: "divider" });

/** The Supper menu as printed in October 2026 (Tavern-Dinner-11x17-October-2026.pdf). */
export function defaultSupperContent(): TavernPageContent {
  return {
    sizes: { ...DEFAULT_TEXT_SIZES },
    title: "SUPPER",
    left: [
      section("SEAFOOD\nAND\nRAW BAR", "stacked", [
        item("Tuna Poke", "24", "coconut, chili, lemongrass, kaffir leaf"),
        item("NJ Luna Sol Oysters on the Half Shell", "24 | 48", "red wine mignonette OR vietnamese style", ["S", "GF"]),
        item("U8 Shrimp Cocktail", "22", "horseradish, cocktail sauce, spicy aioli"),
        item("Crystal Grand Tower", "105", "oysters, littleneck clams, shrimp, lobster, mussels", ["S", "GF"]),
        item("Bison Carpaccio", "24", "cured egg yolk, tete de moine", ["GF"]),
      ]),
      section("STARTERS", "flourish", [
        item("Little Gem Salad", "18", "maytag blue cheese, applewood smoked bacon,\ntomato, pine island onion", ["GF"]),
        item("Caesar Salad", "19", "lemon confit, white anchovy, parmesan crisp"),
        item("Calamari Salad", "24", "water chestnuts, hearts of palm,\nfine herbs, miso + lime vinaigrette", ["S", "N"]),
        item("Grilled Octopus", "28", "cannellini bean purée, rosemary smoke, arugula pesto", ["S", "GF"]),
        item("New England Clam Chowder", "16", "black pepper butter", ["S"]),
        item("French Onion Soup", "16", "gruyere, chives"),
        item("Jumbo Lump Crab Cake", "28", "horseradish crusted, pea shoots, mustard sour cream", ["S", "N"]),
        item("Cheese Board", "26", "assorted cheeses, quince paste, honey comb"),
        item("Charcuterie Board", "28", "cured meats, terrine, country bread", ["N"]),
      ]),
    ],
    right: [
      section("MAIN", "flourish", [
        item("Vegan Eggplant Tart", "28", "carrot coconut sauce, rustic potatoes, asparagus", ["V", "GF", "N"]),
        item("Grilled Salmon", "32", "spaghetti squash, garlic butter, pumpkin seeds", ["GF"]),
        item("Horseradish Crusted Jumbo Lump Crab Cakes", "46", "pea shoots, mustard seed sour cream", ["S"]),
        item("Cinnamon-Chili Glazed Chilean Sea Bass", "48", "crispy shrimp, ginger-lemongrass nage", ["S"]),
        item("Peruvian Chicken", "30", "rustic potatoes, chimichurri, lime braised onions", ["GF"]),
        item("Choucroute Garnie", "36", "kassler pork chop, garlic sausage,\nbratwurst, sauerkraut", ["GF"]),
        item("Homemade Bucatini Ragu", "28", "braised beef ragu, parmesan cheese"),
        item("Tavern Burger", "26", "white cheddar, lettuce, onion, special sauce,\nsesame bun, french fries", ["N"]),
        item("Braised Short Rib", "38", "forty minute egg, truffled parsnip salad"),
        item("Skirt Steak Frites", "46", "au poivre sauce, herb french fries, mesclun greens"),
      ]),
      divider(),
      section(
        "NEW YORK\nSTEAKHOUSE",
        "stacked",
        [
          item("8oz Filet Mignon", "48", ""),
          item("14oz NY Strip", "68", ""),
          item("24oz Bone in Rib Eye", "84", ""),
          item("Tomahawk [for two]", "172", ""),
        ],
        { subtitle: "USDA Certified Prime", note: "served with house made steak sauce, slow roasted garlic" }
      ),
      divider(),
    ],
    sides: {
      title: "SIDES",
      left: [
        item("Charred Cauliflower", "12", "", ["V", "GF"]),
        item("Crispy Brussel Sprouts", "12", "", ["V"]),
        item("Creamed Spinach", "12", "", ["V"]),
      ],
      right: [
        item("Sautéed Mushrooms + Onions", "14", "fines herbes", ["V", "GF"]),
        item("Rustic Potatoes", "10", "", ["V"]),
        item("French Fries", "10", "", ["V"]),
      ],
    },
    legend: { V: "Vegetarian", GF: "Gluten Free", S: "Contains Shellfish", N: "Contains Nuts or Seeds" },
    allergyNote: "Please inform your server of any allergies",
    feeNote: "A 3.5% credit card processing fee will apply.",
  };
}

export function defaultContentFor(template: string): TavernPageContent {
  switch (template) {
    case "tavern-supper":
    default:
      return defaultSupperContent();
  }
}
