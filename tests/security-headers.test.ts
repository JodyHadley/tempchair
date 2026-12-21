import { test } from "node:test";
import assert from "node:assert/strict";
import nextConfig from "../next.config";
import {
  SECURITY_HEADERS_SOURCE,
  contentSecurityPolicy,
  securityHeaders,
} from "@/lib/security/headers";

function headerMap(headers: { key: string; value: string }[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const header of headers) {
    assert.equal(map.has(header.key), false, `duplicate header ${header.key}`);
    assert.equal(header.value.includes("\n"), false);
    assert.equal(header.value.includes("\r"), false);
    map.set(header.key, header.value);
  }
  return map;
}

function directive(csp: string, name: string): string {
  const found = csp
    .split(";")
    .map((part) => part.trim())
    .find((part) => part === name || part.startsWith(`${name} `));
  assert.ok(found, `missing CSP directive ${name}`);
  return found.slice(name.length).trim();
}

function sources(value: string): string[] {
  return value.split(/\s+/).filter(Boolean);
}

test("security headers include the required policies on every route", async () => {
  const headers = headerMap(securityHeaders({ isDev: false, supabaseUrl: null }));
  assert.equal(headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.equal(headers.get("X-Frame-Options"), "DENY");
  assert.equal(
    headers.get("Strict-Transport-Security"),
    "max-age=63072000; includeSubDomains; preload",
  );

  const permissions = headers.get("Permissions-Policy") ?? "";
  for (const feature of ["camera=()", "microphone=()", "geolocation=()", "payment=()"]) {
    assert.ok(permissions.includes(feature), permissions);
  }

  const csp = headers.get("Content-Security-Policy") ?? "";
  assert.equal(directive(csp, "frame-ancestors"), "'none'");
  assert.equal(directive(csp, "object-src"), "'none'");
  assert.equal(directive(csp, "base-uri"), "'self'");
  assert.equal(directive(csp, "default-src"), "'self'");
  assert.ok(sources(directive(csp, "style-src")).includes("'unsafe-inline'"));
  assert.ok(csp.includes("upgrade-insecure-requests"));

  const headersFn = nextConfig.headers;
  assert.equal(typeof headersFn, "function");
  if (!headersFn) return;
  const rules = await headersFn();
  assert.equal(rules.length, 1);
  assert.equal(rules[0]?.source, SECURITY_HEADERS_SOURCE);
  assert.equal(SECURITY_HEADERS_SOURCE, "/(.*)");
  const fromConfig = headerMap(rules[0]?.headers ?? []);
  assert.equal(fromConfig.get("X-Content-Type-Options"), "nosniff");
  assert.equal(fromConfig.get("X-Frame-Options"), "DENY");
  assert.equal(
    fromConfig.get("Strict-Transport-Security"),
    "max-age=63072000; includeSubDomains; preload",
  );
  assert.equal(directive(fromConfig.get("Content-Security-Policy") ?? "", "frame-ancestors"), "'none'");
});

test("production CSP allowlists browser origins this app uses and blocks eval", () => {
  const csp = contentSecurityPolicy({
    isDev: false,
    supabaseUrl: "https://db.tempchair.example",
  });
  const script = sources(directive(csp, "script-src"));
  const connect = sources(directive(csp, "connect-src"));
  const frame = sources(directive(csp, "frame-src"));
  const img = sources(directive(csp, "img-src"));
  const font = sources(directive(csp, "font-src"));
  const form = sources(directive(csp, "form-action"));

  assert.equal(script.includes("'unsafe-eval'"), false);
  assert.ok(script.includes("'self'"));
  assert.ok(script.includes("'unsafe-inline'"));
  assert.ok(script.includes("https://challenges.cloudflare.com"));
  assert.ok(script.includes("https://js.stripe.com"));
  assert.ok(script.includes("https://va.vercel-scripts.com"));

  assert.ok(frame.includes("https://challenges.cloudflare.com"));
  assert.ok(frame.includes("https://js.stripe.com"));
  assert.ok(frame.includes("https://hooks.stripe.com"));
  assert.ok(frame.includes("https://checkout.stripe.com"));
  assert.ok(frame.includes("https://www.google.com"));
  assert.ok(frame.includes("https://maps.google.com"));

  assert.ok(connect.includes("'self'"));
  assert.ok(connect.includes("https://*.supabase.co"));
  assert.ok(connect.includes("wss://*.supabase.co"));
  assert.ok(connect.includes("https://db.tempchair.example"));
  assert.ok(connect.includes("wss://db.tempchair.example"));
  assert.ok(connect.includes("https://api.stripe.com"));
  assert.ok(connect.includes("https://challenges.cloudflare.com"));
  assert.ok(connect.includes("https://vitals.vercel-insights.com"));

  assert.ok(img.includes("'self'"));
  assert.ok(img.includes("https:"));
  assert.deepEqual(font, ["'self'"]);
  assert.equal(csp.includes("fonts.googleapis.com"), false);
  assert.equal(csp.includes("fonts.gstatic.com"), false);
  assert.equal(csp.includes("googletagmanager.com"), false);
  assert.equal(csp.includes("google-analytics.com"), false);

  assert.ok(form.includes("'self'"));
  assert.ok(form.includes("https://checkout.stripe.com"));
});

test("development CSP adds unsafe-eval and local Supabase http origins", () => {
  const dev = contentSecurityPolicy({ isDev: true, supabaseUrl: "http://127.0.0.1:54321" });
  assert.ok(sources(directive(dev, "script-src")).includes("'unsafe-eval'"));
  const connect = sources(directive(dev, "connect-src"));
  assert.ok(connect.includes("http://127.0.0.1:54321"));
  assert.ok(connect.includes("ws://127.0.0.1:54321"));

  const prod = contentSecurityPolicy({ isDev: false, supabaseUrl: null });
  assert.equal(sources(directive(prod, "script-src")).includes("'unsafe-eval'"), false);
  assert.equal(contentSecurityPolicy({ isDev: false, supabaseUrl: "not a url" }).includes("not a url"), false);
});
