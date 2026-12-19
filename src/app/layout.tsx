import type { Metadata, Viewport } from "next";
import { Inter_Tight, Playfair_Display } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { Providers } from "@/components/layout/providers";
import { HelpBanner } from "@/components/ui/help-banner";
import { Analytics } from "@vercel/analytics/next";

const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter-tight",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["500"],
  style: ["italic"],
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.tempchair.com"),
  title: {
    default: "TempChair — Dental Temp Staffing in Boise & Treasure Valley",
    template: "%s | TempChair",
  },
  description:
    "Dental temp staffing for the Treasure Valley. Connect Boise-area clinics with hygienists, assistants, and dentists — no agency markup.",
  applicationName: "TempChair",
  keywords: [
    "dental temp staffing Boise",
    "dental hygienist temp jobs Idaho",
    "temp dental assistant Boise",
    "dental temp agency Boise",
    "dental staffing Treasure Valley",
    "TempChair",
  ],
  authors: [{ name: "TempChair", url: "https://www.tempchair.com" }],
  creator: "TempChair",
  publisher: "TempChair",
  category: "healthcare",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://www.tempchair.com",
    siteName: "TempChair",
    title: "TempChair — Dental Temp Staffing in Boise & Treasure Valley",
    description:
      "Connect clinics with hygienists, assistants, and dentists for temporary shifts. Local to Boise — no agency markup.",
    images: [
      {
        url: "/brand/og_1200x630.png",
        width: 1200,
        height: 630,
        alt: "TempChair — Dental Staffing, Simplified",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TempChair — Dental Temp Staffing in Boise",
    description:
      "Connect clinics with hygienists, assistants, and dentists for temporary shifts. Local to Boise — no agency markup.",
    images: ["/brand/og_1200x630.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/brand/favicon_32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/favicon_48.png", sizes: "48x48", type: "image/png" },
      { url: "/brand/favicon_192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0D1C26",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${interTight.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          <Header />
          <HelpBanner />
          <main className="flex-1">{children}</main>
          <Footer />
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
