import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BizManager | Business management made simple",
  description: "Manage sales, inventory, expenses and customers with BizManager.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
