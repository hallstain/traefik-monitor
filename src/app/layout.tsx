import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/layout/Sidebar";
import { SSEProvider } from "@/components/providers/SSEProvider";

export const metadata: Metadata = {
  title: "Traefik Manager",
  description: "Monitor and manage multiple Traefik instances",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <SSEProvider>
          <div className="flex h-screen overflow-hidden">
            <Sidebar />
            <main className="flex-1 overflow-auto bg-background">
              {children}
            </main>
          </div>
        </SSEProvider>
      </body>
    </html>
  );
}
