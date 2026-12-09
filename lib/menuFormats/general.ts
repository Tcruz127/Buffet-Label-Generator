/**
 * The general menu parser: used for any document that no format profile
 * recognises (see ./index.ts). It can't know the layout in advance, so it
 * works in three passes:
 *
 * 1. Clean each line: repair characters, drop prices, contact details,
 *    disclaimers and page furniture, split "CANNOLI • TIRAMISU".
 * 2. Work out the document's style. In "caps dishes" menus (BEOs, catering
 *    menus) dishes are in capitals with lowercase descriptions underneath, so
 *    capitals mean dishes. Otherwise capitals mean headings.
 * 3. Walk the lines: meals ("Lunch", or a package name with a per-person
 *    price), headings, dishes, and descriptions (lowercase lines, comma lists
 *    under a station, wrapped lines).
 */

import type { FormatItem } from "./index";
import { isBeverageItem } from "../menuText";

/**
 * Layout markers from the editor's PDF reader: page breaks, and the start of
 * a page's left and right columns when it has two.
 */
const PAGE_MARKER = "[[page]]";
const LEFT_MARKER = "[[left]]";
const RIGHT_MARKER = "[[right]]";
const LAYOUT_MARKERS = new Set([PAGE_MARKER, LEFT_MARKER, RIGHT_MARKER]);

/* ------------------------------------------------------------------ */
/* Vocabulary                                                          */
/* ------------------------------------------------------------------ */

/** Headings that name a meal or service: shown as groups with a tick-all box. */
const MEAL_HEADING =
  /^(breakfast|continental breakfast|brunch|lunch|luncheon|dinner|supper|reception|cocktail (hour|reception)|cocktails|hors d'?oeuvres( reception)?|passed hors d'?oeuvres|late night( snacks?)?|afternoon tea|tea service|am break|pm break|morning break|afternoon break|break|dessert reception|plated (lunch|dinner)|(lunch|dinner|breakfast|brunch) buffet|buffet (lunch|dinner|breakfast)|family style|stations|food stations|kids menu|children'?s menu)$/i;

/** Words that make up section headings ("SALADS + SIDES", "Hot Entrées"). */
const HEADING_WORDS = new Set([
  "appetizers", "appetizer", "starters", "starter", "first", "second", "third", "fourth", "fifth", "course",
  "courses", "soup", "soups", "salad", "salads", "sides", "side", "entrees", "entrée", "entrées", "entree",
  "mains", "main", "plates", "plated", "desserts", "dessert", "sweets", "sweet", "treats", "bakery", "pastries",
  "breads", "bread", "beverages", "beverage", "drinks", "bar", "raw", "cold", "hot", "station", "stations",
  "carving", "action", "chef", "attended", "displays", "display", "stationary", "passed", "hors", "d'oeuvres",
  "canapés", "canapes", "small", "bites", "snacks", "grab", "go", "items", "kids", "children's", "late", "night",
  "vegetables", "veggies", "starches", "proteins", "accompaniments", "condiments", "toppings", "enhancements",
  "selections", "selection", "options", "option", "menu", "the", "of", "and", "&", "+", "/", "seafood", "pasta",
  "pastas", "sandwiches", "wraps", "pizza", "pizzas", "cheese", "charcuterie", "board", "boards", "amuse",
  "bouche", "intermezzo", "palate", "cleanser", "to", "share", "shared", "family", "style", "buffet", "table",
  "tables", "specialty", "signature", "seasonal", "house", "fresh", "a", "la", "carte", "prix", "fixe", "tasting",
  "available", "all", "day",
]);

/** Sections of an event document that aren't food. */
const NON_FOOD_SECTION =
  /^(audio ?visual|a\/?v|av equipment|setup info.*|set ?up|room set ?up|special instructions|billing( info.*)?|payment.*|decor|florals?|entertainment|staffing|linens?|rentals?|notes?|terms.*|policies|deposits?)$/i;
/** Headings that start the food part of an event document. */
const FOOD_START = /^(food( menu)?|menu|catering menu|food & beverage|food and beverage)$/i;

const STATION_TITLE = /\b(station|bar|display|board|platter|table|carving|buffet)$/i;
const DIET_CODES = /^(V|VG|VE|GF|DF|NF|SF|EF|VEG|VEGAN)$/i;

/** Lines that are never dishes. */
const NOISE: RegExp[] = [
  /[\w.+-]+@[\w-]+\.[\w.]+/, // email
  /\b(https?:\/\/|www\.)\S+/i,
  /\b[\w-]+\.(com|net|org|co|us)\b/i, // "TheCrystalSpringsResort.com"
  /\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/, // phone
  /,\s*[A-Z]{2}\s+\d{5}\b/, // "Tenafly, NJ 07670"
  /^\d+\s+[\w.]+\s+(road|rd|street|st|avenue|ave|blvd|boulevard|drive|dr|lane|ln|way|court|ct|place|pl)\b/i,
  /^(page\s+)?\d+\s+of\s+\d+\b/i, // "Page 2 of 5", "1 of 2 Lieberman Bris"
  /^(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(st|nd|rd|th)?,?\s+\d{4}$/i,
  /^(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}$/i,
  /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+(january|february|march|april|may|june|july|august|september|october|november|december)/i,
  /^\d{1,2}\/\d{1,2}\/\d{2,4}\b/,
  /^(created|updated|printed|prepared( by| for)?|revised|date|time|guests?|guest count|attendance|room|location|venue|account|contact|client|host|email|phone|fax|address|sales manager|event manager|event coordinator|coordinator|booked by|folio|beo|event( name| type| date)?|on-site contact|planner)\s*#?:/i,
  /^qty$/i,
  /\b\d+(\.\d{2})?\s*ea\.?$/i,
  /^(?=(?:\S+\s+){11,})(?=.*[.!?]\s+\p{Lu}).*$/u, // a long, multi-sentence note
  /^(?=(?:\S+\s+){9,}).*\.$/u, // a long sentence ending in a full stop
  /^(choice of|choose|select|pick)( (one|two|three|\d+))?( of the following)?:?$/i,
  /^(welcome|thank you|enjoy|bon app[ée]tit|cheers)!?$/i,
  /^[^\p{L}]+$/u, // no letters at all
  /\b(per person|per guest|per dozen|per piece|per gallon|per hour|pp)\b.*$/i,
  /^\$?\d+(\.\d{2})?\s*(\+\+|pp)?$/i,
  /\b(subject to|service charge|gratuity|administrative (fee|charge)|sales tax|consuming raw|undercooked|food ?borne|please (inform|notify|advise|let)|minimum of \d+|is required|are included|not included|guarantee|prices? (are|subject))/i,
];

/** Charges and staff on quantity lines: "1 Chef Attendant for Omelet Station". */
const ADMIN_LINE = /\b(minimum|attendants?|bartenders?|servers?|fees?|charges?|labor|rental|captains?|chefs? fee|cake cutting)\b/i;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function letters(line: string) {
  return line.replace(/[^\p{L}]/gu, "");
}

function isCaps(line: string): boolean {
  const l = letters(line);
  return l.length >= 2 && l.replace(/[^\p{Lu}]/gu, "").length / l.length > 0.8;
}

const startsLowercase = (line: string) => /^[^\p{L}]*\p{Ll}/u.test(line);

function words(line: string): string[] {
  return line.toLowerCase().replace(/[:]/g, "").split(/\s+/).filter(Boolean);
}

function isHeadingVocabulary(line: string): boolean {
  const w = words(line);
  return w.length > 0 && w.length <= 8 && w.some((x) => /\p{L}/u.test(x)) && w.every((x) => HEADING_WORDS.has(x));
}

/** "S W E E T S" -> "SWEETS", "ENTR É ES" -> "ENTRÉES". */
function repairSplitWords(line: string): string {
  let out = line;
  const singles = out.split(" ").filter((t) => /^\p{L}$/u.test(t)).length;
  if (singles >= 4) out = out.replace(/(?<=\b\p{L}) (?=\p{L}\b)/gu, "");
  // An accented capital stranded between letters: "ENTR É ES", "NI Ç OISE", "jalape Ñ o".
  return out.replace(/(\p{L}) ([À-ÖØ-Þ]) (\p{L})/gu, (_m, a: string, b: string, c: string) =>
    a + (a === a.toLowerCase() ? b.toLowerCase() : b) + c
  );
}

/** Trailing diet codes: "KALE COBB SALAD   V + GF" -> "KALE COBB SALAD (V, GF)". */
function normalizeDietCodes(line: string): string {
  const match = line.match(/^(.*?\p{L}.*?)\s{1,}((?:(?:V|VG|VE|GF|DF|NF|SF|EF|VEG|VEGAN)\s*(?:[+,/&]|and)?\s*)+)$/iu);
  if (!match) return line;
  const codes = match[2].split(/[\s+,/&]+|and/i).filter((c) => DIET_CODES.test(c));
  if (!codes.length || match[1].trim().split(/\s+/).length < 2) return line;
  return `${match[1].trim()} (${codes.map((c) => c.toUpperCase()).join(", ")})`;
}

/** Removes prices and choose-counts: "Burrata ........ $16", "PASTA   Choose One". */
function stripPricesAndCounts(line: string): string {
  return line
    .replace(/\s*\.{2,}\s*\$?\s*\d+(\.\d{2})?\s*$/, "")
    .replace(/\s*\|\s*\$?\s*\d+(\.\d{2})?\s*$/, "") // "| 18"
    .replace(/\s*\|?\s*\$\s*\d+(\.\d{2})?(\s*(\+\+|pp|per person))?\s*$/i, "")
    .replace(/\s+\d{1,3}\.\d{2}(\s*(\+\+|pp|per (person|guest|dozen|piece)))?\s*$/i, "")
    .replace(/\s+(choose|select|pick)\s+(one|two|three|four|five|\d+)\b.*$/i, "")
    .replace(/\s*[–—-]\s*$/, "")
    .trim();
}

type Line = {
  text: string;
  bulleted: boolean;
  /** Came from an inline list ("CANNOLI • TIRAMISU"); such dishes take no description. */
  fromList?: boolean;
  /** Had "Choose Two" after it, which marks a heading. */
  hadChooseCount?: boolean;
  /** Always a dish of its own, never a description ("*add soy + oat milk"). */
  standalone?: boolean;
  /** A day marker ("Sun 4/26") found in an event document's header or schedule. */
  day?: string;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** "Sun 4/26" from "Event Date: Sunday, April 26, 2026" or a schedule row "4/26/2026 6:00PM…". */
function readDay(text: string): string | null {
  const numeric = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  const named = text.match(/event date:\s*(?:\w+,?\s+)?([a-z]+)\s+(\d{1,2}),?\s+(\d{4})/i);
  let date: Date | null = null;
  if (numeric) date = new Date(Number(numeric[3]), Number(numeric[1]) - 1, Number(numeric[2]));
  else if (named && MONTHS.includes(named[1].toLowerCase())) {
    date = new Date(Number(named[3]), MONTHS.indexOf(named[1].toLowerCase()), Number(named[2]));
  }
  return date && !isNaN(date.getTime()) ? `${WEEKDAYS[date.getDay()]} ${date.getMonth() + 1}/${date.getDate()}` : null;
}

/** Pass 1: one entry per meaningful line. */
function cleanLines(rawText: string): Line[] {
  const result: Line[] = [];
  for (const rawLine of rawText.split("\n")) {
    if (LAYOUT_MARKERS.has(rawLine.trim())) {
      result.push({ text: rawLine.trim(), bulleted: false });
      continue;
    }
    // Staff notes ("*16 oz cups with lids") are skipped, except add-ons
    // guests will see: "*add soy + oat milk" becomes "soy + oat milk".
    if (/^\*(?!\*)/.test(rawLine.trim())) {
      const addOn = rawLine.trim().match(/^\*\s*add\s+(?!\d)(.+)$/i);
      if (addOn) result.push({ text: addOn[1].trim(), bulleted: true, standalone: true });
      continue;
    }
    let text = repairSplitWords(rawLine.replace(/\t/g, " ").replace(/ /g, " ").trim());
    if (!text) continue;

    const bullet = text.match(/^([•·●▪◦‣*–—-]|\d{1,2}[.)])\s+/);
    if (bullet && !/^\d+\s+of\b/i.test(text)) text = text.slice(bullet[0].length);
    // "*** MINI FRITATA/MINI QUICHES****" is a dish the planner highlighted,
    // so it's treated like a bulleted dish (never a heading).
    const starred = /^\*{2,}.*\*{2,}$/.test(text);
    text = text.replace(/^\*+\s*|\s*\*+$/g, "").trim();

    // Wide gaps separate a dish from its diet codes or price: "KALE COBB SALAD   V".
    const hadChooseCount = /\s(choose|select|pick)\s+(one|two|three|four|five|\d+)\b/i.test(text);
    text = normalizeDietCodes(stripPricesAndCounts(text.replace(/\s{3,}(?=(?:V|VG|GF|DF|NF|VEGAN)\b)/g, "   ")));
    text = text.replace(/\s{2,}/g, " ").trim();
    if (!text) continue;

    // "CANNOLI • TIRAMISU" lists dishes; "pico de gallo • roasted corn" is a description.
    if (/\s[•·●|]\s/.test(text)) {
      const parts = text.split(/\s*[•·●|]\s*/).map((p) => p.trim()).filter(Boolean);
      if (parts.length > 1 && parts.every(isCaps)) {
        for (const part of parts) result.push({ text: part, bulleted: true, fromList: true });
        continue;
      }
      if (parts.length > 1 && parts.every(startsLowercase)) text = parts.join(", ");
    }

    result.push({ text, bulleted: !!bullet || starred, hadChooseCount, standalone: starred });
  }
  return result;
}

/** A line from an event document's header box: "Booked By: Linda Alloco", "Folio #: 1002826". */
const HEADER_BOX_LINE =
  /\b(account|contact|phone|fax|e-?mail|address|booked by|co-?ordinator|sales manager|event manager|folio\s*#|beo name|beo\s*#|event (location|date|name|type)|room rental|guest count|planner)\s*:|^beo\s*#|\bpage \d+ of \d+\b|^date\s+time\s+room|^\d{1,2}\/\d{1,2}\/\d{2,4}\b/i;

/**
 * Event documents: keep only the food. Each page's header box is skipped
 * (everything up to its last "Label:" line), and when the document has a
 * FOOD / MENU heading, reading starts there and stops at non-food sections
 * like AUDIO VISUAL until the next page or food heading.
 */
function foodPart(lines: Line[]): Line[] {
  // Split into pages, and each page into its parts: "main" (the full-width
  // part, or the whole page), then "left" and "right" columns if marked.
  type Part = { side: "main" | "left" | "right"; lines: Line[] };
  const pages: Part[][] = [[{ side: "main", lines: [] }]];
  for (const line of lines) {
    if (line.text === PAGE_MARKER) pages.push([{ side: "main", lines: [] }]);
    else if (line.text === LEFT_MARKER) pages[pages.length - 1].push({ side: "left", lines: [] });
    else if (line.text === RIGHT_MARKER) pages[pages.length - 1].push({ side: "right", lines: [] });
    else pages[pages.length - 1].at(-1)!.lines.push(line);
  }
  const isFoodStart = (l: Line) => FOOD_START.test(l.text.replace(/:$/, ""));
  const hasFoodStart = lines.some(isFoodStart);

  // Whether each column is inside the food. A column continues from the same
  // column on the page before (the food menu runs down the left; AUDIO VISUAL
  // down the right). The full-width part follows the left column.
  const state = { left: !hasFoodStart, right: !hasFoodStart };
  const out: Line[] = [];
  for (const page of pages) {
    // Skip the page's header box: everything up to its last "Label:" line.
    const flat = page.flatMap((part) => part.lines);
    let headerEnd = 0;
    for (let i = 0; i < Math.min(flat.length, 24); i++) if (HEADER_BOX_LINE.test(flat[i].text)) headerEnd = i + 1;
    const skip = new Set(flat.slice(0, headerEnd));

    for (const part of page) {
      const side = part.side === "right" ? "right" : "left";
      for (const line of part.lines) {
        // Keep the day, even from lines that are otherwise skipped.
        const day = readDay(line.text);
        if (day && out.at(-1)?.day !== day) out.push({ text: "", bulleted: false, day });
        if (skip.has(line)) continue;
        const bare = line.text.replace(/:$/, "");
        if (NON_FOOD_SECTION.test(bare)) state[side] = false;
        else if (isFoodStart(line)) state[side] = true;
        else if (state[side] && !HEADER_BOX_LINE.test(line.text)) out.push(line);
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Pass 3: structure                                                   */
/* ------------------------------------------------------------------ */

function splitOneLine(text: string, capsDishes: boolean): { title: string; description: string } {
  // "HERB ROASTED CHICKEN lemon, thyme" — capitals, then lowercase.
  const capsThenLower = text.match(/^([\p{Lu}0-9&+/'().,\- ]{3,}?)\s+(\p{Ll}.*)$/u);
  // ("PROTEIN DRINK 42 gram" is a unit, not a description.)
  if (capsThenLower && isCaps(capsThenLower[1]) && !/^(grams?|g|oz|ounces?|lbs?|ml|each|pcs?|pieces?)\b/i.test(capsThenLower[2])) {
    return { title: capsThenLower[1], description: capsThenLower[2] };
  }

  // "Name | desc", "Name – desc", "Name -- desc"
  const separated = text.match(/^(.{3,60}?)\s+(?:\||[–—]|-{1,2})\s+(.{3,})$/);
  if (separated) return { title: separated[1], description: separated[2] };

  // "Caesar Salad: romaine, croutons"
  const colon = text.match(/^([^:]{3,40}):\s+(.{3,})$/);
  if (colon && colon[1].split(/\s+/).length <= 6) return { title: colon[1], description: colon[2] };

  // "Caesar Salad, romaine, parmesan" — split only when lowercase follows the
  // comma, so "Sliced Onions, Tomatoes and Capers" stays one dish.
  const comma = text.match(/^([^,]{3,45}),\s+(\p{Ll}.*)$/u);
  if (comma && !capsDishes) return { title: comma[1], description: comma[2] };

  return { title: text, description: "" };
}

/** A heading or meal line, judged without context (used to find the title block). */
function looksLikeHeading(text: string): boolean {
  const bare = text.replace(/:$/, "").trim();
  return MEAL_HEADING.test(bare) || isHeadingVocabulary(bare) || (/:$/.test(text) && bare.split(/\s+/).length <= 5);
}

export function parseGeneralMenu(rawText: string): FormatItem[] {
  let lines = foodPart(cleanLines(rawText)).filter(
    (line) => !NOISE.some((pattern) => pattern.test(line.text)) || /\bper person\b/i.test(line.text)
  );

  // A price column: several lines ending in a bare number ("Truffle Fries 9").
  const bareNumberEnding = /(\p{L}[^\d]*?)\s+\$?\d{1,3}(\.\d{2})?$/u;
  if (lines.filter((l) => bareNumberEnding.test(l.text)).length >= 2) {
    lines = lines.map((l) => ({ ...l, text: l.text.replace(/\s+\$?\d{1,3}(\.\d{2})?$/, "") }));
  }

  // A short title block above the first heading ("The Oak Room", "Smith &
  // Jones Wedding") names the menu or event, not dishes.
  const isPackagePrice = (text: string) => /^\$?\s*\d+(\.\d{2})?\s*(per person|pp|per guest|\+\+)/i.test(text);
  const firstHeading = lines.findIndex(
    (l, i) => looksLikeHeading(l.text) || l.hadChooseCount || isPackagePrice(lines[i + 1]?.text ?? "")
  );
  if (firstHeading > 0 && firstHeading <= 4) lines = lines.slice(firstHeading);

  // A package name sits right above its per-person price: "italian market" / "50.00 per person".
  const isPriceLine = (text: string) => /^\$?\s*\d+(\.\d{2})?\s*(per person|pp|per guest|\+\+)/i.test(text);

  // Pass 2: the document's style. Capitals followed by a lowercase line, often.
  let capsWithLowerBelow = 0;
  let titleWithLowerBelow = 0;
  for (let i = 0; i < lines.length - 1; i++) {
    if (!startsLowercase(lines[i + 1].text)) continue;
    if (isCaps(lines[i].text)) capsWithLowerBelow++;
    else if (!startsLowercase(lines[i].text)) titleWithLowerBelow++;
  }
  const capsDishes = capsWithLowerBelow >= 2 && capsWithLowerBelow >= titleWithLowerBelow;

  const items: FormatItem[] = [];
  let meal = "";
  let section = "";
  // Typed this way so TypeScript doesn't narrow it to null (pushItem assigns it).
  let lastItem = null as FormatItem | null;
  let lastFromList = false;
  let awaitingServedName = false;
  /** A heading guessed from capitals; decided by what follows. */
  let guessedHeading: { text: string; previousSection: string; underHeading: boolean } | null = null;
  /** True right after a heading, until the first dish under it. */
  let underHeading = false;

  const pushItem = (title: string, description: string, raw: string) => {
    lastItem = {
      title: title.replace(/\s*[&+,]$/, "").trim(), // "Fingerling Potato Salad +"
      description: description.trim(),
      raw,
      section: section || undefined,
      meal: meal || undefined,
    };
    items.push(lastItem);
  };
  // A guessed heading with no dishes under it was a dish in capitals
  // ("Desserts" / "CHOCOLATE MOUSSE" / "KEY LIME PIE") when it sat right under
  // a heading; after other dishes it was a stray title ("VALLEY BANK").
  const settleGuessedHeading = (dishFollows: boolean) => {
    if (guessedHeading && !dishFollows) {
      section = guessedHeading.previousSection;
      if (guessedHeading.underHeading) pushItem(guessedHeading.text, "", guessedHeading.text);
    }
    guessedHeading = null;
  };

  // Days go into meal names only when the document covers several days.
  const multipleDays = new Set(lines.flatMap((l) => (l.day ? [l.day] : []))).size > 1;
  let day = "";
  let mealTime = "";
  const mealLabel = (name: string) =>
    [name, multipleDays ? day : "", mealTime].filter(Boolean).join(" · ");
  /** Set by a "15 @ $58.00 per serving" line: what follows (package notes) isn't food. */
  let mealClosed = false;
  /** Set by a long time line, whose short remainder may wrap onto the next line. */
  let timeLineWrapped = false;

  for (let i = 0; i < lines.length; i++) {
    const { text } = lines[i];
    const next = lines[i + 1]?.text ?? "";

    if (lines[i].day) {
      day = lines[i].day!;
      continue;
    }
    if (isPriceLine(text)) continue;
    if (/^\d+\s*@\s*\$?\s*[\d.,]/.test(text) || /^\d+\s+servings?$/i.test(text) || /per serving$/i.test(text)) {
      mealClosed = true;
      lastItem = null;
      continue;
    }
    if (timeLineWrapped) {
      timeLineWrapped = false;
      if (!isCaps(text) && text.split(/\s+/).length <= 3) continue;
    }

    // Quantity lines: charges are skipped, "24 Mini Crab Cakes" keeps the dish.
    const qty = text.match(/^(\d+)\s+(\p{L}.+)$/u);
    if (qty && ADMIN_LINE.test(qty[2])) continue;
    const line = qty && !/^\d+\s*(oz|gram|g|lb|inch|in|pc|piece)\b/i.test(text) ? qty[2] : text;

    // "or" between choices.
    if (/^-*\s*or\s*-*$/i.test(line)) continue;

    const bare = line.replace(/:$/, "").trim();

    // Event schedules: a line led by a time ("At 6:00PM in the Terrace…",
    // "11:30 AM Lunch") starts a meal; its name may follow on a "SERVED" line.
    const timeLed = bare.match(/^(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?\b[\s,\-–—]*(.*)$/i);
    if (timeLed) {
      settleGuessedHeading(false);
      mealTime = `${Number(timeLed[1])}:${timeLed[2] ?? "00"} ${timeLed[3].toUpperCase()}M`;
      const rest = timeLed[4].replace(/^in the\b.*$/i, "").replace(/\bserved\b.*$/i, "").trim();
      meal = mealLabel(rest && rest.split(/\s+/).length <= 5 ? rest : "");
      section = "";
      lastItem = null;
      underHeading = true;
      awaitingServedName = true;
      mealClosed = false;
      timeLineWrapped = bare.length >= 55;
      continue;
    }
    if (mealClosed) continue;

    // "HIGH POINT BBQ DINNER SERVED 6PM-8PM" names the current meal.
    const served = bare.match(/^(.{3,60}?)\s+served\b/i);
    if (served && !startsLowercase(bare) && (awaitingServedName || isCaps(bare))) {
      meal = mealLabel(served[1]);
      awaitingServedName = false;
      section = "";
      lastItem = null;
      underHeading = true;
      continue;
    }
    awaitingServedName = false;

    // Meals: "LUNCH", "Cocktail Hour", or a package name above its price.
    if (MEAL_HEADING.test(bare) || (isPriceLine(next) && bare.split(/\s+/).length <= 6)) {
      settleGuessedHeading(false);
      meal = bare;
      section = "";
      lastItem = null;
      underHeading = true;
      continue;
    }

    // Known headings and short lines ending in a colon ("Taco Bar:").
    // ...plus "SANDWICH SHOP Choose Three", and in capitals menus a Bar or
    // Station line with dishes in capitals under it ("TACO BAR").
    const stationOverDishes =
      capsDishes && isCaps(line) && STATION_TITLE.test(bare) && isCaps(next) && !startsLowercase(next);
    if (
      isHeadingVocabulary(bare) ||
      lines[i].hadChooseCount ||
      stationOverDishes ||
      (/:$/.test(line) && bare.split(/\s+/).length <= 5)
    ) {
      settleGuessedHeading(false);
      section = bare;
      lastItem = null;
      underHeading = true;
      continue;
    }

    // Descriptions.
    const last = lastFromList || lines[i].standalone ? null : lastItem;
    if (last) {
      // A wrapped dish name: "Fruit preserves, honey," / "jersey cow butter".
      if (!last.description && /(,|\band|&|\bwith)$/i.test(last.title) && startsLowercase(line)) {
        last.title = `${last.title} ${line}`;
        continue;
      }
      // A wrapped description.
      if (last.description && /(,|\band|&|\bwith|\bor)$/i.test(last.description)) {
        last.description = `${last.description} ${line}`;
        continue;
      }
      const lower = startsLowercase(line);
      const underCapsDish = capsDishes && !isCaps(line) && isCaps(last.title) && !last.description;
      const listUnderStation =
        !last.description && line.includes(",") && !isCaps(line) &&
        (STATION_TITLE.test(last.title) || line.split(/,|\band\b/i).filter((p) => p.trim()).length >= 4);
      if (lower || underCapsDish || listUnderStation || /^(served with|with|topped with|accompanied by)\b/i.test(line)) {
        last.description = last.description ? `${last.description} ${line}` : line;
        continue;
      }
    }

    // A short lowercase line with no dish above it ("lunch buffets") is a
    // heading; a longer one is a stray note.
    if (!lastItem && startsLowercase(line) && !lines[i].standalone) {
      if (line.split(/\s+/).length <= 4) {
        settleGuessedHeading(false);
        section = line;
      }
      continue;
    }

    // Capitals in a menu where dishes aren't in capitals: probably a heading.
    if (!capsDishes && isCaps(line) && line.split(/\s+/).length <= 5 && !lines[i].bulleted) {
      settleGuessedHeading(false);
      guessedHeading = { text: line, previousSection: section, underHeading };
      section = line;
      lastItem = null;
      continue;
    }

    settleGuessedHeading(true);
    // A "Beverages" heading covers the drinks under it; the first item that
    // isn't a drink ("Scrambled eggs") is back to food.
    if (/beverage|drinks?\b/i.test(section) && !isBeverageItem(line) && !/\bmilk\b/i.test(line)) section = "";
    const { title, description } = splitOneLine(line, capsDishes);
    pushItem(title, description, text);
    lastFromList = !!lines[i].fromList;
    underHeading = false;
  }
  settleGuessedHeading(false);

  return items;
}
