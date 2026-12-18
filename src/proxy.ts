import { NextResponse, type NextRequest } from "next/server";
import { ONE_CLICK_UNSUBSCRIBE_PATH, shouldRewriteUnsubscribePost } from "@/lib/email/core";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  if (
    shouldRewriteUnsubscribePost({
      method: request.method,
      pathname: request.nextUrl.pathname,
      contentType: request.headers.get("content-type"),
      nextAction: request.headers.get("next-action"),
    })
  ) {
    const url = request.nextUrl.clone();
    url.pathname = ONE_CLICK_UNSUBSCRIBE_PATH;
    return NextResponse.rewrite(url);
  }
  return await updateSession(request);
}

export const config = {
  matcher: [
    // Run on all routes except static files and images
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
