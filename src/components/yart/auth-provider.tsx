"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  handle: string;
  avatarUrl?: string;
  provider: "email" | "google" | "local";
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authMode: "supabase" | "local";
  signUpWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    handle: string;
  }) => Promise<AuthActionResult>;
  signInWithEmail: (params: { email: string; password: string }) => Promise<AuthActionResult>;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  updateProfile: (params: { displayName: string; handle: string }) => Promise<AuthActionResult>;
}

interface LocalAccountRecord {
  id: string;
  email: string;
  displayName: string;
  handle: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

const LOCAL_ACCOUNTS_KEY = "yartstudio_accounts_v1";
const LOCAL_SESSION_KEY = "yartstudio_session_v1";

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeHandle(raw: string, fallbackEmail: string): string {
  const clean = raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
  if (clean.length >= 2) return clean;
  const prefix = fallbackEmail.split("@")[0]?.toLowerCase().replace(/[^a-z0-9_]/g, "") ?? "creator";
  return prefix.length >= 2 ? prefix : "yart_creator";
}

function mapSupabaseUser(sbUser: SupabaseUser): AuthUser {
  const meta = sbUser.user_metadata ?? {};
  const email = sbUser.email ?? "";
  const displayName =
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    email.split("@")[0] ||
    "Yart Creator";
  const handle = normalizeHandle(
    typeof meta.handle === "string" ? meta.handle : displayName,
    email,
  );
  const avatarUrl =
    typeof meta.avatar_url === "string"
      ? meta.avatar_url
      : typeof meta.picture === "string"
        ? meta.picture
        : undefined;
  const providerRaw = sbUser.app_metadata?.provider;
  const provider: AuthUser["provider"] = providerRaw === "google" ? "google" : "email";

  return {
    id: sbUser.id,
    email,
    displayName,
    handle,
    avatarUrl,
    provider,
  };
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await window.crypto.subtle.digest("SHA-256", enc);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function readLocalAccounts(): LocalAccountRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalAccountRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalAccounts(accounts: LocalAccountRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota errors
  }
}

function readLocalSession(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

function writeLocalSession(user: AuthUser | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!user) window.localStorage.removeItem(LOCAL_SESSION_KEY);
    else window.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

function getAuthRedirectUrl(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const envOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  const origin = envOrigin && /^https?:\/\//i.test(envOrigin) ? envOrigin : window.location.origin.replace(/\/+$/, "");
  return `${origin}/auth/callback`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const authMode: "supabase" | "local" = isSupabaseConfigured ? "supabase" : "local";

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) {
      const raf = window.requestAnimationFrame(() => {
        setUser(readLocalSession());
        setLoading(false);
      });
      return () => window.cancelAnimationFrame(raf);
    }

    let mounted = true;
    const init = async () => {
      // Handle OAuth / email verification ?code= even if Supabase redirected to "/" instead of "/auth/callback"
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");
        if (code && window.location.pathname !== "/auth/callback") {
          try {
            await sb.auth.exchangeCodeForSession(code);
            params.delete("code");
            const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}${window.location.hash}`;
            window.history.replaceState({}, "", cleanUrl);
          } catch {
            // ignore if already exchanged
          }
        }
      }
      const { data } = await sb.auth.getSession();
      if (!mounted) return;
      setUser(data.session?.user ? mapSupabaseUser(data.session.user) : null);
      setLoading(false);
    };
    void init();

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setUser(session?.user ? mapSupabaseUser(session.user) : null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signUpWithEmail = useCallback(
    async ({
      email,
      password,
      displayName,
      handle,
    }: {
      email: string;
      password: string;
      displayName: string;
      handle: string;
    }): Promise<AuthActionResult> => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = displayName.trim() || cleanEmail.split("@")[0] || "Creator";
      const cleanHandle = normalizeHandle(handle, cleanEmail);

      if (!cleanEmail || !cleanEmail.includes("@")) {
        return { ok: false, error: "Enter a valid email address." };
      }
      if (password.length < 6) {
        return { ok: false, error: "Password must be at least 6 characters." };
      }

      const sb = getSupabaseClient();
      if (sb) {
        const redirectTo = getAuthRedirectUrl();
        const { data, error } = await sb.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: {
              full_name: cleanName,
              handle: cleanHandle,
            },
          },
        });
        if (error) return { ok: false, error: error.message };
        if (data.user && !data.session) {
          return {
            ok: true,
            message: "Account created! Check your email inbox to confirm your address, then log in.",
          };
        }
        return { ok: true };
      }

      // Local preview fallback with real salted SHA-256 hashing
      const accounts = readLocalAccounts();
      if (accounts.some((a) => a.email === cleanEmail)) {
        return { ok: false, error: "An account with this email already exists. Try logging in." };
      }
      if (accounts.some((a) => a.handle === cleanHandle)) {
        return { ok: false, error: `@${cleanHandle} is already taken. Pick another handle.` };
      }

      const saltBytes = new Uint8Array(12);
      window.crypto.getRandomValues(saltBytes);
      const salt = Array.from(saltBytes)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const passwordHash = await hashPassword(password, salt);

      const newAcc: LocalAccountRecord = {
        id: `local-${salt.slice(0, 12)}`,
        email: cleanEmail,
        displayName: cleanName,
        handle: cleanHandle,
        salt,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      writeLocalAccounts([newAcc, ...accounts]);

      const nextUser: AuthUser = {
        id: newAcc.id,
        email: newAcc.email,
        displayName: newAcc.displayName,
        handle: newAcc.handle,
        provider: "local",
      };
      writeLocalSession(nextUser);
      setUser(nextUser);
      return { ok: true };
    },
    [],
  );

  const signInWithEmail = useCallback(
    async ({ email, password }: { email: string; password: string }): Promise<AuthActionResult> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password) {
        return { ok: false, error: "Enter both your email and password." };
      }

      const sb = getSupabaseClient();
      if (sb) {
        const { error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) return { ok: false, error: error.message };
        return { ok: true };
      }

      const accounts = readLocalAccounts();
      const found = accounts.find((a) => a.email === cleanEmail);
      if (!found) {
        return { ok: false, error: "No account found for that email. Create a free account first." };
      }
      const attempt = await hashPassword(password, found.salt);
      if (attempt !== found.passwordHash) {
        return { ok: false, error: "Incorrect password. Please try again." };
      }

      const nextUser: AuthUser = {
        id: found.id,
        email: found.email,
        displayName: found.displayName,
        handle: found.handle,
        provider: "local",
      };
      writeLocalSession(nextUser);
      setUser(nextUser);
      return { ok: true };
    },
    [],
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    const sb = getSupabaseClient();
    if (!sb) {
      return {
        ok: false,
        error:
          "Google Sign-In activates automatically once NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are added in Netlify (or .env.local) with Google enabled in Supabase Auth.",
      };
    }

    const redirectTo = getAuthRedirectUrl();
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
        },
      },
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    const sb = getSupabaseClient();
    if (sb) {
      await sb.auth.signOut();
    }
    writeLocalSession(null);
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    async ({ displayName, handle }: { displayName: string; handle: string }): Promise<AuthActionResult> => {
      if (!user) return { ok: false, error: "You must be signed in." };
      const cleanName = displayName.trim() || user.displayName;
      const cleanHandle = normalizeHandle(handle, user.email);

      const sb = getSupabaseClient();
      if (sb) {
        const { data, error } = await sb.auth.updateUser({
          data: { full_name: cleanName, handle: cleanHandle },
        });
        if (error) return { ok: false, error: error.message };
        if (data.user) setUser(mapSupabaseUser(data.user));
        return { ok: true, message: "Profile updated." };
      }

      const accounts = readLocalAccounts();
      const collision = accounts.some((a) => a.handle === cleanHandle && a.id !== user.id);
      if (collision) return { ok: false, error: `@${cleanHandle} is already taken.` };

      writeLocalAccounts(
        accounts.map((a) =>
          a.id === user.id ? { ...a, displayName: cleanName, handle: cleanHandle } : a,
        ),
      );
      const updated: AuthUser = { ...user, displayName: cleanName, handle: cleanHandle };
      writeLocalSession(updated);
      setUser(updated);
      return { ok: true, message: "Profile updated." };
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authMode,
        signUpWithEmail,
        signInWithEmail,
        signInWithGoogle,
        signOut,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
