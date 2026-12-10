export const dynamic = "force-dynamic";

import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getVenueMenuWorkspace } from "@/lib/venueMenus/access";
import { VENUE_MENU_TEMPLATES } from "@/lib/venueMenus/content";
import { cleanContent } from "@/lib/venueMenus/validate";
import VenueMenuEditor from "./VenueMenuEditor";

export default async function VenueMenuPage({ params }: { params: Promise<{ id: string }> }) {
  const ws = await getVenueMenuWorkspace();
  if (!ws) redirect("/app");

  const { id } = await params;
  const menu = await prisma.venueMenu.findFirst({
    where: { id, organizationId: ws.organizationId },
    select: { id: true, title: true, template: true, content: true },
  });
  if (!menu) notFound();

  const template = VENUE_MENU_TEMPLATES[menu.template] ?? VENUE_MENU_TEMPLATES["tavern-supper"];

  return (
    <VenueMenuEditor
      menuId={menu.id}
      template={template.id}
      initialTitle={menu.title}
      initialContent={cleanContent(menu.content, menu.template)}
      pageWidthIn={template.width}
      pageHeightIn={template.height}
    />
  );
}
