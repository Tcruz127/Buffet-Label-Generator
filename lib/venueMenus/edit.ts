/**
 * Editing operations on a Tavern menu. Each finds its target by id, wherever
 * it lives (left column, right column or the Sides band), and returns a new
 * copy of the content, so undo/redo can keep earlier copies.
 */

import { newId, type Badge, type MenuBlock, type MenuItem, type MenuSection, type TavernPageContent } from "./content";

type Column = "left" | "right";
const COLUMNS: Column[] = ["left", "right"];

export const blankItem = (): MenuItem => ({ id: newId("i"), name: "New Dish", price: "", description: "", badges: [] });

export const blankSection = (): MenuSection => ({
  id: newId("s"),
  kind: "section",
  title: "NEW SECTION",
  headingStyle: "stacked",
  subtitle: "",
  note: "",
  items: [blankItem()],
});

/** Applies `fn` to every item list on the page (section dishes and both Sides lists). */
function mapItemLists(content: TavernPageContent, fn: (items: MenuItem[]) => MenuItem[]): TavernPageContent {
  const mapBlocks = (blocks: MenuBlock[]) =>
    blocks.map((b) => (b.kind === "section" ? { ...b, items: fn(b.items) } : b));
  return {
    ...content,
    left: mapBlocks(content.left),
    right: mapBlocks(content.right),
    sides: { ...content.sides, left: fn(content.sides.left), right: fn(content.sides.right) },
  };
}

function mapBlockLists(content: TavernPageContent, fn: (blocks: MenuBlock[]) => MenuBlock[]): TavernPageContent {
  return { ...content, left: fn(content.left), right: fn(content.right) };
}

function moveInList<T extends { id: string }>(list: T[], id: string, delta: number): T[] {
  const i = list.findIndex((x) => x.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function updateItem(content: TavernPageContent, id: string, patch: Partial<MenuItem>): TavernPageContent {
  return mapItemLists(content, (items) => items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
}

export function toggleBadge(content: TavernPageContent, id: string, badge: Badge): TavernPageContent {
  return mapItemLists(content, (items) =>
    items.map((it) =>
      it.id !== id ? it : { ...it, badges: it.badges.includes(badge) ? it.badges.filter((b) => b !== badge) : [...it.badges, badge] }
    )
  );
}

export function moveItem(content: TavernPageContent, id: string, delta: number): TavernPageContent {
  return mapItemLists(content, (items) => moveInList(items, id, delta));
}

export function removeItem(content: TavernPageContent, id: string): TavernPageContent {
  return mapItemLists(content, (items) => items.filter((it) => it.id !== id));
}

/** Adds a new dish after `id` and returns its id, so it can be selected. */
export function addItemAfter(content: TavernPageContent, id: string): [TavernPageContent, string] {
  const item = blankItem();
  const next = mapItemLists(content, (items) => {
    const i = items.findIndex((it) => it.id === id);
    return i < 0 ? items : [...items.slice(0, i + 1), item, ...items.slice(i + 1)];
  });
  return [next, item.id];
}

/** Adds a dish to the end of a section, or of a Sides list ("sides-left" / "sides-right"). */
export function addItemTo(content: TavernPageContent, target: string): [TavernPageContent, string] {
  const item = blankItem();
  if (target === "sides-left" || target === "sides-right") {
    const key = target === "sides-left" ? "left" : "right";
    return [{ ...content, sides: { ...content.sides, [key]: [...content.sides[key], item] } }, item.id];
  }
  return [
    mapBlockLists(content, (blocks) => blocks.map((b) => (b.kind === "section" && b.id === target ? { ...b, items: [...b.items, item] } : b))),
    item.id,
  ];
}

export function updateSection(content: TavernPageContent, id: string, patch: Partial<MenuSection>): TavernPageContent {
  return mapBlockLists(content, (blocks) => blocks.map((b) => (b.kind === "section" && b.id === id ? { ...b, ...patch } : b)));
}

export function moveBlock(content: TavernPageContent, id: string, delta: number): TavernPageContent {
  return mapBlockLists(content, (blocks) => moveInList(blocks, id, delta));
}

export function removeBlock(content: TavernPageContent, id: string): TavernPageContent {
  return mapBlockLists(content, (blocks) => blocks.filter((b) => b.id !== id));
}

/** Inserts a new section or divider after block `id`, or at the end of an empty column ("column-left"/"column-right"). */
export function addBlockAfter(content: TavernPageContent, id: string, kind: "section" | "divider"): [TavernPageContent, string] {
  const block: MenuBlock = kind === "section" ? blankSection() : { id: newId("d"), kind: "divider" };
  for (const column of COLUMNS) {
    if (id === `column-${column}`) return [{ ...content, [column]: [...content[column], block] }, block.id];
  }
  return [
    mapBlockLists(content, (blocks) => {
      const i = blocks.findIndex((b) => b.id === id);
      return i < 0 ? blocks : [...blocks.slice(0, i + 1), block, ...blocks.slice(i + 1)];
    }),
    block.id,
  ];
}

/** Moves a section or divider to the other column (to the end). */
export function moveBlockToOtherColumn(content: TavernPageContent, id: string): TavernPageContent {
  for (const column of COLUMNS) {
    const block = content[column].find((b) => b.id === id);
    if (block) {
      const other: Column = column === "left" ? "right" : "left";
      return { ...content, [column]: content[column].filter((b) => b.id !== id), [other]: [...content[other], block] };
    }
  }
  return content;
}

export type FindResult =
  | { kind: "item"; item: MenuItem; inSides: boolean }
  | { kind: "section"; section: MenuSection; column: Column }
  | { kind: "divider"; column: Column }
  | null;

export function findById(content: TavernPageContent, id: string): FindResult {
  for (const column of COLUMNS) {
    for (const b of content[column]) {
      if (b.id === id) return b.kind === "section" ? { kind: "section", section: b, column } : { kind: "divider", column };
      if (b.kind === "section") {
        const item = b.items.find((it) => it.id === id);
        if (item) return { kind: "item", item, inSides: false };
      }
    }
  }
  const side = [...content.sides.left, ...content.sides.right].find((it) => it.id === id);
  return side ? { kind: "item", item: side, inSides: true } : null;
}
