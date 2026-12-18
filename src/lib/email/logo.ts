import { siteConfig } from "@/lib/seo";

/** Horizontal lockup PNG is 2676×600. 223×50 keeps that ratio in email clients. */
const EMAIL_LOGO_WIDTH = 223;
const EMAIL_LOGO_HEIGHT = 50;

/**
 * Absolute PNG URL. Email clients drop SVG and often skip redirects,
 * so this points at the www host that metadataBase already uses.
 */
export function emailLogoHtml(): string {
  const src = `${siteConfig.url}/brand/lockup_horizontal.png`;
  return `<img src="${src}" alt="TempChair" width="${EMAIL_LOGO_WIDTH}" height="${EMAIL_LOGO_HEIGHT}" style="display:block;border:0;outline:none;text-decoration:none;width:${EMAIL_LOGO_WIDTH}px;height:auto;max-width:100%;margin:0 0 20px;" />`;
}
