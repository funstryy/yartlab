/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock, LogIn, UserPlus } from "lucide-react";
import { AuthProvider, useAuth } from "@/components/yart/auth-provider";
import { PlayerProvider, GlobalPlayerBar } from "@/components/yart/global-player";
import { SiteHeader } from "@/components/yart/site-header";
import { getThemePalette, loadWitanePrefs } from "@/lib/witane-theme";

const PUBLIC_AUTH_ROUTES = new Set(["/login", "/signup", "/auth/callback", "/auth/verified"]);
const FULL_BLEED_WORKSPACE_ROUTES = new Set(["/", "/studio", "/library"]);

function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, signInWithGoogle } = useAuth();
  const [googleBusy, setGoogleBusy] = React.useState(false);
  const [googleError, setGoogleError] = React.useState<string | null>(null);

  const isPublicAuthRoute = PUBLIC_AUTH_ROUTES.has(pathname) || pathname.startsWith("/auth/");
  if (isPublicAuthRoute) {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#020B1F] text-[#F0F5FF] flex flex-col items-center justify-center gap-3 px-4">
        <img
          src="/images/yartlab-mark.png"
          alt="YartLab"
          className="h-14 w-14 rounded-xl object-contain animate-pulse"
        />
        <div className="w-48 h-1.5 rounded-full bg-[#0B1C46] overflow-hidden border border-[#2A5BC4]/50">
          <div className="h-full w-2/3 bg-[#1FD8EE] animate-pulse rounded-full" />
        </div>
        <p className="text-xs font-semibold text-[#A9BDEB]">Loading YartLab…</p>
      </div>
    );
  }

  if (!user) {
    const nextQuery = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
    return (
      <div className="min-h-screen bg-[#020B1F] text-[#F0F5FF] flex items-center justify-center px-4 py-12">
        <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#2A5BC4] bg-[#08205A] p-8 text-center shadow-[0_24px_80px_rgba(31,216,238,0.18)]">
          <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-[#1FD8EE]/15 blur-3xl" />

          <div className="relative mx-auto flex items-center justify-center gap-2.5">
            <img
              src="/images/yartlab-mark.png"
              alt="YartLab"
              className="h-11 w-11 rounded-xl object-contain"
            />
            <span className="text-2xl font-bold tracking-tight text-[#F0F5FF]">
              Yart<span className="text-[#1FD8EE]">Lab</span>
            </span>
          </div>

          <div className="relative mx-auto mt-5 flex h-11 w-11 items-center justify-center rounded-xl bg-[#041232] border border-[#2A5BC4] text-[#1FD8EE]">
            <Lock className="h-5 w-5" />
          </div>

          <h1 className="relative mt-4 text-xl font-bold tracking-tight text-[#F0F5FF]">
            Sign in to YartLab
          </h1>
          <p className="relative mt-2 text-xs text-[#A9BDEB] leading-relaxed">
            Cashout Studio 3.0 Web Edition. Sign in or create a free account to open your Library, launch Studio, import BandLab projects, and collaborate live.
          </p>

          {googleError && (
            <div className="relative mt-4 rounded-xl border border-rose-500/50 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
              {googleError}
            </div>
          )}

          <div className="relative mt-6 space-y-2.5">
            <button
              type="button"
              disabled={googleBusy}
              onClick={async () => {
                setGoogleBusy(true);
                setGoogleError(null);
                const res = await signInWithGoogle();
                if (!res.ok) {
                  setGoogleError(res.error ?? "Google sign-in failed.");
                  setGoogleBusy(false);
                }
              }}
              className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg bg-white text-sm font-bold text-[#02122B] hover:bg-[#F0F5FF] disabled:opacity-60 transition cursor-pointer"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              {googleBusy ? "Connecting to Google…" : "Continue with Google"}
            </button>

            <Link
              href={`/login${nextQuery}`}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1FD8EE] text-sm font-bold text-[#02122B] hover:brightness-110 transition"
            >
              <LogIn className="h-4 w-4" />
              Log in with Email
            </Link>

            <Link
              href={`/signup${nextQuery}`}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#2A5BC4] bg-[#041232] text-xs font-semibold text-[#F0F5FF] hover:bg-[#0B286D] transition"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#1FD8EE]" />
              Create a free account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isFullBleed = FULL_BLEED_WORKSPACE_ROUTES.has(pathname);
  const isAuthPage = PUBLIC_AUTH_ROUTES.has(pathname) || pathname.startsWith("/auth/");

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
        <AuthGate>
          {!isFullBleed && !isAuthPage && <SiteHeader />}
          <main className="flex-1 flex flex-col">{children}</main>
          {!isFullBleed && !isAuthPage && <GlobalPlayerBar />}
        </AuthGate>
      </PlayerProvider>
    </AuthProvider>
  );
}
