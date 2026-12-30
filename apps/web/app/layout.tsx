import type { Metadata } from "next";
import "./globals.css";
import FeatureMenu from "@/components/feature-menu";

export const metadata: Metadata = {
  title: "BizManager | Business management made simple",
  description: "Manage sales, inventory, expenses and customers with BizManager.",
  applicationName: "BizManager",
  viewport: "width=device-width, initial-scale=1, viewport-fit=cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}<FeatureMenu /></body>
    </html>
  );
}
