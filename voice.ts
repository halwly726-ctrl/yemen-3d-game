/// <reference types="vite/client" />
import type { DishId } from "./data";

/*
 * What the customers say. The audio lives in src/assets/voice (one file per clip,
 * created by scripts/generate_voice.py) and is inlined into the build.
 */

const files = import.meta.glob("../assets/voice/*.mp3", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

/** Clip name (file name without extension) to audio URL. */
export const VOICE_CLIPS: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url]),
);

export interface Line {
  text: string;
  clips: string[];
}

const SPOKEN: Record<DishId, string> = {
  saltah: "سلتة",
  fahsa: "فحسة",
  malawah: "ملوح",
  tea: "شاهي عدني",
  mandi: "مندي",
  bintsahn: "بنت الصحن",
  fish: "سمك مخبازة",
};

const COUNTS = ["واحد", "اثنين", "ثلاثة"];

/** For example: يا ولد! واحد فحسة وواحد شاهي عدني */
export function orderLine(order: DishId[]): Line {
  const counts = new Map<DishId, number>();
  for (const dish of order) counts.set(dish, (counts.get(dish) ?? 0) + 1);
  // an order has at most three plates, so only the first group can be more than one
  const groups = [...counts].sort((a, b) => b[1] - a[1]);
  const clips = ["call"];
  const words = groups.map(([dish, n], i) => {
    clips.push(i === 0 ? `q${n}-${dish}` : `and-${dish}`);
    return `${i === 0 ? "" : "و"}${COUNTS[n - 1]} ${SPOKEN[dish]}`;
  });
  return { text: `يا ولد! ${words.join(" ")}`, clips };
}

export const REMARKS = {
  hurry: { text: "يا ولد! وين الأكل؟", clips: ["hurry"] },
  thanks: { text: "تسلم يا ولد ♥", clips: ["thanks"] },
  angry: { text: "خلاص! ما عاد نشتي شي!", clips: ["angry"] },
  bill: { text: "يا ولد! هات الحساب", clips: ["bill"] },
} satisfies Record<string, Line>;
