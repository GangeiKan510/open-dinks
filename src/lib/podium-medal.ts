import type { PodiumMedal } from "@/engine/tournament";

export const PODIUM_MEDAL_MARK: Record<
  PodiumMedal,
  { emoji: string; label: string }
> = {
  gold: { emoji: "🥇", label: "Gold medal" },
  silver: { emoji: "🥈", label: "Silver medal" },
  bronze: { emoji: "🥉", label: "Bronze medal" },
};
