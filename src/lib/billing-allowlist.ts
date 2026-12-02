import { ADMIN_ERROR_MESSAGES } from "@/lib/admin-messages";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lowercase email, or null when it cannot be stored on the allowlist. */
export function parseAllowlistEmail(
  value: unknown,
): { ok: true; email: string } | { ok: false; error: string } {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!EMAIL_PATTERN.test(email) || email.length < 6 || email.length > 200) {
    return { ok: false, error: ADMIN_ERROR_MESSAGES.email };
  }
  return { ok: true, email };
}
