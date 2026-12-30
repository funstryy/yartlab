import type { Metadata } from "next";
import { Fira_Sans, JetBrains_Mono } from "next/font/google";
import { DAW_LOGO, DAW_NAME } from "@/config/brand";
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
    default: `${DAW_NAME} — Browser Music Studio`,
    template: `%s | ${DAW_NAME}`,
  },
  description:
    "Record, sequence, edit, mix, and master music in your browser.",
  icons: { icon: DAW_LOGO },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${firaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#020B1F] text-[#F0F5FF]">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
