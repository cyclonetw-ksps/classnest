import { useState } from "preact/hooks";
import { checkPetSettings, MOOD_DAYS, STAGES } from "../shared/pet";
import type { ClassState } from "../shared/types";
import { request } from "./api";
import type { Act } from "./App";

// 設定頁的「寵物」：成長門檻（幼年、少年、成年）與心情門檻（最近 7 天的開心、平靜）
export function PetSettingsForm({ state, act }: { state: ClassState; act: Act }) {
  const [stages, setStages] = useState(state.petSettings.stages.map(String));
  const [mood, setMood] = useState(state.petSettings.mood.map(String));
  const value = { stages: stages.map(Number), mood: mood.map(Number) };
  const error = checkPetSettings(value);

  return (
    <>
      <h3>寵物</h3>
      <p class="hint">
        <span class="clause">寵物看累積分長大，</span>
        <span class="clause">看最近 {MOOD_DAYS} 天得分決定心情；</span>
        <span class="clause">沒得分只會「想你了」，不會生病。</span>
      </p>
      <form
        class="form card pet-settings"
        onSubmit={(e) => {
          e.preventDefault();
          if (!error) act(() => request("PUT", "pet-settings", value), "已更新寵物的門檻");
        }}
      >
        <fieldset class="field">
          <legend>累積幾分長大</legend>
          <div class="pet-thresholds">
            {[1, 2, 3].map((i) => (
              <label key={i} class="pet-threshold">
                <span>{STAGES[i]}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100000}
                  step={1}
                  required
                  value={stages[i - 1]}
                  onInput={(e) => setStages(stages.map((v, j) => (j === i - 1 ? e.currentTarget.value : v)))}
                />
                <span class="unit-label">分</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset class="field">
          <legend>最近 {MOOD_DAYS} 天得幾分的心情</legend>
          <div class="pet-thresholds">
            {["開心", "平靜"].map((label, i) => (
              <label key={label} class="pet-threshold">
                <span>{label}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100000}
                  step={1}
                  required
                  value={mood[i]}
                  onInput={(e) => setMood(mood.map((v, j) => (j === i ? e.currentTarget.value : v)))}
                />
                <span class="unit-label">分以上</span>
              </label>
            ))}
          </div>
          <p class="meta">比「平靜」少就是「想你了」。</p>
        </fieldset>
        <p class="field-error" role="alert">
          {error}
        </p>
        <div class="form-actions">
          <button class="btn primary" type="submit" disabled={!!error}>
            儲存寵物門檻
          </button>
        </div>
      </form>
    </>
  );
}
