import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Order to Cash Graph Explorer",
  description: "Explore O2C process data as an interactive graph with AI chat",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body
        className={`${inter.variable} h-full min-h-0 overflow-hidden font-sans antialiased text-gray-900`}
      >
        {children}
      </body>
    </html>
  );
}
