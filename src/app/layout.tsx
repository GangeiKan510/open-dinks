import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Outfit } from "next/font/google";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { Toaster } from "sonner";
import { VisitorThemeSync } from "@/components/visitor-theme-sync";
import { siteUrl } from "@/lib/env";
import { formatDocumentTitle, PRODUCT_NAME } from "@/lib/facility";
import { loadSignedInTheme } from "@/lib/account-theme-server";
import { loadPublicBoardTheme } from "@/lib/host-theme-server";
import {
  PATHNAME_HEADER,
  publicBoardThemeRequest,
  shouldSyncVisitorTheme,
} from "@/lib/middleware-paths";
import { SITE_DESCRIPTION } from "@/lib/seo";
import "./globals.css";

const logo = localFont({
  src: "../fonts/TAN-NIMBUS.woff2",
  variable: "--font-logo",
  weight: "400",
});

const display = Bebas_Neue({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});

const body = Outfit({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const OG_IMAGE = {
  url: "/picklrz-og-image.png",
  width: 1200,
  height: 630,
  alt: "Picklrz — tournaments, matchmaking, and court hours for pickleball facilities",
} as const;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Floor at the layout size so Safari cannot pinch the page into the corner.
  minimumScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: formatDocumentTitle(),
    template: `%s · ${PRODUCT_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: PRODUCT_NAME,
  manifest: "/site.webmanifest",
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: PRODUCT_NAME,
    title: formatDocumentTitle(),
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: formatDocumentTitle(),
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = (await headers()).get(PATHNAME_HEADER) ?? "";
  const board = publicBoardThemeRequest(pathname);
  const theme = board
    ? await loadPublicBoardTheme(board)
    : await loadSignedInTheme();

  return (
    <html
      lang="en"
      data-theme={theme}
      suppressHydrationWarning
      className={`${logo.variable} ${display.variable} ${body.variable} h-full`}
    >
      <body className="min-h-full antialiased">
        {shouldSyncVisitorTheme(pathname) ? (
          <VisitorThemeSync theme={theme} />
        ) : null}
        {children}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
