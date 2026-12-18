import { NextResponse } from "next/server";
import { handleOneClickUnsubscribe } from "@/lib/email/core";
import { applyTokenChange } from "@/lib/email/deliver";

export const dynamic = "force-dynamic";

/** RFC 8058 one-click target. Public POSTs to /unsubscribe are rewritten here. */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const body = await request.text();
  const result = await handleOneClickUnsubscribe(
    {
      contentType: request.headers.get("content-type"),
      body,
      token: url.searchParams.get("token"),
      scope: url.searchParams.get("scope"),
    },
    async (token, scope) => {
      const updated = await applyTokenChange(token, scope, "unsubscribe");
      if (!updated.ok) return updated.error === "unavailable" ? "unavailable" : "missing";
      return "updated";
    },
  );
  return new NextResponse(result.body, {
    status: result.status,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
