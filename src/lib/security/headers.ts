/**
 * Static security headers for every route.
 *
 * CSP is set from `headers()` in next.config rather than a per-request nonce.
 * A nonce would force every page to render dynamically. Next.js still injects
 * inline bootstrap scripts and styles, so production keeps `'unsafe-inline'`
 * and development also keeps `'unsafe-eval'` (React's dev error overlay).
 *
 * Origins below are the ones this app actually contacts from the browser:
 * - Supabase Auth (`NEXT_PUBLIC_SUPABASE_URL`, plus `*.supabase.co` / realtime `wss`)
 * - Cloudflare Turnstile (`https://challenges.cloudflare.com` script + iframe)
 * - Vercel Web Analytics (dev script on `va.vercel-scripts.com`; production
 *   script is same-origin `/_vercel/insights/script.js`; beacons may go to
 *   `vitals.vercel-insights.com`)
 * - Stripe Checkout is a top-level redirect to `checkout.stripe.com`. Stripe.js,
 *   Elements, and embedded Checkout frames are allowlisted so they are not
 *   blocked if used. This app does not load Google Pay / Payment Request on
 *   our own origin.
 * - Geist is self-hosted by `next/font/google`. No `fonts.googleapis.com`,
 *   `fonts.gstatic.com`, or Google Analytics tag is used.
 * - Clinic logos are same-origin under `/clinic-logos/`, or an arbitrary
 *   https URL when the scraper could not download one.
 * - Google Maps Embed iframes on signed-in clinic profiles
 *   (`https://www.google.com/maps/embed/` and `maps.google.com`).
 * - Have I Been Pwned is called only from the server, so it is not in CSP.
 */

export const SECURITY_HEADERS_SOURCE = "/(.*)";

export type SecurityHeader = { key: string; value: string };

export type SecurityHeaderOptions = {
  /** React dev overlay needs `'unsafe-eval'`. Production must not set it. */
  isDev?: boolean;
  /** `NEXT_PUBLIC_SUPABASE_URL`. Its origin is added to connect-src. */
  supabaseUrl?: string | null;
};

const PERMISSIONS_POLICY = [
  "camera=()",
  "microphone=()",
  "geolocation=()",
  "payment=()",
  "usb=()",
  "bluetooth=()",
  "accelerometer=()",
  "gyroscope=()",
  "magnetometer=()",
  "midi=()",
  "screen-wake-lock=()",
  "xr-spatial-tracking=()",
].join(", ");

function unique(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

function directive(name: string, values: readonly string[] = []): string {
  const tokens = unique(values);
  return tokens.length === 0 ? name : `${name} ${tokens.join(" ")}`;
}

function supabaseConnectSources(supabaseUrl: string | null | undefined): string[] {
  const sources = ["https://*.supabase.co", "wss://*.supabase.co"];
  if (!supabaseUrl) return sources;
  let url: URL;
  try {
    url = new URL(supabaseUrl);
  } catch {
    return sources;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return sources;
  sources.push(url.origin);
  const wsProtocol = url.protocol === "https:" ? "wss:" : "ws:";
  sources.push(`${wsProtocol}//${url.host}`);
  return sources;
}

export function contentSecurityPolicy(options: SecurityHeaderOptions = {}): string {
  const isDev = options.isDev ?? process.env.NODE_ENV === "development";
  const supabaseUrl =
    options.supabaseUrl === undefined ? process.env.NEXT_PUBLIC_SUPABASE_URL : options.supabaseUrl;

  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(isDev ? ["'unsafe-eval'"] : []),
    "https://va.vercel-scripts.com",
    "https://challenges.cloudflare.com",
    "https://js.stripe.com",
    "https://*.js.stripe.com",
    "https://m.stripe.network",
  ];

  const connectSrc = [
    "'self'",
    ...supabaseConnectSources(supabaseUrl),
    "https://challenges.cloudflare.com",
    "https://api.stripe.com",
    "https://checkout.stripe.com",
    "https://m.stripe.network",
    "https://q.stripe.com",
    "https://r.stripe.com",
    "https://va.vercel-scripts.com",
    "https://vitals.vercel-insights.com",
  ];

  const frameSrc = [
    "https://challenges.cloudflare.com",
    "https://js.stripe.com",
    "https://*.js.stripe.com",
    "https://hooks.stripe.com",
    "https://checkout.stripe.com",
    "https://m.stripe.network",
    "https://www.google.com",
    "https://maps.google.com",
  ];

  return [
    directive("default-src", ["'self'"]),
    directive("script-src", scriptSrc),
    directive("style-src", ["'self'", "'unsafe-inline'"]),
    directive("img-src", ["'self'", "data:", "blob:", "https:"]),
    directive("font-src", ["'self'"]),
    directive("connect-src", connectSrc),
    directive("frame-src", frameSrc),
    directive("worker-src", ["'self'", "blob:", "https://js.stripe.com", "https://m.stripe.network"]),
    directive("frame-ancestors", ["'none'"]),
    directive("object-src", ["'none'"]),
    directive("base-uri", ["'self'"]),
    directive("form-action", ["'self'", "https://checkout.stripe.com"]),
    "upgrade-insecure-requests",
  ].join("; ");
}

export function securityHeaders(options: SecurityHeaderOptions = {}): SecurityHeader[] {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    },
    { key: "Content-Security-Policy", value: contentSecurityPolicy(options) },
  ];
}
