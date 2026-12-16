import type { Metadata } from "next";
import "./globals.css";
import { AppChrome } from "@/components/layout/AppChrome";
import { LenisScroll } from "@/components/layout/LenisScroll";
import { QueryProvider } from "@/components/layout/QueryProvider";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "IncisorAI",
  description: "AI incident intelligence powered by Coral MCP joins"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <QueryProvider>
          <LenisScroll />
          <AppChrome>{children}</AppChrome>
          <Toaster richColors theme="light" position="bottom-right" duration={2200} />
        </QueryProvider>
      </body>
    </html>
  );
}

