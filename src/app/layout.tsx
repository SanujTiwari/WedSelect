import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WedSelect — Your Wedding. Your Moments. Your Selection.",
  description:
    "Mobile-first wedding photography selection app for studios and couples.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "WedSelect",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0a0a0c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased dark" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-[#0A0A0C] text-[#F5F5F7] font-sans selection:bg-orange-500/30"
      >
        {children}
      </body>
    </html>
  );
}
