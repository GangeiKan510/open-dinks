"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { savePlanCatalogAction } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  PLAN_PRICE_MAX_PHP,
  PLAN_PRICE_MIN_PHP,
  type PlanCatalog,
} from "@/lib/platform-catalog";

export function PlanCatalogForm({ catalog }: { catalog: PlanCatalog }) {
  const [pending, startTransition] = useTransition();
  const [openPlayMonthlyPhp, setOpenPlayMonthlyPhp] = useState(
    String(catalog.openPlayMonthlyPhp),
  );
  const [openPlayAnnualPhp, setOpenPlayAnnualPhp] = useState(
    String(catalog.openPlayAnnualPhp),
  );
  const [clubMonthlyPhp, setClubMonthlyPhp] = useState(
    String(catalog.clubMonthlyPhp),
  );
  const [clubAnnualPhp, setClubAnnualPhp] = useState(
    String(catalog.clubAnnualPhp),
  );
  const [tournamentDayPhp, setTournamentDayPhp] = useState(
    String(catalog.tournamentDayPhp),
  );
  const [tournamentMiniDayPhp, setTournamentMiniDayPhp] = useState(
    String(catalog.tournamentMiniDayPhp),
  );
  const [openPlay, setOpenPlay] = useState(catalog.openPlay);
  const [booking, setBooking] = useState(catalog.booking);
  const [tournament, setTournament] = useState(catalog.tournament);

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      const result = await savePlanCatalogAction(formData);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Plan settings saved.");
    });
  }

  return (
    <form action={onSubmit} className="space-y-6">
      <fieldset className="space-y-4">
        <legend className="text-lg font-semibold">Prices</legend>
        <p className="text-sm text-[var(--muted)]">
          Whole pesos. The next checkout uses these amounts. A payment already
          sent keeps the price it was quoted at.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <PriceField
            id="open-play-monthly-php"
            name="openPlayMonthlyPhp"
            label="Open play month"
            value={openPlayMonthlyPhp}
            onChange={setOpenPlayMonthlyPhp}
          />
          <PriceField
            id="open-play-annual-php"
            name="openPlayAnnualPhp"
            label="Open play year"
            value={openPlayAnnualPhp}
            onChange={setOpenPlayAnnualPhp}
          />
          <PriceField
            id="club-monthly-php"
            name="clubMonthlyPhp"
            label="Club month"
            value={clubMonthlyPhp}
            onChange={setClubMonthlyPhp}
          />
          <PriceField
            id="club-annual-php"
            name="clubAnnualPhp"
            label="Club year"
            value={clubAnnualPhp}
            onChange={setClubAnnualPhp}
          />
          <PriceField
            id="tournament-day-php"
            name="tournamentDayPhp"
            label="Tournament day"
            value={tournamentDayPhp}
            onChange={setTournamentDayPhp}
          />
          <PriceField
            id="tournament-mini-day-php"
            name="tournamentMiniDayPhp"
            label="Mini day"
            value={tournamentMiniDayPhp}
            onChange={setTournamentMiniDayPhp}
          />
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-lg font-semibold">Shown features</legend>
        <p className="text-sm text-[var(--muted)]">
          A hidden feature leaves the landing page, the host dashboard, and its
          public page. Turn booking on when it is ready to use.
        </p>
        <FeatureToggle
          name="showOpenPlay"
          checked={openPlay}
          onChange={setOpenPlay}
          label="Open play"
        />
        <FeatureToggle
          name="showBooking"
          checked={booking}
          onChange={setBooking}
          label="Court bookings and coaching"
        />
        <FeatureToggle
          name="showTournament"
          checked={tournament}
          onChange={setTournament}
          label="Tournament mode"
        />
      </fieldset>

      <Button type="submit" loading={pending}>
        Save plan settings
      </Button>
    </form>
  );
}

function PriceField({
  id,
  name,
  label,
  value,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        inputMode="numeric"
        min={PLAN_PRICE_MIN_PHP}
        max={PLAN_PRICE_MAX_PHP}
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function FeatureToggle({
  name,
  checked,
  onChange,
  label,
}: {
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        name={name}
        value="1"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 rounded border-[var(--border)]"
      />
      {label}
    </label>
  );
}
