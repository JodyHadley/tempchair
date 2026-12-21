import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  SIGNED_OUT_VIEWER,
  type DirectoryViewer,
} from "@/lib/access/directory-access";
import {
  payloadHasRestrictedKeys,
  RESTRICTED_CLINIC_FIELDS,
  serializeClinicForViewer,
  type ClinicFullRecord,
} from "@/lib/access/directory-serialize";
import { clinicDetailResponse } from "@/lib/access/directory-responses";
import {
  buildClinicGoogleMapsSearchUrl,
  buildClinicMapEmbedUrl,
  buildClinicStreetViewEmbedUrl,
  clinicLocationPanelForViewer,
  clinicPlaceQuery,
  normalizeGoogleMapsApiKey,
} from "@/lib/maps/clinic-map";

const TEST_KEY = "test-maps-key";

const clinic: ClinicFullRecord = {
  id: "clinic-1",
  name: "Boise Family Dentistry",
  initials: "BF",
  location: "Boise, ID",
  address: "1234 Main St, Boise, ID 83702",
  latitude: 43.615,
  longitude: -116.2023,
  phone: "(208) 555-0101",
  description: "Family practice",
  website: "https://example.com",
  logoUrl: "/logo.png",
  rating: 4.8,
  reviewCount: 18,
  claimed: true,
};

function readSrc(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), "utf8");
}

function viewer(partial: Partial<DirectoryViewer>): DirectoryViewer {
  return { ...SIGNED_OUT_VIEWER, signedIn: true, ...partial };
}

test("normalizeGoogleMapsApiKey treats blank values as unset", () => {
  assert.equal(normalizeGoogleMapsApiKey(undefined), null);
  assert.equal(normalizeGoogleMapsApiKey(null), null);
  assert.equal(normalizeGoogleMapsApiKey(""), null);
  assert.equal(normalizeGoogleMapsApiKey("   "), null);
  assert.equal(normalizeGoogleMapsApiKey("  abc  "), "abc");
});

test("clinicPlaceQuery prefers clinic name plus address and escapes nothing itself", () => {
  assert.equal(
    clinicPlaceQuery({
      name: "Boise Family Dentistry",
      address: "1234 Main St, Boise, ID 83702",
    }),
    "Boise Family Dentistry, 1234 Main St, Boise, ID 83702",
  );
  assert.equal(
    clinicPlaceQuery({
      name: "Boise Family Dentistry",
      address: "Boise Family Dentistry, 1234 Main St",
    }),
    "Boise Family Dentistry, 1234 Main St",
  );
});

test("map embed URL uses encoded address query when API key and address are present", () => {
  const url = buildClinicMapEmbedUrl(
    {
      name: "A & B Dental",
      address: "100 Main St #2, Boise, ID",
    },
    TEST_KEY,
  );
  assert.ok(url);
  const parsed = new URL(url);
  assert.equal(parsed.origin + parsed.pathname, "https://www.google.com/maps/embed/v1/place");
  assert.equal(parsed.searchParams.get("key"), TEST_KEY);
  assert.equal(parsed.searchParams.get("q"), "A & B Dental, 100 Main St #2, Boise, ID");
  assert.equal(url.includes("A & B"), false);
  assert.ok(url.includes("A+%26+B") || url.includes("A%20%26%20B"));
});

test("map embed URL works from address before coordinates are geocoded", () => {
  const url = buildClinicMapEmbedUrl(
    {
      name: "Boise Family Dentistry",
      address: "1234 Main St, Boise, ID 83702",
      latitude: null,
      longitude: null,
    },
    TEST_KEY,
  );
  assert.ok(url);
  assert.equal(new URL(url).searchParams.get("q")?.includes("1234 Main St"), true);
});

test("map embed URL falls back to coordinates when address is missing", () => {
  const url = buildClinicMapEmbedUrl(
    { name: "Office", latitude: 43.615, longitude: -116.2023 },
    TEST_KEY,
  );
  assert.ok(url);
  assert.equal(new URL(url).searchParams.get("q"), "43.615,-116.2023");
});

test("map embed URL is omitted when address is missing and coordinates are unset", () => {
  assert.equal(buildClinicMapEmbedUrl({ name: "", address: "", location: "" }, TEST_KEY), null);
  assert.equal(clinicPlaceQuery({ name: "", address: "  ", location: "" }), null);
});

test("map embed URL is omitted when the API key is missing", () => {
  const place = { name: clinic.name, address: clinic.address };
  assert.equal(buildClinicMapEmbedUrl(place, undefined), null);
  assert.equal(buildClinicMapEmbedUrl(place, ""), null);
  assert.equal(buildClinicMapEmbedUrl(place, "   "), null);
});

test("street view embed URL uses valid latitude and longitude", () => {
  const url = buildClinicStreetViewEmbedUrl(
    { latitude: 43.615, longitude: -116.2023 },
    TEST_KEY,
  );
  assert.ok(url);
  const parsed = new URL(url);
  assert.equal(parsed.origin + parsed.pathname, "https://www.google.com/maps/embed/v1/streetview");
  assert.equal(parsed.searchParams.get("key"), TEST_KEY);
  assert.equal(parsed.searchParams.get("location"), "43.615,-116.2023");
});

test("street view embed URL is omitted when latitude or longitude is missing", () => {
  assert.equal(buildClinicStreetViewEmbedUrl({ latitude: 43.615, longitude: null }, TEST_KEY), null);
  assert.equal(buildClinicStreetViewEmbedUrl({ latitude: null, longitude: -116.2 }, TEST_KEY), null);
  assert.equal(buildClinicStreetViewEmbedUrl({}, TEST_KEY), null);
});

test("street view embed URL rejects invalid or out-of-range coordinates", () => {
  assert.equal(buildClinicStreetViewEmbedUrl({ latitude: 91, longitude: 0 }, TEST_KEY), null);
  assert.equal(buildClinicStreetViewEmbedUrl({ latitude: -91, longitude: 0 }, TEST_KEY), null);
  assert.equal(buildClinicStreetViewEmbedUrl({ latitude: 0, longitude: 181 }, TEST_KEY), null);
  assert.equal(buildClinicStreetViewEmbedUrl({ latitude: 0, longitude: -181 }, TEST_KEY), null);
  assert.equal(buildClinicStreetViewEmbedUrl({ latitude: Number.NaN, longitude: 0 }, TEST_KEY), null);
  assert.equal(
    buildClinicStreetViewEmbedUrl({ latitude: 0, longitude: Number.POSITIVE_INFINITY }, TEST_KEY),
    null,
  );
});

test("street view embed URL is omitted when the API key is missing", () => {
  const place = { latitude: 43.615, longitude: -116.2023 };
  assert.equal(buildClinicStreetViewEmbedUrl(place, undefined), null);
  assert.equal(buildClinicStreetViewEmbedUrl(place, ""), null);
});

test("external Google Maps search URL encodes the clinic query", () => {
  const url = buildClinicGoogleMapsSearchUrl({
    name: "A & B Dental",
    address: "100 Main St, Boise, ID",
  });
  assert.ok(url);
  const parsed = new URL(url);
  assert.equal(parsed.origin + parsed.pathname, "https://www.google.com/maps/search/");
  assert.equal(parsed.searchParams.get("api"), "1");
  assert.equal(parsed.searchParams.get("query"), "A & B Dental, 100 Main St, Boise, ID");
  assert.equal(url.includes("A & B"), false);
});

test("external Google Maps search URL is omitted when there is no place query", () => {
  assert.equal(buildClinicGoogleMapsSearchUrl({ name: "", address: "", location: "" }), null);
});

test("signed-out clinic profile view never exposes address, coordinates, or map panel", () => {
  const serialized = serializeClinicForViewer(clinic, SIGNED_OUT_VIEWER);
  assert.equal(serialized.access, "names");
  assert.equal("address" in serialized, false);
  assert.equal("latitude" in serialized, false);
  assert.equal("longitude" in serialized, false);
  assert.equal("location" in serialized, false);

  const panel = clinicLocationPanelForViewer(serialized, TEST_KEY);
  assert.equal(panel, null);

  const detail = clinicDetailResponse(SIGNED_OUT_VIEWER, clinic);
  assert.deepEqual(payloadHasRestrictedKeys(detail.body, RESTRICTED_CLINIC_FIELDS), []);
  const payload = JSON.stringify(detail.body);
  assert.equal(payload.includes(clinic.address), false);
  assert.equal(payload.includes("43.615"), false);
  assert.equal(payload.includes("-116.2023"), false);
  assert.equal(payload.includes("maps/embed"), false);
  assert.equal(payload.includes("Street View"), false);

  const page = readSrc("src/app/(dashboard)/clinics/[id]/page.tsx");
  assert.match(page, /clinicLocationPanelForViewer/);
  assert.match(page, /clinic.access === "names"/);
  assert.match(page, /\{locationPanel \? \(\s*<ClinicLocationPanel/);
  const namesBranch = page.slice(
    page.indexOf('clinic.access === "names"'),
    page.indexOf("clinic.access === \"full\" && clinic.logoUrl"),
  );
  assert.equal(namesBranch.includes("clinic.address"), false);
  assert.equal(namesBranch.includes("latitude"), false);
  assert.equal(namesBranch.includes("ClinicLocationPanel"), false);
  assert.equal(namesBranch.includes("maps/embed"), false);

  const queries = readSrc("src/lib/access/directory-queries.ts");
  const nameSelect = queries.slice(
    queries.indexOf("const CLINIC_NAME_SELECT"),
    queries.indexOf("const CLINIC_FULL_SELECT"),
  );
  assert.equal(nameSelect.includes("address"), false);
  assert.equal(nameSelect.includes("latitude"), false);
  assert.equal(nameSelect.includes("longitude"), false);
  assert.match(queries, /latitude: true/);
  assert.match(queries, /longitude: true/);
  assert.match(queries, /if \(canViewFullClinicDetails\(viewer\)\)/);
});

test("signed-in clinic profile can build a location panel with map URLs", () => {
  const signedIn = serializeClinicForViewer(clinic, viewer({ role: "worker", profileId: "worker-1" }));
  assert.equal(signedIn.access, "full");
  const panel = clinicLocationPanelForViewer(signedIn, TEST_KEY);
  assert.ok(panel);
  assert.equal(panel?.hasApiKey, true);
  assert.equal(panel?.hasCoordinates, true);
  assert.ok(panel?.mapEmbedUrl?.includes("/maps/embed/v1/place"));
  assert.ok(panel?.streetViewEmbedUrl?.includes("/maps/embed/v1/streetview"));
  assert.ok(panel?.mapsSearchUrl?.includes("/maps/search/"));
});

test("location panel without an API key keeps the external Maps link and skips iframes", () => {
  const signedIn = serializeClinicForViewer(clinic, viewer({ role: "clinic", profileId: "clinic-1" }));
  const panel = clinicLocationPanelForViewer(signedIn, "");
  assert.ok(panel);
  assert.equal(panel?.hasApiKey, false);
  assert.equal(panel?.mapEmbedUrl, null);
  assert.equal(panel?.streetViewEmbedUrl, null);
  assert.ok(panel?.mapsSearchUrl);
});
