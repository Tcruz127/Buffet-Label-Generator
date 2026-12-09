"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import UpgradeModal from "@/app/app/UpgradeModal";
import TemplatePreview from "@/app/app/TemplatePreview";
import { LABEL_TEMPLATES, type LabelTemplate } from "@/lib/templates";
import { isCrystalSpringsBeo } from "@/lib/menuFormats/crystalSpringsBeo";

type LabelData = {
  id?: string;
  title?: string;
  description?: string;
  diets?: string[];
  foodName?: string;
};

type SheetSettings = {
  font?: string;
  fontSize?: string | number;
  textColor?: string;
  allergenFont?: string;
  allergenSize?: string | number;
  allergenColor?: string;
  descSize?: string | number;
  bgColor?: string;
  logoSettings?: {
    x: number;
    y: number;
    size: number;
  };
  viewMode?: string;
};

type SheetData = {
  id: string;
  name?: string;
  title?: string;
  eventName?: string;
  totalLabels?: number;
  settings?: SheetSettings | null;
  logoData?: string | null;
  logoUrl?: string | null;
  labels?: LabelData[];
  items?: LabelData[];
};

type ParsedMenuItem = {
  title: string;
  description: string;
  raw: string;
  section?: string;
  /** BEO meal, e.g. "High Point BBQ Dinner · 6:00 PM". */
  meal?: string;
  /** Whether the item starts ticked (beverages and grab-and-go start unticked). */
  selected?: boolean;
};

type PdfTextItem = { str: string; x: number; y: number; width: number };

/**
 * Joins PDF text pieces into lines, top to bottom, left to right. Pieces that
 * touch are joined without a space, since PDFs often split one word
 * ("cr" + "è" + "me") into several pieces.
 */
function pdfItemsToLines(items: PdfTextItem[]): string[] {
  const rows: Array<{ y: number; items: PdfTextItem[] }> = [];
  for (const item of items) {
    const row = rows.find((r) => Math.abs(r.y - item.y) <= 2);
    if (row) row.items.push(item);
    else rows.push({ y: item.y, items: [item] });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => {
      let line = "";
      let lastEnd: number | null = null;
      for (const item of row.items.sort((a, b) => a.x - b.x)) {
        if (lastEnd !== null && item.x - lastEnd > 1) line += " ";
        line += item.str;
        lastEnd = item.x + item.width;
      }
      return line.replace(/\s+/g, " ").trim();
    })
    .filter(Boolean);
}

/**
 * Where a page splits into two independent columns, or null. Many event
 * documents have a full-width header (contacts, a schedule table) above two
 * columns, so the columns may start partway down the page.
 *
 * Looks for a vertical gap in the middle of the page that no text crosses
 * below some row, with plenty of rows that have text on only one side. A
 * table where every row has text on both sides (dish | description) is not
 * split.
 */
function findColumnLayout(width: number, items: PdfTextItem[]): { gutter: number; startY: number } | null {
  const rows: PdfTextItem[][] = [];
  for (const item of items) {
    const row = rows.find((r) => Math.abs(r[0].y - item.y) <= 2);
    if (row) row.push(item);
    else rows.push([item]);
  }
  rows.sort((a, b) => b[0].y - a[0].y);
  if (rows.length < 8) return null;

  const crosses = (row: PdfTextItem[], x: number) => row.some((i) => i.x < x - 1 && i.x + i.width > x + 1);
  let best: { gutter: number; start: number; score: number } | null = null;

  for (let x = width * 0.3; x <= width * 0.7; x += 2) {
    // Columns start below the last crossing row in the top 40% (the header).
    let start = 0;
    for (let r = 0; r < Math.floor(rows.length * 0.4); r++) if (crosses(rows[r], x)) start = r + 1;
    const region = rows.slice(start);
    if (region.length < 8) continue;
    // A few centered lines may still cross; they're placed by their middle.
    if (region.filter((row) => crosses(row, x)).length > Math.max(1, region.length * 0.1)) continue;

    let both = 0;
    let leftOnly = 0;
    let rightOnly = 0;
    for (const row of region) {
      const left = row.some((i) => i.x + i.width / 2 < x);
      const right = row.some((i) => i.x + i.width / 2 >= x);
      if (left && right) both++;
      else if (left) leftOnly++;
      else if (right) rightOnly++;
    }
    const independent = leftOnly + rightOnly;
    if (leftOnly < 3 || (rightOnly < 3 && both < 3) || independent < (both + independent) * 0.25) continue;
    const score = independent * 100 - start;
    if (!best || score > best.score) best = { gutter: x, start, score };
  }
  if (!best) return null;
  return { gutter: best.gutter, startY: rows[best.start][0].y + 2.5 };
}

/**
 * A page's lines: any full-width header first, then column by column when it
 * has two columns, marked so the parser can follow each column across pages.
 */
function pdfPageToLines(width: number, items: PdfTextItem[]): string[] {
  const layout = findColumnLayout(width, items);
  if (!layout) return pdfItemsToLines(items);
  const header = items.filter((i) => i.y > layout.startY);
  const body = items.filter((i) => i.y <= layout.startY);
  const inLeft = (i: PdfTextItem) => i.x + i.width / 2 < layout.gutter;
  return [
    ...pdfItemsToLines(header),
    "[[left]]",
    ...pdfItemsToLines(body.filter(inLeft)),
    "[[right]]",
    ...pdfItemsToLines(body.filter((i) => !inLeft(i))),
  ];
}

/**
 * Crystal Springs BEOs print FOOD MENU and AUDIO VISUAL side by side. Reading
 * them line by line would mix the two, so each page's left and right halves
 * are read separately, with markers the menu parser understands.
 */
function pdfPagesToBeoText(pages: Array<{ width: number; items: PdfTextItem[] }>): string {
  return pages
    .map(({ width, items }) => {
      const middle = width / 2;
      const left = pdfItemsToLines(items.filter((i) => i.x < middle));
      const right = pdfItemsToLines(items.filter((i) => i.x >= middle));
      return ["[[page]]", ...left, "[[column]]", ...right].join("\n");
    })
    .join("\n");
}

type ParsedMenuResponse = {
  success: boolean;
  fileName?: string;
  rawText?: string;
  items?: ParsedMenuItem[];
  /** The known format the document matched, e.g. "Crystal Springs BEO". */
  format?: string;
  error?: string;
};

type ChefBotAnalyzeResponse = {
  success: boolean;
  matchedIngredients?: string[];
  suggestedDiets?: string[];
  possibleDiets?: string[];
  cannotVerify?: string[];
  confidence?: "low" | "medium" | "high";
  reasoning?: string;
  warnings?: string;
  analysisId?: string;
  error?: string;
};

type ChefBotLabelAnalysis = {
  index: number;
  labelId?: string;
  title: string;
  description: string;
  matchedIngredients: string[];
  suggestedDiets: string[];
  possibleDiets: string[];
  cannotVerify: string[];
  confidence: "low" | "medium" | "high";
  reasoning: string;
  warnings: string;
  analysisId?: string;
  error?: string;
};

type SheetComment = {
  id: string;
  body: string;
  createdAt: string;
  userId: string;
  user: { name: string | null; email: string };
};

type NormalizedLabel = {
  id?: string;
  title: string;
  description: string;
  diets: string[];
};

type NormalizedSheetPayload = {
  id: string;
  name: string;
  title: string;
  eventName: string;
  totalLabels: number;
  settings: SheetSettings;
  logoData: string | null;
  labels: NormalizedLabel[];
};

function normalizeSheetPayload(sheet: SheetData): NormalizedSheetPayload {
  const normalizedLabels: LabelData[] = sheet.labels ?? sheet.items ?? [];

  return {
    id: sheet.id,
    name: sheet.name ?? sheet.title ?? "Untitled Sheet",
    title: sheet.title ?? sheet.name ?? "Untitled Sheet",
    eventName: sheet.eventName ?? "",
    totalLabels: sheet.totalLabels ?? 10,
    settings: sheet.settings ?? {},
    logoData: sheet.logoData ?? sheet.logoUrl ?? null,
    labels: normalizedLabels.map((label) => ({
      id: label.id,
      title: label.title ?? label.foodName ?? "",
      description: label.description ?? "",
      diets: Array.isArray(label.diets) ? label.diets : [],
    })),
  };
}

function getParsedMenuItemKey(item: ParsedMenuItem): string {
  return `${item.meal ?? ""}||${item.title}||${item.description}||${item.raw}`;
}

function getConfidenceTone(confidence: "low" | "medium" | "high") {
  if (confidence === "high") {
    return "bg-emerald-100 text-emerald-700 border-emerald-200";
  }

  if (confidence === "medium") {
    return "bg-amber-100 text-amber-700 border-amber-200";
  }

  return "bg-slate-100 text-slate-700 border-slate-200";
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

export default function EditorFrame({ sheet, isPro = false }: { sheet: SheetData; isPro?: boolean }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuFileInputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef(sheet.name ?? sheet.title ?? "Untitled Sheet");
  const isDirtyRef = useRef(false);
  const lastSavePayloadRef = useRef<Parameters<typeof saveToDatabase>[0] | null>(null);

  const [saveStatus, setSaveStatus] = useState("Ready");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [title, setTitle] = useState(
    sheet.name ?? sheet.title ?? "Untitled Sheet"
  );
  const [currentSheet, setCurrentSheet] = useState<SheetData>(sheet);

  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [isParsingMenu, setIsParsingMenu] = useState(false);
  const [menuParseError, setMenuParseError] = useState<string | null>(null);
  const [parsedMenuFileName, setParsedMenuFileName] = useState<string | null>(
    null
  );
  const [parsedMenuItems, setParsedMenuItems] = useState<ParsedMenuItem[]>([]);
  const [selectedMenuItemKeys, setSelectedMenuItemKeys] = useState<string[]>(
    []
  );
  const [parsedMenuRawText, setParsedMenuRawText] = useState("");
  const [parsedMenuFormat, setParsedMenuFormat] = useState<string | null>(null);
  const [editedItems, setEditedItems] = useState<Record<string, { title: string; description: string }>>({});
  const [editingItemKey, setEditingItemKey] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<"replace" | "merge">("replace");

  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isDesignModalOpen, setIsDesignModalOpen] = useState(false);
  const [currentThemeName, setCurrentThemeName] = useState("");

  const [isChefBotModalOpen, setIsChefBotModalOpen] = useState(false);
  const [isChefBotAnalyzing, setIsChefBotAnalyzing] = useState(false);
  const [chefBotError, setChefBotError] = useState<string | null>(null);
  const [chefBotAnalyses, setChefBotAnalyses] = useState<ChefBotLabelAnalysis[]>([]);
  const [selectedChefBotIndices, setSelectedChefBotIndices] = useState<Set<number>>(new Set());

  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [comments, setComments] = useState<SheetComment[]>([]);
  const [commentCount, setCommentCount] = useState<number | null>(null);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [newCommentBody, setNewCommentBody] = useState("");
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);
  const commentsBottomRef = useRef<HTMLDivElement>(null);

  const normalizedSheetPayload = useMemo(
    () => normalizeSheetPayload(currentSheet),
    [currentSheet]
  );

  const groupedMenuItems = useMemo(() => {
    const groups: Array<{ meal: string; section: string; items: ParsedMenuItem[] }> = [];
    for (const item of parsedMenuItems) {
      const mealName = item.meal ?? "";
      const sectionName = item.section ?? "";
      const lastGroup = groups[groups.length - 1];
      if (lastGroup && lastGroup.meal === mealName && lastGroup.section === sectionName) {
        lastGroup.items.push(item);
      } else {
        groups.push({ meal: mealName, section: sectionName, items: [item] });
      }
    }
    return groups;
  }, [parsedMenuItems]);

  const latestEditorPayloadRef = useRef<{
    eventName?: string;
    labels?: Array<{
      food?: string;
      description?: string;
      diets?: string[];
    }>;
    settings?: unknown;
    logoData?: string | null;
  }>({
    eventName: normalizedSheetPayload.eventName,
    labels: normalizedSheetPayload.labels.map((label) => ({
      food: label.title ?? "",
      description: label.description ?? "",
      diets: label.diets ?? [],
    })),
    settings: normalizedSheetPayload.settings,
    logoData: normalizedSheetPayload.logoData,
  });

  useEffect(() => {
    setCurrentSheet(sheet);
    const nextTitle = sheet.name ?? sheet.title ?? "Untitled Sheet";
    setTitle(nextTitle);
    titleRef.current = nextTitle;
  }, [sheet]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  useEffect(() => {
    titleRef.current = title;
  }, [title]);

  useEffect(() => {
    fetch(`/api/sheets/${sheet.id}/comments`)
      .then((r) => r.ok ? r.json() : [])
      .then((data) => {
        if (Array.isArray(data)) setCommentCount(data.length);
      })
      .catch(() => {});
  }, [sheet.id]);

  const formatSavedTime = () => {
    return new Date().toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const sendSheetToIframe = (payload: NormalizedSheetPayload) => {
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: "LOAD_SHEET",
        payload,
      },
      window.location.origin
    );
  };

  const saveToDatabase = async (payload: {
    title?: string;
    eventName?: string;
    labels?: unknown[];
    settings?: unknown;
    logoData?: string | null;
  }) => {
    lastSavePayloadRef.current = payload;
    try {
      setSaveStatus("Saving...");

      const response = await fetch(`/api/sheets/${sheet.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error("Save failed");
      }

      isDirtyRef.current = false;
      setSaveStatus("Saved");
      setLastSavedAt(formatSavedTime());
    } catch (error) {
      console.error("Save failed:", error);
      setSaveStatus("Save failed");
    }
  };

  const retryLastSave = async () => {
    if (lastSavePayloadRef.current) {
      await saveToDatabase(lastSavePayloadRef.current);
    }
  };

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const payloadForLoad = normalizeSheetPayload(sheet);

    const sendSheet = () => {
      sendSheetToIframe(payloadForLoad);
    };

    const timer = setTimeout(sendSheet, 300);

    iframe.addEventListener("load", sendSheet);

    return () => {
      clearTimeout(timer);
      iframe.removeEventListener("load", sendSheet);
    };
  }, [sheet]);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!event.data) return;

      if (event.data.type === "SAVE_SHEET") {
        latestEditorPayloadRef.current = event.data.payload;

        const nextEventName = event.data.payload?.eventName ?? "";
        const nextLabels = Array.isArray(event.data.payload?.labels)
          ? event.data.payload.labels
          : [];
        const nextSettings = event.data.payload?.settings ?? null;
        const nextLogoData = event.data.payload?.logoData ?? null;

        setCurrentSheet((prev) => ({
          ...prev,
          name: titleRef.current.trim() || "Untitled Sheet",
          title: titleRef.current.trim() || "Untitled Sheet",
          eventName: nextEventName,
          totalLabels: Math.max(10, nextLabels.length || prev.totalLabels || 10),
          settings:
            typeof nextSettings === "object" && nextSettings !== null
              ? (nextSettings as SheetSettings)
              : prev.settings ?? {},
          logoData: nextLogoData,
          labels: nextLabels.map((label: any, index: number) => ({
            id: prev.labels?.[index]?.id,
            title:
              typeof label?.food === "string"
                ? label.food
                : typeof label?.title === "string"
                ? label.title
                : "",
            description:
              typeof label?.description === "string"
                ? label.description
                : typeof label?.ingredients === "string"
                ? label.ingredients
                : "",
            diets: Array.isArray(label?.diets) ? label.diets : [],
          })),
        }));

        await saveToDatabase({
          title: titleRef.current.trim() || "Untitled Sheet",
          eventName: nextEventName,
          labels: nextLabels.map((label: any) => ({
            food:
              typeof label?.food === "string"
                ? label.food
                : typeof label?.title === "string"
                ? label.title
                : "",
            description:
              typeof label?.description === "string"
                ? label.description
                : typeof label?.ingredients === "string"
                ? label.ingredients
                : "",
            diets: Array.isArray(label?.diets) ? label.diets : [],
          })),
          settings: nextSettings,
          logoData: nextLogoData,
        });
      }

      if (event.data.type === "AUTOSAVE_STATUS") {
        if (event.data.payload === "dirty") {
          isDirtyRef.current = true;
          setSaveStatus("Editing...");
        }
      }

      if (event.data.type === "AUTOSAVE_SHEET") {
        latestEditorPayloadRef.current = event.data.payload;

        const nextEventName = event.data.payload?.eventName ?? "";
        const nextLabels = Array.isArray(event.data.payload?.labels)
          ? event.data.payload.labels
          : [];
        const nextSettings = event.data.payload?.settings ?? null;
        const nextLogoData = event.data.payload?.logoData ?? null;

        setCurrentSheet((prev) => ({
          ...prev,
          name: titleRef.current.trim() || "Untitled Sheet",
          title: titleRef.current.trim() || "Untitled Sheet",
          eventName: nextEventName,
          totalLabels: Math.max(10, nextLabels.length || prev.totalLabels || 10),
          settings:
            typeof nextSettings === "object" && nextSettings !== null
              ? (nextSettings as SheetSettings)
              : prev.settings ?? {},
          logoData: nextLogoData,
          labels: nextLabels.map((label: any, index: number) => ({
            id: prev.labels?.[index]?.id,
            title:
              typeof label?.food === "string"
                ? label.food
                : typeof label?.title === "string"
                ? label.title
                : "",
            description:
              typeof label?.description === "string"
                ? label.description
                : typeof label?.ingredients === "string"
                ? label.ingredients
                : "",
            diets: Array.isArray(label?.diets) ? label.diets : [],
          })),
        }));

        await saveToDatabase({
          title: titleRef.current.trim() || "Untitled Sheet",
          eventName: nextEventName,
          labels: nextLabels.map((label: any) => ({
            food:
              typeof label?.food === "string"
                ? label.food
                : typeof label?.title === "string"
                ? label.title
                : "",
            description:
              typeof label?.description === "string"
                ? label.description
                : typeof label?.ingredients === "string"
                ? label.ingredients
                : "",
            diets: Array.isArray(label?.diets) ? label.diets : [],
          })),
          settings: nextSettings,
          logoData: nextLogoData,
        });
      }
    };

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
    };
    // saveToDatabase only reads sheet.id, refs and state setters, so the captured copy never goes stale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.id]);

  const openDesignPicker = () => {
    const settings = latestEditorPayloadRef.current.settings as { themeName?: unknown } | null | undefined;
    setCurrentThemeName(typeof settings?.themeName === "string" ? settings.themeName : "");
    setIsDesignModalOpen(true);
  };

  /** Restyles every label with a design template. The editor keeps the dishes,
   * logo and print format, records an undo step and autosaves. */
  const applyDesign = (template: LabelTemplate) => {
    if (template.proOnly && !isPro) {
      setIsDesignModalOpen(false);
      setIsUpgradeModalOpen(true);
      return;
    }
    iframeRef.current?.contentWindow?.postMessage(
      { type: "APPLY_DESIGN", payload: template.settings },
      window.location.origin
    );
    setIsDesignModalOpen(false);
  };

  const triggerTitleAutosave = (nextTitle: string) => {
    setSaveStatus("Editing...");

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = setTimeout(async () => {
      setCurrentSheet((prev) => ({
        ...prev,
        name: nextTitle.trim() || "Untitled Sheet",
        title: nextTitle.trim() || "Untitled Sheet",
      }));

      await saveToDatabase({
        title: nextTitle.trim() || "Untitled Sheet",
      });
    }, 1200);
  };

  const openMenuUpload = () => {
    setMenuParseError(null);
    menuFileInputRef.current?.click();
  };

  const toggleMenuItemSelection = (item: ParsedMenuItem) => {
    const key = getParsedMenuItemKey(item);

    setSelectedMenuItemKeys((prev) => {
      const exists = prev.includes(key);
      if (exists) {
        return prev.filter((entry) => entry !== key);
      }
      return [...prev, key];
    });
  };

  /** Ticks every item in a BEO meal, or unticks them all if they already are. */
  const toggleMealSelection = (meal: string) => {
    const mealKeys = parsedMenuItems.filter((item) => (item.meal ?? "") === meal).map(getParsedMenuItemKey);
    setSelectedMenuItemKeys((prev) => {
      const allSelected = mealKeys.every((key) => prev.includes(key));
      return allSelected
        ? prev.filter((key) => !mealKeys.includes(key))
        : [...prev, ...mealKeys.filter((key) => !prev.includes(key))];
    });
  };

  const selectAllMenuItems = () => {
    setSelectedMenuItemKeys(parsedMenuItems.map(getParsedMenuItemKey));
  };

  const clearAllMenuItems = () => {
    setSelectedMenuItemKeys([]);
  };

  const handleMenuFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    setIsMenuModalOpen(true);
    setIsParsingMenu(true);
    setMenuParseError(null);
    setParsedMenuFileName(file.name);
    setParsedMenuItems([]);
    setSelectedMenuItemKeys([]);
    setParsedMenuRawText("");
    setParsedMenuFormat(null);
    setEditedItems({});
    setEditingItemKey(null);
    setImportMode("replace");

    try {
      const extension = file.name.split(".").pop()?.toLowerCase() ?? "";

      let response: Response;

      if (extension === "pdf") {
        // Extract text in the browser so the raw binary never hits the server.
        // This sidesteps Vercel's 4.5 MB serverless body limit entirely.
        const arrayBuffer = await file.arrayBuffer();
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.mjs",
          import.meta.url
        ).toString();

        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const pageTexts: string[] = [];
        const positionedPages: Array<{ width: number; items: PdfTextItem[] }> = [];
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();

          positionedPages.push({
            width: page.getViewport({ scale: 1 }).width,
            items: content.items.flatMap((item) =>
              "str" in item && item.str
                ? [{ str: item.str, x: item.transform[4] as number, y: item.transform[5] as number, width: item.width }]
                : []
            ),
          });

          // Use y-coordinate changes to reconstruct line breaks
          let lastY: number | null = null;
          const lines: string[] = [];
          let currentLine = "";

          for (const item of content.items) {
            if (!("str" in item) || !item.str) continue;
            const y: number = (item as any).transform[5];

            if (lastY !== null && Math.abs(y - lastY) > 1) {
              if (currentLine.trim()) lines.push(currentLine.trim());
              currentLine = item.str;
            } else {
              currentLine += (currentLine ? " " : "") + item.str;
            }
            lastY = y;
          }
          if (currentLine.trim()) lines.push(currentLine.trim());
          pageTexts.push(lines.join("\n"));
        }
        const plainText = pageTexts.join("\n");
        // Crystal Springs BEOs get page and column markers for their profile;
        // everything else is read line by line, column by column where a page
        // has two columns, with split words ("cr" + "è" + "me") joined up.
        const extractedText = isCrystalSpringsBeo(plainText)
          ? pdfPagesToBeoText(positionedPages)
          : positionedPages.map(({ width, items }) => ["[[page]]", ...pdfPageToLines(width, items)].join("\n")).join("\n");

        response = await fetch("/api/menu/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: extractedText, fileName: file.name }),
        });
      } else {
        const formData = new FormData();
        formData.append("file", file);
        response = await fetch("/api/menu/parse", {
          method: "POST",
          body: formData,
        });
      }

      let result: ParsedMenuResponse;
      const responseText = await response.text();
      try {
        result = JSON.parse(responseText) as ParsedMenuResponse;
      } catch {
        throw new Error(
          `Unexpected server response (${response.status}). Please try again.`
        );
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Menu parsing failed.");
      }

      const items = Array.isArray(result.items) ? result.items : [];
      const itemKeys = items.filter((item) => item.selected !== false).map(getParsedMenuItemKey);

      setParsedMenuFileName(result.fileName ?? file.name);
      setParsedMenuFormat(result.format ?? null);
      setParsedMenuItems(items);
      setSelectedMenuItemKeys(itemKeys);
      setParsedMenuRawText(result.rawText ?? "");

      if (items.length === 0) {
        setMenuParseError(
          "No likely menu items were found in that file. Try another file or a cleaner menu format."
        );
      }
    } catch (error) {
      console.error("Menu parse failed:", error);
      setMenuParseError(
        error instanceof Error
          ? error.message
          : "Menu parsing failed. Please try again."
      );
    } finally {
      setIsParsingMenu(false);
    }
  };

  const importParsedMenuItems = async () => {
    const selectedItems = parsedMenuItems.filter((item) =>
      selectedMenuItemKeys.includes(getParsedMenuItemKey(item))
    );

    if (selectedItems.length === 0) {
      setMenuParseError("Select at least one menu item to import.");
      return;
    }

    const incomingLabels: NormalizedLabel[] = selectedItems.map((item) => {
      const key = getParsedMenuItemKey(item);
      const edited = editedItems[key];
      return {
        title: (edited?.title ?? item.title).trim(),
        description: (edited?.description ?? item.description).trim(),
        diets: [],
      };
    });

    const existingLabels: NormalizedLabel[] =
      importMode === "merge" ? (normalizedSheetPayload.labels ?? []) : [];

    const nextLabels: NormalizedLabel[] = [...existingLabels, ...incomingLabels];

    const nextTotalLabels = Math.max(
      10,
      Math.ceil(nextLabels.length / 10) * 10
    );

    const nextSheet: SheetData = {
      ...currentSheet,
      name: title.trim() || "Untitled Sheet",
      title: title.trim() || "Untitled Sheet",
      totalLabels: nextTotalLabels,
      labels: nextLabels,
    };

    setCurrentSheet(nextSheet);

    const nextPayload: NormalizedSheetPayload = {
      ...normalizedSheetPayload,
      name: title.trim() || "Untitled Sheet",
      title: title.trim() || "Untitled Sheet",
      totalLabels: nextTotalLabels,
      labels: nextLabels,
    };

    sendSheetToIframe(nextPayload);

    latestEditorPayloadRef.current = {
      eventName: nextPayload.eventName,
      labels: nextLabels.map((label) => ({
        food: label.title,
        description: label.description,
        diets: label.diets,
      })),
      settings: nextPayload.settings,
      logoData: nextPayload.logoData,
    };

    await saveToDatabase({
      title: title.trim() || "Untitled Sheet",
      eventName: nextPayload.eventName,
      labels: nextLabels.map((label) => ({
        food: label.title,
        description: label.description,
        diets: label.diets,
      })),
      settings: nextPayload.settings,
      logoData: nextPayload.logoData,
    });

    setIsMenuModalOpen(false);
  };

  const openChefBot = async () => {
    const labels = normalizedSheetPayload.labels;

    if (!labels.length) {
      setChefBotError("There are no labels to analyze.");
      setIsChefBotModalOpen(true);
      return;
    }

    setIsChefBotModalOpen(true);
    setIsChefBotAnalyzing(true);
    setChefBotError(null);
    setChefBotAnalyses([]);

    try {
      const results = await Promise.all(
        labels.map(async (label, index) => {
          try {
            const response = await fetch("/api/chef-bot/analyze", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                foodName: label.title,
                description: label.description,
                sheetId: normalizedSheetPayload.id,
                labelItemId: label.id,
              }),
            });

            const result =
              (await response.json()) as ChefBotAnalyzeResponse;

            if (!response.ok || !result.success) {
              return {
                index,
                labelId: label.id,
                title: label.title,
                description: label.description,
                matchedIngredients: [],
                suggestedDiets: [],
                possibleDiets: [],
                cannotVerify: [],
                confidence: "low" as const,
                reasoning: "",
                warnings: "",
                error: result.error || "Chef Bot analysis failed.",
              };
            }

            return {
              index,
              labelId: label.id,
              title: label.title,
              description: label.description,
              matchedIngredients: result.matchedIngredients ?? [],
              suggestedDiets: result.suggestedDiets ?? [],
              possibleDiets: result.possibleDiets ?? [],
              cannotVerify: result.cannotVerify ?? [],
              confidence: result.confidence ?? "low",
              reasoning: result.reasoning ?? "",
              warnings: result.warnings ?? "",
              analysisId: result.analysisId,
            };
          } catch (error) {
            return {
              index,
              labelId: label.id,
              title: label.title,
              description: label.description,
              matchedIngredients: [],
              suggestedDiets: [],
              possibleDiets: [],
              cannotVerify: [],
              confidence: "low" as const,
              reasoning: "",
              warnings: "",
              error:
                error instanceof Error
                  ? error.message
                  : "Chef Bot analysis failed.",
            };
          }
        })
      );

      setChefBotAnalyses(results);
      setSelectedChefBotIndices(new Set(results.map((r) => r.index)));
    } catch (error) {
      console.error("Chef Bot batch analyze failed:", error);
      setChefBotError(
        error instanceof Error
          ? error.message
          : "Chef Bot analysis failed. Please try again."
      );
    } finally {
      setIsChefBotAnalyzing(false);
    }
  };

  const applyChefBotSuggestions = async () => {
    const baseLabels = normalizedSheetPayload.labels;

    if (!baseLabels.length) {
      setChefBotError("There are no labels to update.");
      return;
    }

    const nextLabels: NormalizedLabel[] = baseLabels.map((label, index) => {
      const analysis = chefBotAnalyses.find((entry) => entry.index === index);
      const existingDiets = Array.isArray(label.diets) ? label.diets : [];

      if (!selectedChefBotIndices.has(index)) {
        return { ...label, diets: existingDiets };
      }

      if (!analysis) {
        return {
          ...label,
          diets: existingDiets,
        };
      }

      const mergedDiets = uniqueStrings([
        ...existingDiets,
        ...(analysis.suggestedDiets ?? []),
      ]);

      return {
        ...label,
        diets: mergedDiets,
      };
    });

    const nextSheet: SheetData = {
      ...currentSheet,
      name: title.trim() || "Untitled Sheet",
      title: title.trim() || "Untitled Sheet",
      totalLabels: Math.max(10, nextLabels.length || currentSheet.totalLabels || 10),
      labels: nextLabels,
    };

    setCurrentSheet(nextSheet);

    const nextPayload: NormalizedSheetPayload = {
      ...normalizedSheetPayload,
      name: title.trim() || "Untitled Sheet",
      title: title.trim() || "Untitled Sheet",
      labels: nextLabels,
      totalLabels: Math.max(
        10,
        nextLabels.length || normalizedSheetPayload.totalLabels || 10
      ),
    };

    sendSheetToIframe(nextPayload);

    latestEditorPayloadRef.current = {
      eventName: nextPayload.eventName,
      labels: nextLabels.map((label) => ({
        food: label.title,
        description: label.description,
        diets: label.diets,
      })),
      settings: nextPayload.settings,
      logoData: nextPayload.logoData,
    };

    await saveToDatabase({
      title: title.trim() || "Untitled Sheet",
      eventName: nextPayload.eventName,
      labels: nextLabels.map((label) => ({
        food: label.title,
        description: label.description,
        diets: label.diets,
      })),
      settings: nextPayload.settings,
      logoData: nextPayload.logoData,
    });

    setIsChefBotModalOpen(false);
  };

  const openComments = async () => {
    setIsCommentsOpen(true);
    setIsLoadingComments(true);
    setCommentError(null);
    try {
      const [commentsRes, sessionRes] = await Promise.all([
        fetch(`/api/sheets/${sheet.id}/comments`),
        fetch("/api/auth/session"),
      ]);
      if (commentsRes.ok) {
        const data = await commentsRes.json();
        const loaded = Array.isArray(data) ? data : [];
        setComments(loaded);
        setCommentCount(loaded.length);
      }
      if (sessionRes.ok) {
        const sessionData = await sessionRes.json();
        setCurrentUserEmail(sessionData?.user?.email ?? null);
      }
    } catch {
      setCommentError("Failed to load comments.");
    } finally {
      setIsLoadingComments(false);
      // scroll after data renders
      setTimeout(() => commentsBottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  };

  const postComment = async () => {
    const text = newCommentBody.trim();
    if (!text) return;
    setIsPostingComment(true);
    setCommentError(null);
    try {
      const res = await fetch(`/api/sheets/${sheet.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to post comment");
      }
      const created: SheetComment = await res.json();
      setComments((prev) => [...prev, created]);
      setCommentCount((prev) => (prev ?? 0) + 1);
      setNewCommentBody("");
      setTimeout(() => commentsBottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (error) {
      setCommentError(error instanceof Error ? error.message : "Failed to post comment.");
    } finally {
      setIsPostingComment(false);
    }
  };

  const deleteComment = async (commentId: string) => {
    try {
      const res = await fetch(`/api/sheets/${sheet.id}/comments/${commentId}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setCommentCount((prev) => Math.max(0, (prev ?? 1) - 1));
    } catch {
      // silently fail — comment stays in list
    }
  };

  const formatCommentTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString([], { month: "short", day: "numeric" }) +
      " at " +
      d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  };

  const statusText =
    saveStatus === "Saved" && lastSavedAt
      ? `Saved at ${lastSavedAt}`
      : saveStatus;

  const statusTone =
    saveStatus === "Save failed"
      ? "border-red-200 bg-red-50 text-red-700"
      : saveStatus === "Saving..."
      ? "border-amber-200 bg-amber-50 text-amber-700"
      : saveStatus === "Editing..."
      ? "border-sky-200 bg-sky-50 text-sky-700"
      : "border-emerald-200 bg-emerald-50 text-emerald-700";

  return (
    <>
<div className="flex h-screen flex-col overflow-hidden bg-[linear-gradient(to_bottom,#f8fbff_0%,#f4f7fb_55%,#ffffff_100%)]">
        <div className="shrink-0 px-4 pt-4 lg:px-6">
          <div className="overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white/90 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur">
            <div className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
              <div className="min-w-0 flex-1">
                <div className="mb-2">
                  <Image src="/logo-dark.svg" alt="Instabels" width={100} height={18} />
                </div>

                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => {
                      const nextTitle = e.target.value;
                      setTitle(nextTitle);
                      triggerTitleAutosave(nextTitle);
                    }}
                    className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xl font-black tracking-tight text-slate-950 shadow-sm transition placeholder:text-slate-400 focus:border-cyan-300 focus:outline-none focus:ring-4 focus:ring-cyan-500/15"
                    placeholder="Untitled Sheet"
                  />

                  <div className="hidden text-sm text-slate-500 lg:block">
                    Design and manage your printable buffet label sheet
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={openDesignPicker}
                  className="inline-flex items-center justify-center rounded-full border border-cyan-300 bg-cyan-50 px-4 py-2.5 text-sm font-semibold text-cyan-800 shadow-sm transition hover:bg-cyan-100"
                >
                  Change Design
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isPro) { setIsUpgradeModalOpen(true); return; }
                    openMenuUpload();
                  }}
                  className="inline-flex items-center justify-center rounded-full border border-violet-300 bg-violet-50 px-4 py-2.5 text-sm font-semibold text-violet-800 shadow-sm transition hover:bg-violet-100"
                >
                  {!isPro && <span className="mr-1.5">🔒</span>}Upload Menu
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isPro) { setIsUpgradeModalOpen(true); return; }
                    openChefBot();
                  }}
                  className="inline-flex items-center justify-center rounded-full border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 shadow-sm transition hover:bg-amber-100"
                >
                  {!isPro && <span className="mr-1.5">🔒</span>}Analyze with Chef Bot
                </button>

                <button
                  type="button"
                  onClick={openComments}
                  className="relative inline-flex items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
                >
                  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M2 5a2 2 0 012-2h12a2 2 0 012 2v7a2 2 0 01-2 2H6l-4 4V5z" clipRule="evenodd" />
                  </svg>
                  Comments
                  {commentCount !== null && commentCount > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-cyan-500 text-[10px] font-black text-white">
                      {commentCount}
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-2">
                  <div
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold shadow-sm ${statusTone}`}
                  >
                    <span className="h-2.5 w-2.5 rounded-full bg-current opacity-80" />
                    <span>{statusText}</span>
                  </div>
                  {saveStatus === "Save failed" && (
                    <button
                      type="button"
                      onClick={retryLastSave}
                      className="inline-flex items-center justify-center rounded-full border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 shadow-sm transition hover:bg-red-100"
                    >
                      Retry
                    </button>
                  )}
                </div>

                <Link
                  href="/app"
                  onClick={(e) => {
                    if (isDirtyRef.current) {
                      if (!window.confirm("You have unsaved changes. Leave anyway?")) {
                        e.preventDefault();
                      }
                    }
                  }}
                  className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50"
                >
                  ← Back to Dashboard
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 px-4 pb-4 pt-4 lg:px-6">
          <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
            <div className="min-h-0 flex-1 overflow-hidden p-2">
              <iframe
                ref={iframeRef}
                src="/label-editor.html"
                title="Label Editor"
                className="block h-full w-full rounded-[1.4rem] border-0 bg-white"
              />
            </div>
          </div>
        </div>
      </div>

      <input
        ref={menuFileInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.csv"
        className="hidden"
        onChange={handleMenuFileChange}
      />

      {isMenuModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_30px_80px_rgba(15,23,42,0.18)]">
            <div className="border-b border-slate-200 px-6 py-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="mb-2 inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-violet-700">
                    Menu Import
                  </div>
                  <h2 className="text-2xl font-black tracking-tight text-slate-950">
                    Review extracted menu items
                  </h2>
                  <p className="mt-2 text-sm text-slate-600">
                    Choose which items should become labels. Headers and
                    irrelevant lines are filtered automatically, and dish names
                    are separated from ingredient lines when possible.
                  </p>
                  {parsedMenuFileName ? (
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-medium text-slate-500">
                      <span>File: {parsedMenuFileName}</span>
                      {parsedMenuFormat ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          ✓ {parsedMenuFormat} format recognized
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={openMenuUpload}
                    className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
                  >
                    Choose Another File
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMenuModalOpen(false)}
                    className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-0 lg:grid-cols-[1.2fr_.8fr]">
              <div className="min-h-0 border-b border-slate-200 p-6 lg:border-b-0 lg:border-r">
                {isParsingMenu ? (
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-[1.5rem] border border-dashed border-slate-300 bg-slate-50 px-6 text-center">
                    <div className="mb-3 h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-violet-500" />
                    <div className="text-lg font-bold text-slate-900">
                      Parsing menu...
                    </div>
                    <div className="mt-2 text-sm text-slate-600">
                      Extracting likely dish names from your uploaded file.
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full min-h-0 flex-col">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">
                          Candidate labels
                        </h3>
                        <p className="text-sm text-slate-500">
                          {parsedMenuItems.length} item
                          {parsedMenuItems.length === 1 ? "" : "s"} found •{" "}
                          {selectedMenuItemKeys.length} selected
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={selectAllMenuItems}
                          disabled={parsedMenuItems.length === 0}
                          className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={clearAllMenuItems}
                          disabled={selectedMenuItemKeys.length === 0}
                          className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Clear All
                        </button>
                      </div>
                    </div>

                    {menuParseError ? (
                      <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                        {menuParseError}
                      </div>
                    ) : null}

                    <div className="min-h-0 flex-1 overflow-auto rounded-[1.5rem] border border-slate-200 bg-slate-50 p-3">
                      {parsedMenuItems.length === 0 && !menuParseError ? (
                        <div className="flex h-full min-h-[240px] items-center justify-center text-center text-sm text-slate-500">
                          Upload a PDF, DOCX, TXT, or CSV menu to extract dishes.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-2">
                          {groupedMenuItems.map((group, groupIndex) => (
                            <div key={`${group.meal}-${group.section || "__unsectioned__"}-${groupIndex}`}>
                              {group.meal && group.meal !== groupedMenuItems[groupIndex - 1]?.meal ? (() => {
                                const mealKeys = parsedMenuItems
                                  .filter((item) => (item.meal ?? "") === group.meal)
                                  .map(getParsedMenuItemKey);
                                const selectedCount = mealKeys.filter((key) => selectedMenuItemKeys.includes(key)).length;
                                return (
                                  <label className="mb-2 mt-4 flex cursor-pointer items-center gap-3 rounded-2xl bg-slate-900 px-4 py-2.5 text-white first:mt-0">
                                    <input
                                      type="checkbox"
                                      checked={selectedCount === mealKeys.length}
                                      ref={(el) => {
                                        if (el) el.indeterminate = selectedCount > 0 && selectedCount < mealKeys.length;
                                      }}
                                      onChange={() => toggleMealSelection(group.meal)}
                                      className="h-4 w-4 shrink-0 rounded border-slate-500 text-violet-500 focus:ring-violet-400"
                                    />
                                    <span className="min-w-0 flex-1 text-sm font-bold">{group.meal}</span>
                                    <span className="shrink-0 text-xs text-slate-300">
                                      {selectedCount} of {mealKeys.length} selected
                                    </span>
                                  </label>
                                );
                              })() : null}
                              {group.section ? (
                                <div className="mb-1 mt-3 px-1 text-xs font-bold uppercase tracking-widest text-slate-400 first:mt-0">
                                  {group.section}
                                </div>
                              ) : null}
                              {group.items.map((item, index) => {
                                const itemKey = getParsedMenuItemKey(item);
                                const isSelected = selectedMenuItemKeys.includes(itemKey);
                                const isEditing = editingItemKey === itemKey;
                                const edited = editedItems[itemKey];
                                const displayTitle = edited?.title ?? item.title;
                                const displayDescription = edited?.description ?? item.description;

                                return (
                                  <div
                                    key={`${itemKey}-${index}`}
                                    className={`mb-2 rounded-2xl border px-4 py-3 transition ${
                                      isSelected
                                        ? "border-violet-300 bg-violet-50"
                                        : "border-slate-200 bg-white"
                                    }`}
                                  >
                                    {isEditing ? (
                                      <div className="flex flex-col gap-2">
                                        <input
                                          type="text"
                                          value={editedItems[itemKey]?.title ?? item.title}
                                          onChange={(e) =>
                                            setEditedItems((prev) => ({
                                              ...prev,
                                              [itemKey]: {
                                                title: e.target.value,
                                                description: prev[itemKey]?.description ?? item.description,
                                              },
                                            }))
                                          }
                                          placeholder="Dish name"
                                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                                        />
                                        <input
                                          type="text"
                                          value={editedItems[itemKey]?.description ?? item.description}
                                          onChange={(e) =>
                                            setEditedItems((prev) => ({
                                              ...prev,
                                              [itemKey]: {
                                                title: prev[itemKey]?.title ?? item.title,
                                                description: e.target.value,
                                              },
                                            }))
                                          }
                                          placeholder="Description (optional)"
                                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                                        />
                                        <div className="flex gap-2">
                                          <button
                                            type="button"
                                            onClick={() => setEditingItemKey(null)}
                                            className="rounded-full bg-violet-600 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-700"
                                          >
                                            Done
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditedItems((prev) => {
                                                const next = { ...prev };
                                                delete next[itemKey];
                                                return next;
                                              });
                                              setEditingItemKey(null);
                                            }}
                                            className="rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                          >
                                            Reset
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="flex cursor-pointer items-start gap-3" onClick={() => toggleMenuItemSelection(item)}>
                                        <input
                                          type="checkbox"
                                          checked={isSelected}
                                          onChange={() => toggleMenuItemSelection(item)}
                                          onClick={(e) => e.stopPropagation()}
                                          className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                                        />
                                        <div className="min-w-0 flex-1">
                                          <div className="flex items-start justify-between gap-2">
                                            <div className="break-words text-sm font-semibold text-slate-900">
                                              {displayTitle}
                                              {edited ? (
                                                <span className="ml-1.5 text-xs font-normal text-violet-500">(edited)</span>
                                              ) : null}
                                            </div>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                if (!editedItems[itemKey]) {
                                                  setEditedItems((prev) => ({
                                                    ...prev,
                                                    [itemKey]: { title: item.title, description: item.description },
                                                  }));
                                                }
                                                setEditingItemKey(itemKey);
                                              }}
                                              className="shrink-0 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                              title="Edit this item"
                                            >
                                              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                                                <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                                              </svg>
                                            </button>
                                          </div>
                                          {displayDescription ? (
                                            <div className="mt-1 break-words text-sm text-slate-500">
                                              {displayDescription}
                                            </div>
                                          ) : null}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="min-h-0 p-6">
                <div className="flex h-full min-h-0 flex-col">
                  <h3 className="text-lg font-bold text-slate-900">
                    Raw extracted text
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    This helps you verify what the parser found in the file.
                  </p>

                  <div className="mt-4 min-h-0 flex-1 overflow-auto rounded-[1.5rem] border border-slate-200 bg-slate-50 p-4">
                    <pre className="whitespace-pre-wrap break-words text-xs leading-6 text-slate-700">
                      {parsedMenuRawText || "No extracted text to show yet."}
                    </pre>
                  </div>

                  <div className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-5">
                    <div className="flex gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setImportMode("replace")}
                        className={`flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                          importMode === "replace"
                            ? "bg-white text-slate-900 shadow-sm"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                      >
                        Replace all labels
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportMode("merge")}
                        className={`flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                          importMode === "merge"
                            ? "bg-white text-slate-900 shadow-sm"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                      >
                        Add to existing labels
                      </button>
                    </div>

                    <p className="text-xs text-slate-500">
                      {importMode === "replace"
                        ? "Selected items will replace all current labels in this sheet."
                        : "Selected items will be appended after the labels already in this sheet."}
                    </p>

                    <button
                      type="button"
                      onClick={importParsedMenuItems}
                      disabled={
                        isParsingMenu || selectedMenuItemKeys.length === 0
                      }
                      className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {importMode === "replace" ? "Import" : "Add"}{" "}
                      {selectedMenuItemKeys.length} Item
                      {selectedMenuItemKeys.length === 1 ? "" : "s"} Into Labels
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <UpgradeModal
        isOpen={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
      />

      {isDesignModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onClick={() => setIsDesignModalOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_30px_80px_rgba(15,23,42,0.18)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-4 border-b border-slate-200 px-6 py-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-2xl font-black tracking-tight text-slate-950">Change design</h2>
                <p className="mt-2 text-sm text-slate-600">
                  Pick a new look for every label on this sheet. Your dishes, allergens, logo, text sizes and print format
                  stay the same. Changed your mind? Use Undo in the editor.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDesignModalOpen(false)}
                className="inline-flex shrink-0 items-center justify-center self-start rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <div className="grid gap-4 overflow-y-auto p-6 sm:grid-cols-2 lg:grid-cols-3">
              {LABEL_TEMPLATES.map((template) => {
                const locked = template.proOnly && !isPro;
                const isCurrent = template.settings.themeName === currentThemeName;
                return (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => applyDesign(template)}
                    className={`group overflow-hidden rounded-3xl border bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                      isCurrent ? "border-cyan-400 ring-4 ring-cyan-500/15" : "border-slate-200 hover:border-cyan-300"
                    }`}
                  >
                    <div className="relative aspect-[4/3] bg-[linear-gradient(180deg,#f8fafc_0%,#eef2f7_100%)]">
                      <TemplatePreview template={template} />
                      {locked && (
                        <div className="absolute inset-0 flex items-center justify-center bg-white/60 backdrop-blur-[1px]">
                          <span className="rounded-full bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white">
                            🔒 Pro
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-start justify-between gap-3 border-t border-slate-100 px-4 py-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-950">{template.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{template.description}</p>
                      </div>
                      {isCurrent && (
                        <span className="shrink-0 rounded-full bg-cyan-50 px-2.5 py-1 text-[11px] font-semibold text-cyan-700">
                          Current
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {isChefBotModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_30px_80px_rgba(15,23,42,0.18)]">
            <div className="border-b border-slate-200 px-6 py-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="mb-2 inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-amber-700">
                    Chef Bot
                  </div>
                  <h2 className="text-2xl font-black tracking-tight text-slate-950">
                    Review dietary suggestions
                  </h2>
                  <p className="mt-2 text-sm text-slate-600">
                    Chef Bot uses your dietary database to suggest likely
                    contains-tags. Review suggestions before applying them to
                    labels.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setIsChefBotModalOpen(false)}
                    className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-6">
              {isChefBotAnalyzing ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center rounded-[1.5rem] border border-dashed border-slate-300 bg-slate-50 px-6 text-center">
                  <div className="mb-3 h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-amber-500" />
                  <div className="text-lg font-bold text-slate-900">
                    Chef Bot is analyzing your labels...
                  </div>
                  <div className="mt-2 text-sm text-slate-600">
                    Checking ingredients against your dietary database.
                  </div>
                </div>
              ) : (
                <div className="flex min-h-0 flex-col">
                  {chefBotError ? (
                    <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                      {chefBotError}
                    </div>
                  ) : null}

                  {chefBotAnalyses.length === 0 && !chefBotError ? (
                    <div className="flex min-h-[240px] items-center justify-center rounded-[1.5rem] border border-slate-200 bg-slate-50 text-center text-sm text-slate-500">
                      No Chef Bot analyses to show yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4">
                      {chefBotAnalyses.map((analysis) => (
                        <div
                          key={`${analysis.index}-${analysis.labelId ?? analysis.title}`}
                          className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5"
                        >
                          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              <input
                                type="checkbox"
                                checked={selectedChefBotIndices.has(analysis.index)}
                                onChange={(e) => {
                                  setSelectedChefBotIndices((prev) => {
                                    const next = new Set(prev);
                                    if (e.target.checked) next.add(analysis.index);
                                    else next.delete(analysis.index);
                                    return next;
                                  });
                                }}
                                className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                              />
                              <div className="min-w-0">
                                <div className="text-lg font-bold text-slate-950">
                                  {analysis.title || "Untitled Label"}
                                </div>
                                {analysis.description ? (
                                  <div className="mt-1 text-sm text-slate-500">
                                    {analysis.description}
                                  </div>
                                ) : (
                                  <div className="mt-1 text-sm italic text-slate-400">
                                    No ingredient line provided
                                  </div>
                                )}
                              </div>
                            </div>

                            <span
                              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] ${getConfidenceTone(
                                analysis.confidence
                              )}`}
                            >
                              {analysis.confidence} confidence
                            </span>
                          </div>

                          {analysis.error ? (
                            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                              {analysis.error}
                            </div>
                          ) : (
                            <div className="grid gap-4 lg:grid-cols-2">
                              <div className="space-y-4">
                                <div>
                                  <div className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400">
                                    Matched Ingredients
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {analysis.matchedIngredients.length ? (
                                      analysis.matchedIngredients.map((item) => (
                                        <span
                                          key={item}
                                          className="rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-medium text-cyan-700"
                                        >
                                          {item}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-sm text-slate-500">
                                        None matched
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div>
                                  <div className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400">
                                    Suggested Diet Tags
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {analysis.suggestedDiets.length ? (
                                      analysis.suggestedDiets.map((item) => (
                                        <span
                                          key={item}
                                          className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
                                        >
                                          {item}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-sm text-slate-500">
                                        No direct suggestions
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div>
                                  <div className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400">
                                    Possible Diet Tags
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {analysis.possibleDiets.length ? (
                                      analysis.possibleDiets.map((item) => (
                                        <span
                                          key={item}
                                          className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700"
                                        >
                                          {item}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-sm text-slate-500">
                                        None
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-4">
                                <div>
                                  <div className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400">
                                    Cannot Verify
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {analysis.cannotVerify.length ? (
                                      analysis.cannotVerify.map((item) => (
                                        <span
                                          key={item}
                                          className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                                        >
                                          {item}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-sm text-slate-500">
                                        No verification warnings
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div>
                                  <div className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400">
                                    Reasoning
                                  </div>
                                  <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 space-y-1">
                                    {analysis.reasoning
                                      ? analysis.reasoning.split("\n").map((line, i) => (
                                          <div key={i}>{line}</div>
                                        ))
                                      : <div>No reasoning available.</div>}
                                  </div>
                                </div>

                                <div>
                                  <div className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-400">
                                    Warnings
                                  </div>
                                  <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                                    {analysis.warnings || "No warnings."}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 px-6 py-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="text-sm text-slate-600">
                  Applying suggestions will add Chef Bot’s direct suggested
                  contains-tags to your labels. Possible tags are shown for
                  review but are not auto-applied.
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setIsChefBotModalOpen(false)}
                    className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={applyChefBotSuggestions}
                    disabled={
                      isChefBotAnalyzing ||
                      selectedChefBotIndices.size === 0 ||
                      chefBotAnalyses
                        .filter((e) => selectedChefBotIndices.has(e.index))
                        .every((entry) => (entry.suggestedDiets ?? []).length === 0)
                    }
                    className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Apply to {selectedChefBotIndices.size} Label{selectedChefBotIndices.size === 1 ? "" : "s"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Comments slide-over */}
      {isCommentsOpen ? (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40 bg-slate-950/20 backdrop-blur-[2px]"
            onClick={() => setIsCommentsOpen(false)}
          />
          {/* Panel */}
          <div className="fixed right-0 top-0 z-50 flex h-full w-full max-w-sm flex-col border-l border-slate-200 bg-white shadow-[0_0_60px_rgba(15,23,42,0.15)]">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-lg font-black tracking-tight text-slate-950">Comments</h2>
                <p className="text-xs text-slate-500">Notes for your team on this sheet</p>
              </div>
              <button
                type="button"
                onClick={() => setIsCommentsOpen(false)}
                className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
            </div>

            {/* Thread */}
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              {isLoadingComments ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                  <div className="mb-3 h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-cyan-500" />
                  <span className="text-sm">Loading comments…</span>
                </div>
              ) : comments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center text-slate-400">
                  <svg className="mb-3 h-10 w-10 opacity-40" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M2 5a2 2 0 012-2h12a2 2 0 012 2v7a2 2 0 01-2 2H6l-4 4V5z" clipRule="evenodd" />
                  </svg>
                  <p className="text-sm font-medium">No comments yet</p>
                  <p className="mt-1 text-xs">Be the first to leave a note.</p>
                </div>
              ) : (
                <ul className="space-y-4">
                  {comments.map((comment) => (
                    <li key={comment.id} className="group flex gap-3">
                      {/* Avatar */}
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-violet-500 text-xs font-black text-white">
                        {(comment.user.name ?? comment.user.email).charAt(0).toUpperCase()}
                      </div>
                      {/* Body */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {comment.user.name ?? comment.user.email}
                          </span>
                          <span className="shrink-0 text-xs text-slate-400">
                            {formatCommentTime(comment.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 break-words text-sm text-slate-700">{comment.body}</p>
                        {comment.user.email === currentUserEmail && (
                          <button
                            type="button"
                            onClick={() => deleteComment(comment.id)}
                            className="mt-1 text-xs text-slate-400 opacity-0 transition hover:text-red-500 group-hover:opacity-100"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div ref={commentsBottomRef} />
            </div>

            {/* Composer */}
            <div className="border-t border-slate-100 px-5 py-4">
              {commentError ? (
                <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {commentError}
                </div>
              ) : null}
              <textarea
                value={newCommentBody}
                onChange={(e) => setNewCommentBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    postComment();
                  }
                }}
                placeholder="Leave a note for your team…"
                rows={3}
                className="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-300 focus:bg-white focus:outline-none focus:ring-4 focus:ring-cyan-500/15"
              />
              <div className="mt-2 flex items-center justify-between">
                <span className={`text-xs ${newCommentBody.length > 900 ? newCommentBody.length >= 1000 ? "font-semibold text-red-500" : "text-amber-500" : "text-slate-400"}`}>
                  {newCommentBody.length > 0 ? `${newCommentBody.length}/1000 · ` : ""}⌘↵ to send
                </span>
                <button
                  type="button"
                  onClick={postComment}
                  disabled={!newCommentBody.trim() || isPostingComment}
                  className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPostingComment ? "Posting…" : "Post"}
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}