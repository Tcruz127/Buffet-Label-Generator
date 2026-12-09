/**
 * FORMAT PROFILE: Montammy Golf Club "Kitchen Sheet". These rules apply only
 * to documents that match `isMontammyKitchenSheet`.
 *
 * Layout: a header (account, contacts, address), an EVENT SUMMARY table,
 * then boxed groups headed FOOD and BEVERAGE with a "Qty" column. Every menu
 * line is centered in the same font, so dishes and descriptions are told
 * apart by content:
 *
 *   FOOD                                         <- group
 *   1 FOOD & BEVERAGE MINIMUM                    <- charge (skipped)
 *   BRUNCH BUFFET                                <- heading (capitals)
 *   Sliced Onions, Tomatoes and Capers           <- one dish; never split
 *   Chef Manned Omelet Station                   <- a station...
 *   Fresh Market Vegetables, Cheeses and Eggs…   <- ...and its description
 *   *** MINI FRITATA/MINI QUICHES****            <- an added dish (starred)
 *   1 of 2 Lieberman Bris                        <- page footer (skipped)
 */

export type KitchenSheetItem = {
  title: string;
  description: string;
  raw: string;
  section?: string;
  /** "Food" or "Beverage": shown as a group with its own tick-all box. */
  meal?: string;
};

export function isMontammyKitchenSheet(rawText: string): boolean {
  return /kitchen sheet/i.test(rawText) && /^\s*event summary\s*$/im.test(rawText) && /^\s*food\s*$/im.test(rawText);
}

/** Group headings that make up the menu part of the sheet. */
const GROUP = /^(food|beverages?)$/i;
/** Quantity lines that are charges or staff, not dishes. */
const ADMIN_LINE = /\b(minimum|attendants?|bartenders?|servers?|fees?|charges?|service|labor|rental|captains?)\b/i;
const NOISE = [
  /^\[\[(page|left|right|column)\]\]$/i, // layout markers from the editor's PDF reader
  /^qty$/i,
  /^\d+\s+of\s+\d+\b/i, // "1 of 2 Lieberman Bris"
  /^[^\p{L}\d]+$/u,
];
/** Dishes whose next comma-list line describes them. */
const STATION = /\b(station|bar|display|board|platter|table|carving)$/i;

function isMostlyUppercase(line: string): boolean {
  const letters = line.replace(/[^\p{L}]/gu, "");
  if (!letters) return false;
  return letters.replace(/[^\p{Lu}]/gu, "").length / letters.length > 0.8;
}

function countListItems(line: string): number {
  return line.split(/,|\band\b/i).filter((part) => part.trim()).length;
}

export function parseMontammyKitchenSheet(rawText: string): KitchenSheetItem[] {
  const lines = rawText.split("\n").map((line) => line.replace(/\s{2,}/g, " ").trim()).filter(Boolean);
  const items: KitchenSheetItem[] = [];
  let inMenu = false;
  let group = "";
  let heading = "";
  let lastItem: KitchenSheetItem | null = null;

  for (const rawLine of lines) {
    if (GROUP.test(rawLine)) {
      inMenu = true;
      group = rawLine;
      heading = "";
      lastItem = null;
      continue;
    }
    if (!inMenu || NOISE.some((pattern) => pattern.test(rawLine))) continue;

    // "1 FOOD & BEVERAGE MINIMUM", "1 Chef Attendant for Omelet Station"
    const qty = rawLine.match(/^(\d+)\s+(.+)$/);
    if (qty && ADMIN_LINE.test(qty[2])) continue;
    let line = qty ? qty[2] : rawLine;

    // "*** MINI FRITATA/MINI QUICHES****" is a dish the planner highlighted.
    const starred = /^\*+|\*+$/.test(line);
    line = line.replace(/^\*+\s*|\s*\*+$/g, "").trim();
    if (!line) continue;

    if (!starred && isMostlyUppercase(line)) {
      heading = line;
      lastItem = null;
      continue;
    }

    // "Beverage Station SET IN THE ROOM" -> "Beverage Station" (the capitals are a setup note).
    line = line.replace(/(\s+[A-Z]{2,}){2,}$/, "").trim();

    // A comma list describes the dish above when that dish is a station or
    // bar, or when it names four or more ingredients (a dish's components).
    // Shorter lists are dishes of their own: "Sliced Onions, Tomatoes and Capers".
    const isList = line.includes(",");
    const describes =
      !!lastItem &&
      !lastItem.description &&
      isList &&
      (STATION.test(lastItem.title) || countListItems(line) >= 4 || /\bmade to order\b/i.test(line));
    if (describes && lastItem) {
      lastItem.description = line;
      lastItem.raw += `\n${line}`;
      continue;
    }

    lastItem = {
      title: line,
      description: "",
      raw: rawLine,
      section: heading || undefined,
      meal: group || undefined,
    };
    items.push(lastItem);
  }

  return items;
}
