/**
 * Format profiles for uploaded menus and BEOs.
 *
 * Each catering program prints BEOs differently, so each known format gets
 * its own profile: a fingerprint that recognises it, and rules that apply
 * only to it. A document that matches no profile goes to the general menu
 * parser in app/api/menu/parse/route.ts.
 *
 * To support a new property's format, add a file here with its own
 * `isX(rawText)` fingerprint and `parseX(rawText)` rules, then list it below.
 */

import { isCrystalSpringsBeo, parseCrystalSpringsBeo } from "./crystalSpringsBeo";
import { isMontammyKitchenSheet, parseMontammyKitchenSheet } from "./montammyKitchenSheet";

export { COLUMN_MARKER, PAGE_MARKER, isCrystalSpringsBeo } from "./crystalSpringsBeo";

export type FormatItem = {
  title: string;
  description: string;
  raw: string;
  section?: string;
  meal?: string;
};

type FormatProfile = {
  name: string;
  matches: (rawText: string) => boolean;
  parse: (rawText: string) => FormatItem[];
};

const PROFILES: FormatProfile[] = [
  { name: "Crystal Springs BEO", matches: isCrystalSpringsBeo, parse: parseCrystalSpringsBeo },
  { name: "Montammy Kitchen Sheet", matches: isMontammyKitchenSheet, parse: parseMontammyKitchenSheet },
];

/** Items from the first profile that recognises the document, or null if none does (or it found nothing). */
export function parseWithFormatProfile(rawText: string): { format: string; items: FormatItem[] } | null {
  for (const profile of PROFILES) {
    if (!profile.matches(rawText)) continue;
    const items = profile.parse(rawText);
    if (items.length) return { format: profile.name, items };
  }
  return null;
}
