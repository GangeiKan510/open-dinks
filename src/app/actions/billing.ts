"use server";

import { redirect } from "next/navigation";
import { loadAccountVenue } from "@/lib/account-venue";
import { loadFeatureAccess } from "@/lib/billing-server";
import {
  clubDatesFitAllowance,
  isSubscriptionKind,
  localDateISO,
  TRIAL_DAYS,
  parseTournamentDates,
  tournamentDatesPriceCentavos,
  type SubscriptionKind,
} from "@/lib/entitlements";
import { rememberCheckout } from "@/lib/billing-fulfill";
import { BILLING_ERROR_MESSAGES } from "@/lib/billing-messages";
import { loadDiscountOffer } from "@/lib/discount-codes";
import {
  checkoutDescription,
  discountSummary,
  normalizeDiscountCode,
  priceWithDiscount,
  type DiscountProduct,
} from "@/lib/discounts";
import {
  subscriptionCheckoutBase,
  miniUpgradeCheckoutBase,
  tournamentCheckoutBase,
} from "@/lib/checkout-copy";
import { miniUpgradeCentavos } from "@/lib/mini-tournament";
import { loadPlanCatalog } from "@/lib/platform-catalog-server";
import { subscriptionPriceCentavos } from "@/lib/platform-catalog";
import { siteUrl } from "@/lib/env";
import { isPublicBooker } from "@/lib/host-access";
import {
  MAX_PAYMENT_PROOF_BYTES,
  PAYMENT_PROOF_BUCKET,
  pendingReceiptStamp,
  proofContentType,
  proofImageKind,
  proofTypeMatches,
} from "@/lib/payment-proof";
import { createPaymongoCheckout, isPaymongoConfigured } from "@/lib/paymongo";
import { createClient } from "@/lib/supabase/server";
import {
  createServiceClient,
  isServiceRoleConfigured,
} from "@/lib/supabase/service";

function notice(code: string): never {
  redirect(`/dashboard?billing=${code}`);
}

async function hostFacility() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || isPublicBooker(user)) return null;
  const venue = await loadAccountVenue(user.id, supabase);
  if (!venue) return null;
  return { supabase, user, venue };
}

async function priceCheckout(input: {
  product: DiscountProduct;
  listCentavos: number;
  today: string;
  codeRaw: string;
  baseDescription: string;
}): Promise<
  | {
      ok: true;
      amount: number;
      description: string;
      extra: Record<string, string>;
      summary: string | null;
    }
  | { ok: false; notice: "code" | "checkout" }
> {
  const code = normalizeDiscountCode(input.codeRaw);
  if (input.codeRaw.trim() && !code) return { ok: false, notice: "code" };
  if (!code) {
    return {
      ok: true,
      amount: input.listCentavos,
      description: input.baseDescription,
      extra: {},
      summary: null,
    };
  }

  const loaded = await loadDiscountOffer(code);
  if (loaded.status !== "found") return { ok: false, notice: "code" };
  const quote = priceWithDiscount({
    product: input.product,
    listCentavos: input.listCentavos,
    today: input.today,
    offer: loaded.offer,
  });
  if (!quote) return { ok: false, notice: "code" };
  return {
    ok: true,
    amount: quote.dueCentavos,
    description: checkoutDescription({
      base: input.baseDescription,
      listCentavos: input.listCentavos,
      dueCentavos: quote.dueCentavos,
      code,
    }),
    extra: {
      discount_code: code,
      quoted_centavos: String(quote.dueCentavos),
    },
    summary: discountSummary({
      listCentavos: input.listCentavos,
      dueCentavos: quote.dueCentavos,
      code,
    }),
  };
}

export async function previewDiscountAction(input: {
  product: DiscountProduct;
  dates: string;
  code: string;
  kind?: string;
}): Promise<
  | {
      ok: true;
      summary: string;
      listCentavos: number;
      dueCentavos: number;
      code: string;
    }
  | { ok: false; message: string }
> {
  const host = await hostFacility();
  if (!host) return { ok: false, message: BILLING_ERROR_MESSAGES.signIn };
  if (input.product !== "club" && input.product !== "day") {
    return { ok: false, message: BILLING_ERROR_MESSAGES.code };
  }

  const catalog = await loadPlanCatalog();
  const planKind: SubscriptionKind =
    input.kind && isSubscriptionKind(input.kind) ? input.kind : "club";
  let listCentavos = subscriptionPriceCentavos(catalog, planKind);
  if (input.product === "day") {
    const dates = parseTournamentDates(input.dates);
    if (input.kind === "mini_upgrade") {
      const price = dates
        ? miniUpgradeCentavos(
            dates.length,
            catalog.tournamentDayPhp,
            catalog.tournamentMiniDayPhp,
          )
        : null;
      if (price == null) {
        return { ok: false, message: BILLING_ERROR_MESSAGES.date };
      }
      listCentavos = price;
    } else {
      const dayPhp =
        input.kind === "mini"
          ? catalog.tournamentMiniDayPhp
          : catalog.tournamentDayPhp;
      const price = dates ? tournamentDatesPriceCentavos(dates, dayPhp) : null;
      if (price == null) {
        return { ok: false, message: BILLING_ERROR_MESSAGES.date };
      }
      listCentavos = price;
    }
  }

  const priced = await priceCheckout({
    product: input.product,
    listCentavos,
    today: localDateISO(host.venue.timezone, new Date()),
    codeRaw: input.code,
    baseDescription: "",
  });
  const code = normalizeDiscountCode(input.code);
  if (!priced.ok || !priced.summary || !code) {
    return { ok: false, message: BILLING_ERROR_MESSAGES.code };
  }
  return {
    ok: true,
    summary: priced.summary,
    listCentavos,
    dueCentavos: priced.amount,
    code,
  };
}

async function checkoutUrl(input: {
  facilityId: string;
  name: string;
  amount: number;
  description: string;
  metadata: Record<string, string>;
}): Promise<string | null> {
  try {
    const checkout = await createPaymongoCheckout({
      line: {
        name: input.name,
        amount: input.amount,
        description: input.description,
      },
      successUrl: `${siteUrl()}/dashboard?billing=success`,
      cancelUrl: `${siteUrl()}/dashboard?billing=cancel`,
      referenceNumber: `${input.metadata.kind}-${input.facilityId}`.slice(
        0,
        100,
      ),
      metadata: { facility_id: input.facilityId, ...input.metadata },
    });
    await rememberCheckout(checkout.id);
    return checkout.url;
  } catch (error) {
    console.error(
      "[billing] checkout failed",
      error instanceof Error ? error.name : "error",
    );
    return null;
  }
}

const TRIAL_MS = TRIAL_DAYS * 86_400_000;

export async function startTrialAction(): Promise<void> {
  const host = await hostFacility();
  if (!host) notice("checkout");
  if (!isServiceRoleConfigured()) notice("trial");

  const now = new Date();
  const supabase = createServiceClient();
  const { data: billing, error: loadError } = await supabase
    .from("facility_billing")
    .select("choice_made_at, trial_ends_at, club_period_end")
    .eq("facility_id", host.venue.facilityId)
    .maybeSingle();
  if (loadError) {
    console.error("[billing] trial load failed", loadError.code);
    notice("trial");
  }
  if (billing?.trial_ends_at || billing?.club_period_end) {
    redirect("/dashboard");
  }

  const row = {
    facility_id: host.venue.facilityId,
    trial_ends_at: new Date(now.getTime() + TRIAL_MS).toISOString(),
    choice_made_at: billing?.choice_made_at ?? now.toISOString(),
    updated_at: now.toISOString(),
  };
  const { error } = billing
    ? await supabase
        .from("facility_billing")
        .update(row)
        .eq("facility_id", host.venue.facilityId)
        .is("trial_ends_at", null)
        .is("club_period_end", null)
    : await supabase.from("facility_billing").insert(row);
  if (error) {
    console.error("[billing] trial start failed", error.code);
    notice("trial");
  }
  redirect("/dashboard");
}

function planKindFromForm(formData: FormData): SubscriptionKind {
  const kind = String(formData.get("kind") ?? "club");
  return isSubscriptionKind(kind) ? kind : "club";
}

async function refuseOpenPlayWhileClubActive(
  host: NonNullable<Awaited<ReturnType<typeof hostFacility>>>,
  kind: SubscriptionKind,
): Promise<void> {
  if (kind !== "club" && kind !== "club_year") return;
  const access = await loadFeatureAccess(
    host.supabase,
    host.venue.facilityId,
    host.venue.timezone,
  );
  if (access.clubPaid && access.clubPlan === "club") notice("club-active");
}

export async function startClubCheckoutAction(
  formData: FormData,
): Promise<void> {
  const host = await hostFacility();
  if (!host) notice("checkout");
  if (!isPaymongoConfigured()) notice("unconfigured");

  const kind = planKindFromForm(formData);
  await refuseOpenPlayWhileClubActive(host, kind);
  const catalog = await loadPlanCatalog();
  const listCentavos = subscriptionPriceCentavos(catalog, kind);
  const priced = await priceCheckout({
    product: "club",
    listCentavos,
    today: localDateISO(host.venue.timezone, new Date()),
    codeRaw: String(formData.get("discount_code") ?? ""),
    baseDescription: subscriptionCheckoutBase(kind, listCentavos),
  });
  if (!priced.ok) notice(priced.notice);

  const url = await checkoutUrl({
    facilityId: host.venue.facilityId,
    name:
      kind === "club" || kind === "club_year"
        ? "Picklrz Open play"
        : "Picklrz Club",
    amount: priced.amount,
    description: priced.description,
    metadata: { kind, ...priced.extra },
  });
  if (!url) notice("checkout");
  redirect(url);
}

export async function startTournamentPassAction(
  formData: FormData,
): Promise<void> {
  const host = await hostFacility();
  if (!host) notice("checkout");
  if (!isPaymongoConfigured()) notice("unconfigured");

  const dates = parseTournamentDates(String(formData.get("dates") ?? ""));
  if (!dates) notice("date");

  const today = localDateISO(host.venue.timezone, new Date());
  if (dates.some((date) => date < today)) notice("past");

  const access = await loadFeatureAccess(
    host.supabase,
    host.venue.facilityId,
    host.venue.timezone,
  );
  if (!access.schemaReady) notice("checkout");
  if (dates.some((date) => access.ownedTournamentDates.includes(date))) {
    notice("owned");
  }

  const catalog = await loadPlanCatalog();
  const mini = String(formData.get("kind") ?? "") === "mini";
  const dayPhp = mini ? catalog.tournamentMiniDayPhp : catalog.tournamentDayPhp;
  const amount = tournamentDatesPriceCentavos(dates, dayPhp);
  if (amount == null) notice("date");
  const priced = await priceCheckout({
    product: "day",
    listCentavos: amount,
    today,
    codeRaw: String(formData.get("discount_code") ?? ""),
    baseDescription: tournamentCheckoutBase(
      dates,
      dayPhp,
      mini ? "mini" : "major",
    ),
  });
  if (!priced.ok) notice(priced.notice);
  const label = mini
    ? dates.length === 1
      ? "Picklrz mini day"
      : `Picklrz mini ${dates.length} days`
    : dates.length === 1
      ? "Picklrz tournament day"
      : `Picklrz tournament ${dates.length} days`;

  const url = await checkoutUrl({
    facilityId: host.venue.facilityId,
    name: label,
    amount: priced.amount,
    description: priced.description,
    metadata: {
      kind: mini ? "mini" : "day",
      dates: dates.join(","),
      ...priced.extra,
    },
  });
  if (!url) notice("checkout");
  redirect(url);
}

const PG_UNIQUE_VIOLATION = "23505";

async function readProofFile(
  formData: FormData,
): Promise<
  { bytes: Uint8Array; kind: "jpg" | "png" | "webp" } | "file" | "large"
> {
  const file = formData.get("proof");
  if (!(file instanceof File) || file.size <= 0) return "file";
  if (file.size > MAX_PAYMENT_PROOF_BYTES) return "large";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = proofImageKind(bytes);
  if (!kind || !proofTypeMatches(kind, file.type)) return "file";
  return { bytes, kind };
}

async function submitProof(input: {
  facilityId: string;
  userId: string;
  kind: SubscriptionKind | "day" | "mini" | "mini_upgrade";
  dates: string | null;
  amount: number;
  listCentavos: number | null;
  discountCode: string | null;
  file: { bytes: Uint8Array; kind: "jpg" | "png" | "webp" };
}): Promise<"ok" | "pending" | "failed"> {
  if (!isServiceRoleConfigured()) return "failed";
  const supabase = createServiceClient();
  const id = crypto.randomUUID();
  const path = `${input.facilityId}/${id}.${input.file.kind}`;
  const uploaded = await supabase.storage
    .from(PAYMENT_PROOF_BUCKET)
    .upload(path, input.file.bytes, {
      contentType: proofContentType(input.file.kind),
      upsert: false,
    });
  if (uploaded.error) {
    console.error("[billing] receipt upload failed");
    return "failed";
  }

  const { error } = await supabase.from("manual_payment_proofs").insert({
    id,
    facility_id: input.facilityId,
    submitted_by: input.userId,
    kind: input.kind,
    amount_centavos: input.amount,
    list_centavos: input.listCentavos,
    discount_code: input.discountCode,
    dates: input.dates,
    storage_path: path,
  });
  if (!error) return "ok";
  await supabase.storage.from(PAYMENT_PROOF_BUCKET).remove([path]);
  if (error.code === PG_UNIQUE_VIOLATION) return "pending";
  console.error("[billing] receipt insert failed", error.code);
  return "failed";
}

export async function submitClubProofAction(formData: FormData): Promise<void> {
  const host = await hostFacility();
  if (!host) notice("checkout");
  if (!isServiceRoleConfigured()) notice("proof-save");

  const kind = planKindFromForm(formData);
  await refuseOpenPlayWhileClubActive(host, kind);
  const catalog = await loadPlanCatalog();
  const clubCentavos = subscriptionPriceCentavos(catalog, kind);
  const priced = await priceCheckout({
    product: "club",
    listCentavos: clubCentavos,
    today: localDateISO(host.venue.timezone, new Date()),
    codeRaw: String(formData.get("discount_code") ?? ""),
    baseDescription: subscriptionCheckoutBase(kind, clubCentavos),
  });
  if (!priced.ok) notice(priced.notice);

  const file = await readProofFile(formData);
  if (file === "file") notice("proof-file");
  if (file === "large") notice("proof-large");

  const saved = await submitProof({
    facilityId: host.venue.facilityId,
    userId: host.user.id,
    kind,
    dates: null,
    amount: priced.amount,
    listCentavos: priced.extra.discount_code ? clubCentavos : null,
    discountCode: priced.extra.discount_code ?? null,
    file,
  });
  if (saved === "pending") notice("proof-pending");
  if (saved !== "ok") notice("proof-save");
  notice("proof");
}

export async function submitTournamentProofAction(
  formData: FormData,
): Promise<void> {
  const host = await hostFacility();
  if (!host) notice("checkout");
  if (!isServiceRoleConfigured()) notice("proof-save");

  const dates = parseTournamentDates(String(formData.get("dates") ?? ""));
  if (!dates) notice("date");

  const today = localDateISO(host.venue.timezone, new Date());
  if (dates.some((date) => date < today)) notice("past");

  const access = await loadFeatureAccess(
    host.supabase,
    host.venue.facilityId,
    host.venue.timezone,
  );
  if (!access.schemaReady) notice("checkout");
  if (dates.some((date) => access.ownedTournamentDates.includes(date))) {
    notice("owned");
  }

  const catalog = await loadPlanCatalog();
  const mini = String(formData.get("kind") ?? "") === "mini";
  const dayPhp = mini ? catalog.tournamentMiniDayPhp : catalog.tournamentDayPhp;
  const amount = tournamentDatesPriceCentavos(dates, dayPhp);
  if (amount == null) notice("date");
  const priced = await priceCheckout({
    product: "day",
    listCentavos: amount,
    today,
    codeRaw: String(formData.get("discount_code") ?? ""),
    baseDescription: tournamentCheckoutBase(
      dates,
      dayPhp,
      mini ? "mini" : "major",
    ),
  });
  if (!priced.ok) notice(priced.notice);

  const file = await readProofFile(formData);
  if (file === "file") notice("proof-file");
  if (file === "large") notice("proof-large");

  const saved = await submitProof({
    facilityId: host.venue.facilityId,
    userId: host.user.id,
    kind: mini ? "mini" : "day",
    dates: dates.join(","),
    amount: priced.amount,
    listCentavos: priced.extra.discount_code ? amount : null,
    discountCode: priced.extra.discount_code ?? null,
    file,
  });
  if (saved === "pending") notice("proof-pending");
  if (saved !== "ok") notice("proof-save");
  notice("proof");
}

export async function claimClubTournamentDaysAction(
  formData: FormData,
): Promise<void> {
  const host = await hostFacility();
  if (!host) notice("checkout");
  if (!isServiceRoleConfigured()) notice("checkout");

  const dates = parseTournamentDates(String(formData.get("dates") ?? ""));
  if (!dates) notice("date");

  const today = localDateISO(host.venue.timezone, new Date());
  if (dates.some((date) => date < today)) notice("past");

  const access = await loadFeatureAccess(
    host.supabase,
    host.venue.facilityId,
    host.venue.timezone,
  );
  if (!access.schemaReady) notice("checkout");
  if (!access.clubPaid || access.clubPlan !== "club") notice("club");
  if (!access.clubPeriodStart || !access.clubPeriodEnd) notice("club");
  if (dates.some((date) => access.ownedTournamentDates.includes(date))) {
    notice("owned");
  }

  const supabase = createServiceClient();
  const { data: claimedRows, error: claimedError } = await supabase
    .from("tournament_passes")
    .select("starts_on")
    .eq("facility_id", host.venue.facilityId)
    .eq("source", "club");
  if (claimedError) {
    console.error("[billing] club days load failed", claimedError.code);
    notice("checkout");
  }
  const claimed = (claimedRows ?? []).map((row) => row.starts_on);
  if (
    !clubDatesFitAllowance({
      dates,
      claimed,
      periodStart: access.clubPeriodStart,
      periodEnd: access.clubPeriodEnd,
      timeZone: host.venue.timezone,
    })
  ) {
    notice("allowance");
  }

  const { error } = await supabase.from("tournament_passes").insert(
    dates.map((date) => ({
      facility_id: host.venue.facilityId,
      kind: "day" as const,
      starts_on: date,
      ends_on: date,
      source: "club",
      tier: "major",
      paymongo_checkout_id: null,
    })),
  );
  if (error) {
    console.error("[billing] club days claim failed", error.code);
    notice("checkout");
  }
  redirect("/dashboard?billing=claimed");
}

export async function startMiniUpgradeAction(
  formData: FormData,
): Promise<void> {
  const host = await hostFacility();
  if (!host) notice("checkout");
  if (!isPaymongoConfigured()) notice("unconfigured");

  const access = await loadFeatureAccess(
    host.supabase,
    host.venue.facilityId,
    host.venue.timezone,
  );
  if (!access.schemaReady) notice("checkout");
  const dates = access.miniTournamentDates;
  if (dates.length === 0) notice("date");

  const catalog = await loadPlanCatalog();
  const amount = miniUpgradeCentavos(
    dates.length,
    catalog.tournamentDayPhp,
    catalog.tournamentMiniDayPhp,
  );
  if (amount == null) notice("checkout");
  const today = localDateISO(host.venue.timezone, new Date());
  const priced = await priceCheckout({
    product: "day",
    listCentavos: amount,
    today,
    codeRaw: String(formData.get("discount_code") ?? ""),
    baseDescription: miniUpgradeCheckoutBase(
      dates,
      catalog.tournamentDayPhp - catalog.tournamentMiniDayPhp,
    ),
  });
  if (!priced.ok) notice(priced.notice);

  const url = await checkoutUrl({
    facilityId: host.venue.facilityId,
    name: "Picklrz mini upgrade",
    amount: priced.amount,
    description: priced.description,
    metadata: {
      kind: "mini_upgrade",
      dates: dates.join(","),
      ...priced.extra,
    },
  });
  if (!url) notice("checkout");
  redirect(url);
}

export async function submitMiniUpgradeProofAction(
  formData: FormData,
): Promise<void> {
  const host = await hostFacility();
  if (!host) notice("checkout");
  if (!isServiceRoleConfigured()) notice("proof-save");

  const access = await loadFeatureAccess(
    host.supabase,
    host.venue.facilityId,
    host.venue.timezone,
  );
  if (!access.schemaReady) notice("checkout");
  const dates = access.miniTournamentDates;
  if (dates.length === 0) notice("date");

  const catalog = await loadPlanCatalog();
  const amount = miniUpgradeCentavos(
    dates.length,
    catalog.tournamentDayPhp,
    catalog.tournamentMiniDayPhp,
  );
  if (amount == null) notice("checkout");
  const priced = await priceCheckout({
    product: "day",
    listCentavos: amount,
    today: localDateISO(host.venue.timezone, new Date()),
    codeRaw: String(formData.get("discount_code") ?? ""),
    baseDescription: miniUpgradeCheckoutBase(
      dates,
      catalog.tournamentDayPhp - catalog.tournamentMiniDayPhp,
    ),
  });
  if (!priced.ok) notice(priced.notice);

  const file = await readProofFile(formData);
  if (file === "file") notice("proof-file");
  if (file === "large") notice("proof-large");

  const saved = await submitProof({
    facilityId: host.venue.facilityId,
    userId: host.user.id,
    kind: "mini_upgrade",
    dates: dates.join(","),
    amount: priced.amount,
    listCentavos: priced.extra.discount_code ? amount : null,
    discountCode: priced.extra.discount_code ?? null,
    file,
  });
  if (saved === "pending") notice("proof-pending");
  if (saved !== "ok") notice("proof-save");
  notice("proof");
}

/**
 * Ids of receipts still waiting on this host's club. The dashboard polls this
 * instead of reloading bookings, courts, and payment history every few seconds.
 * Null means the check failed and the caller should keep the page as it is.
 */
export async function pendingReceiptStampAction(): Promise<string | null> {
  const host = await hostFacility();
  if (!host) return null;
  const { data, error } = await host.supabase
    .from("manual_payment_proofs")
    .select("id")
    .eq("facility_id", host.venue.facilityId)
    .eq("status", "pending");
  if (error) return null;
  return pendingReceiptStamp((data ?? []).map((row) => row.id));
}
