import { LEVELS } from "./levels";

export interface Save {
  unlocked: number;
  best: Record<string, { time: number; stars: number; score: number; rings: number }>;
  volume: number;
  muted: boolean;
}
const KEY = "dustline-v2";
export function loadSave(): Save {
  const save: Save = { unlocked: 1, best: {}, volume: 0.6, muted: false };
  try {
    // The longer courses have separate records; original unlocks/settings carry over.
    const current = localStorage.getItem(KEY);
    const raw = JSON.parse(current ?? localStorage.getItem("dustline-v1") ?? "{}");
    if (!raw || typeof raw !== "object") return save;
    if (Number.isInteger(raw.unlocked))
      save.unlocked = Math.max(1, Math.min(LEVELS.length, raw.unlocked));
    if (typeof raw.volume === "number" && Number.isFinite(raw.volume))
      save.volume = Math.max(0, Math.min(1, raw.volume));
    save.muted = raw.muted === true;
    for (const level of LEVELS) {
      const best = current && raw.best?.[level.id];
      if (
        best &&
        typeof best.time === "number" &&
        Number.isFinite(best.time) &&
        best.time > 0 &&
        Number.isInteger(best.stars) &&
        best.stars >= 1 &&
        best.stars <= 3
      )
        save.best[level.id] = { time: best.time, stars: best.stars,
          score: Number.isSafeInteger(best.score) && best.score >= 0 ? best.score : 0,
          rings: Number.isInteger(best.rings) && best.rings >= 0 ? Math.min(level.rings.length, best.rings) : 0 };
    }
  } catch {
    /* Private browsing or an old/corrupt save: the game still works. */
  }
  return save;
}
export function storeSave(save: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* Storage is optional. */
  }
}
