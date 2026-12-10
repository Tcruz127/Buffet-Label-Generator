import { getMenuWorkspace, type MenuWorkspace } from "@/lib/menus";

/**
 * Restaurant menus (the Crystal Tavern) are built for Crystal Springs only,
 * so they're shown to members of that one organization:
 * "CS Banquets @ Grand Cascades Lodge".
 */
export const CRYSTAL_SPRINGS_ORG_ID = "cmocxti1r000004jpf0cdsi2s";

/** The workspace for a Crystal Springs member, otherwise null. */
export async function getVenueMenuWorkspace(): Promise<(MenuWorkspace & { organizationId: string }) | null> {
  const ws = await getMenuWorkspace();
  if (ws?.organizationId !== CRYSTAL_SPRINGS_ORG_ID) return null;
  return { ...ws, organizationId: ws.organizationId };
}

/** Whether to show the Tavern Menus button on the dashboard. */
export function hasVenueMenus(organizationId: string | null | undefined) {
  return organizationId === CRYSTAL_SPRINGS_ORG_ID;
}
