import { cookies } from "next/headers";
import { catalogCentavos } from "@/lib/admin-sales";
import {
  subscriptionPriceCentavos,
  type PlanCatalog,
} from "@/lib/platform-catalog";
import { loadPlanCatalog } from "@/lib/platform-catalog-server";
import { recordDiscountRedemption } from "@/lib/discount-codes";
import { chargeCentavos } from "@/lib/discounts";
import {
  isSubscriptionKind,
  nextClubPeriodEnd,
  nextClubPeriodStart,
  parseTournamentDates,
  passFromCheckoutMetadata,
  subscriptionMonths,
  subscriptionPlan,
  tournamentDatesPriceCentavos,
  type SubscriptionKind,
} from "@/lib/entitlements";
import {
  listRecentPaidPayments,
  paymentPlanForFacility,
  retrievePaidCheckout,
} from "@/lib/paymongo";
import {
  isServiceRoleConfigured,
  createServiceClient,
} from "@/lib/supabase/service";

const PG_UNIQUE_VIOLATION = "23505";
export const CHECKOUT_COOKIE = "od_checkout";

export type PaymentKind =
  SubscriptionKind | "day" | "mini" | "mini_upgrade" | "weekend";

export type ConfirmedPayment = {
  applied: boolean;
  kinds: PaymentKind[];
};

function listCentavos(
  kind: PaymentKind,
  metadata: Record<string, string>,
  catalog: PlanCatalog,
): number | null {
  if ((kind === "day" || kind === "mini") && metadata.dates) {
    const dates = parseTournamentDates(metadata.dates);
    const dayPhp =
      kind === "mini" ? catalog.tournamentMiniDayPhp : catalog.tournamentDayPhp;
    return dates ? tournamentDatesPriceCentavos(dates, dayPhp) : null;
  }
  if (kind === "mini_upgrade" && metadata.dates) {
    const dates = parseTournamentDates(metadata.dates);
    if (!dates) return null;
    const difference = catalog.tournamentDayPhp - catalog.tournamentMiniDayPhp;
    if (difference < 1) return null;
    return difference * dates.length * 100;
  }
  if (isSubscriptionKind(kind)) return subscriptionPriceCentavos(catalog, kind);
  return catalogCentavos(kind);
}

function paidAmountMatches(
  kind: PaymentKind,
  payment: { amount: number; metadata: Record<string, string> },
  catalog: PlanCatalog,
): boolean {
  const list = listCentavos(kind, payment.metadata, catalog);
  if (list == null) return false;
  return (
    chargeCentavos({
      listCentavos: list,
      quotedCentavos: payment.metadata.quoted_centavos,
    }) === payment.amount
  );
}

function isPaymentKind(value: string | undefined): value is PaymentKind {
  return (
    value === "club" ||
    value === "club_year" ||
    value === "events" ||
    value === "events_year" ||
    value === "day" ||
    value === "mini" ||
    value === "mini_upgrade" ||
    value === "weekend"
  );
}

/** Closes the first-run gate. A tournament pass does not use the club trial. */
async function markPlanChosen(
  supabase: ReturnType<typeof createServiceClient>,
  facilityId: string,
) {
  const now = new Date().toISOString();
  const { data: billing, error: loadError } = await supabase
    .from("facility_billing")
    .select("trial_ends_at, choice_made_at")
    .eq("facility_id", facilityId)
    .maybeSingle();
  if (loadError) {
    console.error("[billing] choice load failed", loadError.code);
    throw new Error("choice load failed");
  }
  if (billing?.choice_made_at) return;
  const { error } = await supabase.from("facility_billing").upsert({
    facility_id: facilityId,
    trial_ends_at: billing?.trial_ends_at ?? null,
    choice_made_at: now,
    updated_at: now,
  });
  if (error) {
    console.error("[billing] choice update failed", error.code);
    throw new Error("choice update failed");
  }
}

/** Claims a paid checkout once, then opens the club month or tournament days. */
export async function fulfillPaidCheckout(checkout: {
  id: string;
  metadata: Record<string, string>;
  paymentIds?: string[];
}): Promise<PaymentKind | null> {
  const facilityId = checkout.metadata.facility_id;
  const kind = checkout.metadata.kind;
  if (!facilityId || !isPaymentKind(kind)) return null;

  const supabase = createServiceClient();
  const claimIds = [checkout.id, ...(checkout.paymentIds ?? [])].filter(
    (id) => id.length > 0,
  );
  const { data: existing, error: existingError } = await supabase
    .from("paymongo_payments")
    .select("checkout_id")
    .in("checkout_id", claimIds);
  if (existingError) {
    console.error("[billing] payment lookup failed", existingError.code);
    throw new Error("payment lookup failed");
  }
  if (existing && existing.length > 0) return kind;
  const pickedDates = checkout.metadata.dates
    ? parseTournamentDates(checkout.metadata.dates)
    : null;
  if (checkout.metadata.dates && !pickedDates) {
    console.error("[billing] pass dates rejected");
    return null;
  }
  const catalog = await loadPlanCatalog();
  const list = listCentavos(kind, checkout.metadata, catalog);
  const amountCentavos =
    list == null
      ? null
      : chargeCentavos({
          listCentavos: list,
          quotedCentavos: checkout.metadata.quoted_centavos,
        });
  if (amountCentavos == null) return null;

  async function finish(applied: PaymentKind): Promise<PaymentKind> {
    if (checkout.metadata.discount_code) {
      await recordDiscountRedemption({
        code: checkout.metadata.discount_code,
        facilityId,
        checkoutId: checkout.id,
      });
    }
    return applied;
  }

  const { error: claimed } = await supabase.from("paymongo_payments").insert({
    checkout_id: checkout.id,
    facility_id: facilityId,
    kind,
    amount_centavos: amountCentavos,
  });
  if (claimed?.code === PG_UNIQUE_VIOLATION) return kind;
  if (claimed) {
    console.error("[billing] payment claim failed", claimed.code);
    throw new Error("payment claim failed");
  }

  try {
    if (isSubscriptionKind(kind)) {
      const { data: billing, error: loadError } = await supabase
        .from("facility_billing")
        .select(
          "trial_ends_at, club_period_end, club_period_start, club_plan, choice_made_at",
        )
        .eq("facility_id", facilityId)
        .maybeSingle();
      if (loadError) {
        console.error("[billing] club load failed", loadError.code);
        throw new Error("club load failed");
      }
      const now = new Date();
      const nextPlan = subscriptionPlan(kind);
      const currentEnd = billing?.club_period_end ?? null;
      const stillPaid =
        currentEnd != null && Date.parse(currentEnd) > now.getTime();
      if (
        nextPlan === "open_play" &&
        stillPaid &&
        billing?.club_plan === "club"
      ) {
        throw new Error("open play blocked while club is active");
      }
      const periodEnd = nextClubPeriodEnd(
        now,
        currentEnd,
        subscriptionMonths(kind),
      );
      const periodStart = nextClubPeriodStart(
        now,
        currentEnd,
        billing?.club_period_start ?? null,
      );
      const { error } = await supabase.from("facility_billing").upsert({
        facility_id: facilityId,
        trial_ends_at: billing?.trial_ends_at ?? null,
        choice_made_at: billing?.choice_made_at ?? now.toISOString(),
        club_status: "active",
        club_plan: nextPlan,
        club_period_start: periodStart.toISOString(),
        club_period_end: periodEnd.toISOString(),
        updated_at: now.toISOString(),
      });
      if (error) {
        console.error("[billing] club update failed", error.code);
        throw new Error("club update failed");
      }
      return finish(kind);
    }

    if (kind === "mini_upgrade") {
      if (!pickedDates) {
        console.error("[billing] upgrade dates rejected");
        return null;
      }
      const { error } = await supabase
        .from("tournament_passes")
        .update({ tier: "major" })
        .eq("facility_id", facilityId)
        .eq("tier", "mini")
        .in("starts_on", pickedDates);
      if (error) {
        console.error("[billing] mini upgrade failed", error.code);
        throw new Error("mini upgrade failed");
      }
      await markPlanChosen(supabase, facilityId);
      return finish(kind);
    }

    const pass = pickedDates
      ? null
      : passFromCheckoutMetadata(checkout.metadata);
    if (!pickedDates && !pass) {
      console.error("[billing] pass metadata rejected");
      return null;
    }
    const tier = kind === "mini" ? "mini" : "major";
    const rows: {
      facility_id: string;
      kind: "day" | "weekend";
      starts_on: string;
      ends_on: string;
      paymongo_checkout_id: string | null;
      tier: "mini" | "major";
    }[] = pickedDates
      ? pickedDates.map((date, index) => ({
          facility_id: facilityId,
          kind: "day",
          starts_on: date,
          ends_on: date,
          paymongo_checkout_id: index === 0 ? checkout.id : null,
          tier,
        }))
      : [
          {
            facility_id: facilityId,
            kind: pass!.kind,
            starts_on: pass!.startsOn,
            ends_on: pass!.endsOn,
            paymongo_checkout_id: checkout.id,
            tier: "major",
          },
        ];
    const { error } = await supabase.from("tournament_passes").insert(rows);
    if (error && error.code !== PG_UNIQUE_VIOLATION) {
      console.error("[billing] pass insert failed", error.code);
      throw new Error("pass insert failed");
    }
    await markPlanChosen(supabase, facilityId);
    return finish(kind);
  } catch (error) {
    await supabase
      .from("paymongo_payments")
      .delete()
      .eq("checkout_id", checkout.id);
    throw error;
  }
}

export async function rememberCheckout(id: string): Promise<void> {
  const jar = await cookies();
  jar.set(CHECKOUT_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60,
    secure: process.env.NODE_ENV === "production",
  });
}

/**
 * Applies paid checkouts for this club when the browser returns from PayMongo.
 * Localhost never receives the webhook, so the return has to confirm the payment.
 */
export async function confirmReturnedCheckout(
  facilityId: string,
): Promise<ConfirmedPayment> {
  if (!isServiceRoleConfigured()) return { applied: false, kinds: [] };

  const jar = await cookies();
  const cookieId = jar.get(CHECKOUT_COOKIE)?.value ?? "";
  const remembered = cookieId ? await retrievePaidCheckout(cookieId) : null;
  const payments = remembered ? [] : await listRecentPaidPayments();
  const catalog = await loadPlanCatalog();
  const candidates: {
    id: string;
    metadata: Record<string, string>;
    paymentIds: string[];
  }[] = [];
  if (remembered) {
    candidates.push({
      id: remembered.id,
      metadata: remembered.metadata,
      paymentIds: [],
    });
  }
  for (const payment of payments) {
    const kind = paymentPlanForFacility(payment, facilityId);
    if (!kind || !paidAmountMatches(kind, payment, catalog)) continue;
    candidates.push({
      id: payment.id,
      metadata: {
        ...payment.metadata,
        facility_id: facilityId,
        kind,
        ...(payment.metadata.starts_on
          ? { starts_on: payment.metadata.starts_on }
          : {}),
      },
      paymentIds: [payment.id],
    });
  }

  if (candidates.length === 0 && payments.length > 0) {
    console.error("[billing] paid payments did not match this club");
  }
  const seen = new Set<string>();
  const kinds: PaymentKind[] = [];
  for (const checkout of candidates) {
    if (seen.has(checkout.id)) continue;
    seen.add(checkout.id);
    if (checkout.metadata.facility_id !== facilityId) continue;
    try {
      const kind = await fulfillPaidCheckout(checkout);
      if (kind) kinds.push(kind);
    } catch (error) {
      console.error(
        "[billing] return confirm failed",
        error instanceof Error ? error.name : "error",
      );
    }
  }

  return { applied: kinds.length > 0, kinds };
}
