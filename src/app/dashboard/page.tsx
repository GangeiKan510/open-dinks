import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowRight, Radio } from "lucide-react";
import { endLiveSessionFormAction } from "@/app/actions/session";
import {
  OpenPlansButton,
  PlanSummary,
  TrialBanner,
  PlansProvider,
  AvailableTournamentLink,
  TournamentModeButton,
} from "@/components/venue/host-plans";
import { BillingLive } from "@/components/venue/billing-live";
import { PaymentHistory } from "@/components/venue/payment-history";
import {
  PaymentReceivedDialog,
  ReceiptSentDialog,
} from "@/components/venue/payment-received-dialog";
import { DashboardTabs } from "@/components/venue/dashboard-tabs";
import { OpenPlayPanel } from "@/components/venue/open-play-panel";
import { OpenPlaySetupForm } from "@/components/venue/open-play-setup-form";
import { SignOutButton } from "@/components/venue/sign-out-button";
import { FacilitySetupForm } from "@/components/venue/facility-setup-form";
import { Button } from "@/components/ui/button";
import { loadAccountVenue } from "@/lib/account-venue";
import {
  billingNoticeMessage,
  billingNoticeOpensPlans,
  openPlayPausedCopy,
  receiptSentCopy,
  paymentReceivedCopy,
} from "@/lib/billing-messages";
import { confirmReturnedCheckout } from "@/lib/billing-fulfill";
import { loadFeatureAccess } from "@/lib/billing-server";
import { loadDiscountRates } from "@/lib/discount-codes";
import { localDateISO } from "@/lib/entitlements";
import { canOpenHostDashboard, isPublicBooker } from "@/lib/host-access";
import {
  buildHourlySlotGrid,
  busyRangesFromBookings,
  PUBLIC_BOOKING_LOOKAHEAD_DAYS,
} from "@/lib/booking-calendar";
import {
  BOOKING_ERROR_MESSAGES,
  venueBookingsFrom,
  venueBookingHistoryFrom,
} from "@/lib/bookings";
import { buildCoachHourlySlotGrid } from "@/lib/coaching";
import { isMissingSchemaError } from "@/lib/supabase/errors";
import { isSupabaseConfigured, siteUrl } from "@/lib/env";
import { facilityFromRow, formatBrandTitle } from "@/lib/facility";
import { ensureSingleLiveSession } from "@/lib/live-session";
import { canManageOpenPlay, defaultOpenPlayTitle } from "@/lib/open-play";
import {
  gcashPayee,
  pendingReceiptStamp,
  proofWaiting,
  type HostProof,
} from "@/lib/payment-proof";
import { loadPlanCatalog } from "@/lib/platform-catalog-server";
import {
  buildPaymentHistory,
  resolvePaymentListCentavos,
  type GatewayPaymentRow,
  type ProofHistoryRow,
} from "@/lib/payment-history";
import { createClient } from "@/lib/supabase/server";
import { resolveTheme, THEME_COOKIE } from "@/lib/theme";
import { cn } from "@/lib/utils";

const CARD =
  "rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[inset_0_1px_0_0_color-mix(in_srgb,var(--highlight)_16%,transparent)]";

function Stat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "accent" | "attention";
}) {
  return (
    <div
      className={cn(
        "rounded-xl border p-5 py-4",
        tone === "attention"
          ? "border-amber-400/40 bg-amber-400/10"
          : tone === "accent"
            ? "border-[var(--highlight)]/35 bg-[var(--accent-soft)]"
            : "border-[var(--border)] bg-[var(--surface)] shadow-[inset_0_1px_0_0_color-mix(in_srgb,var(--highlight)_16%,transparent)]",
      )}
    >
      <dt className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
        {label}
      </dt>
      <dd
        className={cn(
          "mt-1 text-2xl font-semibold tabular-nums",
          tone === "attention" && "text-amber-300",
          tone === "accent" && "text-[var(--highlight)]",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function OpenPlayPaused({
  pendingClubApproval,
  trialAvailable,
  liveSession,
}: {
  pendingClubApproval: boolean;
  trialAvailable: boolean;
  liveSession: { title: string; publicToken: string } | null;
}) {
  const copy = openPlayPausedCopy({
    pendingApproval: pendingClubApproval,
    liveSession: liveSession != null,
    trialAvailable,
  });
  return (
    <>
      <h2 className="mb-1 font-semibold">{copy.title}</h2>
      <p className="mb-4 text-sm text-[var(--muted)]">{copy.detail}</p>
      {liveSession ? (
        <form action={endLiveSessionFormAction} className="mb-4">
          <input type="hidden" name="token" value={liveSession.publicToken} />
          <Button type="submit" variant="outline">
            End {liveSession.title}
          </Button>
        </form>
      ) : null}
      <OpenPlansButton>Compare plans</OpenPlansButton>
    </>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ billing?: string; plans?: string; tab?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-6 py-16">
        <h1 className="text-3xl font-semibold">Connect Supabase</h1>
        <p className="text-[var(--muted)]">
          Copy <code>.env.example</code> to <code>.env.local</code>, add your
          project URL and anon key, then run the migration in{" "}
          <code>supabase/migrations</code>.
        </p>
        <Button variant="outline" asChild>
          <Link href="/tournament">Tournament mode</Link>
        </Button>
      </main>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const venue = await loadAccountVenue(user.id, supabase);
  const booker = isPublicBooker(user);

  if (
    !canOpenHostDashboard({
      isPublicBooker: booker,
      hasVenue: Boolean(venue),
    })
  ) {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-6 py-16">
        <h1 className="font-[family-name:var(--font-display)] text-4xl">
          This account is for booking
        </h1>
        <p className="text-[var(--muted)]">
          Google sign-in on a booking page is only for requesting a court or a
          lesson. The host dashboard uses the club email login.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/">Back home</Link>
          </Button>
          <SignOutButton />
        </div>
      </main>
    );
  }

  if (!venue) {
    return (
      <main className="mx-auto max-w-2xl space-y-6 px-6 py-16">
        <header>
          <h1 className="font-[family-name:var(--font-display)] text-4xl">
            Set up your facility or club
          </h1>
          <p className="mt-2 text-[var(--muted)]">
            Name the place you run open play at and how many courts you have.
            You can change both later.
          </p>
        </header>
        <section className={CARD}>
          <FacilitySetupForm />
        </section>
      </main>
    );
  }

  const bookingsFrom = venueBookingsFrom();
  const bookingHistoryFrom = venueBookingHistoryFrom();

  const liveSession = await ensureSingleLiveSession(supabase, venue.id);

  const [
    { data: courts },
    { data: sessions },
    { data: facilityRow },
    bookingsResult,
    bookingHistoryResult,
    coachesResult,
    coachingBookingsResult,
    coachingHistoryResult,
    profileResult,
  ] = await Promise.all([
    supabase
      .from("courts")
      .select("*")
      .eq("venue_id", venue.id)
      .order("sort_order"),
    supabase
      .from("sessions")
      .select("*")
      .eq("venue_id", venue.id)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("facilities")
      .select("id, slug, name, short_name, tagline")
      .eq("id", venue.facilityId)
      .single(),
    supabase
      .from("bookings")
      .select("*")
      .eq("venue_id", venue.id)
      .in("status", ["pending", "confirmed"])
      .gt("ends_at", bookingsFrom)
      .order("starts_at"),
    supabase
      .from("bookings")
      .select("*")
      .eq("venue_id", venue.id)
      .gte("starts_at", bookingHistoryFrom)
      .or(`status.eq.cancelled,ends_at.lte."${bookingsFrom}"`)
      .order("starts_at", { ascending: false })
      .limit(100),
    supabase.from("coaches").select("*").eq("venue_id", venue.id).order("name"),
    supabase
      .from("coaching_bookings")
      .select("*")
      .eq("venue_id", venue.id)
      .in("status", ["pending", "confirmed"])
      .gt("ends_at", bookingsFrom)
      .order("starts_at"),
    supabase
      .from("coaching_bookings")
      .select("*")
      .eq("venue_id", venue.id)
      .gte("starts_at", bookingHistoryFrom)
      .or(`status.eq.cancelled,ends_at.lte."${bookingsFrom}"`)
      .order("starts_at", { ascending: false })
      .limit(100),
    supabase.from("profiles").select("theme").eq("id", user.id).maybeSingle(),
  ]);

  const billingCode = (await searchParams)?.billing;
  const billingNotice = billingNoticeMessage(billingCode);
  const payment =
    billingCode === "success"
      ? await confirmReturnedCheckout(venue.facilityId)
      : null;
  const openPlans =
    (await searchParams)?.plans === "open" ||
    billingNoticeOpensPlans(billingCode);
  const catalog = await loadPlanCatalog();
  const access = await loadFeatureAccess(
    supabase,
    venue.facilityId,
    venue.timezone,
  );
  const [proofRows, historyProofs, gatewayPayments] = await Promise.all([
    supabase
      .from("manual_payment_proofs")
      .select("id, kind, dates, status, review_note")
      .eq("facility_id", venue.facilityId)
      .in("status", ["pending", "rejected"])
      .order("created_at", { ascending: false })
      .limit(20),
    (async () => {
      const withList = await supabase
        .from("manual_payment_proofs")
        .select(
          "id, kind, amount_centavos, list_centavos, discount_code, dates, status, review_note, created_at",
        )
        .eq("facility_id", venue.facilityId)
        .order("created_at", { ascending: false })
        .limit(50);
      const missingList =
        withList.error?.message?.toLowerCase().includes("list_centavos") ??
        false;
      if (!missingList) return withList;
      const withoutList = await supabase
        .from("manual_payment_proofs")
        .select(
          "id, kind, amount_centavos, discount_code, dates, status, review_note, created_at",
        )
        .eq("facility_id", venue.facilityId)
        .order("created_at", { ascending: false })
        .limit(50);
      return {
        data: (withoutList.data ?? []).map((row) => ({
          ...row,
          list_centavos: null,
        })),
        error: withoutList.error,
      };
    })(),
    supabase
      .from("paymongo_payments")
      .select("checkout_id, kind, amount_centavos, created_at")
      .eq("facility_id", venue.facilityId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const proofs: HostProof[] = [];
  if (proofRows.error) {
    if (!isMissingSchemaError(proofRows.error)) {
      console.error("[dashboard] receipts failed", proofRows.error.code);
    }
  } else {
    for (const row of proofRows.data ?? []) {
      if (
        (row.kind === "club" ||
          row.kind === "club_year" ||
          row.kind === "events" ||
          row.kind === "events_year" ||
          row.kind === "day" ||
          row.kind === "mini" ||
          row.kind === "mini_upgrade") &&
        (row.status === "pending" || row.status === "rejected")
      ) {
        proofs.push({
          kind: row.kind,
          dates: row.dates,
          status: row.status,
          reviewNote: row.review_note,
        });
      }
    }
  }
  const rawHistoryRows = historyProofs.error ? [] : (historyProofs.data ?? []);
  const discountRates = await loadDiscountRates(
    rawHistoryRows.flatMap((row) =>
      row.list_centavos == null && row.discount_code ? [row.discount_code] : [],
    ),
  );
  const historyProofRows: ProofHistoryRow[] = rawHistoryRows.flatMap((row) => {
    if (
      row.kind !== "club" &&
      row.kind !== "club_year" &&
      row.kind !== "events" &&
      row.kind !== "events_year" &&
      row.kind !== "day" &&
      row.kind !== "mini" &&
      row.kind !== "mini_upgrade" &&
      row.kind !== "weekend"
    ) {
      return [];
    }
    const rate = row.discount_code
      ? discountRates.get(row.discount_code)
      : undefined;
    return [
      {
        id: row.id,
        kind: row.kind,
        amount_centavos: row.amount_centavos,
        list_centavos: resolvePaymentListCentavos({
          stored: row.list_centavos,
          dueCentavos: row.amount_centavos,
          code: row.discount_code,
          percentOff: rate?.percentOff ?? null,
          amountOffCentavos: rate?.amountOffCentavos ?? null,
        }),
        discount_code: row.discount_code,
        dates: row.dates,
        status: row.status,
        review_note: row.review_note,
        created_at: row.created_at,
      },
    ];
  });
  const gatewayRows: GatewayPaymentRow[] = gatewayPayments.error
    ? []
    : (gatewayPayments.data ?? []);
  if (historyProofs.error && !isMissingSchemaError(historyProofs.error)) {
    console.error(
      "[dashboard] payment history failed",
      historyProofs.error.code,
    );
  }
  if (gatewayPayments.error && !isMissingSchemaError(gatewayPayments.error)) {
    console.error("[dashboard] payments failed", gatewayPayments.error.code);
  }
  const paymentHistory = buildPaymentHistory(historyProofRows, gatewayRows);
  const facility = facilityRow ? facilityFromRow(facilityRow) : null;
  const courtRows = courts ?? [];
  const sessionRows = sessions ?? [];
  if (bookingsResult.error) {
    console.error("[dashboard] bookings query failed", bookingsResult.error);
  }
  if (bookingHistoryResult.error) {
    console.error(
      "[dashboard] booking history query failed",
      bookingHistoryResult.error,
    );
  }
  const bookingRows = bookingsResult.error ? [] : (bookingsResult.data ?? []);
  const bookingHistoryRows = bookingHistoryResult.error
    ? []
    : (bookingHistoryResult.data ?? []);
  const bookingsLoadError = bookingsResult.error
    ? BOOKING_ERROR_MESSAGES.load
    : null;

  const coachingSchemaReady =
    !isMissingSchemaError(coachesResult.error) &&
    !isMissingSchemaError(coachingBookingsResult.error) &&
    !isMissingSchemaError(coachingHistoryResult.error);

  const coachRows = coachingSchemaReady ? (coachesResult.data ?? []) : [];
  const coachingBookingRows = coachingSchemaReady
    ? (coachingBookingsResult.data ?? [])
    : [];
  const coachingHistoryRows = coachingSchemaReady
    ? (coachingHistoryResult.data ?? [])
    : [];
  const coachIds = coachRows.map((coach) => coach.id);
  const availabilityResult =
    coachingSchemaReady && coachIds.length > 0
      ? await supabase
          .from("coach_availability")
          .select("*")
          .in("coach_id", coachIds)
      : { data: [], error: null };
  const availabilityRows = isMissingSchemaError(availabilityResult.error)
    ? []
    : (availabilityResult.data ?? []);

  const availabilityByCoach = new Map<
    string,
    Array<{ dayOfWeek: number; startHour: number; endHour: number }>
  >();
  for (const row of availabilityRows) {
    const list = availabilityByCoach.get(row.coach_id) ?? [];
    list.push({
      dayOfWeek: row.day_of_week,
      startHour: row.start_hour,
      endHour: row.end_hour,
    });
    availabilityByCoach.set(row.coach_id, list);
  }

  const coachesWithAvailability = coachRows.map((coach) => ({
    id: coach.id,
    name: coach.name,
    rateCents: coach.rate_cents,
    active: coach.active,
    notes: coach.notes,
    availability: availabilityByCoach.get(coach.id) ?? [],
  }));

  const pendingRequests = bookingRows.filter((b) => b.status === "pending");
  const upcomingBookings = bookingRows.filter((b) => b.status === "confirmed");
  const bookingPath = `/book/${venue.slug}`;

  const bookingGridFrom = new Date();
  const bookingGrid = buildHourlySlotGrid(
    courtRows.map((court) => ({ id: court.id, name: court.name })),
    busyRangesFromBookings(
      [
        ...bookingRows,
        ...coachingBookingRows.map((booking) => ({
          court_id: booking.court_id,
          starts_at: booking.starts_at,
          ends_at: booking.ends_at,
          status: booking.status,
        })),
      ],
      { includePending: true },
    ),
    {
      fromMs: bookingGridFrom.getTime(),
      dayCount: PUBLIC_BOOKING_LOOKAHEAD_DAYS,
      timeZone: venue.timezone,
      now: bookingGridFrom.getTime(),
      openHour: venue.bookingOpenHour,
      closeHour: venue.bookingCloseHour,
    },
  );

  const coachingGrid = buildCoachHourlySlotGrid(
    coachesWithAvailability.filter((coach) => coach.active),
    coachingBookingRows.map((booking) => ({
      coach_id: booking.coach_id,
      starts_at: booking.starts_at,
      ends_at: booking.ends_at,
      status: booking.status,
    })),
    {
      fromMs: bookingGridFrom.getTime(),
      dayCount: PUBLIC_BOOKING_LOOKAHEAD_DAYS,
      timeZone: venue.timezone,
      now: bookingGridFrom.getTime(),
      openHour: venue.bookingOpenHour,
      closeHour: venue.bookingCloseHour,
    },
  );

  return (
    <PlansProvider
      access={access}
      timeZone={venue.timezone}
      today={localDateISO(venue.timezone, new Date())}
      notice={billingNoticeOpensPlans(billingCode) ? billingNotice : null}
      statusNotice={billingNotice}
      defaultOpen={openPlans}
      gcash={gcashPayee()}
      proofs={proofs}
      catalog={catalog}
    >
      <BillingLive
        facilityId={venue.facilityId}
        recheck={proofs.some((proof) => proof.status === "pending")}
        pendingStamp={pendingReceiptStamp(
          (proofRows.error ? [] : (proofRows.data ?? []))
            .filter((row) => row.status === "pending")
            .map((row) => row.id),
        )}
      />
      <main className="mx-auto max-w-5xl space-y-6 px-6 py-10">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--highlight)]">
              {formatBrandTitle(facility)}
            </p>
            <h1 className="font-[family-name:var(--font-display)] text-4xl">
              {facility?.name ?? venue.name}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {catalog.tournament ? (
              access.schemaReady ? (
                <TournamentModeButton />
              ) : (
                <AvailableTournamentLink />
              )
            ) : null}
            <SignOutButton />
          </div>
        </header>

        {billingCode === "success" && payment ? (
          <PaymentReceivedDialog message={paymentReceivedCopy(payment)} />
        ) : null}

        {billingCode === "proof" ? (
          <ReceiptSentDialog
            message={receiptSentCopy(
              proofs.find((proof) => proof.status === "pending")?.kind ===
                "day" ||
                proofs.find((proof) => proof.status === "pending")?.kind ===
                  "mini" ||
                proofs.find((proof) => proof.status === "pending")?.kind ===
                  "mini_upgrade"
                ? (proofs.find((proof) => proof.status === "pending")?.kind as
                    "day" | "mini" | "mini_upgrade")
                : "club",
            )}
          />
        ) : null}

        {billingCode === "cancel" && billingNotice ? (
          <p
            role="status"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--muted)]"
          >
            {billingNotice}
          </p>
        ) : null}

        {access.schemaReady && access.phase === "trial" ? (
          <TrialBanner />
        ) : null}

        <dl className={`grid gap-3 ${catalog.booking ? "sm:grid-cols-3" : ""}`}>
          <Stat label="Courts" value={String(courtRows.length)} tone="accent" />
          {catalog.booking ? (
            <Stat
              label="Pending requests"
              value={String(pendingRequests.length)}
              tone={pendingRequests.length > 0 ? "attention" : "default"}
            />
          ) : null}
          {catalog.booking ? (
            <Stat
              label="Upcoming bookings"
              value={String(upcomingBookings.length)}
              tone={upcomingBookings.length > 0 ? "accent" : "default"}
            />
          ) : null}
        </dl>

        <DashboardTabs
          initialTab={(await searchParams)?.tab}
          showOpenPlay={catalog.openPlay}
          showBooking={catalog.booking}
          pendingRequestCount={pendingRequests.length}
          openPlay={
            <OpenPlayPanel
              startLabel={
                liveSession && canManageOpenPlay(access) ? "Live" : "Start"
              }
              sessions={sessionRows.map((session) => ({
                id: session.id,
                title: session.title,
                publicToken: session.public_token,
              }))}
              start={
                !canManageOpenPlay(access) ? (
                  <OpenPlayPaused
                    pendingClubApproval={
                      proofWaiting(proofs, "club", null) != null
                    }
                    trialAvailable={access.clubTrialAvailable}
                    liveSession={
                      liveSession
                        ? {
                            title: liveSession.title,
                            publicToken: liveSession.public_token,
                          }
                        : null
                    }
                  />
                ) : liveSession ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--highlight)]/50 bg-[var(--accent-soft)] px-4 py-3">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <Radio
                          className="h-4 w-4 shrink-0 animate-pulse text-[var(--highlight)]"
                          aria-hidden
                        />
                        Live now · {liveSession.title}
                      </span>
                      <Button asChild>
                        <Link href={`/s/${liveSession.public_token}/host`}>
                          Go to console
                          <ArrowRight
                            className="h-4 w-4 shrink-0"
                            aria-hidden
                          />
                        </Link>
                      </Button>
                    </div>
                    <p className="text-sm text-[var(--muted)]">
                      You can run one session at a time. End it from the host
                      console before starting another.
                    </p>
                  </div>
                ) : (
                  <>
                    <h2 className="mb-1 font-semibold">Start open play</h2>
                    <p className="mb-4 text-sm text-[var(--muted)]">
                      Going live opens a wallboard and a player check-in link
                      for this session.
                    </p>
                    <OpenPlaySetupForm
                      venueId={venue.id}
                      defaultTitle={defaultOpenPlayTitle(venue.timezone)}
                    />
                  </>
                )
              }
            />
          }
          bookings={{
            venueId: venue.id,
            courts: courtRows,
            bookings: bookingRows,
            bookingsLoadError,
            bookingHistory: bookingHistoryRows,
            grid: bookingGrid,
            timeZone: venue.timezone,
            publicBookingUrl: `${siteUrl()}${bookingPath}`,
            bookingPath,
            coaches: coachesWithAvailability,
            coachingBookings: coachingBookingRows,
            coachingHistory: coachingHistoryRows,
            coachingGrid,
            bookingLocked: access.schemaReady && !access.booking,
          }}
          subscription={
            access.schemaReady ? (
              <PlanSummary />
            ) : (
              <p className="text-sm text-[var(--muted)]">
                Subscription details are unavailable right now.
              </p>
            )
          }
          payments={
            <PaymentHistory
              items={paymentHistory}
              timeZone={venue.timezone}
              capped={
                historyProofRows.length === 50 || gatewayRows.length === 50
              }
            />
          }
          pendingPaymentCount={
            paymentHistory.filter((item) => item.status === "pending").length
          }
          settings={
            facility
              ? {
                  facility,
                  courts: courtRows,
                  venueTimezone: venue.timezone,
                  bookingHours: {
                    openHour: venue.bookingOpenHour,
                    closeHour: venue.bookingCloseHour,
                  },
                  theme: resolveTheme(
                    (await cookies()).get(THEME_COOKIE)?.value,
                    profileResult.data?.theme,
                  ),
                }
              : null
          }
          settingsFallback={
            <section className={CARD}>
              <p className="text-sm text-[var(--muted)]">
                Facility settings are unavailable right now.
              </p>
            </section>
          }
        />
      </main>
    </PlansProvider>
  );
}
