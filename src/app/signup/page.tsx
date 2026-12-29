"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, AlertCircle, CheckCircle2 } from "lucide-react";
import { BrandLogo } from "@/components/yart/brand-logo";
import { GoogleIcon } from "@/components/yart/google-icon";
import { useAuth } from "@/components/yart/auth-provider";

export default function SignupPage() {
  const router = useRouter();
  const { user, authMode, signUpWithEmail, signInWithGoogle } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      router.replace("/feed");
    }
  }, [user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await signUpWithEmail({ email, password, displayName, handle });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? "Unable to create account.");
      return;
    }
    if (res.message) {
      setNotice(res.message);
      return;
    }
    router.push("/feed");
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const res = await signInWithGoogle();
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? "Google sign-up failed.");
    }
  };

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#f4f6f8] flex items-center justify-center px-4 py-14 text-[#222529]">
      <div className="w-full max-w-[440px] rounded-2xl border border-[#e2e7ec] bg-white p-8 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <BrandLogo />
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#222529] pt-2">
            Create your free account
          </h1>
          <p className="text-sm text-[#5d646e]">
            Unlimited multitrack Studio, Collabs, Mastering, and Stems — no credit card ever.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={submitting}
          className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-[#d5dce3] bg-white px-4 text-sm font-medium text-[#222529] hover:bg-[#f4f6f8] disabled:opacity-50 cursor-pointer transition"
        >
          <GoogleIcon className="h-4 w-4" />
          Continue with Google
        </button>

        <div className="relative flex items-center">
          <div className="flex-1 border-t border-[#e5e9ee]" />
          <span className="px-3 text-xs text-[#8d96a5]">or sign up with email</span>
          <div className="flex-1 border-t border-[#e5e9ee]" />
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="signup-name" className="block text-xs font-semibold text-[#5d646e] mb-1.5">
                Artist / Display Name
              </label>
              <input
                id="signup-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full rounded-xl border border-[#d5dce3] bg-white px-3.5 py-2.5 text-sm text-[#222529] focus:border-[#3b5bff] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="signup-handle" className="block text-xs font-semibold text-[#5d646e] mb-1.5">
                Username
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#8d96a5]">
                  @
                </span>
                <input
                  id="signup-handle"
                  type="text"
                  required
                  value={handle}
                  onChange={(e) => setHandle(e.target.value.replace(/^@+/, ""))}
                  placeholder="alexbeats"
                  className="w-full rounded-xl border border-[#d5dce3] bg-white pl-7 pr-3 py-2.5 text-sm text-[#222529] focus:border-[#3b5bff] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-xs font-semibold text-[#5d646e] mb-1.5">
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[#d5dce3] bg-white px-3.5 py-2.5 text-sm text-[#222529] focus:border-[#3b5bff] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-xs font-semibold text-[#5d646e] mb-1.5">
              Password (6+ characters)
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPw ? "text" : "password"}
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a password"
                className="w-full rounded-xl border border-[#d5dce3] bg-white pl-3.5 pr-10 py-2.5 text-sm text-[#222529] focus:border-[#3b5bff] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8d96a5] hover:text-[#222529] cursor-pointer"
                aria-label={showPw ? "Hide password" : "Show password"}
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-11 w-full rounded-full bg-[#222529] text-sm font-medium text-white hover:bg-[#3a3f46] disabled:opacity-50 cursor-pointer transition"
          >
            {submitting ? "Creating account..." : "Sign up free"}
          </button>
        </form>

        <div className="text-center text-sm text-[#5d646e]">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[#3b5bff] hover:underline">
            Log in
          </Link>
        </div>

        {authMode === "local" && (
          <div className="rounded-xl bg-[#f4f6f8] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#5d646e]">
            <strong>Local preview mode:</strong> Accounts are saved locally with salted SHA-256 hashing for immediate testing. Add your Supabase env vars on Netlify to go live with Google OAuth.
          </div>
        )}
      </div>
    </div>
  );
}
