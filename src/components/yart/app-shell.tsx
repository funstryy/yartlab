/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import { AuthProvider } from "@/components/yart/auth-provider";
import { PlayerProvider } from "@/components/yart/global-player";
import { getThemePalette, loadWitanePrefs } from "@/lib/witane-theme";

const FULL_BLEED_WORKSPACE_ROUTES = new Set(["/", "/studio", "/library"]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isFullBleed = FULL_BLEED_WORKSPACE_ROUTES.has(pathname);

  useEffect(() => {
    const prefs = loadWitanePrefs();
    const palette = getThemePalette(prefs.theme);
    const root = document.documentElement;
    for (const [k, v] of Object.entries(palette.vars)) {
      root.style.setProperty(k, v);
    }
  }, []);

  return (
    <AuthProvider>
      <PlayerProvider>
        <main className={isFullBleed ? "flex-1 flex flex-col min-h-screen" : "flex-1 flex flex-col min-h-screen bg-[#020B1F] text-[#F0F5FF]"}>
          {children}
        </main>
      </PlayerProvider>
    </AuthProvider>
  );
}
