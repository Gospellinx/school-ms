import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaRegister } from "@/components/pwa-register";

export const metadata: Metadata = {
  title: { default: "LearnPeak", template: "%s · LearnPeak" },
  description: "School management and exam prep for Nigerian schools.",
  manifest: "/manifest.webmanifest",
  applicationName: "LearnPeak",
  appleWebApp: { capable: true, title: "LearnPeak", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#1554c0", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NG">
      <body>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
