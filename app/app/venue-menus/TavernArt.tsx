import type { CSSProperties } from "react";
import { TAVERN_ART, type TavernArtName } from "@/lib/venueMenus/artwork";

/** One piece of the Tavern's vector artwork, sized in points. */
export default function TavernArt({
  name,
  style,
  className,
}: {
  name: TavernArtName;
  style?: CSSProperties;
  className?: string;
}) {
  const piece = TAVERN_ART[name];
  const [x, y, w, h] = piece.viewBox;
  return (
    <svg
      viewBox={`${x} ${y} ${w} ${h}`}
      width={`${w}pt`}
      height={`${h}pt`}
      style={{ display: "block", overflow: "visible", ...style }}
      className={className}
      aria-hidden="true"
    >
      {piece.paths.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill={p.fill ?? "none"}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          fillRule={p.evenOdd ? "evenodd" : undefined}
        />
      ))}
    </svg>
  );
}
