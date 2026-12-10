import {
  BADGES,
  DEFAULT_TEXT_SIZES,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  defaultContentFor,
  newId,
  type Badge,
  type MenuBlock,
  type MenuItem,
  type TavernPageContent,
  type TextSizes,
} from "./content";

/**
 * Cleans content coming from the browser before it's saved: known fields
 * only, strings only, sensible lengths. Anything malformed falls back to the
 * template's default rather than failing the save.
 */
const str = (v: unknown, max = 400) => (typeof v === "string" ? v.slice(0, max) : "");

function cleanItem(raw: unknown): MenuItem {
  const r = (raw ?? {}) as Record<string, unknown>;
  const badges = Array.isArray(r.badges) ? (r.badges.filter((b) => BADGES.includes(b as Badge)) as Badge[]) : [];
  return {
    id: str(r.id, 60) || newId("i"),
    name: str(r.name, 120),
    price: str(r.price, 40),
    description: str(r.description, 400),
    badges: Array.from(new Set(badges)),
  };
}

function cleanBlocks(raw: unknown): MenuBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 40).map((b) => {
    const r = (b ?? {}) as Record<string, unknown>;
    if (r.kind === "divider") return { id: str(r.id, 60) || newId("d"), kind: "divider" as const };
    return {
      id: str(r.id, 60) || newId("s"),
      kind: "section" as const,
      title: str(r.title, 120),
      headingStyle: r.headingStyle === "flourish" ? ("flourish" as const) : ("stacked" as const),
      subtitle: str(r.subtitle, 120),
      note: str(r.note, 200),
      items: Array.isArray(r.items) ? r.items.slice(0, 60).map(cleanItem) : [],
    };
  });
}

function cleanSizes(raw: unknown): TextSizes {
  const r = (raw ?? {}) as Record<string, unknown>;
  const size = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, v)) : fallback;
  return {
    name: size(r.name, DEFAULT_TEXT_SIZES.name),
    description: size(r.description, DEFAULT_TEXT_SIZES.description),
    heading: size(r.heading, DEFAULT_TEXT_SIZES.heading),
  };
}

export function cleanContent(raw: unknown, template: string): TavernPageContent {
  const fallback = defaultContentFor(template);
  if (!raw || typeof raw !== "object") return fallback;
  const r = raw as Record<string, unknown>;
  const sides = (r.sides ?? {}) as Record<string, unknown>;
  const legend = (r.legend ?? {}) as Record<string, unknown>;
  return {
    sizes: cleanSizes(r.sizes),
    title: str(r.title, 60) || fallback.title,
    left: cleanBlocks(r.left),
    right: cleanBlocks(r.right),
    sides: {
      title: str(sides.title, 40),
      left: Array.isArray(sides.left) ? sides.left.slice(0, 12).map(cleanItem) : [],
      right: Array.isArray(sides.right) ? sides.right.slice(0, 12).map(cleanItem) : [],
    },
    legend: {
      V: str(legend.V, 60) || fallback.legend.V,
      GF: str(legend.GF, 60) || fallback.legend.GF,
      S: str(legend.S, 60) || fallback.legend.S,
      N: str(legend.N, 60) || fallback.legend.N,
    },
    allergyNote: str(r.allergyNote, 200),
    feeNote: str(r.feeNote, 200),
  };
}
