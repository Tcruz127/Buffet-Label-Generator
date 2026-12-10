"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getVenueMenuWorkspace } from "@/lib/venueMenus/access";
import { VENUE_MENU_TEMPLATES, defaultContentFor } from "@/lib/venueMenus/content";
import { cleanContent } from "@/lib/venueMenus/validate";

async function requireWorkspace() {
  const ws = await getVenueMenuWorkspace();
  if (!ws) throw new Error("Restaurant menus aren't enabled for this account.");
  return ws;
}

async function requireMenu(id: string) {
  const ws = await requireWorkspace();
  const menu = await prisma.venueMenu.findFirst({ where: { id, organizationId: ws.organizationId } });
  if (!menu) throw new Error("Menu not found.");
  return { ws, menu };
}

/** A new menu from a template, starting with the current printed content. */
export async function createVenueMenu(template: string) {
  const ws = await requireWorkspace();
  const tpl = VENUE_MENU_TEMPLATES[template];
  if (!tpl) throw new Error("Unknown menu template.");

  const menu = await prisma.venueMenu.create({
    data: {
      organizationId: ws.organizationId,
      userId: ws.userId,
      template: tpl.id,
      title: tpl.name.replace(/^Crystal Tavern — /, "").replace(/\s*\(.*\)$/, ""),
      content: defaultContentFor(tpl.id),
    },
    select: { id: true },
  });
  revalidatePath("/app/venue-menus");
  redirect(`/app/venue-menus/${menu.id}`);
}

export async function saveVenueMenu(id: string, title: string, content: unknown) {
  const { menu } = await requireMenu(id);
  await prisma.venueMenu.update({
    where: { id: menu.id },
    data: { title: title.trim().slice(0, 80) || menu.title, content: cleanContent(content, menu.template) },
  });
  return { savedAt: new Date().toISOString() };
}

/** A copy to work on (e.g. a holiday version), leaving the original as is. */
export async function duplicateVenueMenu(id: string) {
  const { ws, menu } = await requireMenu(id);
  const copy = await prisma.venueMenu.create({
    data: {
      organizationId: ws.organizationId,
      userId: ws.userId,
      venue: menu.venue,
      template: menu.template,
      title: `${menu.title} (copy)`.slice(0, 80),
      content: menu.content ?? defaultContentFor(menu.template),
    },
    select: { id: true },
  });
  revalidatePath("/app/venue-menus");
  redirect(`/app/venue-menus/${copy.id}`);
}

export async function deleteVenueMenu(id: string) {
  const { menu } = await requireMenu(id);
  await prisma.venueMenu.delete({ where: { id: menu.id } });
  revalidatePath("/app/venue-menus");
}
