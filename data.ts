export type DishId = "saltah" | "fahsa" | "malawah" | "tea" | "mandi" | "bintsahn" | "fish";

export interface DishDef {
  id: DishId;
  name: string;
  station: string;
  price: number;
  cookTime: number;
  maxStock: number;
  blurb: string;
}

export const DISHES: Record<DishId, DishDef> = {
  saltah: {
    id: "saltah",
    name: "سلتة",
    station: "موقد السلتة",
    price: 600,
    cookTime: 4.5,
    maxStock: 2,
    blurb: "تغلي في المدرة الحجرية، وعليها رغوة الحلبة والسحاوق.",
  },
  fahsa: {
    id: "fahsa",
    name: "فحسة",
    station: "موقد الفحسة",
    price: 800,
    cookTime: 5,
    maxStock: 2,
    blurb: "لحم مفتّت يغلي في مرقه داخل المدرة، وعلى وجهه الحلبة.",
  },
  malawah: {
    id: "malawah",
    name: "ملوح",
    station: "التنور",
    price: 300,
    cookTime: 3,
    maxStock: 3,
    blurb: "خبز يمني مورّق طازج من التنور.",
  },
  tea: {
    id: "tea",
    name: "شاي عدني",
    station: "ركن الشاي",
    price: 250,
    cookTime: 2.5,
    maxStock: 3,
    blurb: "شاي مغليّ بالحليب والهيل على الطريقة العدنية.",
  },
  mandi: {
    id: "mandi",
    name: "مندي",
    station: "قدر المندي",
    price: 900,
    cookTime: 6,
    maxStock: 2,
    blurb: "أرز مبهّر ودجاج مدخّن على الجمر.",
  },
  bintsahn: {
    id: "bintsahn",
    name: "بنت الصحن",
    station: "فرن العسل",
    price: 700,
    cookTime: 5,
    maxStock: 2,
    blurb: "طبقات رقيقة بالسمن، تُسقى عسلاً وتُرش بحبة البركة.",
  },
  fish: {
    id: "fish",
    name: "سمك مخبازة",
    station: "المخبازة",
    price: 1000,
    cookTime: 6.5,
    maxStock: 2,
    blurb: "سمك طازج مخبوز في تنور الحديدة بالبهارات.",
  },
};

/** Kitchen slot order, left to right along the back wall. */
export const STATION_ORDER: DishId[] = ["fish", "mandi", "fahsa", "saltah", "malawah", "tea", "bintsahn"];

export type Mood = "morning" | "noon" | "sunset" | "night";

export interface LevelDef {
  n: number;
  city: string;
  title: string;
  dishes: DishId[];
  newDish: DishId | null;
  tables: number;
  quota: number;
  patience: number;
  spawnMin: number;
  spawnMax: number;
  multiChance: number;
  capacity: number;
  mood: Mood;
  notes: string[];
}

const BASE: Omit<LevelDef, "n">[] = [
  {
    city: "صنعاء",
    title: "غداء صنعاني",
    dishes: ["fahsa", "saltah", "malawah"],
    newDish: null,
    tables: 3,
    quota: 5,
    patience: 40,
    spawnMin: 6,
    spawnMax: 8.5,
    multiChance: 0,
    capacity: 2,
    mood: "morning",
    notes: ["خذ الطبق من المطبخ وقدّمه للطاولة", "لا تنسَ جمع الحساب بعد الأكل"],
  },
  {
    city: "عدن",
    title: "عصرية عدنية",
    dishes: ["fahsa", "saltah", "malawah", "tea"],
    newDish: "tea",
    tables: 4,
    quota: 7,
    patience: 33,
    spawnMin: 5,
    spawnMax: 7,
    multiChance: 0.35,
    capacity: 2,
    mood: "noon",
    notes: ["بعض الطاولات تطلب طبقين"],
  },
  {
    city: "حضرموت",
    title: "وليمة المندي",
    dishes: ["fahsa", "saltah", "malawah", "tea", "mandi"],
    newDish: "mandi",
    tables: 5,
    quota: 9,
    patience: 29,
    spawnMin: 4.4,
    spawnMax: 6.2,
    multiChance: 0.4,
    capacity: 2,
    mood: "sunset",
    notes: ["المندي يأخذ وقتاً على الجمر، حضّره بدري"],
  },
  {
    city: "إب",
    title: "حلاوة بنت الصحن",
    dishes: ["fahsa", "saltah", "malawah", "tea", "mandi", "bintsahn"],
    newDish: "bintsahn",
    tables: 6,
    quota: 10,
    patience: 26,
    spawnMin: 3.8,
    spawnMax: 5.6,
    multiChance: 0.45,
    capacity: 3,
    mood: "noon",
    notes: ["ترقية: صينية أكبر تتسع ٣ أطباق", "صبر الزبائن صار أقل"],
  },
  {
    city: "الحديدة",
    title: "مخبازة البحر",
    dishes: ["fahsa", "saltah", "malawah", "tea", "mandi", "bintsahn", "fish"],
    newDish: "fish",
    tables: 6,
    quota: 12,
    patience: 24,
    spawnMin: 3.3,
    spawnMax: 5,
    multiChance: 0.5,
    capacity: 3,
    mood: "sunset",
    notes: ["المطبخ كامل الآن، سبع محطات"],
  },
  {
    city: "مأرب",
    title: "ليلة العيد",
    dishes: ["fahsa", "saltah", "malawah", "tea", "mandi", "bintsahn", "fish"],
    newDish: null,
    tables: 8,
    quota: 14,
    patience: 23,
    spawnMin: 3,
    spawnMax: 4.4,
    multiChance: 0.55,
    capacity: 3,
    mood: "night",
    notes: ["زحمة العيد! كل الطاولات مفتوحة"],
  },
];

const ENDLESS_CITIES = ["تعز", "المكلا", "ذمار", "سيئون", "المهرة", "صعدة", "شبام"];
const ENDLESS_MOODS: Mood[] = ["morning", "noon", "sunset", "night"];

export function getLevel(n: number): LevelDef {
  if (n <= BASE.length) return { n, ...BASE[n - 1] };
  const extra = n - BASE.length;
  const last = BASE[BASE.length - 1];
  return {
    ...last,
    n,
    city: ENDLESS_CITIES[(extra - 1) % ENDLESS_CITIES.length],
    title: "زحمة ما بعد العيد",
    quota: last.quota + extra * 2,
    patience: Math.max(14, last.patience - extra * 1.5),
    spawnMin: Math.max(1.8, last.spawnMin - extra * 0.25),
    spawnMax: Math.max(2.8, last.spawnMax - extra * 0.3),
    multiChance: Math.min(0.8, last.multiChance + extra * 0.05),
    mood: ENDLESS_MOODS[(extra - 1) % ENDLESS_MOODS.length],
    notes: ["صبر أقل وزبائن أكثر… أثبت مهارتك!"],
  };
}

/** Yemeni rial notes used in the game, largest first. */
export const NOTES = [1000, 500, 250, 200, 100, 50] as const;

/** Splits an amount into the fewest large notes (greedy). */
export function toNotes(amount: number, max = Infinity) {
  const out: number[] = [];
  let left = amount;
  for (const n of NOTES) {
    while (left >= n && out.length < max) {
      out.push(n);
      left -= n;
    }
  }
  return out;
}

export const CURRENCY = "ر.ي";
export const num = (n: number) => Math.round(n).toLocaleString("ar-EG");
export const money = (n: number) => `${num(n)} ${CURRENCY}`;

export const unlockLevel = (dish: DishId) => BASE.findIndex((l) => l.dishes.includes(dish)) + 1;

export const ar = (n: number) => Math.round(n).toLocaleString("ar-EG", { useGrouping: false });
