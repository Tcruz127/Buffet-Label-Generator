import { Besley, Noto_Serif } from "next/font/google";

/**
 * Free stand-ins for the Tavern's Clarendon (a licensed font):
 * - Besley, a Clarendon revival, for titles, headings, descriptions and prices.
 * - Noto Serif narrowed on its width axis for the Clarendon Condensed Bold
 *   dish names. Letter spacing in TavernPage tunes both to Clarendon's widths.
 */
export const tavernBook = Besley({ subsets: ["latin"], weight: ["400"], variable: "--tavern-book", display: "block" });

export const tavernCondensed = Noto_Serif({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--tavern-condensed",
  display: "block",
});
