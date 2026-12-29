"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AuthProvider } from "@/components/yart/auth-provider";
import { PlayerProvider, GlobalPlayerBar } from "@/components/yart/global-player";
import { SiteHeader } from "@/components/yart/site-header";
import { SiteFooter } from "@/components/yart/site-footer";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isFullBleedStudio = pathname === "/studio";

  return (
    <AuthProvider>
      <PlayerProvider>
        {isFullBleedStudio ? (
          <main className="h-screen w-screen overflow-hidden bg-[#07050c] text-white">{children}</main>
        ) : (
          <>
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <SiteFooter />
            <GlobalPlayerBar />
          </>
        )}
      </PlayerProvider>
    </AuthProvider>
  );
}
