// 寵物：每位學生一隻（種類、名字），成長與心情由分數算出來，不另外存。
// 學生第一次自己選與取名，之後只能改名；換種類要老師重設。不開放給 agent。
import { checkPetSettings, DEFAULT_PET_SETTINGS, isSpecies, MOOD_DAYS, PET_NAME_MAX, petMood, petStage, toNextStage, type PetSettings, type Species } from "../shared/pet";
import type { PetView, ScreenPet } from "../shared/types";
import { fail, InputError, ok, text, type Body, type Result } from "./validate";

const DAY_MS = 24 * 60 * 60 * 1000;

export class PetStore {
  constructor(private sql: SqlStorage) {
    sql.exec(`
      CREATE TABLE IF NOT EXISTS pets (
        student_id TEXT PRIMARY KEY, species TEXT NOT NULL, name TEXT NOT NULL, chosen_at INTEGER NOT NULL);
    `);
  }

  /* ---------- 設定 ---------- */

  settings(): PetSettings {
    const raw = this.sql.exec<{ value: string }>("SELECT value FROM settings WHERE key = 'pet_settings'").toArray()[0]?.value;
    if (!raw) return DEFAULT_PET_SETTINGS;
    try {
      const v = JSON.parse(raw);
      return checkPetSettings(v) ? DEFAULT_PET_SETTINGS : { stages: v.stages, mood: v.mood };
    } catch {
      return DEFAULT_PET_SETTINGS;
    }
  }

  setSettings(body: Body): Result<PetSettings> {
    const error = checkPetSettings(body);
    if (error) return fail(400, error);
    const v = body as unknown as PetSettings;
    const value: PetSettings = { stages: [v.stages[0], v.stages[1], v.stages[2]], mood: [v.mood[0], v.mood[1]] };
    this.sql.exec(
      "INSERT INTO settings (key, value) VALUES ('pet_settings', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      JSON.stringify(value),
    );
    return ok(value);
  }

  /* ---------- 學生 ---------- */

  private petName(body: Body): string {
    const name = text(body, "name", PET_NAME_MAX, { required: true, label: "寵物的名字" })!;
    if (!name) throw new InputError("請替寵物取個名字");
    return name;
  }

  choose(studentId: string, body: Body): Result<PetView> {
    if (!isSpecies(body.species)) return fail(400, "請選一種寵物");
    const name = this.petName(body);
    if (this.sql.exec("SELECT 1 FROM pets WHERE student_id = ?", studentId).toArray().length) {
      return fail(409, "你已經有寵物了；想換一隻要請老師幫忙");
    }
    this.sql.exec("INSERT INTO pets (student_id, species, name, chosen_at) VALUES (?, ?, ?, ?)", studentId, body.species, name, Date.now());
    return ok(this.view(studentId)!);
  }

  rename(studentId: string, body: Body): Result<PetView> {
    const name = this.petName(body);
    if (!this.sql.exec("SELECT 1 FROM pets WHERE student_id = ?", studentId).toArray().length) return fail(409, "還沒有寵物，先選一隻");
    this.sql.exec("UPDATE pets SET name = ? WHERE student_id = ?", name, studentId);
    return ok(this.view(studentId)!);
  }

  /* ---------- 老師 ---------- */

  reset(studentId: string): Result {
    if (!this.sql.exec("SELECT 1 FROM students WHERE id = ?", studentId).toArray().length) return fail(404, "找不到這位學生");
    this.sql.exec("DELETE FROM pets WHERE student_id = ?", studentId);
    return ok({ studentId });
  }

  // 老師端名單用：每位學生的種類與名字
  chosen(): Map<string, { species: Species; name: string }> {
    return new Map(
      this.sql
        .exec<{ student_id: string; species: Species; name: string }>("SELECT student_id, species, name FROM pets")
        .toArray()
        .map((p) => [p.student_id, { species: p.species, name: p.name }]),
    );
  }

  /* ---------- 算出現在的樣子 ---------- */

  private scores(studentId?: string): Map<string, { total: number; recent: number }> {
    const since = Date.now() - MOOD_DAYS * DAY_MS;
    const rows = this.sql
      .exec<{ student_id: string; total: number; recent: number }>(
        `SELECT student_id, SUM(points) AS total, SUM(CASE WHEN created_at >= ? THEN points ELSE 0 END) AS recent
         FROM point_events WHERE undone_at IS NULL ${studentId ? "AND student_id = ?" : ""} GROUP BY student_id`,
        ...(studentId ? [since, studentId] : [since]),
      )
      .toArray();
    return new Map(rows.map((r) => [r.student_id, { total: r.total ?? 0, recent: r.recent ?? 0 }]));
  }

  private shape(species: Species, name: string, total: number, recent: number, s: PetSettings): PetView {
    return { species, name, stage: petStage(total, s.stages), mood: petMood(recent, s.mood), toNext: toNextStage(total, s.stages) };
  }

  view(studentId: string): PetView | null {
    const p = this.sql.exec<{ species: Species; name: string }>("SELECT species, name FROM pets WHERE student_id = ?", studentId).toArray()[0];
    if (!p) return null;
    const sc = this.scores(studentId).get(studentId) ?? { total: 0, recent: 0 };
    return this.shape(p.species, p.name, sc.total, sc.recent, this.settings());
  }

  // 大螢幕：使用中、已選寵物的學生；只有寵物、組別與分數（分數只用來偵測加分），沒有學生名字
  screen(): ScreenPet[] {
    const s = this.settings();
    const scores = this.scores();
    const groups = new Map<string, string[]>();
    for (const m of this.sql.exec<{ student_id: string; group_id: string }>("SELECT student_id, group_id FROM memberships").toArray()) {
      groups.set(m.student_id, [...(groups.get(m.student_id) ?? []), m.group_id]);
    }
    return this.sql
      .exec<{ student_id: string; species: Species; name: string }>(
        `SELECT p.student_id, p.species, p.name FROM pets p JOIN students st ON st.id = p.student_id
         WHERE st.active = 1 ORDER BY st.created_at, st.rowid`,
      )
      .toArray()
      .map((p) => {
        const sc = scores.get(p.student_id) ?? { total: 0, recent: 0 };
        return { id: p.student_id, groupIds: groups.get(p.student_id) ?? [], total: sc.total, ...this.shape(p.species, p.name, sc.total, sc.recent, s) };
      });
  }
}
