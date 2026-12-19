// auth-zone base layout — the central login page for all zones
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ورود · پلتفرم",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa">
      <body>{children}</body>
    </html>
  );
}
