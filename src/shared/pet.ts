// 寵物的規則（前後端共用的純函式）：成長看累積分，心情看最近 7 天得分。
// 只會長大、不會退化成生病；很久沒得分只會「想你了」。
export const SPECIES = [
  { id: "cat", name: "小貓" },
  { id: "dog", name: "小狗" },
  { id: "rabbit", name: "兔子" },
  { id: "dragon", name: "小龍" },
] as const;
export type Species = (typeof SPECIES)[number]["id"];
export const isSpecies = (v: unknown): v is Species => SPECIES.some((s) => s.id === v);
export const speciesName = (id: string) => SPECIES.find((s) => s.id === id)?.name ?? "";

export const STAGES = ["蛋", "幼年", "少年", "成年"] as const;
export type Stage = 0 | 1 | 2 | 3;

export type Mood = "happy" | "calm" | "miss";
export const MOOD_NAMES: Record<Mood, string> = { happy: "開心", calm: "平靜", miss: "想你了" };

// stages：幼年、少年、成年的門檻（由小到大）；mood：開心、平靜的最低分（開心 > 平靜 ≥ 1）
export interface PetSettings {
  stages: [number, number, number];
  mood: [number, number];
}
export const DEFAULT_PET_SETTINGS: PetSettings = { stages: [20, 60, 150], mood: [5, 1] };
export const MOOD_DAYS = 7;
export const PET_NAME_MAX = 10;

export function petStage(total: number, s: PetSettings["stages"]): Stage {
  if (total >= s[2]) return 3;
  if (total >= s[1]) return 2;
  if (total >= s[0]) return 1;
  return 0;
}

// 離下一階還差幾分；已經成年就是 null
export function toNextStage(total: number, s: PetSettings["stages"]): number | null {
  const next = s.find((t) => total < t);
  return next === undefined ? null : next - total;
}

export function petMood(recent: number, m: PetSettings["mood"]): Mood {
  if (recent >= m[0]) return "happy";
  if (recent >= m[1]) return "calm";
  return "miss";
}

// 檢查老師設定的門檻：都是正整數、由小到大；回傳錯誤訊息，沒問題回 null
export function checkPetSettings(v: unknown): string | null {
  const o = v as { stages?: unknown; mood?: unknown } | null;
  const ints = (a: unknown, n: number) => Array.isArray(a) && a.length === n && a.every((x) => Number.isInteger(x) && x >= 1 && x <= 100000);
  if (!o || !ints(o.stages, 3) || !ints(o.mood, 2)) return "門檻要是 1 到 100000 的整數";
  const [a, b, c] = o.stages as number[];
  if (!(a < b && b < c)) return "成長門檻要由小到大：幼年 < 少年 < 成年";
  const [happy, calm] = o.mood as number[];
  if (!(happy > calm)) return "「開心」的分數要比「平靜」高";
  return null;
}
