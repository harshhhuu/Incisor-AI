import type { Metadata } from "next";
import "./globals.css";
import { AppChrome } from "@/components/layout/AppChrome";
import { QueryProvider } from "@/components/layout/QueryProvider";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "IncisorAI",
  description: "AI incident intelligence powered by Coral MCP joins"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased">
        <QueryProvider>
          <AppChrome>{children}</AppChrome>
          <Toaster richColors theme="dark" position="top-right" />
        </QueryProvider>
      </body>
    </html>
  );
}
