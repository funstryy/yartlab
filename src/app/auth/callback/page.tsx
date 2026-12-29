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
      router.replace("/library");
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const oauthError = params.get("error_description") ?? params.get("error");

    if (oauthError) {
      const raf = window.requestAnimationFrame(() => setError(oauthError));
      return () => window.cancelAnimationFrame(raf);
    }

    if (code) {
      void sb.auth.exchangeCodeForSession(code).then(({ error: exErr }) => {
        if (exErr) {
          setError(exErr.message);
        } else {
          router.replace("/auth/verified");
        }
      });
      return;
    }

    // Implicit/hash token or already signed in
    void sb.auth.getSession().then(({ data }) => {
      if (data.session) {
        router.replace("/auth/verified");
      } else {
        router.replace("/login");
      }
    });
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
