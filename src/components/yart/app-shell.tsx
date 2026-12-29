"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AuthProvider } from "@/components/yart/auth-provider";
import { PlayerProvider, GlobalPlayerBar } from "@/components/yart/global-player";
import { SiteHeader } from "@/components/yart/site-header";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isFullBleedStudio = pathname === "/studio";
  const isAuthPage = pathname === "/login" || pathname === "/signup" || pathname === "/auth/callback";

  return (
    <AuthProvider>
      <PlayerProvider>
        {isFullBleedStudio ? (
          <main className="h-screen w-screen overflow-hidden bg-[#07050c] text-white">{children}</main>
        ) : (
          <div className="min-h-screen bg-black text-white flex flex-col">
            {!isAuthPage && <SiteHeader />}
            <main className="flex-1">{children}</main>
            <GlobalPlayerBar />
          </div>
        )}
      </PlayerProvider>
    </AuthProvider>
  );
}
