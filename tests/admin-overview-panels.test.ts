import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  OVERVIEW_PANEL_TITLES,
  OVERVIEW_TILE_IDS,
  SECOND_ROW_TILE_IDS,
  TOP_ROW_TILE_IDS,
  closeOverviewTile,
  isOverviewTileActive,
  orderedActiveOverviewTiles,
  toggleOverviewTile,
  type OverviewTileId,
} from "@/lib/admin/overview-panels";

const root = path.join(import.meta.dirname, "..");

function clickTile(active: ReadonlySet<OverviewTileId>, tile: OverviewTileId) {
  return toggleOverviewTile(active, tile);
}

test("overview exposes all 10 independently selectable tiles", () => {
  assert.equal(OVERVIEW_TILE_IDS.length, 10);
  assert.deepEqual([...TOP_ROW_TILE_IDS], [
    "workers",
    "activeClinics",
    "openJobs",
    "pendingApps",
    "totalRevenue",
    "premiumSubs",
  ]);
  assert.deepEqual([...SECOND_ROW_TILE_IDS], [
    "messages",
    "reviews",
    "credentials",
    "unclaimed",
  ]);
  assert.equal(new Set(OVERVIEW_TILE_IDS).size, 10);
});

test("clicking an inactive tile selects only that tile", () => {
  for (const tile of OVERVIEW_TILE_IDS) {
    const active = clickTile(new Set(), tile);
    assert.deepEqual([...active], [tile]);
    for (const other of OVERVIEW_TILE_IDS) {
      assert.equal(isOverviewTileActive(active, other), other === tile);
    }
  }
});

test("multiple tiles can be selected at the same time", () => {
  let active = clickTile(new Set(), "workers");
  active = clickTile(active, "messages");
  active = clickTile(active, "premiumSubs");

  assert.equal(isOverviewTileActive(active, "workers"), true);
  assert.equal(isOverviewTileActive(active, "messages"), true);
  assert.equal(isOverviewTileActive(active, "premiumSubs"), true);
  assert.equal(isOverviewTileActive(active, "reviews"), false);
  assert.deepEqual(orderedActiveOverviewTiles(active), [
    "workers",
    "premiumSubs",
    "messages",
  ]);
});

test("all 10 tiles can be selected together and stack in tile order", () => {
  let active = new Set<OverviewTileId>();
  for (const tile of OVERVIEW_TILE_IDS) {
    active = clickTile(active, tile);
  }

  assert.equal(active.size, 10);
  for (const tile of OVERVIEW_TILE_IDS) {
    assert.equal(isOverviewTileActive(active, tile), true);
  }
  assert.deepEqual(orderedActiveOverviewTiles(active), [...OVERVIEW_TILE_IDS]);
});

test("clicking an already-active tile closes only that tile", () => {
  let active = clickTile(new Set(), "messages");
  active = clickTile(active, "reviews");
  active = clickTile(active, "unclaimed");
  active = clickTile(active, "reviews");

  assert.equal(isOverviewTileActive(active, "messages"), true);
  assert.equal(isOverviewTileActive(active, "reviews"), false);
  assert.equal(isOverviewTileActive(active, "unclaimed"), true);
  assert.deepEqual(orderedActiveOverviewTiles(active), ["messages", "unclaimed"]);
});

test("closing a panel with the close action leaves the other selected tiles open", () => {
  let active = new Set<OverviewTileId>(OVERVIEW_TILE_IDS);
  active = closeOverviewTile(active, "credentials");

  assert.equal(active.size, 9);
  assert.equal(isOverviewTileActive(active, "credentials"), false);
  assert.equal(isOverviewTileActive(active, "messages"), true);
  assert.equal(isOverviewTileActive(active, "workers"), true);
  assert.deepEqual(
    orderedActiveOverviewTiles(active),
    OVERVIEW_TILE_IDS.filter((tile) => tile !== "credentials"),
  );
});

test("top-row tiles no longer share a combined panel", () => {
  let active = clickTile(new Set(), "workers");
  assert.equal(isOverviewTileActive(active, "activeClinics"), false);

  active = clickTile(active, "activeClinics");
  assert.equal(isOverviewTileActive(active, "workers"), true);
  assert.equal(isOverviewTileActive(active, "activeClinics"), true);

  active = clickTile(new Set(), "totalRevenue");
  assert.equal(isOverviewTileActive(active, "premiumSubs"), false);
  active = clickTile(active, "premiumSubs");
  assert.equal(isOverviewTileActive(active, "totalRevenue"), true);
  assert.equal(isOverviewTileActive(active, "premiumSubs"), true);
});

test("each tile has its own panel title and the overview omits the combined engagement card", () => {
  assert.equal(OVERVIEW_PANEL_TITLES.workers, "Dental Professionals");
  assert.equal(OVERVIEW_PANEL_TITLES.activeClinics, "Active Clinics");
  assert.equal(OVERVIEW_PANEL_TITLES.openJobs, "Open Jobs");
  assert.equal(OVERVIEW_PANEL_TITLES.pendingApps, "Pending Applications");
  assert.equal(OVERVIEW_PANEL_TITLES.totalRevenue, "Revenue");
  assert.equal(OVERVIEW_PANEL_TITLES.premiumSubs, "Premium Subscriptions");
  assert.equal(OVERVIEW_PANEL_TITLES.messages, "Messages");
  assert.equal(OVERVIEW_PANEL_TITLES.reviews, "Reviews");
  assert.equal(OVERVIEW_PANEL_TITLES.credentials, "Credentials");
  assert.equal(OVERVIEW_PANEL_TITLES.unclaimed, "Unclaimed Offices");

  const source = fs.readFileSync(
    path.join(root, "src/components/admin/kpi-detail-panels.tsx"),
    "utf8",
  );
  assert.equal(source.includes("Platform Engagement"), false);
  assert.equal(source.includes("engagement"), false);
  assert.match(source, /label="Dental Professionals"/);
  assert.equal(source.includes('label="Workers"'), false);
  assert.match(source, /toggleTile\("workers"\)/);
  assert.match(source, /toggleTile\("activeClinics"\)/);
  assert.match(source, /toggleTile\("openJobs"\)/);
  assert.match(source, /toggleTile\("pendingApps"\)/);
  assert.match(source, /toggleTile\("totalRevenue"\)/);
  assert.match(source, /toggleTile\("premiumSubs"\)/);
  assert.match(source, /toggleTile\("messages"\)/);
  assert.match(source, /toggleTile\("reviews"\)/);
  assert.match(source, /toggleTile\("credentials"\)/);
  assert.match(source, /toggleTile\("unclaimed"\)/);
  assert.match(source, /openTiles\.map/);
  assert.match(source, /closeTile\(tile\)/);
});

test("admin overview queries load a dedicated data source for every tile", () => {
  const source = fs.readFileSync(
    path.join(root, "src/lib/db/admin-kpi-actions.ts"),
    "utf8",
  );
  for (const fn of [
    "getWorkerDetails",
    "getActiveClinicDetails",
    "getOpenJobDetails",
    "getPendingApplicationDetails",
    "getRevenueDetails",
    "getPremiumSubscriptionDetails",
    "getMessageDetails",
    "getReviewDetails",
    "getCredentialDetails",
    "getUnclaimedClinicDetails",
  ]) {
    assert.match(source, new RegExp(`export async function ${fn}`));
  }
});

test("admin overview page renders KPI panels without feature toggles", () => {
  const source = fs.readFileSync(path.join(root, "src/app/admin/page.tsx"), "utf8");
  assert.match(source, /KpiDetailPanels/);
  assert.equal(source.includes("AdminFeatureToggles"), false);
  assert.equal(source.includes("feature-flags"), false);
});
