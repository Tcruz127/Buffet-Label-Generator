"use client";

import { Carlito } from "next/font/google";
import { Fragment, useLayoutEffect, useRef, type CSSProperties } from "react";
import type { MenuSectionEntry } from "@/lib/menuContent";
import { isEntreeSection, mealCodesForMenu } from "@/lib/orderSheet";

// Carlito is metrically compatible with Calibri, which the client's order sheet uses.
const carlito = Carlito({ subsets: ["latin"], weight: ["400", "700"] });

// Letter portrait, two identical sheets (top and bottom half) for cutting.
// Sizes are in inches/points to match the client's printed order sheet.
// Grey fills use print-color-adjust: exact so they survive printing.
const RED = "#e0201b";
const GREY = "#d9d9d9";
const LINE = "#000";
const SEATS = Array.from({ length: 12 }, (_, i) => i + 1);

const exact: CSSProperties = { WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" };

export default function OrderSheet({ sections }: { sections: MenuSectionEntry[] }) {
  const codes = mealCodesForMenu(sections);
  const menuRefs = useRef<(HTMLDivElement | null)[]>([]);
  const contentKey = JSON.stringify(sections);

  // Shrink the menu text until the longest menu fits its half of the page.
  useLayoutEffect(() => {
    const columns = menuRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
    let fit = 1;
    const apply = () => columns.forEach((el) => el.style.setProperty("--fit", String(fit)));
    apply();
    const overflows = (el: HTMLDivElement) => (el.firstElementChild?.firstElementChild as HTMLElement).offsetHeight > el.clientHeight + 1;
    while (fit > 0.55 && columns[0] && overflows(columns[0])) {
      fit = Math.round((fit - 0.03) * 100) / 100;
      apply();
    }
  }, [contentKey]);

  return (
    <div
      style={{
        width: "8.5in",
        height: "11in",
        background: "#fff",
        color: "#000",
        position: "relative",
        overflow: "hidden",
        ...exact,
      }}
    >
      {[0, 1].map((half) => (
        // The menu column stretches to the seating column's height and centres
        // its text vertically, so both sides line up.
        <div
          key={half}
          style={{
            position: "absolute",
            left: "0.32in",
            top: half ? "5.92in" : "0.42in",
            width: "7.59in",
            display: "flex",
            gap: "0.27in",
          }}
        >
          <div
            ref={(el) => {
              menuRefs.current[half] = el;
            }}
            style={{
              position: "relative",
              width: "3.68in",
              flexShrink: 0,
              overflow: "hidden",
              fontFamily: "Arial, Helvetica, sans-serif",
              fontSize: "calc(10pt * var(--fit, 1))",
              lineHeight: 1.15,
              textAlign: "center",
            }}
          >
            {/* Out of flow, so the seating column alone sets the height. */}
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}>
              <div>
                <MenuColumn sections={sections} />
              </div>
            </div>
          </div>

          <div className={carlito.className} style={{ width: "3.64in", flexShrink: 0, fontWeight: 700 }}>
            <SeatColumn codes={codes} />
          </div>
        </div>
      ))}
    </div>
  );
}

function MenuColumn({ sections }: { sections: MenuSectionEntry[] }) {
  const visible = sections.filter((s) => s.dishes.length > 0);
  if (visible.length === 0) {
    return <p style={{ marginTop: "1in", color: "#888", fontStyle: "italic" }}>Add dishes to the menu to fill in the order sheet.</p>;
  }

  return (
    <>
      {visible.map((section, sectionIndex) => {
        const entree = isEntreeSection(section);
        const dessert = /dessert/i.test(section.name);
        return (
          <div key={sectionIndex} style={{ marginTop: sectionIndex ? "0.45em" : 0 }}>
            <div
              style={{
                background: GREY,
                border: `1px solid ${LINE}`,
                fontWeight: 700,
                fontSize: "0.8em",
                letterSpacing: "0.02em",
                textTransform: "uppercase",
                padding: "0.12em 0",
                marginBottom: "0.4em",
                ...exact,
              }}
            >
              {section.name}
            </div>
            {section.dishes.map((dish, dishIndex) => (
              <Fragment key={dishIndex}>
                {entree && dishIndex > 0 && (
                  <div style={{ color: RED, fontStyle: "italic", fontSize: "0.95em", margin: "0.3em 0" }}>-OR-</div>
                )}
                <div
                  style={{
                    fontWeight: 700,
                    fontStyle: dessert ? "italic" : "normal",
                    fontSize: "1.08em",
                    textTransform: "uppercase",
                    marginTop: !entree && dishIndex > 0 && dish.description ? "0.3em" : 0,
                  }}
                >
                  {dish.name}
                </div>
                {dish.description
                  .split("\n")
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .map((line, lineIndex) => (
                    <div key={lineIndex} style={{ fontStyle: "italic", fontSize: "0.88em", textTransform: "uppercase", color: "#222" }}>
                      {line}
                    </div>
                  ))}
              </Fragment>
            ))}
          </div>
        );
      })}
    </>
  );
}

function SeatColumn({ codes }: { codes: { code: string; label: string }[] }) {
  const grid: CSSProperties = {
    display: "grid",
    gridTemplateColumns: `0.42in repeat(${codes.length}, 1fr)`,
    alignItems: "center",
  };

  return (
    <>
      <div style={{ textAlign: "center", fontSize: "13pt", marginTop: "0.02in" }}>TABLE # ______</div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13pt", marginTop: "0.16in" }}>
        <span>SERVER _______________</span>
        <span># GUESTS_________</span>
      </div>

      <div style={{ border: `1px solid ${LINE}`, marginTop: "0.12in" }}>
        <div style={{ fontSize: "8pt", padding: "0.03in 0.05in", borderBottom: `1px solid ${LINE}`, wordSpacing: "0.06in" }}>
          {codes.map((c) => `${c.code}=${c.label}`).join("  ")}
        </div>
        <div style={{ fontSize: "9pt", textAlign: "center", padding: "0.02in 0" }}>
          ONLY <span style={{ color: RED }}>CIRCLE</span> THE RIGHT LETTER!!!
        </div>
        {/* Seats shade in pairs (1–2 grey, 3–4 white, …) with a full grid of lines. */}
        {SEATS.map((seat) => (
          <div
            key={seat}
            style={{
              ...grid,
              alignItems: "stretch",
              fontSize: "12.5pt",
              height: "0.215in",
              lineHeight: 1,
              overflow: "hidden",
              borderTop: `1px solid ${LINE}`,
              background: Math.floor((seat - 1) / 2) % 2 === 0 ? GREY : undefined,
              ...exact,
            }}
          >
            <span style={{ paddingLeft: "0.05in", display: "flex", alignItems: "center" }}>{seat}</span>
            {codes.map((c) => (
              <span
                key={c.code}
                style={{ borderLeft: `1px solid ${LINE}`, display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                {c.code}
              </span>
            ))}
          </div>
        ))}
      </div>

      <div style={{ textAlign: "center", fontSize: "10.5pt", marginTop: "0.12in", wordSpacing: "0.04in" }}>
        {codes.map((c) => `${c.code}=_____`).join(" ")}
      </div>
      <div style={{ textAlign: "center", fontSize: "9pt", marginTop: "0.02in" }}>DON&apos;T FORGET TO FILL OUT THE TOTALS!!!</div>
      <div style={{ textAlign: "center", fontSize: "10.5pt", color: RED, textDecoration: "underline", marginTop: "0.1in" }}>
        *ALLERGIES*: Write allergies next to the circled meal option
      </div>
    </>
  );
}
