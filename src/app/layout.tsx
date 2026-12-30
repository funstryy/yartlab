import type { Metadata } from "next";
import { Fira_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/yart/app-shell";

const firaSans = Fira_Sans({
  variable: "--font-fira-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "YartLab — Cashout Studio 3.0",
    template: "%s | YartLab",
  },
  description:
    "YartLab (Cashout Studio 3.0): browser music studio. Record vocals, tune with In Tune, add effects, build beats with Drum Machine, Sampler and Keyboard, mix, master, import BandLab projects, and collaborate live.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${firaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#020B1F] text-[#F0F5FF]">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
