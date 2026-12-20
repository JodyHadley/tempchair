export const OVERVIEW_TILE_IDS = [
  "workers",
  "activeClinics",
  "openJobs",
  "pendingApps",
  "totalRevenue",
  "premiumSubs",
  "messages",
  "reviews",
  "credentials",
  "unclaimed",
] as const;

export type OverviewTileId = (typeof OVERVIEW_TILE_IDS)[number];

export const TOP_ROW_TILE_IDS = [
  "workers",
  "activeClinics",
  "openJobs",
  "pendingApps",
  "totalRevenue",
  "premiumSubs",
] as const satisfies readonly OverviewTileId[];

export const SECOND_ROW_TILE_IDS = [
  "messages",
  "reviews",
  "credentials",
  "unclaimed",
] as const satisfies readonly OverviewTileId[];

export const OVERVIEW_PANEL_TITLES: Record<OverviewTileId, string> = {
  workers: "Dental Professionals",
  activeClinics: "Active Clinics",
  openJobs: "Open Jobs",
  pendingApps: "Pending Applications",
  totalRevenue: "Revenue",
  premiumSubs: "Premium Subscriptions",
  messages: "Messages",
  reviews: "Reviews",
  credentials: "Credentials",
  unclaimed: "Unclaimed Offices",
};

export function toggleOverviewTile(
  active: ReadonlySet<OverviewTileId>,
  tile: OverviewTileId,
): Set<OverviewTileId> {
  const next = new Set(active);
  if (next.has(tile)) next.delete(tile);
  else next.add(tile);
  return next;
}

export function closeOverviewTile(
  active: ReadonlySet<OverviewTileId>,
  tile: OverviewTileId,
): Set<OverviewTileId> {
  const next = new Set(active);
  next.delete(tile);
  return next;
}

export function isOverviewTileActive(
  active: ReadonlySet<OverviewTileId>,
  tile: OverviewTileId,
): boolean {
  return active.has(tile);
}

export function orderedActiveOverviewTiles(
  active: ReadonlySet<OverviewTileId>,
): OverviewTileId[] {
  return OVERVIEW_TILE_IDS.filter((tile) => active.has(tile));
}
