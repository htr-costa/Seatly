import "@fontsource-variable/familjen-grotesk/index.css";
import "@fontsource/krona-one/400.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Aurora Park tickets, a Seatly demo",
  description: "Pick a seat in 3D and see the pitch from it before you buy.",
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
