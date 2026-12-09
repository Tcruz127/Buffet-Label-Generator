import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { COLUMN_MARKER, PAGE_MARKER, parseWithFormatProfile } from "@/lib/menuFormats";
import { parseGeneralMenu } from "@/lib/menuFormats/general";
import { fixMojibake, formatMenuText, isBeverageItem, isUntickedByDefault, toTitleCase } from "@/lib/menuText";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type ParsedMenuItem = {
  title: string;
  description: string;
  raw: string;
  section?: string;
  /** BEO meal the dish belongs to, e.g. "High Point BBQ Dinner · 6:00 PM". */
  meal?: string;
  /** Whether the dish starts ticked in the import list. */
  selected?: boolean;
};

type ParsedMenuResponse = {
  success: boolean;
  fileName?: string;
  rawText?: string;
  items?: ParsedMenuItem[];
  /** The known format the document matched, e.g. "Crystal Springs BEO". */
  format?: string;
  error?: string;
};

const SECTION_HEADER_PATTERNS = [
  /^appetizers?$/i,
  /^hors d'oeuvres?$/i,
  /^stations?$/i,
  /^carving stations?$/i,
  /^salads?$/i,
  /^entrees?$/i,
  /^entrées?$/i,
  /^mains?$/i,
  /^main course$/i,
  /^sides?$/i,
  /^vegetables?$/i,
  /^desserts?$/i,
  /^beverages?$/i,
  /^drinks?$/i,
  /^buffet$/i,
  /^dinner$/i,
  /^lunch$/i,
  /^brunch$/i,
  /^cocktail hour$/i,
  /^late night$/i,
  /^kids menu$/i,
  /^children'?s menu$/i,
  /^chef attended station$/i,
  /^chef-attended station$/i,
  /^action stations?$/i,
  /^plated dinner$/i,
  /^family style$/i,
  /^passed hors d'oeuvres?$/i,

  /^seasonal table$/i,
  /^freshly baked$/i,
  /^seafood and raw bar$/i,
  /^hot egg station$/i,
  /^hot buffet$/i,
  /^live carving station$/i,
  /^dessert$/i,
  /^signature pastries display including:?$/i,

  /^cold station$/i,
  /^hot station$/i,
  /^soup \+ salad$/i,
  /^salads? \+ sides$/i,
  /^beverages? & smoothies$/i,
  /^for the kids.*$/i,
  /^dessert.*$/i,
  /^entre[ée]s$/i,
  /^vinaigrette$/i,

  // Course numbers (fine dining tasting menus)
  /^one$/i,
  /^two$/i,
  /^three$/i,
  /^four$/i,
  /^five$/i,
  /^six$/i,
  /^seven$/i,
  /^eight$/i,

  // Fine dining course names
  /^caviar$/i,
  /^chef'?s tasting menu$/i,
  /^tasting menu$/i,
  /^amuse(-| )?bouche$/i,
  /^intermezzo$/i,
  /^palate cleanser$/i,
  /^pre-?fixe?$/i,
  /^prix fixe$/i,
  /^à la carte$/i,
  /^a la carte$/i,
  /^raw bar$/i,
  /^charcuterie$/i,
  /^cheese course$/i,
  /^cheese$/i,
  /^bread( service)?$/i,
  /^starters?$/i,
  /^first course$/i,
  /^second course$/i,
  /^third course$/i,
  /^fourth course$/i,
  /^fifth course$/i,
  /^fish( course)?$/i,
  /^meat( course)?$/i,
  /^poultry$/i,
  /^pasta$/i,
  /^soup$/i,
  /^salad$/i,
];

function normalizeWhitespace(input: string): string {
  return input
    .replace(/\r/g, "\n")
    .replace(/\t/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/[ ]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isMostlyUppercase(line: string): boolean {
  const letters = line.replace(/[^a-zA-ZÀ-ÿ]/g, "");
  if (!letters) return false;

  const upper = letters.replace(/[^A-ZÀ-Þ]/g, "").length;
  return upper / letters.length > 0.8;
}

function isSectionHeader(line: string): boolean {
  const normalized = line.replace(/[:•·-]+$/g, "").trim();

  if (!normalized) return false;
  if (SECTION_HEADER_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return true;
  }

  if (
    isMostlyUppercase(normalized) &&
    normalized.split(/\s+/).length <= 4 &&
    normalized.length <= 32
  ) {
    return true;
  }

  return false;
}

function dedupePreserveOrder(items: ParsedMenuItem[]): ParsedMenuItem[] {
  const seen = new Set<string>();
  const result: ParsedMenuItem[] = [];

  for (const item of items) {
    const key = `${item.title.toLowerCase()}|${item.description.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }

  return result;
}

/** Removes the editor's PDF page/column markers. */
function stripLayoutMarkers(text: string): string {
  return [PAGE_MARKER, COLUMN_MARKER, "[[left]]", "[[right]]"]
    .reduce((out, marker) => out.split(marker).join(""), text)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Final pass for every upload: repaired characters, "+" as "&", Title Case
 * (descriptions included), beverage and grab-and-go groups unticked, and
 * duplicates removed.
 */
function finalizeItems(items: ParsedMenuItem[]): ParsedMenuItem[] {
  const formatted = items.map((item) => {
    const section = item.section ? formatMenuText(item.section) : undefined;
    const meal = item.meal ? formatMenuText(item.meal) : undefined;
    return {
      ...item,
      title: formatMenuText(item.title),
      description: formatMenuText(item.description),
      section,
      meal,
      selected: !isUntickedByDefault(meal, section) && !isBeverageItem(item.title),
    };
  });

  const seen = new Set<string>();
  return formatted
    .filter((item) => {
      if (!item.title) return false;
      const key = `${item.meal ?? ""}|${item.title.toLowerCase()}|${item.description.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 1000);
}

function extractMenuItemsFromText(rawTextWithMarkers: string): { items: ParsedMenuItem[]; format?: string } {
  const repaired = fixMojibake(rawTextWithMarkers);

  // Known formats (one property's BEO program each) use their own rules.
  const known = parseWithFormatProfile(repaired);
  if (known) return { items: finalizeItems(known.items), format: known.format };

  // Everything else: the general parser (lib/menuFormats/general.ts). A
  // Crystal Springs column marker reads as the start of a right-hand column.
  return { items: finalizeItems(parseGeneralMenu(repaired.split(COLUMN_MARKER).join("[[right]]"))) };
}

async function extractTextFromTxt(fileBuffer: Buffer): Promise<string> {
  return fileBuffer.toString("utf-8");
}

async function extractTextFromDocx(fileBuffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer: fileBuffer });
  return result.value || "";
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

async function extractTextFromCsv(fileBuffer: Buffer): Promise<ParsedMenuItem[]> {
  const text = fileBuffer.toString("utf-8");
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const items: ParsedMenuItem[] = [];
  let currentSection = "";
  let isFirstRow = true;

  for (const line of lines) {
    const columns = parseCsvLine(line);
    if (!columns.length) continue;

    const rawTitle = columns[0]?.trim() ?? "";
    const rawDescription = columns[1]?.trim() ?? "";

    if (!rawTitle) continue;

    // Skip common header rows
    if (isFirstRow && /^(name|item|dish|food|menu\s*item|title)$/i.test(rawTitle)) {
      isFirstRow = false;
      continue;
    }
    isFirstRow = false;

    // Single-column lines that match section patterns become section headers
    if (!rawDescription && isSectionHeader(rawTitle)) {
      currentSection = toTitleCase(rawTitle.replace(/[:•·-]+$/g, "").trim());
      continue;
    }

    items.push({
      title: toTitleCase(rawTitle),
      description: rawDescription,
      raw: line,
      section: currentSection || undefined,
    });
  }

  return finalizeItems(dedupePreserveOrder(items));
}

async function extractTextFromPdf(fileBuffer: Buffer): Promise<string> {
  const pdfParseModule = await import("pdf-parse/lib/pdf-parse.js");
  const pdfParse = (pdfParseModule as any).default ?? (pdfParseModule as any);
  const result = await pdfParse(fileBuffer);
  return result.text || "";
}

function getExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() || "" : "";
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") ?? "";

    // Client-side PDF extraction path — receives JSON with pre-extracted text
    if (contentType.includes("application/json")) {
      const body = await request.json();
      const rawText: string = typeof body.text === "string" ? body.text : "";
      const fileName: string = typeof body.fileName === "string" ? body.fileName : "menu";

      // PDFs are read in the browser; no text means the PDF only has pictures
      // of letters (a scan, or "Microsoft Print to PDF", which draws text as shapes).
      if (!rawText.trim()) {
        return NextResponse.json<ParsedMenuResponse>(
          {
            success: false,
            error:
              "This PDF has no selectable text, so the menu can't be read. This happens with scans and with PDFs made using \"Print to PDF\". Export the BEO or menu as a PDF directly from your catering or word processing software, then upload that file.",
          },
          { status: 400 }
        );
      }

      const normalizedRawText = normalizeWhitespace(rawText);
      const { items, format } = extractMenuItemsFromText(normalizedRawText);

      return NextResponse.json<ParsedMenuResponse>({
        success: true,
        fileName,
        rawText: stripLayoutMarkers(normalizedRawText),
        items,
        format,
      });
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json<ParsedMenuResponse>(
        {
          success: false,
          error: "No file was uploaded.",
        },
        { status: 400 }
      );
    }

    const fileName = file.name || "menu";
    const extension = getExtension(fileName);
    const arrayBuffer = await file.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    // CSV is handled separately — items are parsed directly from structured columns
    if (extension === "csv") {
      const csvItems = await extractTextFromCsv(fileBuffer);
      return NextResponse.json<ParsedMenuResponse>({
        success: true,
        fileName,
        rawText: normalizeWhitespace(fileBuffer.toString("utf-8")),
        items: csvItems,
      });
    }

    let rawText = "";

    if (extension === "txt") {
      rawText = await extractTextFromTxt(fileBuffer);
    } else if (extension === "docx") {
      rawText = await extractTextFromDocx(fileBuffer);
    } else if (extension === "pdf") {
      rawText = await extractTextFromPdf(fileBuffer);
      if (rawText.replace(/\s/g, "").length < 80) {
        return NextResponse.json<ParsedMenuResponse>(
          {
            success: false,
            error:
              "This PDF appears to be scanned or image-based and couldn't be read as text. Please export a digital PDF from your word processor, or copy and paste the menu text into a .txt file.",
          },
          { status: 400 }
        );
      }
    } else {
      return NextResponse.json<ParsedMenuResponse>(
        {
          success: false,
          error: "Unsupported file type. Please upload a PDF, DOCX, TXT, or CSV file.",
        },
        { status: 400 }
      );
    }

    const normalizedRawText = normalizeWhitespace(rawText);

    if (!normalizedRawText) {
      return NextResponse.json<ParsedMenuResponse>(
        {
          success: false,
          error: "No readable text was found in that file.",
        },
        { status: 400 }
      );
    }

    const { items, format } = extractMenuItemsFromText(normalizedRawText);

    return NextResponse.json<ParsedMenuResponse>({
      success: true,
      fileName,
      rawText: normalizedRawText,
      items,
      format,
    });
  } catch (error) {
    console.error("Menu parse failed:", error);

    return NextResponse.json<ParsedMenuResponse>(
      {
        success: false,
        error: "Menu parsing failed. Please try another file.",
      },
      { status: 500 }
    );
  }
}