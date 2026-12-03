/**
 * FORMAT PROFILE: Crystal Springs Resort BEO (exported from their catering
 * system via Crystal Reports). These rules apply only to documents that
 * match `isCrystalSpringsBeo`; other properties' BEOs go to their own
 * profile or the general parser.
 *
 * Reads the food out of the Banquet Event Order.
 *
 * A BEO page has a header box (account, contacts, folio), a schedule table,
 * and then two columns: FOOD MENU on one side, AUDIO VISUAL / BEVERAGE MENU
 * on the other. The editor's PDF reader separates the columns and pages with
 * the markers below, so each column can be read top to bottom. Within the
 * food menu:
 *
 *   At 6:00PM in the Silver Springs 2 for 15 people   <- starts a meal
 *   HIGH POINT BBQ DINNER SERVED 6PM-8PM              <- the meal's name
 *   BLACKENED SALMON                                  <- a dish (capitals)
 *   pineapple, avocado salsa                          <- its description
 *   SIDES + SALADS                                    <- a section header
 *   15 @ $ 58.00 per serving                          <- price (skipped)
 */

import { isBeverageItem } from "../menuText";

export const PAGE_MARKER = "[[page]]";
export const COLUMN_MARKER = "[[column]]";

export type BeoItem = {
  title: string;
  description: string;
  raw: string;
  section?: string;
  meal?: string;
};

/** Staff notes whose values follow on lowercase lines: "DIETARY RESTRICTIONS:" / "gluten free, vegan". */
const NOTE_LABEL = /^(dietary restrictions?|allerg(y|ies)|notes?|guest count)\s*:/i;

/** Headings that end the food menu. */
const OTHER_SECTION = /^(audio visual|beverage menu|setup info \/ other info|special instructions|room setup|decor)$/i;

/** Lines from the header box repeated at the top of every page. */
const PAGE_HEADER_LINE = [
  /^banquet event order/i,
  /^beo #/i,
  /^page \d+ of \d+$/i,
  /^[A-Z][a-z]+ \d{1,2}, \d{4}$/, // "April 24, 2026"
  /^event (location|date):/i,
  /^account:/i,
  /^beo name:/i,
  /^address:/i,
  /^on-site contact:/i,
  /^folio #:/i,
  /^contact:/i,
  /^phone:/i,
  /^fax:/i,
  /^email:/i,
  /^booked by:/i,
  /^event co-?ordinator:/i,
];

const MEAL_START = /^at\s+(\d{1,2}(?::\d{2})?)\s*([ap])\.?\s*m\.?\b/i;
const MEAL_WORDS = /\b(breakfast|brunch|lunch|dinner|reception|break|buffet|beverages?|cocktails?|hors d'?oeuvres|dessert|happy hour|late night)\b/i;
/** The schedule table's heading; it starts a new day's BEO, so it also ends any food menu above it. */
const SCHEDULE_HEADING = /^date time room function/i;
const SCHEDULE_ROW = /^\d{1,2}\/\d{1,2}\/\d{4}\b/;

const NOISE = [
  /^[-–—=_*•.~ ]+$/,
  SCHEDULE_ROW,
  /^\d+\s+person\b/i, // "15 Person, Per Hour"
  /\bper (hour|person)\b/i,
  // Staff notes: "Dietary Restrictions: …", "Ready by 8:45PM", "ADD BEVERAGES ON CONSUMPTION - SEE LAURA"
  /\bready by\b/i,
  /^price includes\b/i,
  /\bconsumption\b/i,
  /^see [a-z]+$/i, // "See Laura"
  /\$\s*\d/, // fees: "Set Up Fee - up to 45 guests $250"
  /^[^\p{L}\d]+$/u, // a lone "+" or "*"
  /^add\b/i,
  /^\+\s*\d/, // "+ 1 GF pasta"
  /\bset ?up\b.*\d\s*(am|pm)\b/i, // "Stationary Display Set Up 5PM"
  /^\d+\s*@\s*\$?\s*[\d.,]/, // "15 @ $ 58.00 per serving"
  /per serving$/i,
  /^\$?\s*[\d.,]+$/,
  /^this beo was printed/i,
  /initials$/i,
];

/** Words that make up section headings such as "SIDES + SALADS" or "GRAB + GO ITEMS AVAILABLE ALL DAY". */
const SECTION_WORDS = new Set([
  "sides", "side", "salads", "salad", "sweets", "desserts", "dessert", "entrees", "entrées", "entree", "entrée",
  "mains", "main", "starches", "starch", "vegetables", "veggies", "appetizers", "hors", "d'oeuvres", "beverages",
  "beverage", "drinks", "breads", "soups", "snacks", "grab", "go", "items", "available", "all", "day", "station",
  "stations", "carving", "raw", "bar", "displays", "display", "passed", "stationary", "kids", "late", "night",
  "enhancements", "accompaniments", "condiments", "toppings", "proteins", "starters", "course", "first",
  "second", "third", "and", "&", "+", "/",
]);

function isMostlyUppercase(line: string): boolean {
  const letters = line.replace(/[^\p{L}]/gu, "");
  if (!letters) return false;
  const upper = letters.replace(/[^\p{Lu}]/gu, "").length;
  return upper / letters.length > 0.7;
}

function isSectionHeading(line: string): boolean {
  if (!/\p{L}/u.test(line)) return false;
  const words = line.toLowerCase().replace(/[:]/g, "").split(/\s+/).filter(Boolean);
  // "TACO BAR:" — a short line ending in a colon introduces a group.
  if (/:$/.test(line) && words.length <= 4) return true;
  if (!words.length || !words.every((word) => SECTION_WORDS.has(word))) return false;
  // Capitals ("SIDES + SALADS"), or a short heading in sentence case ("Beverages").
  return isMostlyUppercase(line) || words.length <= 3;
}

/** "S I D E S + S A L A D S" -> "SIDES + SALADS". */
function collapseLetterSpacing(line: string): string {
  const tokens = line.split(" ");
  if (tokens.filter((t) => /^\p{L}$/u.test(t)).length < 4) return line;
  return line.replace(/(?<=\b\p{L}) (?=\p{L}\b)/gu, "");
}

function cleanSectionName(line: string): string {
  return line
    .replace(/:$/, "")
    .replace(/\s+(items\s+)?available\s+all\s+day$/i, "")
    .replace(/\s+items$/i, "")
    .trim();
}

function formatTime(hour: string, ampm: string): string {
  const [h, m = "00"] = hour.split(":");
  return `${Number(h)}:${m} ${ampm.toUpperCase()}M`;
}

/** A schedule row's function, e.g. "4/26/2026 6:00PM - 8:00PM Silver Springs 2 Dinner" -> ["6:00 PM", "Dinner"]. */
function readScheduleRow(line: string): [string, string] | null {
  const match = line.match(
    /(\d{1,2}:\d{2})\s*([ap])m\s*-\s*\d{1,2}:\d{2}\s*[ap]m\b.*?\b(breakfast|brunch|lunch|dinner|reception|am break|pm break|break|cocktails?|happy hour)\b/i
  );
  return match ? [formatTime(match[1], match[2]), match[3]] : null;
}

/** Splits the extracted text into columns, keeping the reading order: every page's first column, then every page's second column. */
function readColumns(rawText: string): string[][] {
  if (!rawText.includes(PAGE_MARKER)) return [rawText.split("\n")];

  const pages = rawText.split(PAGE_MARKER).filter((page) => page.trim());
  const left: string[][] = [];
  const right: string[][] = [];
  for (const page of pages) {
    const [first, second = ""] = page.split(COLUMN_MARKER);
    left.push(first.split("\n"));
    right.push(second.split("\n"));
  }
  return [...left, ...right];
}

/** Index of the first line after the page header box in a column, or 0 if it has none. */
function skipPageHeader(lines: string[]): number {
  let lastHeader = -1;
  for (let i = 0; i < Math.min(lines.length, 24); i++) {
    if (PAGE_HEADER_LINE.some((pattern) => pattern.test(lines[i]))) lastHeader = i;
  }
  return lastHeader + 1;
}

/**
 * The fingerprint of this format: every page carries all of these labels.
 * A BEO from another program may say "Banquet Event Order" and "Food Menu",
 * but won't match the full set.
 */
export function isCrystalSpringsBeo(rawText: string): boolean {
  return (
    /banquet event order/i.test(rawText) &&
    /food menu/i.test(rawText) &&
    /beo\s*#/i.test(rawText) &&
    /folio\s*#:/i.test(rawText) &&
    /event co-?ordinator:/i.test(rawText) &&
    /this beo was printed on/i.test(rawText)
  );
}

export function parseCrystalSpringsBeo(rawText: string): BeoItem[] {
  const columns = readColumns(rawText).map((column) =>
    column
      .map((line) =>
        collapseLetterSpacing(line.replace(/\s{2,}/g, " ").trim())
          // "– prosciutto, cheese" -> "prosciutto, cheese"
          .replace(/^[–—-]+\s*(?=\p{L})/u, "")
      )
      .filter(Boolean)
  );
  // Each day's BEO has its own schedule table, read as it comes up.
  let scheduleFunctions = new Map<string, string>();
  const firstRightColumn = rawText.includes(PAGE_MARKER) ? columns.length / 2 : Infinity;

  const items: BeoItem[] = [];
  let capturing = false;
  let meal = "";
  let mealTime = "";
  let awaitingMealName = false;
  let mealLineWasLong = false;
  let section = "";
  let lastItem: BeoItem | null = null;
  /** Set by a meal's price line; package notes after it are not dishes. */
  let mealClosed = false;
  /** Inside a staff note like "ALLERGIES:", whose values are not dishes. */
  let inNote = false;
  /** "CSR FRIED CHICKEN -" may be a station heading; decided by what follows. */
  let possibleHeading: BeoItem | null = null;

  /** "Mon 4/27", from the schedule rows, so a multi-day BEO keeps each day's meals apart. */
  let day = "";

  const startMeal = (name: string) => {
    const when = [day, mealTime].filter(Boolean).join(" · ");
    meal = name ? `${name} · ${when}` : when || meal;
  };

  columns.forEach((column, columnIndex) => {
    // The food menu continues from one page's column to the next, but never
    // jumps from the left-hand columns to the right-hand ones.
    if (columnIndex === firstRightColumn) {
      capturing = false;
      lastItem = null;
    }
    // A page with its own FOOD MENU heading starts a new menu rather than
    // continuing the last one.
    if (column.some((line) => /^food menu$/i.test(line))) capturing = false;
    const start = capturing ? skipPageHeader(column) : 0;

    for (const line of column.slice(start)) {
      if (SCHEDULE_HEADING.test(line)) {
        capturing = false;
        lastItem = null;
        scheduleFunctions = new Map();
        continue;
      }
      const date = line.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
      if (date) {
        const weekday = new Date(Number(date[3]), Number(date[1]) - 1, Number(date[2])).toLocaleDateString("en-US", { weekday: "short" });
        day = `${weekday} ${Number(date[1])}/${Number(date[2])}`;
      }
      const scheduleRow = SCHEDULE_ROW.test(line) ? readScheduleRow(line) : null;
      // The first function at a time wins (Breakfast over an all-day AM Break).
      if (scheduleRow && !scheduleFunctions.has(scheduleRow[0])) scheduleFunctions.set(scheduleRow[0], scheduleRow[1]);

      if (/^food menu$/i.test(line)) {
        capturing = true;
        continue;
      }
      if (OTHER_SECTION.test(line)) {
        capturing = false;
        lastItem = null;
        continue;
      }
      if (!capturing) continue;

      // "15 @ $ 58.00 per serving" or "45 serving" ends a meal's menu.
      if (/^\d+\s*@\s*\$?\s*[\d.,]/.test(line) || /per serving$/i.test(line) || /^\d+\s+servings?$/i.test(line)) {
        mealClosed = true;
        lastItem = null;
        continue;
      }
      // "--" separates groups within a meal.
      if (/^[-–—]{2,}$/.test(line)) {
        section = "";
        continue;
      }
      if (NOTE_LABEL.test(line.replace(/^\*+\s*/, ""))) {
        inNote = true;
        continue;
      }
      // Noise (like the page footer) doesn't end a note that runs onto the next page.
      if (NOISE.some((pattern) => pattern.test(line))) continue;
      if (inNote && /^[^\p{L}]*\p{Ll}/u.test(line)) continue;
      inNote = false;

      const mealMatch = line.match(MEAL_START);
      if (!mealMatch && mealClosed) continue;
      if (mealMatch) {
        mealClosed = false;
        mealTime = formatTime(mealMatch[1], mealMatch[2]);
        startMeal(scheduleFunctions.get(mealTime) ?? "");
        awaitingMealName = true;
        mealLineWasLong = line.length >= 55;
        section = "";
        lastItem = null;
        continue;
      }

      if (awaitingMealName) {
        // A long "At 6:00PM in the … Staff Happy Hour" line can wrap; skip
        // its short remainder and keep looking for the meal's name.
        if (mealLineWasLong && !isMostlyUppercase(line) && line.split(/\s+/).length <= 3) {
          mealLineWasLong = false;
          continue;
        }
        awaitingMealName = false;
        if (MEAL_WORDS.test(line) && (isMostlyUppercase(line) || line.split(/\s+/).length <= 6) && !/\bserved\b/i.test(line)) {
          startMeal(line.replace(/[!:.]+$/, "").trim()); // "Support Staff Happy Hour!"
          continue;
        }
      }

      // "HIGH POINT BBQ DINNER SERVED 6PM-8PM" names the meal (and can start
      // a second one at the same time, like "LATE NIGHT SNACKS SERVED 9PM").
      // "SERVED 6PM -- FAMILY-STYLE" has no name, so the current one stays.
      // A starred "**DESSERT SERVED 6:30PM-8:00PM" is a staff note, not a new meal.
      if (/\bserved\b/i.test(line) && !line.startsWith("*") && !/^[^\p{L}]*\p{Ll}/u.test(line) && line.split(/\s+/).length <= 10) {
        const name = line.replace(/\bserved\b.*$/i, "").trim();
        if (name) {
          startMeal(name);
          section = "";
          lastItem = null;
        }
        continue;
      }

      // Staff notes ("*16 oz cups with lids") are skipped, except add-ons
      // guests will see, like "*add soy + oat milk".
      if (line.startsWith("*")) {
        const addOn = line.match(/^\*+\s*add\s+(?!\d)(.+)$/i); // not "*ADD 1 PIZZA GLUTEN FREE"
        if (addOn) {
          lastItem = { title: addOn[1].trim(), description: "", raw: line, section: section || undefined, meal: meal || undefined };
          items.push(lastItem);
          lastItem = null;
        }
        continue;
      }

      if (isSectionHeading(line)) {
        section = cleanSectionName(line);
        lastItem = null;
        continue;
      }

      // A lowercase line under a dish is its description (and may wrap). A
      // mixed-case line counts too when it sits under a dish in capitals that
      // has no description yet; otherwise it is a dish of its own.
      const startsLowercase = /^[^\p{L}]*\p{Ll}/u.test(line);

      // A dish name that wraps: "Fruit preserves, honey," / "jersey cow butter, cream cheese".
      if (lastItem && !lastItem.description && /,$/.test(lastItem.raw) && startsLowercase) {
        lastItem.title = `${lastItem.title} ${line}`;
        lastItem.raw += `\n${line}`;
        continue;
      }

      const describesCapsDish = !!lastItem && !lastItem.description && isMostlyUppercase(lastItem.title);
      if (lastItem && !isMostlyUppercase(line) && (startsLowercase || describesCapsDish)) {
        lastItem.description = lastItem.description ? `${lastItem.description} ${line}` : line;
        lastItem.raw += `\n${line}`;
        continue;
      }

      // "CSR FRIED CHICKEN -" followed by dishes was a station heading.
      if (possibleHeading && lastItem === possibleHeading && !possibleHeading.description) {
        items.splice(items.indexOf(possibleHeading), 1);
        section = possibleHeading.title;
      }
      possibleHeading = null;

      // A "Beverages" heading inside a meal covers the drinks under it; the
      // first item that isn't a drink ("Scrambled eggs") is back to food.
      if (/beverage|drinks?\b/i.test(section) && !isBeverageItem(line) && !/\bmilk\b/i.test(line)) {
        section = "";
      }

      // "WHOLE FRUIT - BANANAS, ORANGES, APPLES" -> dish and description.
      const dashSplit = line.match(/^(.{3,}?)\s+[-–—]\s+(.{3,})$/);
      lastItem = {
        title: (dashSplit ? dashSplit[1] : line).replace(/\s*[-–—:]+$/, "").trim(),
        description: dashSplit ? dashSplit[2].trim() : "",
        raw: line,
        section: section || undefined,
        meal: meal || undefined,
      };
      items.push(lastItem);
      if (/\s[-–—]+$/.test(line)) possibleHeading = lastItem;
    }
  });

  return items;
}
