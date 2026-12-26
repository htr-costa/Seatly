import "@fontsource-variable/familjen-grotesk/index.css";
import "@fontsource/krona-one/400.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

const title = "Seatly, see the view before you pick the seat";
const description =
  "A 3D seat picker for ticket shops. Fly through the stadium, sit in any free seat and check the view before you buy.";

// `tools/share.mjs` draws the picture of a shared link, `opengraph-image.jpg` next to this file.
export const metadata: Metadata = {
  metadataBase: new URL("https://seatly-demo.vercel.app"),
  title,
  description,
  openGraph: { title, description, type: "website", url: "/", siteName: "Seatly" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B1228",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
