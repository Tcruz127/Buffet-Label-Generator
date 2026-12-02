import type { CSSProperties } from "react";
import { TEMPLATE_FONTS_URL, type LabelTemplate } from "@/lib/templates";

/** Same glyphs as the label editor's ornaments. */
const ORNAMENTS: Record<string, string> = { fleuron: "❦", star: "✦", diamond: "◆", sprig: "❧" };

const DIET_ICONS: Record<string, string> = {
  "Gluten Free": "🌾",
  "Dairy Free": "🥛",
  "Egg Free": "🥚",
  "Nut Free": "🥜",
  Vegetarian: "🥬",
  Vegan: "🌱",
  "Contains Shellfish": "🦐",
  "Contains Dairy": "🥛",
};

/** A 3.5in label is 336px wide in the editor; sizes are scaled to the card width. */
const u = (px: number) => `${((px / 336) * 100).toFixed(3)}cqw`;

function frameParts(frame: string, color: string): CSSProperties[] {
  const base: CSSProperties = { position: "absolute", boxSizing: "border-box", pointerEvents: "none" };
  const corners = [
    ["top", "left"],
    ["top", "right"],
    ["bottom", "left"],
    ["bottom", "right"],
  ] as const;

  switch (frame) {
    case "line":
      return [{ ...base, inset: u(5), border: `${u(1)} solid ${color}` }];
    case "double":
      return [{ ...base, inset: u(4), border: `${u(4)} double ${color}` }];
    case "deco":
      return [
        { ...base, inset: u(3), border: `${u(1.5)} solid ${color}` },
        { ...base, inset: u(8), border: `${u(0.75)} solid ${color}` },
        ...corners.map(([v, h]) => ({
          ...base,
          [v]: u(5),
          [h]: u(5),
          width: u(6),
          height: u(6),
          background: color,
          transform: "rotate(45deg)",
        })),
      ];
    case "corners":
      return corners.flatMap(([v, h]) => [
        {
          ...base,
          [v]: u(5),
          [h]: u(5),
          width: u(20),
          height: u(20),
          [`border${v === "top" ? "Top" : "Bottom"}`]: `${u(1.5)} solid ${color}`,
          [`border${h === "left" ? "Left" : "Right"}`]: `${u(1.5)} solid ${color}`,
        },
        { ...base, [v]: u(10), [h]: u(10), width: u(3), height: u(3), borderRadius: "50%", background: color },
      ]);
    case "stitched":
      return [{ ...base, inset: u(5), border: `${u(1.5)} dashed ${color}`, borderRadius: u(6) }];
    case "bar":
      return [{ ...base, left: u(2), top: "16%", bottom: "16%", width: u(4), borderRadius: u(2), background: color }];
    default:
      return [];
  }
}

/**
 * A scaled-down label in a design template, drawn the way the label editor
 * draws (and prints) it. Used on the New Sheet page and in the editor's
 * Change Design picker.
 */
export default function TemplatePreview({ template }: { template: LabelTemplate }) {
  const s = template.settings;
  const textColor = s.textColor ?? "#111827";
  const accentColor = s.accentColor ?? textColor;
  const align = s.align ?? "center";
  const frame = s.frame ?? "none";
  const frameColor = s.frameColor || accentColor;
  const foodNameSize = s.foodNameSize ?? 20;
  const flexAlign = align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center";
  const ornament = s.ornament ? ORNAMENTS[s.ornament] : undefined;
  const { sample } = template;

  const padding = frame === "none" ? `${u(4)} ${u(6)}` : frame === "bar" ? `${u(8)} ${u(12)} ${u(8)} ${u(16)}` : `${u(12)} ${u(16)}`;

  return (
    <div className="absolute inset-0 flex items-center justify-center p-[7%]">
      {/* React hoists this into <head> once, however many previews render. */}
      <link rel="stylesheet" href={TEMPLATE_FONTS_URL} precedence="default" />
      <div style={{ width: "100%", containerType: "inline-size" }}>
        <div
          style={{
            position: "relative",
            aspectRatio: "7 / 4",
            background: s.backgroundColor ?? "#ffffff",
            border: s.showBorder === false || s.borderStyle === "none" ? "none" : `1px solid ${s.borderColor ?? "#e5e7eb"}`,
            borderRadius: u(Math.min(s.borderRadius ?? 8, 10)),
            boxShadow: "0 10px 24px rgba(15,23,42,0.12)",
            padding: u(8),
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "relative",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: flexAlign,
              justifyContent: "center",
              textAlign: align,
              padding,
              boxSizing: "border-box",
            }}
          >
            {frameParts(frame, frameColor).map((style, i) => (
              <div key={i} aria-hidden="true" style={style} />
            ))}

            {ornament && (
              <div
                aria-hidden="true"
                style={{
                  color: accentColor,
                  lineHeight: 1,
                  marginBottom: u(4),
                  fontFamily: "'Segoe UI Symbol','Apple Symbols','DejaVu Sans',serif",
                  fontSize: u(Math.max(8, Math.round(foodNameSize * (s.ornament === "diamond" ? 0.32 : s.ornament === "star" ? 0.5 : 0.75)))),
                }}
              >
                {ornament}
              </div>
            )}

            <div
              style={{
                position: "relative",
                width: "100%",
                color: textColor,
                fontFamily: s.fontFamily ?? "Arial",
                fontSize: u(foodNameSize),
                fontWeight: s.foodBold === false ? 400 : 700,
                fontStyle: s.foodItalic ? "italic" : "normal",
                textTransform: s.titleCase === "upper" ? "uppercase" : "none",
                letterSpacing: s.titleTracking ? `${s.titleTracking}em` : "normal",
                lineHeight: 1.1,
              }}
            >
              {sample.title}
            </div>

            {sample.description && (
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  marginTop: u(4),
                  color: s.descColor ?? "#555555",
                  fontFamily: s.descFont ?? "Arial",
                  fontSize: u(s.descSize ?? 12),
                  fontStyle: s.descItalic ? "italic" : "normal",
                }}
              >
                {sample.description}
              </div>
            )}

            {s.divider && s.divider !== "none" && (
              <div
                aria-hidden="true"
                style={{
                  width: s.divider === "elegant" ? "68%" : s.divider === "modern" ? "55%" : "80%",
                  margin: `${u(8)} 0 ${u(6)}`,
                  borderTop: `${u(s.divider === "elegant" ? 2 : s.divider === "modern" ? 3 : 1)} solid ${accentColor}`,
                  opacity: s.divider === "elegant" ? 0.7 : 1,
                }}
              />
            )}

            <div
              style={{
                position: "relative",
                width: "100%",
                marginTop: u(4),
                color: accentColor,
                fontFamily: s.allergenFont ?? s.fontFamily ?? "Arial",
                fontSize: u(s.dietTextSize ?? 12),
                lineHeight: 1.15,
              }}
            >
              {sample.diets.map((d) => `${DIET_ICONS[d] ?? "•"} ${d}`).join(" • ")}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
