import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClassState, Group, KioskRoster, Reason, ScreenPet, Student, StudentView } from "../src/shared/types";
import { api, both, call, enroll, FIRST_TEACHER, login, mcp, ok, state, studentLogin } from "./helpers";

const DAY = 24 * 60 * 60 * 1000;

let ready: Promise<{ c: string; g: Group; reason: Reason }> | null = null;
function setup() {
  ready ??= (async () => {
    const c = await login(FIRST_TEACHER);
    const g = await ok(api<Group>(c, "POST", "/api/groups", { name: "寵物組" }));
    const reason = await ok(api<Reason>(c, "POST", "/api/reasons", { label: "寵物測試加分", points: 10 }));
    return { c, g, reason };
  })();
  return ready;
}

// 一位在學生平板上登入好的學生
async function kid(name: string) {
  const { c, g } = await setup();
  const s = await ok(api<Student>(c, "POST", "/api/students", { displayName: name, groupIds: [g.id] }));
  const { cards } = await ok(api<{ cards: number[] }>(c, "POST", `/api/students/${s.id}/cards`));
  const { device } = await enroll(await login(FIRST_TEACHER));
  const r = await studentLogin(device, s.id, cards);
  return { s, cookie: both(device, r.cookie), device };
}

const me = (cookie: string) => ok(api<StudentView>(cookie, "GET", "/api/student/me"));
const choose = (cookie: string, body: unknown) => api(cookie, "POST", "/api/student/pet", body);
const award = async (studentId: string, times = 1) => {
  const { c, reason } = await setup();
  for (let i = 0; i < times; i++) await ok(api(c, "POST", "/api/points", { reasonId: reason.id, studentIds: [studentId] }));
};

afterEach(async () => {
  vi.useRealTimers();
  const { c } = await setup();
  await api(c, "PUT", "/api/pet-settings", { stages: [20, 60, 150], mood: [5, 1] });
});

describe("寵物", () => {
  it("還沒選時是 null；選一種並取名後是蛋、心情是想你了；已經有就不能再選", async () => {
    const a = await kid("選寵物的");
    expect((await me(a.cookie)).pet).toBeNull();
    expect((await choose(a.cookie, { species: "cat", name: "咪咪" })).status).toBe(200);
    expect((await me(a.cookie)).pet).toEqual({ species: "cat", name: "咪咪", stage: 0, mood: "miss", toNext: 20 });
    expect((await choose(a.cookie, { species: "dog", name: "旺旺" })).status).toBe(409);
    expect((await me(a.cookie)).pet).toMatchObject({ species: "cat", name: "咪咪" });
  });

  it("檢查種類與名字", async () => {
    const a = await kid("亂選的");
    expect((await choose(a.cookie, { species: "unicorn", name: "x" })).status).toBe(400);
    expect((await choose(a.cookie, { species: "cat", name: "" })).status).toBe(400);
    expect((await choose(a.cookie, { species: "cat", name: "   " })).status).toBe(400);
    expect((await choose(a.cookie, { species: "cat", name: "一二三四五六七八九十一" })).status).toBe(400);
    expect((await me(a.cookie)).pet).toBeNull();
  });

  it("學生可以改名，不能換種類；沒有寵物時不能改名", async () => {
    const a = await kid("改名的");
    expect((await api(a.cookie, "POST", "/api/student/pet/name", { name: "小黑" })).status).toBe(409);
    await ok(choose(a.cookie, { species: "dragon", name: "噴火" }));
    await ok(api(a.cookie, "POST", "/api/student/pet/name", { name: "小火", species: "cat" }));
    expect((await me(a.cookie)).pet).toMatchObject({ species: "dragon", name: "小火" });
    expect((await api(a.cookie, "POST", "/api/student/pet/name", { name: "" })).status).toBe(400);
  });

  it("成長看累積分；撤銷加分後跟著變", async () => {
    const { c } = await setup();
    const a = await kid("長大的");
    await ok(choose(a.cookie, { species: "rabbit", name: "跳跳" }));
    await award(a.s.id, 2);
    expect((await me(a.cookie)).pet).toMatchObject({ stage: 1, toNext: 40 });
    await award(a.s.id, 4);
    expect((await me(a.cookie)).pet).toMatchObject({ stage: 2 });
    const last = (await state(c)).events.find((e) => e.studentId === a.s.id)!;
    await ok(api(c, "POST", `/api/points/${last.id}/undo`));
    expect((await me(a.cookie)).pet).toMatchObject({ stage: 1, toNext: 10 });
  });

  it("心情看最近 7 天得分；7 天後沒有新的分數就是想你了", async () => {
    const a = await kid("心情的");
    await ok(choose(a.cookie, { species: "dog", name: "阿福" }));
    await award(a.s.id);
    expect((await me(a.cookie)).pet).toMatchObject({ mood: "happy", stage: 0 });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 7 * DAY + 1000);
    // 共用平板的學生登入 10 分鐘就失效了，改看老師端的寵物名單
    const { c } = await setup();
    const pets = await ok(api<ScreenPet[]>(c, "GET", "/api/pets"));
    expect(pets.find((p) => p.id === a.s.id)).toMatchObject({ mood: "miss", stage: 0, total: 10 });
  });

  it("老師可以改成長與心情門檻；檢查不合理的值", async () => {
    const { c } = await setup();
    const a = await kid("門檻的");
    await ok(choose(a.cookie, { species: "cat", name: "門門" }));
    await award(a.s.id);
    expect((await me(a.cookie)).pet).toMatchObject({ stage: 0, mood: "happy" });
    await ok(api(c, "PUT", "/api/pet-settings", { stages: [5, 10, 30], mood: [20, 2] }));
    expect((await state(c)).petSettings).toEqual({ stages: [5, 10, 30], mood: [20, 2] });
    expect((await me(a.cookie)).pet).toMatchObject({ stage: 2, mood: "calm", toNext: 20 });
    expect((await api(c, "PUT", "/api/pet-settings", { stages: [10, 5, 30], mood: [20, 2] })).status).toBe(400);
    expect((await api(c, "PUT", "/api/pet-settings", { stages: [5, 10, 30], mood: [2, 2] })).status).toBe(400);
    expect((await state(c)).petSettings).toEqual({ stages: [5, 10, 30], mood: [20, 2] });
  });

  it("老師重設寵物後，學生可以重新選", async () => {
    const { c } = await setup();
    const a = await kid("重設的");
    await ok(choose(a.cookie, { species: "cat", name: "舊的" }));
    expect((await state(c)).students.find((s) => s.id === a.s.id)!.pet).toEqual({ species: "cat", name: "舊的" });
    await ok(api(c, "DELETE", `/api/students/${a.s.id}/pet`));
    expect((await me(a.cookie)).pet).toBeNull();
    expect((await state(c)).students.find((s) => s.id === a.s.id)!.pet).toBeNull();
    await ok(choose(a.cookie, { species: "dog", name: "新的" }));
    expect((await me(a.cookie)).pet).toMatchObject({ species: "dog", name: "新的" });
    expect((await api(c, "DELETE", "/api/students/nobody/pet")).status).toBe(404);
  });

  it("大螢幕的寵物名單：只有選了寵物的使用中學生，有組別與階段，沒有學生名字", async () => {
    const { c, g } = await setup();
    const a = await kid("大螢幕上的");
    const b = await kid("還沒選的");
    await ok(choose(a.cookie, { species: "dragon", name: "螢幕龍" }));
    const pets = await ok(api<ScreenPet[]>(c, "GET", "/api/pets"));
    const mine = pets.find((p) => p.id === a.s.id)!;
    expect(mine).toMatchObject({ species: "dragon", name: "螢幕龍", groupIds: [g.id], stage: 0 });
    expect(Object.keys(mine).sort()).toEqual(["groupIds", "id", "mood", "name", "species", "stage", "toNext", "total"]);
    expect(pets.some((p) => p.id === b.s.id)).toBe(false);
    expect(JSON.stringify(pets)).not.toContain("大螢幕上的");
    await ok(api(c, "PATCH", `/api/students/${a.s.id}`, { active: false }));
    expect((await ok(api<ScreenPet[]>(c, "GET", "/api/pets"))).some((p) => p.id === a.s.id)).toBe(false);
  });

  it("選人頁的名單帶寵物的樣子（種類、階段、心情），沒選的是 null", async () => {
    const a = await kid("名單上的");
    const b = await kid("名單上沒選的");
    await ok(choose(a.cookie, { species: "rabbit", name: "名單兔" }));
    const roster = await ok(api<KioskRoster>(a.device, "GET", "/api/student/roster"));
    expect(roster.students.find((s) => s.id === a.s.id)!.pet).toEqual({ species: "rabbit", stage: 0, mood: "miss" });
    expect(roster.students.find((s) => s.id === b.s.id)!.pet).toBeNull();
    expect(JSON.stringify(roster)).not.toContain("名單兔");
  });

  it("學生與學生平板的憑證不能用老師的寵物 API；沒登入的學生不能選", async () => {
    const a = await kid("不能越權的");
    for (const cookie of [a.cookie, a.device, undefined]) {
      expect((await call("/api/pets", { cookie })).status).toBe(401);
      expect((await call("/api/pet-settings", { method: "PUT", cookie, json: { stages: [1, 2, 3], mood: [2, 1] } })).status).toBe(401);
      expect((await call(`/api/students/${a.s.id}/pet`, { method: "DELETE", cookie })).status).toBe(401);
    }
    expect((await call("/api/student/pet", { method: "POST", cookie: a.device, json: { species: "cat", name: "x" } })).status).toBe(401);
  });

  it("agent 沒有寵物工具", async () => {
    const { c } = await setup();
    const k = await ok(api<{ key: string }>(c, "POST", "/api/agent-keys", { name: "寵物檢查" }));
    const r = await mcp(k.key, "tools/list");
    const names = (r.body?.result?.tools ?? []).map((t: { name: string }) => t.name);
    expect(names.some((n: string) => /pet|寵物/.test(n))).toBe(false);
  });
});

export type _HasPetSettings = ClassState["petSettings"];
