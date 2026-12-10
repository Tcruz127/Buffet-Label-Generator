export const dynamic = "force-dynamic";

import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getVenueMenuWorkspace } from "@/lib/venueMenus/access";
import { VENUE_MENU_TEMPLATES } from "@/lib/venueMenus/content";
import { createVenueMenu } from "./actions";
import VenueMenuRowActions from "./VenueMenuRowActions";

export default async function VenueMenusPage() {
  const ws = await getVenueMenuWorkspace();
  if (!ws) redirect("/app");

  const menus = await prisma.venueMenu.findMany({
    where: { organizationId: ws.organizationId },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, template: true, venue: true, updatedAt: true },
  });

  return (
    <main className="min-h-screen bg-[linear-gradient(to_bottom,#f8fbff_0%,#f6f8fc_45%,#ffffff_100%)] text-slate-900">
      <div className="mx-auto max-w-6xl px-6 py-8 lg:px-8">
        <Link href="/app" className="text-sm font-medium text-slate-500 transition hover:text-slate-900">
          ← Dashboard
        </Link>

        <div className="mb-8 mt-4 rounded-[2rem] border border-slate-200/80 bg-white/85 p-6 shadow-[0_20px_60px_rgba(15,23,42,0.08)] xl:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="text-3xl font-black tracking-tight text-slate-950 md:text-4xl">Crystal Tavern Menus</h1>
              <p className="mt-2 max-w-xl text-sm text-slate-500">
                Edit dishes, prices, descriptions and allergens. The Tavern&apos;s layout, fonts and artwork stay exactly as
                designed. Each menu is edited on its own.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.values(VENUE_MENU_TEMPLATES).map((tpl) => (
                <form key={tpl.id} action={createVenueMenu.bind(null, tpl.id)}>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-cyan-500 to-violet-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition hover:scale-[1.01]"
                  >
                    + New {tpl.name.replace(/^Crystal Tavern — /, "")}
                  </button>
                </form>
              ))}
            </div>
          </div>
        </div>

        {menus.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-12 text-center">
            <h2 className="text-lg font-bold text-slate-900">No menus yet</h2>
            <p className="mt-1 text-sm text-slate-500">
              Start one above. It opens with the menu as it&apos;s printed today, ready to edit.
            </p>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {menus.map((menu) => (
              <li key={menu.id} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
                <Link href={`/app/venue-menus/${menu.id}`} className="min-w-0 flex-1">
                  <h3 className="truncate text-lg font-bold text-slate-950">{menu.title}</h3>
                  <p className="mt-3 text-xs font-medium uppercase tracking-[0.14em] text-slate-400">
                    {menu.venue} · {VENUE_MENU_TEMPLATES[menu.template]?.name.replace(/^Crystal Tavern — /, "") ?? menu.template}
                  </p>
                </Link>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-400">
                    Updated {menu.updatedAt.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </span>
                  <VenueMenuRowActions menuId={menu.id} title={menu.title} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
