/**
 * Google Maps Embed and external Maps URLs for clinic profiles.
 *
 * NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is a browser Maps Embed key. Restrict it by
 * HTTP referrer in Google Cloud. Missing or blank keys must never produce an
 * iframe URL.
 */

export type ClinicMapPlace = {
  name?: string | null;
  address?: string | null;
  location?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type ClinicDirectoryAccess = "names" | "full";

export type ClinicLocationPanelModel = {
  addressLabel: string;
  mapsSearchUrl: string | null;
  mapEmbedUrl: string | null;
  streetViewEmbedUrl: string | null;
  hasApiKey: boolean;
  hasCoordinates: boolean;
};

const MAPS_EMBED_PLACE = "https://www.google.com/maps/embed/v1/place";
const MAPS_EMBED_STREET_VIEW = "https://www.google.com/maps/embed/v1/streetview";
const MAPS_SEARCH = "https://www.google.com/maps/search/";

export function normalizeGoogleMapsApiKey(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Static env access so Next.js can inline NEXT_PUBLIC_GOOGLE_MAPS_API_KEY. */
export function readGoogleMapsApiKey(
  value: string | null | undefined = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
): string | null {
  return normalizeGoogleMapsApiKey(value);
}

export function isValidLatitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -90 && value <= 90;
}

export function isValidLongitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180;
}

export function clinicHasCoordinates(place: ClinicMapPlace): boolean {
  return isValidLatitude(place.latitude) && isValidLongitude(place.longitude);
}

function trimmed(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Place query for Maps Embed and external search.
 * Prefers a street address (optionally prefixed with the clinic name), then
 * verified coordinates, then clinic name + city/location.
 */
export function clinicPlaceQuery(place: ClinicMapPlace): string | null {
  const name = trimmed(place.name);
  const address = trimmed(place.address);
  const location = trimmed(place.location);

  if (address) {
    if (name && !address.toLowerCase().includes(name.toLowerCase())) {
      return `${name}, ${address}`;
    }
    return address;
  }

  if (clinicHasCoordinates(place)) {
    return `${place.latitude},${place.longitude}`;
  }

  if (name && location) return `${name}, ${location}`;
  if (location) return location;
  return null;
}

export function buildClinicMapEmbedUrl(
  place: ClinicMapPlace,
  apiKey: string | null | undefined,
): string | null {
  const key = normalizeGoogleMapsApiKey(apiKey);
  if (!key) return null;
  const query = clinicPlaceQuery(place);
  if (!query) return null;
  const params = new URLSearchParams({ key, q: query });
  return `${MAPS_EMBED_PLACE}?${params.toString()}`;
}

export function buildClinicStreetViewEmbedUrl(
  place: ClinicMapPlace,
  apiKey: string | null | undefined,
): string | null {
  const key = normalizeGoogleMapsApiKey(apiKey);
  if (!key) return null;
  if (!clinicHasCoordinates(place)) return null;
  const params = new URLSearchParams({
    key,
    location: `${place.latitude},${place.longitude}`,
  });
  return `${MAPS_EMBED_STREET_VIEW}?${params.toString()}`;
}

export function buildClinicGoogleMapsSearchUrl(place: ClinicMapPlace): string | null {
  const query = clinicPlaceQuery(place);
  if (!query) return null;
  const params = new URLSearchParams({ api: "1", query });
  return `${MAPS_SEARCH}?${params.toString()}`;
}

/**
 * Location panel data for a clinic profile. Signed-out / names-only viewers
 * receive null so address, coordinates, and map URLs never reach the page.
 */
export function clinicLocationPanelForViewer(
  clinic: {
    access: ClinicDirectoryAccess;
    name: string;
    address?: string | null;
    location?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  },
  apiKey: string | null | undefined = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
): ClinicLocationPanelModel | null {
  if (clinic.access !== "full") return null;

  const place: ClinicMapPlace = {
    name: clinic.name,
    address: clinic.address,
    location: clinic.location,
    latitude: clinic.latitude ?? null,
    longitude: clinic.longitude ?? null,
  };
  const key = normalizeGoogleMapsApiKey(apiKey);
  const addressLabel =
    trimmed(clinic.address) || trimmed(clinic.location) || trimmed(clinic.name) || "Location";

  return {
    addressLabel,
    mapsSearchUrl: buildClinicGoogleMapsSearchUrl(place),
    mapEmbedUrl: buildClinicMapEmbedUrl(place, key),
    streetViewEmbedUrl: buildClinicStreetViewEmbedUrl(place, key),
    hasApiKey: Boolean(key),
    hasCoordinates: clinicHasCoordinates(place),
  };
}
