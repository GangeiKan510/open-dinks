import {
  resolveFeatureAccess,
  withBillingAllowlist,
  type ClubPlan,
  type ClubStatus,
  type FeatureAccess,
} from "@/lib/entitlements";
import {
  isMissingSchemaError,
  type SupabaseErrorLike,
} from "@/lib/supabase/errors";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type LoadedFeatureAccess = FeatureAccess & {
  /** False until the billing migration is applied. Features stay open then. */
  schemaReady: boolean;
};

const OPEN_ACCESS: LoadedFeatureAccess = {
  openPlay: true,
  booking: true,
  tournament: true,
  tournamentSetup: true,
  ownedTournamentDates: [],
  clubPaid: true,
  clubTrialAvailable: false,
  phase: "active",
  trialDaysLeft: 0,
  awaitingPlanChoice: false,
  comped: false,
  clubPeriodEnd: null,
  clubPlan: null,
  clubPeriodStart: null,
  clubDaysLeft: 0,
  tournamentStartsOn: null,
  tournamentThrough: null,
  tournamentGrace: false,
  miniTournament: false,
  miniTournamentDates: [],
  schemaReady: false,
};

function isMissingChoiceColumn(
  error: SupabaseErrorLike | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code === "42703" || error.code === "PGRST204") return true;
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("choice_made_at") ||
    message.includes("club_plan") ||
    message.includes("club_period_start")
  );
}

function isClubStatus(value: string): value is ClubStatus {
  return (
    value === "none" ||
    value === "active" ||
    value === "past_due" ||
    value === "canceled"
  );
}

function isClubPlan(value: string | null | undefined): value is ClubPlan {
  return value === "open_play" || value === "club";
}

export async function loadFeatureAccess(
  supabase: ServerClient,
  facilityId: string,
  timeZone: string,
  now: Date = new Date(),
): Promise<LoadedFeatureAccess> {
  const passesResult = await supabase
    .from("tournament_passes")
    .select("starts_on, ends_on, source, tier")
    .eq("facility_id", facilityId);
  let passRows: {
    starts_on: string;
    ends_on: string;
    source?: string | null;
    tier?: string | null;
  }[] = passesResult.data ?? [];
  let passesError = passesResult.error;
  if (
    passesResult.error &&
    (passesResult.error.code === "42703" ||
      passesResult.error.code === "PGRST204" ||
      (passesResult.error.message ?? "").toLowerCase().includes("source") ||
      (passesResult.error.message ?? "").toLowerCase().includes("tier"))
  ) {
    const fallback = await supabase
      .from("tournament_passes")
      .select("starts_on, ends_on, source")
      .eq("facility_id", facilityId);
    if (
      fallback.error &&
      (fallback.error.code === "42703" ||
        fallback.error.code === "PGRST204" ||
        (fallback.error.message ?? "").toLowerCase().includes("source"))
    ) {
      const bare = await supabase
        .from("tournament_passes")
        .select("starts_on, ends_on")
        .eq("facility_id", facilityId);
      passRows = bare.data ?? [];
      passesError = bare.error;
    } else {
      passRows = fallback.data ?? [];
      passesError = fallback.error;
    }
  }
  let choiceColumnReady = true;
  let billingResult = await supabase
    .from("facility_billing")
    .select(
      "trial_ends_at, club_status, club_period_end, club_period_start, club_plan, choice_made_at",
    )
    .eq("facility_id", facilityId)
    .maybeSingle();
  if (isMissingChoiceColumn(billingResult.error)) {
    choiceColumnReady = false;
    billingResult = await supabase
      .from("facility_billing")
      .select("trial_ends_at, club_status, club_period_end, choice_made_at")
      .eq("facility_id", facilityId)
      .maybeSingle();
  }
  if (isMissingChoiceColumn(billingResult.error)) {
    billingResult = await supabase
      .from("facility_billing")
      .select("trial_ends_at, club_status, club_period_end")
      .eq("facility_id", facilityId)
      .maybeSingle();
  }

  if (
    isMissingSchemaError(billingResult.error) ||
    isMissingSchemaError(passesError)
  ) {
    return OPEN_ACCESS;
  }

  if (billingResult.error) {
    console.error("[billing] load failed", billingResult.error.code);
  }
  if (passesError) {
    console.error("[billing] passes load failed", passesError.code);
  }

  const billing = billingResult.data;
  const clubStatus = isClubStatus(billing?.club_status ?? "")
    ? billing!.club_status
    : "none";
  const allowlisted = await currentEmailAllowlisted(supabase);
  const clubPlanValue =
    billing && "club_plan" in billing ? billing.club_plan : null;
  const access = withAllowlist(
    resolveFeatureAccess({
      now,
      timeZone,
      trialEndsAt: billing?.trial_ends_at ?? null,
      clubStatus,
      clubPeriodEnd: billing?.club_period_end ?? null,
      clubPlan: isClubPlan(clubPlanValue)
        ? clubPlanValue
        : billing?.club_period_end
          ? "open_play"
          : null,
      clubPeriodStart:
        billing && "club_period_start" in billing
          ? (billing.club_period_start ?? null)
          : null,
      clubClaimedDates: passRows.flatMap((pass) =>
        pass.source === "club" ? [pass.starts_on] : [],
      ),
      choiceMade:
        !choiceColumnReady ||
        billingResult.error != null ||
        billing?.choice_made_at != null,
      passes: passRows.map((pass) => ({
        startsOn: pass.starts_on,
        endsOn: pass.ends_on,
        source: pass.source === "club" ? "club" : "paid",
        tier: pass.tier === "mini" ? "mini" : "major",
      })),
    }),
    allowlisted,
  );

  return { ...access, schemaReady: true };
}

function withAllowlist(
  access: FeatureAccess,
  allowlisted: boolean,
): FeatureAccess {
  return allowlisted ? withBillingAllowlist(access) : access;
}

/** True only for the signed-in email. A missing migration does not grant access. */
async function currentEmailAllowlisted(
  supabase: ServerClient,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("billing_allowlisted");
  if (error) {
    if (!isMissingSchemaError(error)) {
      console.error("[billing] allowlist check failed", error.code);
    }
    return false;
  }
  return data === true;
}
