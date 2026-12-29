/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { CheckCircle2, Sliders, FileMusic, Home, Sparkles } from "lucide-react";
import { useAuth } from "@/components/yart/auth-provider";

export default function AccountVerifiedPage() {
  const { user, loading } = useAuth();

  useEffect(() => {
    document.title = "Account Verified — YartLab";
  }, []);

  return (
    <div className="min-h-[calc(100vh-60px)] bg-[#08080a] text-white flex items-center justify-center px-4 py-12">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#3a2468] bg-gradient-to-b from-[#1c0f38] via-[#110a22] to-[#0a0712] p-8 text-center shadow-[0_24px_80px_rgba(124,58,237,0.28)]">
        {/* Subtle top glow */}
        <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-[#9333ea]/25 blur-3xl" />

        {/* YartLab Logo */}
        <div className="relative mx-auto flex items-center justify-center gap-2.5">
          <img
            src="/assets/yartlab-logo.png"
            alt="YartLab"
            className="h-9 w-9 rounded-xl object-contain"
          />
          <span className="text-lg font-extrabold tracking-tight text-white">YartLab</span>
        </div>

        {/* Verified Checkmark Badge */}
        <div className="relative mx-auto mt-6 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-400/40 shadow-[0_0_32px_rgba(16,185,129,0.35)]">
          <CheckCircle2 className="h-9 w-9 text-emerald-400" />
        </div>

        <h1 className="relative mt-5 text-2xl font-extrabold tracking-tight text-white">
          Account Verified!
        </h1>
        <p className="relative mt-2 text-sm text-[#c4b5e0] leading-relaxed">
          Your login is confirmed and your YartLab account is live. You can jump straight into Studio or invite collaborators now.
        </p>

        {/* Signed-in user pill */}
        {!loading && user && (
          <div className="relative mt-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs">
            <Sparkles className="h-3.5 w-3.5 text-[#c084fc]" />
            <span className="font-semibold text-white">@{user.handle}</span>
            {user.email && <span className="text-white/50">· {user.email}</span>}
          </div>
        )}

        {/* Primary CTAs */}
        <div className="relative mt-7 space-y-2.5">
          <Link
            href="/studio"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-sm font-bold text-white shadow-lg shadow-purple-700/30 hover:brightness-110 transition"
          >
            <Sliders className="h-4 w-4" />
            Open YartLab Studio
          </Link>

          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href="/library"
              className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 text-xs font-semibold text-white hover:bg-white/10 transition"
            >
              <FileMusic className="h-3.5 w-3.5 text-[#c084fc]" />
              My Library
            </Link>
            <Link
              href="/"
              className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 text-xs font-semibold text-white hover:bg-white/10 transition"
            >
              <Home className="h-3.5 w-3.5 text-[#c084fc]" />
              Explore Home
            </Link>
          </div>
        </div>

        <p className="relative mt-6 text-[11px] text-white/40">
          You can safely close any extra verification tab once you&apos;re in.
        </p>
      </div>
    </div>
  );
}
