"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const STEPS = [
  {
    title: "Round robin",
    body: "Each category is split into pools. Every team in a pool plays every other team. If a pool has an odd number of teams, one team sits out each round. That sit-out is only for the pool. It is not a knockout bye.",
  },
  {
    title: "Who moves on",
    body: "Standings are wins, then head-to-head when exactly two teams have the same number of wins, then point difference, then points scored, then team name. The category sends a set number from each pool, usually the top two. Those teams are seeded with every first-place team ahead of every second-place team. Inside the same place, the better point difference is the higher seed.",
  },
  {
    title: "Quarterfinals",
    body: "The knockout board is the next size that is a power of two: 4, 8, or 16. Seeds are paired so 1 plays the last seed, and the two halves stay apart until the final. On an eight-team board that is 1 against 8, 4 against 5, 2 against 7, and 3 against 6. The winner of each match goes to the next round. Winners of neighboring matches meet there.",
  },
  {
    title: "Byes",
    body: "If the number of teams is short of that board, the empty seeds are open spots. When the category uses byes, the spot stays empty. The team drawn against it does not play and moves on.",
  },
  {
    title: "Wild cards",
    body: "When the category uses wild cards, those open spots are filled instead. The next-best teams that did not already advance take them, ranked by wins, then point difference, then points scored, then name. They are the lowest seeds, so a wild card meets a top seed in the first knockout round.",
  },
  {
    title: "Semifinals",
    body: "The round with two matches is the semifinals. The winner of one semi plays the winner of the other in the final.",
  },
  {
    title: "Third place and the final",
    body: "When both semifinals are real matches, the losers play for third. That match can be played with the final. The winner of the final is the category champion. Pool games through the quarterfinals use the shorter score. The semifinals, the final, and third place use the longer one.",
  },
] as const;

export function DrawGuide() {
  return (
    <Dialog>
      <DialogTrigger className="mt-3 text-left text-sm text-white/70 underline decoration-white/30 underline-offset-4 hover:text-[var(--highlight)]">
        How the bracket is built
      </DialogTrigger>
      <DialogContent className="max-w-xl border-white/15 bg-[var(--ink)] text-[var(--paper)]">
        <DialogHeader>
          <DialogTitle className="font-[family-name:var(--font-display)] text-3xl text-[var(--paper)]">
            How this tournament runs
          </DialogTitle>
          <DialogDescription className="text-white/70">
            Each category has its own pools and bracket. Categories share the
            courts.
          </DialogDescription>
        </DialogHeader>
        <ol className="space-y-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="space-y-1">
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--highlight)]">
                {index + 1}. {step.title}
              </h3>
              <p className="text-sm leading-relaxed text-white/80">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
