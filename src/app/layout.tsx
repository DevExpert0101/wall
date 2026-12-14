import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { Caveat, Figtree, Fraunces, Geist_Mono, Marcellus } from "next/font/google";
import { SiteShell } from "@/components/site-shell";
import { APP_NAME, SUPPORTING_COPY, TAGLINE } from "@/lib/constants";
import { isSimulation } from "@/lib/env";
import { isThemeId, THEME_BOOT_SCRIPT, THEME_COOKIE } from "@/lib/design/theme";
import { colors, DEFAULT_THEME } from "@/lib/design/tokens";
import { siteUrl } from "@/lib/utils";
import "perfect-scrollbar/css/perfect-scrollbar.css";
import "./globals.css";

// Sunstone type: Fraunces (warm, soft serif with an inscriptional feel) for words
// that last; Figtree (friendly, open sans) for everything you read quickly.
const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz", "SOFT"],
  display: "swap",
});

// lettering styles a sentence can be cut in: handwritten and carved capitals
const caveat = Caveat({
  variable: "--font-script",
  subsets: ["latin"],
  display: "swap",
});

const marcellus = Marcellus({
  variable: "--font-carved",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

const url = siteUrl();

export const viewport = {
  themeColor: colors.void,
  interactiveWidget: "resizes-content" as const,
};

export const metadata: Metadata = {
  metadataBase: new URL(url),
  title: {
    default: `${APP_NAME} — ${TAGLINE}`,
    template: `%s · ${APP_NAME}`,
  },
  description: SUPPORTING_COPY,
  applicationName: APP_NAME,
  alternates: { canonical: url },
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: `${APP_NAME} — ${TAGLINE}`,
    description: SUPPORTING_COPY,
    url,
  },
  twitter: {
    card: "summary_large_image",
    title: `${APP_NAME} — ${TAGLINE}`,
    description: SUPPORTING_COPY,
  },
  robots: { index: true, follow: true },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // a theme the visitor picked is in a cookie: render it from the server, no flash
  const picked = (await cookies()).get(THEME_COOKIE)?.value;
  const initialTheme = isThemeId(picked) ? picked : DEFAULT_THEME;
  return (
    <html
      lang="en"
      data-theme={initialTheme}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${figtree.variable} ${geistMono.variable} ${fraunces.variable} ${caveat.variable} ${marcellus.variable} h-full antialiased`}
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="grain min-h-full bg-stone font-sans text-paper">
        <div className="atmosphere" aria-hidden="true">
          <div className="atmosphere-glow" />
        </div>
        <div className="relative z-10 min-h-full">
          <SiteShell simulation={isSimulation()}>{children}</SiteShell>
        </div>
      </body>
    </html>
  );
}
