import type { AuthUser } from "@/components/yart/auth-provider";

const ADMIN_BASE_HANDLES = new Set(["yartlover", "alex"]);
const ADMIN_EMAILS = new Set(["yartlover420biz@gmail.com"]);

function baseHandle(raw?: string | null): string {
  if (!raw) return "";
  const clean = raw.trim().replace(/^@+/, "").toLowerCase();
  // Match exact handle ("alex", "yartlover") or Supabase auto-suffixed ("alex_a1b2", "yartlover_9f3c")
  return clean.replace(/_[0-9a-f]{4}$/i, "");
}

export function isAdminHandle(handle?: string | null): boolean {
  const base = baseHandle(handle);
  return ADMIN_BASE_HANDLES.has(base);
}

export function isAdminUser(user?: Pick<AuthUser, "handle" | "email"> | null): boolean {
  if (!user) return false;
  if (isAdminHandle(user.handle)) return true;
  if (user.email && ADMIN_EMAILS.has(user.email.trim().toLowerCase())) return true;
  return false;
}
