import type { Metadata, Viewport } from "next";
import "./globals.css";
import FeatureMenu from "@/components/feature-menu";

export const metadata: Metadata = {
  title: "BizManager | Business management made simple",
  description: "Manage sales, inventory, expenses and customers with BizManager.",
  applicationName: "BizManager",
  icons: {
    icon: [{ url: "/favicon.png", type: "image/png", sizes: "192x192" }],
    apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "192x192" }],
    shortcut: ["/favicon.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#087a50",
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}<FeatureMenu /></body>
    </html>
  );
}
