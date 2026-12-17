import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { isPasswordPwned, PWNED_TIMEOUT_MS } from "@/lib/auth/pwned";

const PW = "correct horse battery staple";
const SHA1 = createHash("sha1").update(PW, "utf8").digest("hex").toUpperCase();
const PREFIX = SHA1.slice(0, 5);
const SUFFIX = SHA1.slice(5);

type Call = { url: string; init?: RequestInit };

function fakeFetch(handler: (url: string, init?: RequestInit) => Promise<Response> | Response) {
  const calls: Call[] = [];
  const fn = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return handler(url, init);
  };
  return { fn, calls };
}

const range = (lines: string[]) => new Response(lines.join("\r\n"), { status: 200 });

test("pwned password: matching suffix with count >= 1 returns true", async () => {
  const { fn } = fakeFetch(() => range(["0000000000000000000000000000000000A:3", SUFFIX + ":24230577"]));
  assert.equal(await isPasswordPwned(PW, fn), true);
});

test("clean password: suffix absent returns false", async () => {
  const { fn } = fakeFetch(() => range(["0000000000000000000000000000000000A:3"]));
  assert.equal(await isPasswordPwned(PW, fn), false);
});

test("padding entry (matching suffix with count 0) is not pwned", async () => {
  const { fn } = fakeFetch(() => range([SUFFIX + ":0"]));
  assert.equal(await isPasswordPwned(PW, fn), false);
});

test("only the 5-character prefix is sent, with Add-Padding", async () => {
  const { fn, calls } = fakeFetch(() => range([]));
  await isPasswordPwned(PW, fn);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.pwnedpasswords.com/range/" + PREFIX);
  assert.ok(!calls[0].url.includes(SUFFIX));
  assert.ok(!calls[0].url.toLowerCase().includes(PW));
  const headers = calls[0].init?.headers as Record<string, string>;
  assert.equal(headers["Add-Padding"], "true");
});

test("non-200 response fails open (allows) and logs no password or hash", async () => {
  const warn = mock.method(console, "warn", () => {});
  try {
    const { fn } = fakeFetch(() => new Response("nope", { status: 503 }));
    assert.equal(await isPasswordPwned(PW, fn), false);
    const logged = warn.mock.calls.map((c) => c.arguments.join(" ")).join("\n");
    assert.ok(!logged.includes(PW) && !logged.includes(SHA1) && !logged.includes(SUFFIX));
  } finally {
    warn.mock.restore();
  }
});

test("network error fails open (allows)", async () => {
  const warn = mock.method(console, "warn", () => {});
  try {
    const { fn } = fakeFetch(() => {
      throw new TypeError("fetch failed");
    });
    assert.equal(await isPasswordPwned(PW, fn), false);
  } finally {
    warn.mock.restore();
  }
});

test("timeout aborts and fails open (allows)", async () => {
  const warn = mock.method(console, "warn", () => {});
  try {
    const fn = (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const e = new Error("aborted");
          e.name = "AbortError";
          reject(e);
        });
      });
    const started = Date.now();
    assert.equal(await isPasswordPwned(PW, fn, 50), false);
    assert.ok(Date.now() - started < 2000);
    assert.equal(PWNED_TIMEOUT_MS, 2500);
  } finally {
    warn.mock.restore();
  }
});
