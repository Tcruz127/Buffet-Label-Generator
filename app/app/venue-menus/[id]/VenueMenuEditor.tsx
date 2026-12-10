"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BADGES,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  defaultContentFor,
  type Badge,
  type TavernPageContent,
  type TextSizes,
} from "@/lib/venueMenus/content";
import {
  addBlockAfter,
  addItemAfter,
  addItemTo,
  findById,
  moveBlock,
  moveBlockToOtherColumn,
  moveItem,
  removeBlock,
  removeItem,
  toggleBadge,
  updateItem,
  updateSection,
} from "@/lib/venueMenus/edit";
import { saveVenueMenu } from "../actions";
import TavernPage, { type EmptyTarget, type TavernEditApi } from "../TavernPage";

type SaveStatus = "saved" | "saving" | "unsaved" | "error";

const HISTORY_LIMIT = 100;

/* ------------------------------------------------------------------ */
/* History (undo / redo)                                               */
/* ------------------------------------------------------------------ */

function useHistory(initial: TavernPageContent) {
  const [state, setState] = useState({ past: [] as TavernPageContent[], present: initial, future: [] as TavernPageContent[] });
  const lastCoalesce = useRef<{ key: string; at: number } | null>(null);

  /** Records a change. Changes with the same `coalesceKey` in quick succession (a slider drag) are one undo step. */
  const commit = useCallback((next: TavernPageContent, coalesceKey?: string) => {
    const now = Date.now();
    const coalesce = !!coalesceKey && lastCoalesce.current?.key === coalesceKey && now - lastCoalesce.current.at < 1200;
    lastCoalesce.current = coalesceKey ? { key: coalesceKey, at: now } : null;
    setState((s) =>
      coalesce
        ? { ...s, present: next, future: [] }
        : { past: [...s.past, s.present].slice(-HISTORY_LIMIT), present: next, future: [] }
    );
  }, []);

  const undo = useCallback(() => {
    lastCoalesce.current = null;
    setState((s) => (s.past.length ? { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future] } : s));
  }, []);

  const redo = useCallback(() => {
    lastCoalesce.current = null;
    setState((s) => (s.future.length ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1) } : s));
  }, []);

  return { content: state.present, commit, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                     */
/* ------------------------------------------------------------------ */

function ToolButton({
  onClick,
  children,
  title,
  danger,
  active,
}: {
  onClick: () => void;
  children: ReactNode;
  title?: string;
  danger?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault() /* keep text focus while clicking tools */}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold transition ${
        active ? "bg-slate-900 text-white" : danger ? "text-red-600 hover:bg-red-50" : "text-slate-700 hover:bg-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

function SizeSlider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-600">
        <span>{label}</span>
        <span className="tabular-nums text-slate-400">{Math.round(value * 100)}%</span>
      </div>
      <input
        type="range"
        min={TEXT_SIZE_MIN}
        max={TEXT_SIZE_MAX}
        step={0.01}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-violet-600"
      />
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */

export default function VenueMenuEditor({
  menuId,
  template,
  initialTitle,
  initialContent,
  pageWidthIn,
  pageHeightIn,
}: {
  menuId: string;
  template: string;
  initialTitle: string;
  initialContent: TavernPageContent;
  pageWidthIn: number;
  pageHeightIn: number;
}) {
  const { content, commit, undo, redo, canUndo, canRedo } = useHistory(initialContent);
  const [title, setTitle] = useState(initialTitle);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [tight, setTight] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const firstRender = useRef(true);

  // A selection that no longer exists (after undo or a delete) shows no toolbar.
  const selected = selectedId ? findById(content, selectedId) : null;

  /* ---------- Autosave ---------- */
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const timer = setTimeout(async () => {
      setStatus("saving");
      try {
        await saveVenueMenu(menuId, title, content);
        setStatus("saved");
      } catch {
        setStatus("error");
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [menuId, title, content]);

  // "Editing…" as soon as something changes (set from the change handlers below).
  const markEdited = useCallback(() => setStatus("unsaved"), []);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (status === "unsaved" || status === "saving") e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [status]);

  const change = useCallback(
    (next: TavernPageContent, coalesceKey?: string) => {
      markEdited();
      commit(next, coalesceKey);
    },
    [commit, markEdited]
  );

  /* ---------- Keyboard: undo/redo (outside text fields), Escape to deselect ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inText = (e.target as HTMLElement)?.closest?.("[contenteditable], input, textarea, select");
      if (inText) return; // the browser handles undo inside a field being typed in
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        markEdited();
        undo();
      } else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
        e.preventDefault();
        markEdited();
        redo();
      } else if (e.key === "Escape") {
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, markEdited]);

  /* ---------- Editing API for the page ---------- */
  const edit: TavernEditApi = useMemo(
    () => ({
      selectedId,
      select: setSelectedId,
      commitItem: (id, patch) => change(updateItem(content, id, patch)),
      commitSection: (id, patch) => change(updateSection(content, id, patch)),
      commitPage: (patch) => change({ ...content, ...patch }),
      addToEmpty: (target: EmptyTarget) => {
        const [next, id] = target.startsWith("column-") ? addBlockAfter(content, target, "section") : addItemTo(content, target);
        change(next);
        setSelectedId(id);
      },
    }),
    [content, change, selectedId]
  );

  const setSize = (key: keyof TextSizes, value: number) => change({ ...content, sizes: { ...content.sizes, [key]: value } }, `size-${key}`);

  /* ---------- Preview scale and the floating toolbar ---------- */
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(0.5);
  const scale = fitScale * zoom;
  const pageW = pageWidthIn * 96;
  const pageH = pageHeightIn * 96;

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setFitScale((entry.contentRect.width - 4) / pageW));
    observer.observe(el);
    return () => observer.disconnect();
  }, [pageW]);

  const [toolbarPos, setToolbarPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const target = stage && selectedId ? stage.querySelector<HTMLElement>(`[data-sel-id="${selectedId}"]`) : null;
    if (!stage || !target) {
      setToolbarPos(null);
      return;
    }
    const s = stage.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const toolbarH = toolbarRef.current?.offsetHeight ?? 40;
    const above = r.top - s.top - toolbarH - 10;
    setToolbarPos({
      left: Math.min(Math.max(r.left - s.left + r.width / 2, 190), s.width - 190),
      top: above > 0 ? above : r.bottom - s.top + 10,
    });
  }, [selectedId, content, scale]);

  /* ---------- Toolbar for the selection ---------- */
  const select = (id: string) => setSelectedId(id);
  let toolbar: ReactNode = null;
  if (selected?.kind === "item") {
    const item = selected.item;
    toolbar = (
      <>
        {BADGES.map((b: Badge) => (
          <ToolButton key={b} title={content.legend[b]} active={item.badges.includes(b)} onClick={() => change(toggleBadge(content, item.id, b))}>
            {b}
          </ToolButton>
        ))}
        <span className="mx-1 h-5 w-px bg-slate-200" />
        <ToolButton title="Move up" onClick={() => change(moveItem(content, item.id, -1))}>↑</ToolButton>
        <ToolButton title="Move down" onClick={() => change(moveItem(content, item.id, 1))}>↓</ToolButton>
        <ToolButton
          title="Add a dish below"
          onClick={() => {
            const [next, id] = addItemAfter(content, item.id);
            change(next);
            select(id);
          }}
        >
          + Dish below
        </ToolButton>
        <ToolButton title="Delete this dish" danger onClick={() => change(removeItem(content, item.id))}>
          Delete
        </ToolButton>
      </>
    );
  } else if (selected?.kind === "section") {
    const section = selected.section;
    toolbar = (
      <>
        <ToolButton
          title="Add a dish to this section"
          onClick={() => {
            const [next, id] = addItemTo(content, section.id);
            change(next);
            select(id);
          }}
        >
          + Dish
        </ToolButton>
        <ToolButton title="Plain heading" active={section.headingStyle === "stacked"} onClick={() => change(updateSection(content, section.id, { headingStyle: "stacked" }))}>
          Plain
        </ToolButton>
        <ToolButton title="Heading with flourishes" active={section.headingStyle === "flourish"} onClick={() => change(updateSection(content, section.id, { headingStyle: "flourish" }))}>
          –§ §–
        </ToolButton>
        <span className="mx-1 h-5 w-px bg-slate-200" />
        <ToolButton
          title="Add a section below"
          onClick={() => {
            const [next, id] = addBlockAfter(content, section.id, "section");
            change(next);
            select(id);
          }}
        >
          + Section
        </ToolButton>
        <ToolButton title="Add a divider line below" onClick={() => change(addBlockAfter(content, section.id, "divider")[0])}>
          + Divider
        </ToolButton>
        <ToolButton title="Move up" onClick={() => change(moveBlock(content, section.id, -1))}>↑</ToolButton>
        <ToolButton title="Move down" onClick={() => change(moveBlock(content, section.id, 1))}>↓</ToolButton>
        <ToolButton title="Move to the other column" onClick={() => change(moveBlockToOtherColumn(content, section.id))}>
          ⇄ Column
        </ToolButton>
        <ToolButton
          title="Delete this section and its dishes"
          danger
          onClick={() => {
            if (window.confirm(`Delete the "${section.title.replace(/\n/g, " ")}" section and its ${section.items.length} dishes? (Undo can bring it back.)`)) {
              change(removeBlock(content, section.id));
            }
          }}
        >
          Delete
        </ToolButton>
      </>
    );
  } else if (selected?.kind === "divider" && selectedId) {
    const id = selectedId;
    toolbar = (
      <>
        <ToolButton title="Move up" onClick={() => change(moveBlock(content, id, -1))}>↑</ToolButton>
        <ToolButton title="Move down" onClick={() => change(moveBlock(content, id, 1))}>↓</ToolButton>
        <ToolButton title="Move to the other column" onClick={() => change(moveBlockToOtherColumn(content, id))}>
          ⇄ Column
        </ToolButton>
        <ToolButton title="Delete this divider" danger onClick={() => change(removeBlock(content, id))}>
          Delete
        </ToolButton>
      </>
    );
  }

  const statusText: Record<SaveStatus, [string, string]> = {
    saved: ["Saved", "bg-emerald-50 text-emerald-700"],
    saving: ["Saving…", "bg-amber-50 text-amber-700"],
    unsaved: ["Editing…", "bg-sky-50 text-sky-700"],
    error: ["Save failed — check your connection", "bg-red-50 text-red-700"],
  };

  const sideButton = "rounded-xl border border-slate-200 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40";

  return (
    <main className="min-h-screen bg-[linear-gradient(to_bottom,#f8fbff_0%,#f6f8fc_45%,#ffffff_100%)] text-slate-900 print:min-h-0 print:bg-none print:bg-white">
      <style>{`
        .tavern-print-copy { position: fixed; left: -200in; top: 0; pointer-events: none; }
        .tavern-editing [data-sel-id]:hover { outline: 1.5px dashed rgba(124, 58, 237, 0.45); outline-offset: 3px; border-radius: 4px; }
        .tavern-editing [data-sel-id][data-selected] { outline: 2px solid rgba(124, 58, 237, 0.85); outline-offset: 3px; border-radius: 4px; }
        .tavern-editing [data-editable]:focus { background: rgba(124, 58, 237, 0.08); border-radius: 2px; }
        .tavern-editing [data-editable]:empty::before { content: attr(data-placeholder); opacity: 0.35; font-style: italic; }
        @media print {
          @page { size: ${pageWidthIn}in ${pageHeightIn}in; margin: 0; }
          html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
          .tavern-print-copy { position: static; }
        }
      `}</style>

      {/* Screen */}
      <div className="print:hidden">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-3 px-6 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/app/venue-menus" className="rounded-full border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
                ← Tavern Menus
              </Link>
              <input
                value={title}
                onChange={(e) => {
                  markEdited();
                  setTitle(e.target.value);
                }}
                aria-label="Menu name (only shown in the menu list)"
                className="min-w-0 rounded-lg border border-transparent px-2 py-1 text-lg font-bold text-slate-950 outline-none hover:border-slate-200 focus:border-violet-400"
              />
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${statusText[status][1]}`}>{statusText[status][0]}</span>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-full bg-gradient-to-r from-cyan-500 to-violet-500 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition hover:scale-[1.01]"
            >
              Print {pageWidthIn} × {Math.round(pageHeightIn)}
            </button>
          </div>
        </header>

        <div className="mx-auto grid max-w-[1800px] gap-6 px-6 py-5 lg:grid-cols-[260px_1fr]">
          {/* Tools */}
          <aside className="space-y-4 lg:sticky lg:top-[84px] lg:self-start">
            <section className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <button type="button" onClick={() => { markEdited(); undo(); }} disabled={!canUndo} className={sideButton} title="Undo (Ctrl+Z)">
                ↶ Undo
              </button>
              <button type="button" onClick={() => { markEdited(); redo(); }} disabled={!canRedo} className={sideButton} title="Redo (Ctrl+Y)">
                ↷ Redo
              </button>
            </section>

            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Text size</h2>
              <SizeSlider label="Dish names" value={content.sizes.name} onChange={(v) => setSize("name", v)} />
              <SizeSlider label="Descriptions & prices" value={content.sizes.description} onChange={(v) => setSize("description", v)} />
              <SizeSlider label="Section headings" value={content.sizes.heading} onChange={(v) => setSize("heading", v)} />
              <button type="button" onClick={() => change({ ...content, sizes: { name: 1, description: 1, heading: 1 } })} className="text-xs font-semibold text-violet-700 hover:underline">
                Reset to original sizes
              </button>
            </section>

            <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-[0.14em] text-slate-400">
                <span>Zoom</span>
                <span className="tabular-nums normal-case tracking-normal text-slate-500">{Math.round(zoom * 100)}%</span>
              </div>
              <input type="range" min={1} max={2.5} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-violet-600" aria-label="Zoom" />
            </section>

            {tight && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <span className="font-semibold">A column is crowded.</span> Its text was made smaller to fit. Remove a dish, or select a section heading and use
                ⇄ Column to move it.
              </div>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-500 shadow-sm">
              <p className="mb-1 font-bold text-slate-700">How to edit</p>
              <p>Click any text on the menu to change it. Click a dish or a heading for more: allergens, moving, adding and deleting.</p>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Replace this menu with the printed version from October 2026? (Undo can bring your changes back.)")) {
                    change(defaultContentFor(template));
                    setSelectedId(null);
                  }
                }}
                className="mt-3 font-semibold text-red-600 hover:underline"
              >
                Restore printed version
              </button>
            </section>
          </aside>

          {/* The menu */}
          <div ref={scrollerRef} className="overflow-auto rounded-xl lg:h-[calc(100vh-110px)]" onClick={() => setSelectedId(null)}>
            <div ref={stageRef} className="relative" style={{ width: pageW * scale, height: pageH * scale }}>
              <div className="shadow-[0_20px_60px_rgba(15,23,42,0.15)]" style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: pageW }}>
                <TavernPage content={content} onFit={setTight} edit={edit} />
              </div>

              {toolbar && toolbarPos && (
                <div
                  ref={toolbarRef}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 px-1.5 py-1 shadow-lg backdrop-blur"
                  style={{ left: toolbarPos.left, top: toolbarPos.top }}
                >
                  {toolbar}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Print: the page at full size, without editing outlines. Laid out off-screen
          (not hidden) so its fit-to-page measurements work. */}
      <div className="tavern-print-copy" aria-hidden="true">
        <TavernPage content={content} />
      </div>
    </main>
  );
}
