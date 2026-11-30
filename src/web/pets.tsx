// 寵物圖：有正式圖（src/web/pet-art.ts 的清單）就用圖，沒有就畫幾何形狀的暫代圖。
// 暫代圖：蛋是一顆帶該種顏色斑點的蛋；孵出來後身體依階段變大，耳朵、尾巴依種類，表情依心情。
// 深淺色模式都畫在同一組顏色上（和圖卡一樣），換成正式圖時不用改這裡以外的程式。
import type { Mood, Species, Stage } from "../shared/pet";
import { PET_IMAGES, petImageKey } from "./pet-art";

const INK = "#1d2a30";
// 孵出來後各階的身體半徑（蛋另外畫）
const RADIUS = [0, 25, 29, 32] as const;
const line = { stroke: INK, "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" } as const;

const COLORS: Record<Species, { body: string; accent: string; belly: string }> = {
  cat: { body: "#f0a04b", accent: "#c25e1c", belly: "#fde7c8" },
  dog: { body: "#c9935f", accent: "#7a4f2a", belly: "#f3dcc0" },
  rabbit: { body: "#f4efe7", accent: "#e8a0b4", belly: "#ffffff" },
  dragon: { body: "#3f9a4f", accent: "#f0b323", belly: "#d9efb5" },
};

function Ears({ species, cx, top, r }: { species: Species; cx: number; top: number; r: number }) {
  const c = COLORS[species];
  const w = r * 0.55;
  if (species === "cat")
    return (
      <>
        <path d={`M${cx - r * 0.85} ${top + r * 0.5} L${cx - r * 0.6} ${top - r * 0.45} L${cx - r * 0.15} ${top + r * 0.15} Z`} fill={c.body} {...line} />
        <path d={`M${cx + r * 0.85} ${top + r * 0.5} L${cx + r * 0.6} ${top - r * 0.45} L${cx + r * 0.15} ${top + r * 0.15} Z`} fill={c.body} {...line} />
      </>
    );
  if (species === "dog")
    return (
      <>
        <ellipse cx={cx - r * 0.85} cy={top + r * 0.55} rx={w * 0.55} ry={w} fill={c.accent} {...line} transform={`rotate(20 ${cx - r * 0.85} ${top + r * 0.55})`} />
        <ellipse cx={cx + r * 0.85} cy={top + r * 0.55} rx={w * 0.55} ry={w} fill={c.accent} {...line} transform={`rotate(-20 ${cx + r * 0.85} ${top + r * 0.55})`} />
      </>
    );
  if (species === "rabbit")
    return (
      <>
        {[-1, 1].map((d) => (
          <g key={d}>
            <ellipse cx={cx + d * r * 0.35} cy={top - r * 0.2} rx={w * 0.42} ry={r * 0.62} fill={c.body} {...line} />
            <ellipse cx={cx + d * r * 0.35} cy={top - r * 0.15} rx={w * 0.18} ry={r * 0.4} fill={c.accent} />
          </g>
        ))}
      </>
    );
  // 小龍：一對小角
  return (
    <>
      <path d={`M${cx - r * 0.5} ${top + r * 0.2} L${cx - r * 0.65} ${top - r * 0.4} L${cx - r * 0.2} ${top + r * 0.05} Z`} fill={c.accent} {...line} />
      <path d={`M${cx + r * 0.5} ${top + r * 0.2} L${cx + r * 0.65} ${top - r * 0.4} L${cx + r * 0.2} ${top + r * 0.05} Z`} fill={c.accent} {...line} />
    </>
  );
}

function Face({ mood, cx, cy, r }: { mood: Mood; cx: number; cy: number; r: number }) {
  const ex = r * 0.38;
  const ey = cy - r * 0.08;
  const eyes =
    mood === "happy" ? (
      <>
        <path d={`M${cx - ex - 5} ${ey + 2} q5 -7 10 0`} fill="none" {...line} />
        <path d={`M${cx + ex - 5} ${ey + 2} q5 -7 10 0`} fill="none" {...line} />
      </>
    ) : (
      <>
        <circle cx={cx - ex} cy={ey} r="3.4" fill={INK} />
        <circle cx={cx + ex} cy={ey} r="3.4" fill={INK} />
        {mood === "miss" && (
          <>
            <circle cx={cx - ex + 1.2} cy={ey - 1.2} r="1.1" fill="#fff" />
            <circle cx={cx + ex + 1.2} cy={ey - 1.2} r="1.1" fill="#fff" />
          </>
        )}
      </>
    );
  const my = cy + r * 0.32;
  const mouth =
    mood === "happy" ? (
      <path d={`M${cx - 7} ${my - 2} q7 9 14 0 z`} fill="#c23a24" {...line} />
    ) : mood === "calm" ? (
      <path d={`M${cx - 5} ${my} q5 4 10 0`} fill="none" {...line} />
    ) : (
      <ellipse cx={cx} cy={my + 1} rx="2.6" ry="3.2" fill="none" {...line} />
    );
  return (
    <>
      {eyes}
      {mood !== "miss" && (
        <>
          <ellipse cx={cx - ex - 4} cy={ey + 9} rx="4" ry="2.4" fill="#f5a99b" />
          <ellipse cx={cx + ex + 4} cy={ey + 9} rx="4" ry="2.4" fill="#f5a99b" />
        </>
      )}
      {mouth}
    </>
  );
}

// head：頭像用，只畫頭（身體、耳朵或角、臉），不畫尾巴、翅膀、圍巾和愛心，免得在圓框邊上被切一半
function Placeholder({ species, stage, mood, head }: { species: Species; stage: Stage; mood: Mood; head?: boolean }) {
  const c = COLORS[species];
  if (stage === 0)
    return (
      <>
        {/* 蛋比幼年小：高約 44，底部和孵出來的身體對齊 */}
        <path d="M50 48c10 0 17 14 17 27c0 10-7.5 17-17 17s-17-7-17-17c0-13 7-27 17-27z" fill="#fffdf7" {...line} />
        <circle cx="44" cy="66" r="4" fill={c.body} />
        <circle cx="56" cy="60" r="3" fill={c.accent} />
        <circle cx="55" cy="80" r="4.5" fill={c.body} />
        <circle cx="42" cy="83" r="2.5" fill={c.accent} />
        {mood === "happy" && <path d="M50 48l-3.5 6 4 3.5-3 5.5" fill="none" {...line} stroke-width="2" />}
      </>
    );
  // 孵出來：越大身體越大；少年多一條尾巴，成年再多一條圍巾
  const r = RADIUS[stage];
  const cy = 92 - r * 1.05;
  return (
    <>
      {stage >= 2 && !head &&
        (species === "dragon" ? (
          <path d={`M${50 + r * 0.8} ${cy + r * 0.5} q${r * 0.9} 0 ${r * 0.9} ${-r * 0.8} l6 6`} fill="none" stroke={c.body} stroke-width="7" stroke-linecap="round" />
        ) : (
          <path d={`M${50 + r * 0.85} ${cy + r * 0.45} q${r * 0.6} -${r * 0.2} ${r * 0.55} -${r * 0.75}`} fill="none" stroke={species === "rabbit" ? c.belly : c.body} stroke-width={species === "rabbit" ? 9 : 6} stroke-linecap="round" />
        ))}
      {species === "dragon" && stage >= 2 && !head && (
        <>
          <path d={`M${50 - r * 0.7} ${cy - r * 0.1} l-${r * 0.6} -${r * 0.5} l${r * 0.15} ${r * 0.7} z`} fill={c.accent} {...line} />
          <path d={`M${50 + r * 0.7} ${cy - r * 0.1} l${r * 0.6} -${r * 0.5} l-${r * 0.15} ${r * 0.7} z`} fill={c.accent} {...line} />
        </>
      )}
      <Ears species={species} cx={50} top={cy - r * 0.95} r={r} />
      <circle cx="50" cy={cy} r={r} fill={c.body} {...line} />
      <ellipse cx="50" cy={cy + r * 0.45} rx={r * 0.55} ry={r * 0.42} fill={c.belly} />
      {stage === 3 && !head && <path d={`M${50 - r * 0.62} ${cy + r * 0.72} q${r * 0.62} ${r * 0.32} ${r * 1.24} 0`} fill="none" stroke="#c23a24" stroke-width="5" stroke-linecap="round" />}
      <Face mood={mood} cx={50} cy={cy - r * 0.05} r={r} />
      {mood === "miss" && !head && <path d={`M${50 + r + 4} ${cy - r - 2} c0 -4 6 -4 6 0 c0 -4 6 -4 6 0 c0 5 -6 8 -6 8 c0 0 -6 -3 -6 -8z`} fill="#ab3c6f" {...line} stroke-width="1.6" />}
    </>
  );
}

// 頭像用的取景：只取頭部（含耳朵、角），蛋置中；整隻的圖用 0 0 100 100
function headBox(species: Species, stage: Stage): string {
  if (stage === 0) return "25 45 50 50";
  const r = RADIUS[stage];
  const cy = 92 - r * 1.05;
  // 方框放進圓形頭像時四角會被切掉，所以要讓耳朵、角都在內切圓裡：兔耳最高，框要大一點
  const top = species === "rabbit" ? 2.0 : 1.65;
  const size = r * (species === "rabbit" ? 3.2 : 3.0);
  return `${50 - size / 2} ${cy - r * top} ${size} ${size}`;
}

export function PetPicture({ species, stage, mood, label, framing = "full" }: { species: Species; stage: Stage; mood: Mood; label?: string; framing?: "full" | "head" }) {
  const src = PET_IMAGES[petImageKey(species, stage, mood)];
  if (src) return <img class={`pet-pic ${framing}`} src={src} alt={label ?? ""} />;
  return (
    <svg class={`pet-pic ${framing}`} viewBox={framing === "head" ? headBox(species, stage) : "0 0 100 100"} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : "true"} focusable="false">
      <Placeholder species={species} stage={stage} mood={mood} head={framing === "head"} />
    </svg>
  );
}
