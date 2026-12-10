"use client";

import {
  Fragment,
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { Badge, MenuBlock, MenuItem, MenuSection, TavernPageContent } from "@/lib/venueMenus/content";
import TavernArt from "./TavernArt";
import { tavernBook, tavernCondensed } from "./fonts";

/*
 * The Crystal Tavern "Supper" page (11 × 17 in), rebuilt from the original
 * Illustrator file. All positions are in points, measured from the PDF:
 * page 792 × 1223.22 pt, columns centred at 226.5 pt and 559.9 pt, the Sides
 * band at 1015 pt and the allergen footer at 1144 pt.
 *
 * With an `edit` API the page is editable in place: click any text to change
 * it (committed when you click away), click a dish or heading to select it.
 * Without one (printing), it's the plain page.
 */

const INK = "#231f20";
const PAPER = "#fdfbf5";

const PAGE_W = 792;
const PAGE_H = 1223.22;

const COLUMN_TOP = 141;
const COLUMN_BOTTOM = 1000;
const LEFT_COLUMN = { center: 226.5, width: 296 };
const RIGHT_COLUMN = { center: 559.9, width: 326 };

const book: CSSProperties = { fontFamily: "var(--tavern-book), Georgia, serif", fontWeight: 400 };
const condensed: CSSProperties = {
  fontFamily: "var(--tavern-condensed), Georgia, serif",
  fontWeight: 700,
  fontVariationSettings: "'wdth' 62.5",
  letterSpacing: "-0.02em",
};

/* ------------------------------------------------------------------ */
/* Editing                                                             */
/* ------------------------------------------------------------------ */

export type EmptyTarget = "column-left" | "column-right" | "sides-left" | "sides-right";

export type TavernEditApi = {
  selectedId: string | null;
  select: (id: string | null) => void;
  commitItem: (id: string, patch: Partial<MenuItem>) => void;
  commitSection: (id: string, patch: Partial<MenuSection>) => void;
  commitPage: (patch: Partial<TavernPageContent>) => void;
  addToEmpty: (target: EmptyTarget) => void;
};

const EditContext = createContext<TavernEditApi | null>(null);

/** Plain text from an editable element; single-line text has its line breaks removed. */
function readText(el: HTMLElement, multiline: boolean) {
  const text = el.innerText.replace(/ /g, " ");
  return multiline
    ? text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").replace(/\s+$/, "").replace(/^\s+/, "")
    : text.replace(/\s*\n\s*/g, " ").trim();
}

/**
 * Text that becomes editable in place. While focused, React leaves its
 * content alone (the browser holds the typing); the change is committed when
 * the field loses focus. Remounts (via `key`) when the value changes
 * elsewhere, e.g. undo.
 */
function EditableText({
  value,
  onCommit,
  multiline = false,
  placeholder,
  style,
  children,
  transform,
}: {
  value: string;
  onCommit: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
  style?: CSSProperties;
  children?: ReactNode;
  transform?: (value: string) => string;
}) {
  const edit = useContext(EditContext);
  if (!edit) return <span style={style}>{children ?? value}</span>;

  const onKeyDown = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (e.key === "Enter" && !multiline) {
      e.preventDefault();
      e.currentTarget.blur();
    }
    if (e.key === "Escape") {
      e.currentTarget.textContent = value; // cancel this edit
      e.currentTarget.blur();
    }
  };

  return (
    <span
      key={value}
      data-editable
      data-placeholder={placeholder}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        let next = readText(e.currentTarget, multiline);
        if (transform) next = transform(next);
        if (next !== value) onCommit(next);
      }}
      style={{ ...style, outline: "none", cursor: "text", whiteSpace: multiline ? "pre-line" : style?.whiteSpace }}
    >
      {children ?? value}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Page pieces                                                         */
/* ------------------------------------------------------------------ */

/** "red wine mignonette OR vietnamese style": a standalone OR is set in small capitals. */
function withSmallOr(text: string): ReactNode {
  const parts = text.split(/(\bOR\b)/);
  return parts.map((part, i) =>
    part === "OR" ? (
      <span key={i} style={{ fontSize: "0.8em", letterSpacing: "0.04em", margin: "0 0.35em" }}>
        OR
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    )
  );
}

function BadgeIcon({ badge }: { badge: Badge }) {
  return <TavernArt name={`badge${badge}`} style={{ width: "11.33pt", height: "11.33pt" }} />;
}

function Badges({ badges }: { badges: Badge[] }) {
  if (!badges.length) return null;
  return (
    <span style={{ display: "inline-flex", gap: "2.6pt", marginLeft: "4pt", transform: "translateY(1.4pt)" }}>
      {badges.map((b) => (
        <BadgeIcon key={b} badge={b} />
      ))}
    </span>
  );
}

/** A selectable box (dish, heading or divider) in edit mode. */
function Selectable({ id, children, style }: { id: string; children: ReactNode; style?: CSSProperties }) {
  const edit = useContext(EditContext);
  if (!edit) return <div style={style}>{children}</div>;
  const selected = edit.selectedId === id;
  return (
    <div
      data-sel-id={id}
      data-selected={selected || undefined}
      onClick={(e) => {
        e.stopPropagation();
        edit.select(id);
      }}
      style={{ ...style, cursor: "pointer" }}
    >
      {children}
    </div>
  );
}

function ItemView({ item, sizes, inSides }: { item: MenuItem; sizes: TavernPageContent["sizes"]; inSides?: boolean }) {
  const edit = useContext(EditContext);
  const selected = edit?.selectedId === item.id;
  const hasDescription = item.description.trim().length > 0;
  const showDescription = hasDescription || selected;
  const showPrice = item.price.trim().length > 0 || selected;
  const nameSize = 15 * sizes.name;
  const descSize = 10.8 * sizes.description;

  return (
    <Selectable
      id={item.id}
      style={{ marginBottom: inSides ? "2.6pt" : hasDescription ? `${13 * sizes.description}pt` : "4.6pt" }}
    >
      <div data-name-row style={{ whiteSpace: "nowrap", lineHeight: `${21 * sizes.name}pt` }}>
        <span data-name data-base-size={nameSize} style={{ fontSize: `${nameSize}pt` }}>
          <EditableText value={item.name} placeholder="Dish name" onCommit={(name) => edit?.commitItem(item.id, { name })} style={condensed} />
        </span>
        {showPrice && (
          <EditableText
            value={item.price}
            placeholder="price"
            onCommit={(price) => edit?.commitItem(item.id, { price })}
            style={{ ...book, fontSize: `${10.2 * sizes.description}pt`, marginLeft: "6pt" }}
          />
        )}
        <Badges badges={item.badges} />
      </div>
      {showDescription && (
        <div style={{ ...book, fontSize: `${descSize}pt`, lineHeight: `${(inSides ? 14 : 13.5) * sizes.description}pt`, marginBottom: inSides ? "2pt" : undefined }}>
          <EditableText
            value={item.description}
            multiline
            placeholder="add description"
            onCommit={(description) => edit?.commitItem(item.id, { description })}
            style={{ whiteSpace: "pre-line" }}
          >
            {withSmallOr(item.description)}
          </EditableText>
        </div>
      )}
    </Selectable>
  );
}

function headingLineStyle(small: boolean, scale: number): CSSProperties {
  return {
    ...book,
    fontSize: `${(small ? 16 : 24) * scale}pt`,
    lineHeight: `${(small ? 18.5 : 28.4) * scale}pt`,
    letterSpacing: "0.16em",
    marginRight: "-0.16em", // keep tracked capitals visually centred
    textTransform: "uppercase",
  };
}

/**
 * A section heading. Shown as its styled lines ("SEAFOOD / and / RAW BAR");
 * clicking it in edit mode swaps in the raw text to edit, one line per line.
 */
function Heading({ section, scale }: { section: MenuSection; scale: number }) {
  const edit = useContext(EditContext);
  const [editing, setEditing] = useState(false);
  const lines = section.title.split("\n").filter((l) => l.trim());

  if (edit && editing) {
    return (
      <div style={{ ...headingLineStyle(false, scale), whiteSpace: "pre-line" }}>
        <EditableTextAutoFocus
          value={section.title}
          onDone={(title) => {
            setEditing(false);
            if (title !== section.title) edit.commitSection(section.id, { title });
          }}
        />
      </div>
    );
  }

  return (
    <div onClick={() => edit && setEditing(true)} style={{ cursor: edit ? "text" : undefined }}>
      {lines.length === 0 && edit ? (
        <div data-heading style={{ ...headingLineStyle(false, scale), opacity: 0.35 }}>
          HEADING
        </div>
      ) : (
        lines.map((line, i) => (
          <div key={i} data-heading style={headingLineStyle(/^and$/i.test(line.trim()), scale)}>
            {line.trim()}
          </div>
        ))
      )}
    </div>
  );
}

/** A multi-line editable that focuses itself and reports its text when done. */
function EditableTextAutoFocus({ value, onDone }: { value: string; onDone: (value: string) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
  }, []);
  return (
    <span
      ref={ref}
      data-editable
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.textContent = value;
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => onDone(readText(e.currentTarget, true).toUpperCase())}
      style={{ outline: "none", display: "inline-block", minWidth: "40pt" }}
    >
      {value}
    </span>
  );
}

function SectionView({ section, sizes }: { section: MenuSection; sizes: TavernPageContent["sizes"] }) {
  const edit = useContext(EditContext);
  const selected = edit?.selectedId === section.id;
  const showSubtitle = section.subtitle.trim().length > 0 || selected;
  const showNote = section.note.trim().length > 0 || selected;

  return (
    <div data-section style={{ marginBottom: "18pt" }}>
      <Selectable id={section.id}>
        {section.headingStyle === "flourish" ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8pt", minHeight: `${28.4 * sizes.heading}pt` }}>
            <TavernArt name="flourishLeft" />
            <Heading section={section} scale={sizes.heading} />
            <TavernArt name="flourishRight" />
          </div>
        ) : (
          <Heading section={section} scale={sizes.heading} />
        )}
        <div style={{ height: "7pt" }} />
        {showSubtitle && (
          <div style={{ ...condensed, fontSize: `${13 * sizes.name}pt`, lineHeight: `${18 * sizes.name}pt` }}>
            <EditableText value={section.subtitle} placeholder="bold line (optional)" onCommit={(subtitle) => edit?.commitSection(section.id, { subtitle })} />
          </div>
        )}
        {showNote && (
          <div style={{ ...book, fontSize: `${10.8 * sizes.description}pt`, lineHeight: `${14 * sizes.description}pt`, marginBottom: "5.6pt" }}>
            <EditableText value={section.note} placeholder="note line (optional)" onCommit={(note) => edit?.commitSection(section.id, { note })} />
          </div>
        )}
      </Selectable>
      {section.items.map((item) => (
        <ItemView key={item.id} item={item} sizes={sizes} />
      ))}
    </div>
  );
}

function EmptyPlaceholder({ target, label }: { target: EmptyTarget; label: string }) {
  const edit = useContext(EditContext);
  if (!edit) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        edit.addToEmpty(target);
      }}
      style={{ ...book, fontSize: "11pt", padding: "10pt 14pt", border: "1pt dashed rgba(124,58,237,.6)", borderRadius: "6pt", background: "rgba(124,58,237,.05)", color: "#6d28d9", cursor: "pointer" }}
    >
      {label}
    </button>
  );
}

function Column({
  blocks,
  center,
  width,
  sizes,
  side,
}: {
  blocks: MenuBlock[];
  center: number;
  width: number;
  sizes: TavernPageContent["sizes"];
  side: "left" | "right";
}) {
  return (
    <div
      data-column
      style={{
        position: "absolute",
        left: `${center - width / 2}pt`,
        top: `${COLUMN_TOP}pt`,
        width: `${width}pt`,
        height: `${COLUMN_BOTTOM - COLUMN_TOP}pt`,
        overflow: "hidden",
      }}
    >
      {/* Scaled down by the fit effect below when the content is too long. */}
      <div data-column-inner style={{ textAlign: "center" }}>
        {blocks.length === 0 && <EmptyPlaceholder target={`column-${side}`} label="+ Add a section to this column" />}
        {blocks.map((block) =>
          block.kind === "divider" ? (
            <Selectable key={block.id} id={block.id} style={{ display: "flex", justifyContent: "center", margin: "24.5pt 0 28pt", padding: "3pt 0" }}>
              <TavernArt name="dividerDiamond" />
            </Selectable>
          ) : (
            <SectionView key={block.id} section={block} sizes={sizes} />
          )
        )}
      </div>
    </div>
  );
}

function SidesColumn({
  items,
  center,
  width,
  sizes,
  target,
}: {
  items: MenuItem[];
  center: number;
  width: number;
  sizes: TavernPageContent["sizes"];
  target: EmptyTarget;
}) {
  return (
    <div style={{ position: "absolute", left: `${center - width / 2}pt`, top: "1018pt", width: `${width}pt`, textAlign: "center" }}>
      {items.length === 0 && <EmptyPlaceholder target={target} label="+ Add a side" />}
      {items.map((item) => (
        <ItemView key={item.id} item={item} sizes={sizes} inSides />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Fit to page                                                         */
/* ------------------------------------------------------------------ */

/**
 * Fits the page to its content: a dish name that runs past its column is set
 * smaller (down to 80% of its size, as the original does with 14pt for the
 * oyster line), then onto two lines; a column that runs past the Sides band is
 * scaled down as a whole. Reports whether a column is below 85%, so the editor
 * can warn. It runs when content changes (on commit), not while typing.
 */
function useFitToPage(ref: React.RefObject<HTMLDivElement | null>, deps: unknown[], onFit?: (tight: boolean) => void) {
  useLayoutEffect(() => {
    const page = ref.current;
    if (!page) return;
    let tight = false;

    page.querySelectorAll<HTMLElement>("[data-column-inner]").forEach((inner) => {
      inner.style.transform = "";
      inner.style.width = "";
      inner.style.marginLeft = "";
    });

    page.querySelectorAll<HTMLElement>("[data-name-row]").forEach((row) => {
      const name = row.querySelector<HTMLElement>("[data-name]");
      if (!name) return;
      const base = Number(name.dataset.baseSize) || 15;
      name.style.fontSize = `${base}pt`;
      row.style.whiteSpace = "nowrap";
      const available = (row.closest("[data-column]") ?? row.parentElement)?.clientWidth ?? row.clientWidth;
      if (!available) return; // not laid out (hidden)
      let size = base;
      while (row.scrollWidth > available && size > base * 0.8) {
        size -= 0.5;
        name.style.fontSize = `${size}pt`;
      }
      if (row.scrollWidth > available) {
        name.style.fontSize = `${base * 0.93}pt`;
        row.style.whiteSpace = "normal";
      }
    });

    page.querySelectorAll<HTMLElement>("[data-column]").forEach((column) => {
      const inner = column.querySelector<HTMLElement>("[data-column-inner]");
      if (!inner) return;
      if (!column.clientHeight || !inner.scrollHeight) return; // not laid out (hidden)
      const fit = Math.min(1, column.clientHeight / inner.scrollHeight);
      if (fit < 1) {
        inner.style.transformOrigin = "top center";
        inner.style.transform = `scale(${fit})`;
        inner.style.width = `${100 / fit}%`;
        inner.style.marginLeft = `${-(100 / fit - 100) / 2}%`;
      }
      if (fit < 0.85) tight = true;
    });

    onFit?.(tight);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function TavernPage({
  content,
  onFit,
  edit,
}: {
  content: TavernPageContent;
  onFit?: (tight: boolean) => void;
  edit?: TavernEditApi;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const sizes = content.sizes;
  useFitToPage(ref, [content, edit?.selectedId], onFit);

  return (
    <EditContext.Provider value={edit ?? null}>
      <div
        ref={ref}
        data-tavern-page
        className={`${tavernBook.variable} ${tavernCondensed.variable} ${edit ? "tavern-editing" : ""}`}
        onClick={() => edit?.select(null)}
        style={{
          position: "relative",
          width: `${PAGE_W}pt`,
          height: `${PAGE_H}pt`,
          background: PAPER,
          color: INK,
          overflow: "hidden",
          WebkitPrintColorAdjust: "exact",
          printColorAdjust: "exact",
        }}
      >
        <TavernArt name="frame11x17" style={{ position: "absolute", inset: 0, width: `${PAGE_W}pt`, height: `${PAGE_H}pt` }} />

        <div
          style={{
            ...book,
            position: "absolute",
            top: "48pt",
            left: 0,
            right: 0,
            textAlign: "center",
            fontSize: "52pt",
            lineHeight: "62pt",
            letterSpacing: "0.25em",
            paddingLeft: "0.25em",
            textTransform: "uppercase",
          }}
        >
          <EditableText value={content.title} placeholder="TITLE" transform={(v) => v.toUpperCase()} onCommit={(title) => edit?.commitPage({ title })} />
        </div>

        <Column blocks={content.left} center={LEFT_COLUMN.center} width={LEFT_COLUMN.width} sizes={sizes} side="left" />
        <Column blocks={content.right} center={RIGHT_COLUMN.center} width={RIGHT_COLUMN.width} sizes={sizes} side="right" />

        {/* Sides band */}
        <div style={{ position: "absolute", left: "69.8pt", top: "1020.9pt" }}>
          <TavernArt name="sidesOrnament" />
          <div
            style={{
              ...book,
              position: "absolute",
              left: 0,
              width: "224.43pt",
              top: "6pt",
              textAlign: "center",
              fontSize: "24pt",
              lineHeight: "30pt",
              letterSpacing: "0.16em",
              paddingLeft: "0.16em",
              textTransform: "uppercase",
            }}
          >
            <EditableText
              value={content.sides.title}
              placeholder="SIDES"
              transform={(v) => v.toUpperCase()}
              onCommit={(title) => edit?.commitPage({ sides: { ...content.sides, title } })}
            />
          </div>
        </div>
        <SidesColumn items={content.sides.left} center={378} width={200} sizes={sizes} target="sides-left" />
        <SidesColumn items={content.sides.right} center={589.2} width={230} sizes={sizes} target="sides-right" />

        {/* Allergen key and notes */}
        <div
          style={{
            ...book,
            position: "absolute",
            top: "1141.5pt",
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            gap: "41.4pt",
            fontSize: "9.6pt",
            lineHeight: "14pt",
          }}
        >
          {(["V", "GF", "S", "N"] as Badge[]).map((b) => (
            <span key={b} style={{ display: "inline-flex", alignItems: "center", gap: "4pt" }}>
              <BadgeIcon badge={b} />
              <EditableText
                value={content.legend[b]}
                placeholder="meaning"
                onCommit={(label) => edit?.commitPage({ legend: { ...content.legend, [b]: label } })}
              />
            </span>
          ))}
        </div>
        <div style={{ ...book, position: "absolute", top: "1158.5pt", left: 0, right: 0, textAlign: "center", fontSize: "9.6pt", lineHeight: "14pt" }}>
          <EditableText value={content.allergyNote} placeholder="allergy note" onCommit={(allergyNote) => edit?.commitPage({ allergyNote })} />
        </div>
        <div style={{ ...book, position: "absolute", top: "1194.5pt", left: 0, right: 0, textAlign: "center", fontSize: "8.6pt", lineHeight: "12pt" }}>
          <EditableText value={content.feeNote} placeholder="fee note" onCommit={(feeNote) => edit?.commitPage({ feeNote })} />
        </div>
      </div>
    </EditContext.Provider>
  );
}
