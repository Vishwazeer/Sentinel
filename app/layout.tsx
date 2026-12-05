import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { AppShell } from "@/components/shell/AppShell";
import { BootMarkup, BootScreen } from "@/components/shell/BootScreen";
import { PREFS_SCRIPT } from "@/components/shell/Preferences";
import { Providers } from "@/components/shell/Providers";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://sentinel-two-kohl.vercel.app");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Sentinel — Cyber-resilience console", template: "%s · Sentinel" },
  description: "Every backup, every threat, one glance. A cyber-resilience console for 500 workloads and 100,000 backup jobs, with a natural-language query bar.",
  applicationName: "Sentinel",
  openGraph: {
    type: "website",
    title: "Sentinel — Cyber-resilience console",
    description: "Every backup, every threat, one glance.",
    siteName: "Sentinel",
    url: "/",
  },
  twitter: { card: "summary_large_image", title: "Sentinel — Cyber-resilience console", description: "Every backup, every threat, one glance." },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0B0D10" },
    { media: "(prefers-color-scheme: light)", color: "#F7F8F9" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" data-density="comfortable" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />
      </head>
      <body>
        <BootMarkup />
        <Providers>
          <BootScreen />
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
