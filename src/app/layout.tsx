import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clutch Tech Dashboard",
  description: "Clutch Disc Production Monitoring System",
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png" },
      { url: "/favicon.ico", sizes: "48x48" },
    ],
    shortcut: "/favicon.ico",
    apple: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
