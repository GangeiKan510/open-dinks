"use client";

import { Info } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Desk = "tournament" | "umpire" | "sponsors";

const STEPS: {
  id: string;
  desk: Desk;
  title: string;
  body: string;
  phase?: "setup" | "live";
}[] = [
  {
    id: "desks",
    desk: "tournament",
    title: "Three desks",
    body: "Tournament is where you build the event: categories, players, courts, and scores. Umpire has the phone QR and the games each umpire called. Sponsors is where you add the logos that scroll on the public scoreboard.",
  },
  {
    id: "share",
    desk: "tournament",
    title: "Scoreboard",
    body: "Scoreboard opens the view-only page for the gym TV. Dashboard takes you back to the club.",
  },
  {
    id: "categories",
    desk: "tournament",
    title: "Categories",
    body: "Add one category per division, such as Mixed 3.5 and Mens 4.0. They play at the same time and share the venue. Select a chip to work on that category. Remove stays locked until you type that category's name.",
  },
  {
    id: "courts",
    desk: "tournament",
    title: "Courts",
    body: "Choose which courts this category may use. The list comes from Settings. Leave at least one on. Two categories can use different courts during the same round.",
  },
  {
    id: "setup",
    desk: "tournament",
    title: "Players and the draw",
    body: "Name the event, pick singles or doubles, and add the players or teams. Add each club once, then assign it on the team. When the list is ready, build the pools. Brackets open on a tournament day.",
    phase: "setup",
  },
  {
    id: "scores",
    desk: "tournament",
    title: "Scores",
    body: "After the draw is built, report games here or from an umpire phone. The scoreboard updates for the gym. You can swap a waiting match onto a court. Undo stays available until a score is saved.",
    phase: "live",
  },
  {
    id: "umpire",
    desk: "umpire",
    title: "Umpire phones",
    body: "Have each umpire scan this QR. That phone enters the score for one court, and only one phone can call a court. They type their name at the start of each game. If a player asks for a timeout, the umpire starts the regular or medical clock. Finished games are counted here.",
  },
  {
    id: "sponsors",
    desk: "sponsors",
    title: "Sponsor logos",
    body: "Upload a PNG, JPEG, or WebP logo and pick a level. Platinum leads the bar on the scoreboard and nickel follows. Anyone watching the scoreboard sees that bar along the bottom.",
  },
];

export function TournamentGuide({
  desk,
  phase,
  setDesk,
}: {
  desk: Desk;
  phase: string;
  setDesk: (desk: Desk) => void;
}) {
  const steps = STEPS.filter((step) => {
    if (step.phase === "setup") return phase === "setup";
    if (step.phase === "live") return phase !== "setup";
    return true;
  });
  const [helpOpen, setHelpOpen] = useState(false);
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const helpRef = useRef<HTMLDivElement>(null);
  const helpTitleId = useId();

  useEffect(() => {
    if (!helpOpen) return;
    function onPointer(event: MouseEvent) {
      if (!helpRef.current?.contains(event.target as Node)) setHelpOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setHelpOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [helpOpen]);

  return (
    <>
      <div className="relative z-30" ref={helpRef}>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="About tournament mode"
          aria-expanded={helpOpen}
          aria-controls={helpOpen ? helpTitleId : undefined}
          onClick={() => setHelpOpen((open) => !open)}
        >
          <Info className="h-4 w-4" aria-hidden />
        </Button>
        {helpOpen ? (
          <div
            role="dialog"
            aria-labelledby={helpTitleId}
            className="absolute top-full left-0 z-40 mt-2 w-80 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-lg"
          >
            <p id={helpTitleId} className="text-sm font-medium">
              How tournament mode works
            </p>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Tournament runs categories, courts, and scores. Umpire has the
              phone QR and the games each umpire called. Sponsors adds the logos
              on the public scoreboard.
            </p>
            <Button
              type="button"
              className="mt-3"
              onClick={() => {
                setHelpOpen(false);
                setTourIndex(0);
              }}
            >
              Start walkthrough
            </Button>
          </div>
        ) : null}
      </div>
      {tourIndex != null ? (
        <Walkthrough
          desk={desk}
          index={tourIndex}
          steps={steps}
          setDesk={setDesk}
          onIndex={setTourIndex}
          onClose={() => setTourIndex(null)}
        />
      ) : null}
    </>
  );
}

function Walkthrough({
  desk,
  index,
  steps,
  setDesk,
  onIndex,
  onClose,
}: {
  desk: Desk;
  index: number;
  steps: typeof STEPS;
  setDesk: (desk: Desk) => void;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const step = steps[index];
  const cardRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [rect, setRect] = useState<DOMRect | null>(null);
  const last = index === steps.length - 1;

  useEffect(() => {
    if (!step) return;
    let cancelled = false;
    let frame = 0;

    function measure(scroll: boolean) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (cancelled) return;
        if (desk !== step.desk) {
          setDesk(step.desk);
          return;
        }
        const node = document.querySelector(`[data-tour="${step.id}"]`);
        if (!(node instanceof HTMLElement)) {
          setRect(null);
          return;
        }
        if (scroll) {
          node.scrollIntoView({ block: "center", inline: "nearest" });
        }
        const box = node.getBoundingClientRect();
        setRect(box.width > 0 && box.height > 0 ? box : null);
      });
    }

    measure(true);
    function onMove() {
      measure(false);
    }
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [desk, index, setDesk, step]);

  useEffect(() => {
    cardRef.current?.focus();
  }, [index]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab" || !cardRef.current) return;
      const focusable = [
        ...cardRef.current.querySelectorAll<HTMLElement>("button"),
      ];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const lastButton = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === cardRef.current)) {
        event.preventDefault();
        lastButton.focus();
      } else if (!event.shiftKey && active === lastButton) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!step) return null;

  const pad = 8;
  const hole = rect
    ? {
        top: Math.max(8, rect.top - pad),
        left: Math.max(8, rect.left - pad),
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      }
    : null;

  return (
    <div className="fixed inset-0 z-50">
      {hole ? (
        <>
          <div
            className="absolute inset-x-0 top-0 bg-black/70"
            style={{ height: hole.top }}
          />
          <div
            className="absolute left-0 bg-black/70"
            style={{
              top: hole.top,
              width: hole.left,
              height: hole.height,
            }}
          />
          <div
            className="absolute right-0 bg-black/70"
            style={{
              top: hole.top,
              left: hole.left + hole.width,
              height: hole.height,
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 bg-black/70"
            style={{ top: hole.top + hole.height }}
          />
          <div
            className="absolute bg-transparent"
            style={{
              top: hole.top,
              left: hole.left,
              width: hole.width,
              height: hole.height,
            }}
          />
          <div
            className="pointer-events-none absolute rounded-xl ring-2 ring-[var(--accent)]"
            style={{
              top: hole.top,
              left: hole.left,
              width: hole.width,
              height: hole.height,
            }}
          />
        </>
      ) : (
        <div className="absolute inset-0 bg-black/70" />
      )}
      <div className="absolute inset-x-0 bottom-0 z-10 flex justify-center p-4">
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-lg outline-none"
        >
          <p className="text-xs tabular-nums text-[var(--muted)]">
            {index + 1} of {steps.length}
          </p>
          <h2 id={titleId} className="mt-1 text-base font-medium">
            {step.title}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{step.body}</p>
          <div className="mt-4 flex items-center justify-between gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Close
            </Button>
            <div className="flex gap-2">
              {index > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onIndex(index - 1)}
                >
                  Back
                </Button>
              ) : null}
              <Button
                type="button"
                onClick={() => {
                  if (last) onClose();
                  else onIndex(index + 1);
                }}
              >
                {last ? "Done" : "Next"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
