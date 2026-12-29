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
          router.replace("/library");
        }
      });
      return;
    }

    // Implicit/hash token or already signed in
    void sb.auth.getSession().then(({ data }) => {
      if (data.session) {
        router.replace("/library");
      } else {
        router.replace("/login");
      }
    });
  }, [router]);

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#f4f6f8] flex items-center justify-center px-4 text-[#222529]">
      <div className="w-full max-w-md rounded-2xl border border-[#e2e7ec] bg-white p-8 text-center space-y-4">
        {error ? (
          <>
            <h1 className="text-xl font-semibold">Sign-in could not be completed</h1>
            <p className="text-sm text-red-600">{error}</p>
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-full bg-[#222529] px-6 text-sm font-medium text-white"
            >
              Back to Log in
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto h-8 w-8 rounded-full border-2 border-[#3b5bff] border-t-transparent animate-spin" />
            <h1 className="text-lg font-semibold">Signing you into YartStudio…</h1>
            <p className="text-xs text-[#5d646e]">Completing secure authentication.</p>
          </>
        )}
      </div>
    </div>
  );
}
