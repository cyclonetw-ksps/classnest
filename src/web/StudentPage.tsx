import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { CARD_COUNT, PASSWORD_LENGTH } from "../shared/cards";
import { LIMITS, type KioskRoster, type StudentView } from "../shared/types";
import { localDate, weekdayOf, WEEKDAY_NAMES } from "../shared/week";
import { ApiError, request } from "./api";
import { CardPicture, cardName } from "./cards";
import { DiaryLines } from "./diary-lines";
import { Check, Pencil } from "./icons";
import { MOOD_NAMES, PET_NAME_MAX, SPECIES, STAGES, speciesName, type Species } from "../shared/pet";
import { PetPicture } from "./pets";
import { paperAt } from "./palette";

type Phase = "loading" | "device" | "roster" | "me" | "error";
type Kid = KioskRoster["students"][number];

// 共用平板閒置多久自動換人（秒）：學生走開後，下一位不會看到前一位的分數
const IDLE_S = 90;

const paperStyle = (color: number) => {
  const p = color < 0 ? null : paperAt(color);
  return { "--paper": p?.hue ?? "var(--line-strong)", "--on-paper": p?.ink ?? "var(--ink)" };
};

// 頭像：有寵物就是寵物，還沒選就是名字第一個字；都放在第一個所屬組別色紙的圓上
function Avatar({ name, color, size, pet }: { name: string; color: number; size?: "big"; pet?: Kid["pet"] }) {
  return (
    <span class={`avatar${size ? ` ${size}` : ""}${pet ? " has-pet" : ""}`} style={paperStyle(color)} aria-hidden="true">
      {pet ? <PetPicture species={pet.species} stage={pet.stage} mood={pet.mood} framing="head" /> : (Array.from(name)[0] ?? "")}
    </span>
  );
}

// 學生平板（/student）：先點組別、再點自己的名字、依序點 3 張圖卡；登入後看自己的分數、獎勵與聯絡簿
export function StudentPage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [roster, setRoster] = useState<KioskRoster | null>(null);
  const [me, setMe] = useState<StudentView | null>(null);

  const load = useCallback(async () => {
    try {
      setMe(await request<StudentView>("GET", "student/me"));
      setPhase("me");
      return;
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) return setPhase("error");
    }
    try {
      setRoster(await request<KioskRoster>("GET", "student/roster"));
      setMe(null);
      setPhase("roster");
    } catch (err) {
      setPhase(err instanceof ApiError && err.status === 401 ? "device" : "error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 學生頁開著時每 15 秒更新一次：老師開放簽到後按鈕就會出現
  useEffect(() => {
    if (phase !== "me") return;
    const id = setInterval(() => document.visibilityState === "visible" && load(), 15_000);
    return () => clearInterval(id);
  }, [phase, load]);

  useEffect(() => {
    const title = me?.title ?? roster?.title;
    document.title = title ? `${title}｜學生` : "學生";
  }, [me?.title, roster?.title]);

  const signOut = useCallback(async () => {
    try {
      await request("POST", "student/logout");
    } finally {
      load();
    }
  }, [load]);

  if (phase === "loading") return <p class="center">載入中…</p>;
  if (phase === "error")
    return (
      <p class="center">
        連不上伺服器。
        <button class="btn" onClick={load}>
          再試一次
        </button>
      </p>
    );
  if (phase === "device")
    return (
      <main class="login">
        <h1>
          <span class="clause">這台</span>
          <span class="clause">還不是學生平板</span>
        </h1>
        <p class="muted">
          <span class="clause">請老師用這台登入，</span>
          <span class="clause">到「設定」裡的「學生平板」，</span>
          <span class="clause">按「把這台設成學生平板」。</span>
        </p>
        <a class="btn primary" href="/#settings">
          老師登入
        </a>
      </main>
    );
  if (phase === "me" && me) return <MePage me={me} onSignOut={signOut} onReload={load} />;
  if (roster) return <Picker roster={roster} onLogin={load} />;
  return null;
}

/* ---------- 選人與圖卡 ---------- */

function Picker({ roster, onLogin }: { roster: KioskRoster; onLogin: () => void }) {
  const [groupId, setGroupId] = useState<string | null>(roster.groups.length === 1 ? roster.groups[0].id : null);
  const [kid, setKid] = useState<Kid | null>(null);
  const group = roster.groups.find((g) => g.id === groupId) ?? null;
  const kids = group ? roster.students.filter((s) => s.groupIds.includes(group.id)) : [];
  const colorOf = (s: Kid) => roster.groups.find((g) => g.id === s.groupIds[0])?.color ?? -1;

  return (
    <div class="shell public kiosk">
      <header class="top">
        <h1 class="site-title">{roster.title}</h1>
        <span class="who">{roster.mode === "personal" ? "我的平板" : "學生平板"}</span>
      </header>
      <main class="sheet">
        {kid ? (
          <CardLogin kid={kid} color={colorOf(kid)} onBack={() => setKid(null)} onLogin={onLogin} />
        ) : group ? (
          <section class="kiosk-step" aria-labelledby="k-who">
            <div class="kiosk-head">
              <h2 id="k-who">點你的名字</h2>
              {roster.groups.length > 1 && (
                <button class="btn" onClick={() => setGroupId(null)}>
                  換一組
                </button>
              )}
            </div>
            <p class="kiosk-group" style={paperStyle(group.color)}>
              {group.name}
            </p>
            {kids.length === 0 ? (
              <p class="empty">這一組還沒有學生。</p>
            ) : (
              <ul class="kids">
                {kids.map((s) => (
                  <li key={s.id}>
                    <button class={`kid${s.ready ? "" : " not-ready"}`} disabled={!s.ready} onClick={() => setKid(s)}>
                      <Avatar name={s.displayName} color={colorOf(s)} pet={s.pet} />
                      <span class="kid-name">{s.displayName}</span>
                      {!s.ready && (
                        <span class="kid-note">
                          <span class="clause">還沒有圖卡，</span>
                          <span class="clause">請找老師</span>
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <section class="kiosk-step" aria-labelledby="k-group">
            <h2 id="k-group">你是哪一組？</h2>
            {roster.groups.length === 0 ? (
              <p class="empty">老師還沒有建立組別。</p>
            ) : (
              <ul class="kiosk-groups">
                {roster.groups.map((g) => (
                  <li key={g.id}>
                    <button class="kiosk-group-btn" style={paperStyle(g.color)} onClick={() => setGroupId(g.id)}>
                      {g.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function CardLogin({ kid, color, onBack, onLogin }: { kid: Kid; color: number; onBack: () => void; onLogin: () => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const [msg, setMsg] = useState<{ text: string; locked?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);

  // 暫停時間到就自動恢復，不用重新整理
  useEffect(() => {
    if (!msg?.locked) return;
    const t = setTimeout(() => setMsg(null), LIMITS.cardLockMs);
    return () => clearTimeout(t);
  }, [msg]);

  async function tap(card: number) {
    if (busy || picked.includes(card) || picked.length >= PASSWORD_LENGTH) return;
    const next = [...picked, card];
    setPicked(next);
    setMsg(null);
    if (next.length < PASSWORD_LENGTH) return;
    setBusy(true);
    try {
      await request("POST", "student/login", { studentId: kid.id, cards: next });
      onLogin();
    } catch (err) {
      const locked = err instanceof ApiError && err.status === 429;
      setMsg({ text: err instanceof ApiError ? err.message : "連不上伺服器，再試一次", locked });
      setShake((n) => n + 1);
      setPicked([]);
      setBusy(false);
    }
  }

  return (
    <section class="kiosk-step" aria-labelledby="k-cards">
      <div class="kiosk-head">
        <div class="kiosk-me">
          <Avatar name={kid.displayName} color={color} pet={kid.pet} />
          <h2 id="k-cards">{kid.displayName}</h2>
        </div>
        <button class="btn" onClick={onBack}>
          不是我
        </button>
      </div>
      <div class="card-pad">
      <p class="kiosk-ask">依序點你的 {PASSWORD_LENGTH} 張圖卡</p>
      <ol class="slots" aria-label={`已經點了 ${picked.length} 張`} key={shake} data-shake={shake > 0 ? "" : undefined}>
        {Array.from({ length: PASSWORD_LENGTH }, (_, i) => (
          <li key={i} class={picked[i] !== undefined ? "filled" : ""}>
            {picked[i] !== undefined ? <CardPicture index={picked[i]} /> : <span class="slot-no">{i + 1}</span>}
          </li>
        ))}
      </ol>
      <p class={`kiosk-msg${msg ? " error" : ""}`} role="status">
        {msg?.text}
      </p>
      {msg?.locked && (
        <div class="kiosk-foot">
          <button class="btn primary" onClick={onBack}>
            回到選名字
          </button>
        </div>
      )}
      <ul class="pic-grid">
        {Array.from({ length: CARD_COUNT }, (_, i) => (
          <li key={i}>
            <button class="pic" disabled={busy || msg?.locked || picked.includes(i)} aria-pressed={picked.includes(i)} onClick={() => tap(i)}>
              <CardPicture index={i} />
              <span>{cardName(i)}</span>
            </button>
          </li>
        ))}
      </ul>
      {picked.length > 0 && !busy && (
        <div class="kiosk-foot">
          <button class="btn" onClick={() => setPicked([])}>
            重來
          </button>
        </div>
      )}
      </div>
    </section>
  );
}

/* ---------- 學生自己的頁面 ---------- */

// 簽到：老師開放中才出現；簽好後共用平板幾秒後自動換下一位
const NEXT_S = 5;

function CheckinCard({ me, onSignOut, onReload }: { me: StudentView; onSignOut: () => void; onReload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [justDone, setJustDone] = useState(false);
  // 共用平板簽好後的換人倒數：另外記，簽到關閉或撤銷都不會取消它
  const [leaving, setLeaving] = useState(false);
  const shared = me.mode === "shared";

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(onSignOut, NEXT_S * 1000);
    return () => clearTimeout(t);
  }, [leaving, onSignOut]);

  // 伺服器說「已簽到」變回「沒簽到」（老師撤銷），或簽到已經關閉：清掉剛簽好的畫面，照伺服器的狀態顯示
  const wasChecked = useRef(me.checkin.checkedIn);
  useEffect(() => {
    if ((wasChecked.current && !me.checkin.checkedIn) || !me.checkin.open) setJustDone(false);
    wasChecked.current = me.checkin.checkedIn;
  }, [me.checkin.checkedIn, me.checkin.open]);

  if (!me.checkin.open && !leaving) return null;
  if (me.checkin.checkedIn || justDone || leaving)
    return (
      <p class="checkin-done" role="status">
        <Check />
        <span>
          <span class="clause">簽到好了！</span>
          {leaving && <span class="clause">{NEXT_S} 秒後換下一位。</span>}
        </span>
      </p>
    );
  return (
    <div class="checkin-cta">
      <button
        class="btn primary checkin-btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await request("POST", "student/checkin");
            setJustDone(true);
            if (shared) setLeaving(true);
            onReload();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "連不上伺服器，再按一次");
            onReload();
          } finally {
            setBusy(false);
          }
        }}
      >
        我來了，簽到
      </button>
      <p class="kiosk-msg error" role="status">
        {error}
      </p>
    </div>
  );
}

/* ---------- 寵物 ---------- */

// 摸摸看：依心情換一句話
const PAT_LINES = {
  happy: ["好舒服～", "最喜歡你了！", "再摸一下！"],
  calm: ["嗯～", "謝謝你來看我", "今天也一起加油"],
  miss: ["好想你！", "你來看我了！", "陪我玩一下"],
} as const;

function PetChooser({ onReload }: { onReload: () => void }) {
  const [species, setSpecies] = useState<Species | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section class="pet-card choosing" aria-labelledby="pet-choose">
      <h2 id="pet-choose">選一隻寵物陪你長大</h2>
      <fieldset class="pet-species">
        <legend class="visually-hidden">寵物種類</legend>
        {SPECIES.map((sp) => (
          <label key={sp.id} class="pet-option">
            <input type="radio" name="pet-species" checked={species === sp.id} onChange={() => setSpecies(sp.id)} />
            <PetPicture species={sp.id} stage={2} mood="happy" />
            <span>{sp.name}</span>
          </label>
        ))}
      </fieldset>
      <form
        class="pet-name-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!species) return setError("先點一隻寵物");
          setBusy(true);
          setError("");
          try {
            await request("POST", "student/pet", { species, name });
            onReload();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "連不上伺服器，再試一次");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label for="pet-name">替牠取個名字</label>
        <div class="inline-form">
          <input id="pet-name" required maxLength={PET_NAME_MAX} value={name} onInput={(e) => setName(e.currentTarget.value)} autoComplete="off" />
          <button class="btn primary" type="submit" disabled={busy}>
            就是牠了
          </button>
        </div>
        <p class="meta">
          <span class="clause">選好就不能換種類，</span>
          <span class="clause">想換請找老師。</span>
        </p>
        <p class="kiosk-msg error" role="status">
          {error}
        </p>
      </form>
    </section>
  );
}

function PetCard({ pet, onReload }: { pet: NonNullable<StudentView["pet"]>; onReload: () => void }) {
  const [said, setSaid] = useState<{ text: string; n: number } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [error, setError] = useState("");
  const kind = speciesName(pet.species);
  const label = `${pet.name}（${kind}・${STAGES[pet.stage]}・${MOOD_NAMES[pet.mood]}）`;

  function pat() {
    const lines = PAT_LINES[pet.mood];
    setSaid((prev) => ({ text: lines[Math.floor(Math.random() * lines.length)], n: (prev?.n ?? 0) + 1 }));
  }

  return (
    <section class="pet-card" aria-labelledby="pet-name-title">
      <span class="pin card-pin" aria-hidden="true" />
      <button class="pet-stage" onClick={pat} aria-label={`摸摸 ${pet.name}`}>
        <span key={said?.n ?? 0} class={`pet-body${said ? " patted" : ""}`}>
          <PetPicture species={pet.species} stage={pet.stage} mood={pet.mood} label={label} />
        </span>
        {said && (
          <span key={`s${said.n}`} class="pet-said" aria-hidden="true">
            {said.text}
          </span>
        )}
      </button>
      <p class="visually-hidden" role="status">
        {said?.text}
      </p>
      <div class="pet-info">
        {renaming === null ? (
          <div class="pet-name-row">
            <h2 id="pet-name-title">{pet.name}</h2>
            <button class="icon-btn" onClick={() => setRenaming(pet.name)} aria-label="改寵物的名字">
              <Pencil />
            </button>
          </div>
        ) : (
          <form
            class="inline-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              try {
                await request("POST", "student/pet/name", { name: renaming });
                setRenaming(null);
                onReload();
              } catch (err) {
                setError(err instanceof ApiError ? err.message : "連不上伺服器，再試一次");
              }
            }}
          >
            <label for="pet-rename" class="visually-hidden">
              寵物的新名字
            </label>
            <input id="pet-rename" required maxLength={PET_NAME_MAX} value={renaming} autoFocus onInput={(e) => setRenaming(e.currentTarget.value)} />
            <button class="btn primary" type="submit">
              好了
            </button>
            <button class="btn" type="button" onClick={() => setRenaming(null)}>
              取消
            </button>
          </form>
        )}
        {error && <p class="kiosk-msg error">{error}</p>}
        <p class="pet-stage-line">
          {kind}・{STAGES[pet.stage]}
        </p>
        {pet.toNext !== null && (
          <p class="pet-stage-line">
            再 <b>{pet.toNext}</b> 分{pet.stage === 0 ? "孵出來" : "長大"}
          </p>
        )}
        <p class={`pet-mood ${pet.mood}`}>{MOOD_NAMES[pet.mood]}</p>
      </div>
    </section>
  );
}

function MePage({ me, onSignOut, onReload }: { me: StudentView; onSignOut: () => void; onReload: () => void }) {
  const shared = me.mode === "shared";
  // 共用平板：一陣子沒動就自動換人
  const timer = useRef<number>();
  useEffect(() => {
    if (!shared) return;
    const arm = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(onSignOut, IDLE_S * 1000) as unknown as number;
    };
    arm();
    const events = ["pointerdown", "keydown", "scroll"] as const;
    for (const e of events) addEventListener(e, arm, { passive: true });
    return () => {
      clearTimeout(timer.current);
      for (const e of events) removeEventListener(e, arm);
    };
  }, [shared, onSignOut]);

  const next = me.rewards.find((r) => !r.unlocked);
  const ready = me.rewards.filter((r) => r.unlocked && !r.granted);
  const got = me.rewards.filter((r) => r.granted);
  const today = localDate(new Date());

  return (
    <div class="shell public kiosk">
      <header class="top">
        <h1 class="site-title">{me.title}</h1>
        <button class="btn ghost" onClick={onSignOut}>
          {shared ? "換人" : "登出"}
        </button>
      </header>
      <main class="sheet me">
        <CheckinCard me={me} onSignOut={onSignOut} onReload={onReload} />
        {me.pet ? <PetCard pet={me.pet} onReload={onReload} /> : <PetChooser onReload={onReload} />}
        <section class="me-card" style={{ ...paperStyle(me.color), "--pin": me.color < 0 ? "var(--paper-red)" : paperAt(me.color).hue }} aria-labelledby="me-name">
          <span class="pin drop me-pin" aria-hidden="true" />
          <div class="me-who">
            <Avatar name={me.displayName} color={me.color} size="big" pet={me.pet} />
            <h2 id="me-name">嗨，{me.displayName}</h2>
          </div>
          <p class="me-total">
            <span class="visually-hidden">我的分數</span>
            {me.total}
            <small>分</small>
          </p>
          {next ? (
            <div class="me-next">
              <label for="me-progress">
                再 <b>{next.threshold - me.total}</b> 分：{next.title}
              </label>
              <progress id="me-progress" max={next.threshold} value={me.total} />
            </div>
          ) : (
            me.rewards.length > 0 && <p class="me-next">所有的獎勵都解鎖了！</p>
          )}
        </section>

        {(ready.length > 0 || got.length > 0) && (
          <section aria-labelledby="me-rewards">
            <h2 id="me-rewards" class="pub-section-title">
              我的獎勵
            </h2>
            <ul class="me-rewards">
              {ready.map((r) => (
                <li key={r.id} class="ribbon">
                  可以找老師領：{r.title}
                </li>
              ))}
              {got.map((r) => (
                <li key={r.id} class="ribbon granted">
                  <Check />
                  已經拿到：{r.title}
                </li>
              ))}
            </ul>
          </section>
        )}

        {me.diary.length > 0 && (
          <section aria-labelledby="me-diary">
            <h2 id="me-diary" class="pub-section-title">
              聯絡簿
            </h2>
            <ol class="diary-list">
              {me.diary.map((d) => (
                <li key={`${d.date}-${d.groupId}`} class="diary-entry" style={paperStyle(d.color)}>
                  <div class="diary-head">
                    <h3>{d.groupName}</h3>
                    <span class="pub-diary-date">
                      {WEEKDAY_NAMES[weekdayOf(d.date)] ?? ""} {Number(d.date.slice(5, 7))}/{Number(d.date.slice(8, 10))}
                      {d.date === today && <span class="tt-today">今天</span>}
                    </span>
                  </div>
                  <DiaryLines homework={d.homework} bring={d.bring} note={d.note} />
                  {d.myNote && (
                    <p class="my-note">
                      <b>老師給你的話</b>
                      {d.myNote}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}
        {shared && (
          <p class="hint kiosk-hint">
            <span class="clause">用完請按右上角「換人」；</span>
            <span class="clause">{IDLE_S} 秒沒動也會自動換人。</span>
          </p>
        )}
      </main>
    </div>
  );
}
