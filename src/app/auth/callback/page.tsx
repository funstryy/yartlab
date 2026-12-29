"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) {
      router.replace("/auth/verified");
      return;
    }

    let done = false;
    const goVerified = () => {
      if (done) return;
      done = true;
      router.replace("/auth/verified");
    };

    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const oauthError = params.get("error_description") ?? params.get("error");

    if (oauthError) {
      const raf = window.requestAnimationFrame(() => setError(oauthError));
      return () => window.cancelAnimationFrame(raf);
    }

    // Listen in case Supabase's detectSessionInUrl completes the PKCE exchange in the background
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      if (session) goVerified();
    });

    const finishAuth = async () => {
      // 1) Check if detectSessionInUrl already exchanged ?code= and created the session
      const { data: existing } = await sb.auth.getSession();
      if (existing.session) {
        goVerified();
        return;
      }

      // 2) If ?code= is present and no session yet, exchange it once
      if (code) {
        const { data: exchanged, error: exErr } = await sb.auth.exchangeCodeForSession(code);
        if (!exErr && exchanged.session) {
          goVerified();
          return;
        }
        // Re-check session in case detectSessionInUrl won the race and consumed the PKCE verifier
        const { data: afterRace } = await sb.auth.getSession();
        if (afterRace.session) {
          goVerified();
          return;
        }
        if (exErr && !done) {
          setError(exErr.message);
          return;
        }
      }

      // 3) Wait up to 3.5s for hash/implicit token or in-flight detectSessionInUrl to settle
      for (let i = 0; i < 14; i++) {
        if (done) return;
        await new Promise((r) => setTimeout(r, 250));
        const { data: check } = await sb.auth.getSession();
        if (check.session) {
          goVerified();
          return;
        }
      }
      if (!done) {
        router.replace("/login");
      }
    };

    void finishAuth();

    return () => {
      done = true;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#08080a] flex items-center justify-center px-4 text-white">
      <div className="w-full max-w-md rounded-2xl border border-[#322059] bg-gradient-to-b from-[#170c30] to-[#0b0616] p-8 text-center space-y-4">
        {error ? (
          <>
            <h1 className="text-xl font-semibold">Verification could not be completed</h1>
            <p className="text-sm text-rose-400">{error}</p>
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-6 text-sm font-semibold text-white"
            >
              Back to Log in
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto h-8 w-8 rounded-full border-2 border-[#a855f7] border-t-transparent animate-spin" />
            <h1 className="text-lg font-semibold">Verifying your YartLab account…</h1>
            <p className="text-xs text-white/60">Completing secure authentication.</p>
          </>
        )}
      </div>
    </div>
  );
}
