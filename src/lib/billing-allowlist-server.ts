import { ADMIN_ERROR_MESSAGES } from "@/lib/admin-messages";
import { parseAllowlistEmail } from "@/lib/billing-allowlist";
import { isMissingSchemaError } from "@/lib/supabase/errors";
import {
  createServiceClient,
  isServiceRoleConfigured,
} from "@/lib/supabase/service";

const PG_UNIQUE_VIOLATION = "23505";

export type AllowlistEntry = {
  email: string;
  createdAt: string;
};

export async function listBillingAllowlist(): Promise<
  { ok: true; entries: AllowlistEntry[] } | { ok: false; missing: boolean }
> {
  if (!isServiceRoleConfigured()) return { ok: false, missing: false };
  const service = createServiceClient();
  const { data, error } = await service
    .from("billing_allowlist")
    .select("email, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[admin] allowlist load failed", error.code);
    return { ok: false, missing: isMissingSchemaError(error) };
  }
  return {
    ok: true,
    entries: (data ?? []).map((row) => ({
      email: row.email,
      createdAt: row.created_at,
    })),
  };
}

export async function addBillingAllowlistEmail(
  value: unknown,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = parseAllowlistEmail(value);
  if (!parsed.ok) return parsed;
  if (!isServiceRoleConfigured()) {
    return { ok: false, error: ADMIN_ERROR_MESSAGES.unconfigured };
  }
  const service = createServiceClient();
  const { error } = await service
    .from("billing_allowlist")
    .insert({ email: parsed.email });
  if (error) {
    console.error("[admin] allowlist insert failed", error.code);
    if (isMissingSchemaError(error)) {
      return { ok: false, error: ADMIN_ERROR_MESSAGES.missingSchema };
    }
    if (error.code === PG_UNIQUE_VIOLATION) {
      return { ok: false, error: ADMIN_ERROR_MESSAGES.allowlistDuplicate };
    }
    return { ok: false, error: ADMIN_ERROR_MESSAGES.allowlistFailed };
  }
  return { ok: true };
}

export async function removeBillingAllowlistEmail(
  value: unknown,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = parseAllowlistEmail(value);
  if (!parsed.ok) return parsed;
  if (!isServiceRoleConfigured()) {
    return { ok: false, error: ADMIN_ERROR_MESSAGES.unconfigured };
  }
  const service = createServiceClient();
  const { error } = await service
    .from("billing_allowlist")
    .delete()
    .eq("email", parsed.email);
  if (error) {
    console.error("[admin] allowlist remove failed", error.code);
    if (isMissingSchemaError(error)) {
      return { ok: false, error: ADMIN_ERROR_MESSAGES.missingSchema };
    }
    return { ok: false, error: ADMIN_ERROR_MESSAGES.allowlistFailed };
  }
  return { ok: true };
}
