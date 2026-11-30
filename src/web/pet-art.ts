// 寵物正式圖的清單。現在是空的：所有寵物都畫幾何形狀的暫代圖（src/web/pets.tsx）。
//
// 換成正式圖：
// 1. 把圖放在 src/web/public/pets/（網址是 /pets/…），檔名用 `種類-階段-心情.webp`，例如 cat-2-happy.webp。
//    種類：cat、dog、rabbit、dragon；階段：0（蛋）、1（幼年）、2（少年）、3（成年）；心情：happy、calm、miss。
//    一種寵物 4 階 × 3 種心情 = 12 張，4 種共 48 張；可以分批放，沒有圖的那幾種組合照樣畫暫代圖。
// 2. 在下面的 PET_IMAGES 加上對應的一行，例如 "cat-2-happy": "/pets/cat-2-happy.webp"。
// 3. 放進 repo 前先確認生圖工具的授權允許公開散布（所有自架版本都會用到這些圖）。
import type { Mood, Species, Stage } from "../shared/pet";

export const petImageKey = (species: Species, stage: Stage, mood: Mood) => `${species}-${stage}-${mood}`;

export const PET_IMAGES: Partial<Record<string, string>> = {};
