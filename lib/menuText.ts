/**
 * Text clean-up for dishes imported from uploaded menus.
 */

/** Small words kept lowercase inside a title ("Chicken with Lemon"). */
const SMALL_WORDS = new Set([
  "a", "an", "and", "as", "at", "but", "by", "for", "in", "of", "on", "or", "the", "to", "with", "w/",
  "de", "du", "la", "le", "en", "au", "aux",
]);

/** Kept in capitals. */
const ACRONYMS = new Set(["BBQ", "BLT", "GF", "NF", "DF", "VG", "NY", "USA", "IPA", "PB&J", "XO", "AM", "PM", "CSR"]);

function capitalizeSegment(segment: string, lowercaseIfSmall: boolean): string {
  const letters = segment.replace(/[^\p{L}&]/gu, "");
  if (letters && ACRONYMS.has(letters.toUpperCase())) return segment.toUpperCase();

  const lower = segment.toLocaleLowerCase();
  if (lowercaseIfSmall && SMALL_WORDS.has(lower.replace(/[^\p{L}/]/gu, ""))) return lower;

  // Capitalise the first letter, skipping leading punctuation like "(".
  return lower.replace(/\p{L}/u, (c) => c.toLocaleUpperCase());
}

/**
 * Title Case: "WHOLE GRAIN VINAIGRETTE, BACON" -> "Whole Grain Vinaigrette, Bacon".
 * Small words stay lowercase except at the start, common acronyms (BBQ, GF)
 * stay in capitals, and accented letters are handled.
 */
export function toTitleCase(value: string): string {
  let wordIndex = 0;
  return value
    .split(/(\s+)/)
    .map((part) => {
      if (!part || /^\s+$/.test(part)) return part;
      const isFirstWord = wordIndex++ === 0;
      return part
        .split(/([/-])/)
        .map((segment, i) => (segment === "/" || segment === "-" ? segment : capitalizeSegment(segment, !isFirstWord && i === 0)))
        .join("");
    })
    .join("");
}

/** "COOKIES + BROWNIES" -> "COOKIES & BROWNIES". */
export function plusToAmpersand(value: string): string {
  return value.replace(/\s*\+\s*/g, " & ").replace(/\s{2,}/g, " ").trim();
}

const CP1252_FIXES: Array<[RegExp, string]> = [
  [/â€“/g, "–"],
  [/â€”/g, "—"],
  [/â€™/g, "’"],
  [/â€˜/g, "‘"],
  [/â€œ/g, "“"],
  [/â€[\u009d”]/g, "”"],
  [/â€¢/g, "•"],
];

/**
 * Repairs text that was saved as UTF-8 but read as Latin-1, which turns
 * "crème" into "crÃ¨me" and "jalapeño" into "jalapeÃ±o".
 */
export function fixMojibake(value: string): string {
  let out = value;
  for (const [pattern, replacement] of CP1252_FIXES) out = out.replace(pattern, replacement);
  // A two-byte UTF-8 letter read as Windows-1252: the lead byte shows as
  // Â–ß and the second byte as either a Latin-1 symbol or a Windows-1252
  // one ("jalapeÃ‘o" is "jalapeño", where ‘ stands for byte 0x91).
  return out.replace(/[Â-ß][\u0080-¿ŒœŠšŸŽžƒˆ˜–—‘-„†-•…‰‹›€™]/g, (pair) => {
    const second = CP1252_BYTES.get(pair[1]) ?? pair.charCodeAt(1);
    return String.fromCharCode(((pair.charCodeAt(0) & 0x1f) << 6) | (second & 0x3f));
  });
}

/** Windows-1252 characters for bytes 0x80–0x9F, back to their byte values. */
const CP1252_BYTES = new Map<string, number>(
  Object.entries({
    "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a,
    "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97,
    "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f,
  })
);

/** The final form of any imported text: repaired, "+" as "&", in Title Case. */
export function formatMenuText(value: string): string {
  const repaired = fixMojibake(value)
    // "fontina » tallegio » truffle" -> "fontina, tallegio, truffle"
    .replace(/\s*[»|]\s*/g, ", ")
    .replace(/^,\s*|,\s*$/g, "");
  return toTitleCase(plusToAmpersand(repaired));
}

/** Beverage and grab-and-go groups start unticked in the import list. */
export function isUntickedByDefault(...groupNames: Array<string | undefined>): boolean {
  return groupNames.some((name) => !!name && /beverage|drinks?\b|coffee|grab\s*(&|\+|and)?\s*go/i.test(name));
}

/** Drinks listed among the food ("Water Station", "Sodas and Seltzers") also start unticked. */
export function isBeverageItem(title: string): boolean {
  return (
    /\b(water|sodas?|seltzers?|juices?|coffee|decaf|teas?|lemonade|espresso|beverages?|beers?|wines?|cocktails?|mocktails?|soft drinks|sangria|prosecco|champagne)\b/i.test(title) &&
    !/\b(sandwich(es)?|cakes?|cookies?|chocolate|cream|crème|creme|pot de|mousse|tiramisu|panna cotta|gelato|granita|crusted|cured|smoked|braised|brined|glazed|rubbed)\b/i.test(title)
  );
}
