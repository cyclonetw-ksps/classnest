import { describe, expect, it } from "vitest";
import { checkPetSettings, DEFAULT_PET_SETTINGS, petMood, petStage, toNextStage } from "../src/shared/pet";

const S = DEFAULT_PET_SETTINGS.stages;
const M = DEFAULT_PET_SETTINGS.mood;

describe("寵物規則", () => {
  it("成長：預設 0／20／60／150 分是蛋、幼年、少年、成年", () => {
    expect([0, 19, 20, 59, 60, 149, 150, 999].map((t) => petStage(t, S))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it("離下一階還差幾分；成年是 null", () => {
    expect(toNextStage(0, S)).toBe(20);
    expect(toNextStage(55, S)).toBe(5);
    expect(toNextStage(150, S)).toBeNull();
  });

  it("心情：最近 7 天 5 分以上開心、1～4 平靜、0 想你了；沒有生病", () => {
    expect([0, 1, 4, 5, 50].map((r) => petMood(r, M))).toEqual(["miss", "calm", "calm", "happy", "happy"]);
  });

  it("老師設定的門檻要是正整數、由小到大，開心要比平靜高", () => {
    expect(checkPetSettings({ stages: [10, 30, 90], mood: [8, 2] })).toBeNull();
    expect(checkPetSettings({ stages: [30, 30, 90], mood: [8, 2] })).toContain("由小到大");
    expect(checkPetSettings({ stages: [10, 30, 90], mood: [2, 2] })).toContain("開心");
    expect(checkPetSettings({ stages: [0, 30, 90], mood: [8, 2] })).not.toBeNull();
    expect(checkPetSettings({ stages: [10, 30], mood: [8, 2] })).not.toBeNull();
    expect(checkPetSettings({ stages: [10, 30, 90.5], mood: [8, 2] })).not.toBeNull();
    expect(checkPetSettings(null)).not.toBeNull();
  });
});
