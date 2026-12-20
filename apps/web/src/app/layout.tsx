import type { Metadata } from "next";
import type { ReactNode } from "react";
import "flag-icons/css/flag-icons.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Live DDoS Attack Map",
  description:
    "A 3D globe of DDoS attack origins, targets and vectors, based on aggregated Cloudflare Radar data.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
