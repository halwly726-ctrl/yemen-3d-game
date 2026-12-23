import * as THREE from "three";
import type { Mood } from "./data";

type Ctx = CanvasRenderingContext2D;

const cache = new Map<string, THREE.CanvasTexture>();

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function make(key: string, w: number, h: number, draw: (g: Ctx) => void, repeat = false) {
  let t = cache.get(key);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache.set(key, t);
  return t;
}

function diamond(g: Ctx, x: number, y: number, r: number, fill: string) {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x, y - r);
  g.lineTo(x + r, y);
  g.lineTo(x, y + r);
  g.lineTo(x - r, y);
  g.closePath();
  g.fill();
}

export function floorTexture() {
  return make(
    "floor",
    256,
    256,
    (g) => {
      const r = rng(11);
      g.fillStyle = "#b08460";
      g.fillRect(0, 0, 256, 256);
      const shades = ["#e3c59d", "#dab78b", "#dfbf95", "#e6caa3"];
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          const x = i * 128 + 3;
          const y = j * 128 + 3;
          g.fillStyle = shades[i * 2 + j];
          g.fillRect(x, y, 122, 122);
          for (let k = 0; k < 220; k++) {
            g.fillStyle = `rgba(120,70,40,${r() * 0.14})`;
            g.fillRect(x + r() * 119, y + r() * 119, 2, 2);
          }
          g.strokeStyle = "rgba(150,80,45,0.22)";
          g.lineWidth = 3;
          g.strokeRect(x + 14, y + 14, 94, 94);
        }
      for (let i = 0; i <= 256; i += 128)
        for (let j = 0; j <= 256; j += 128) {
          diamond(g, i, j, 15, "#9a5332");
          diamond(g, i, j, 6, "#f1dcb8");
        }
    },
    true,
  );
}

export function brickTexture(variant = 0) {
  const hues = [19, 24, 14, 30];
  return make(
    `brick${variant}`,
    256,
    256,
    (g) => {
      const r = rng(5 + variant);
      g.fillStyle = "#c9a27c";
      g.fillRect(0, 0, 256, 256);
      const h = hues[variant % hues.length];
      for (let row = 0; row < 8; row++) {
        const tones = [0, 1, 2, 3].map(() => `hsl(${h + r() * 5}, ${44 + r() * 8}%, ${39 + r() * 10}%)`);
        const off = row % 2 ? 32 : 0;
        for (let col = -1; col < 5; col++) {
          g.fillStyle = tones[(col + 4) % 4];
          g.fillRect(col * 64 + off + 2, row * 32 + 2, 61, 29);
          g.fillStyle = "rgba(255,230,200,0.10)";
          g.fillRect(col * 64 + off + 2, row * 32 + 2, 61, 4);
        }
      }
    },
    true,
  );
}

/** White gypsum band with the zig-zag motif of old Sana'a houses. */
export function bandTexture() {
  return make(
    "band",
    256,
    64,
    (g) => {
      g.fillStyle = "#f7f0e2";
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = "#a4623c";
      for (let x = 0; x < 256; x += 32) {
        g.beginPath();
        g.moveTo(x + 2, 45);
        g.lineTo(x + 16, 20);
        g.lineTo(x + 30, 45);
        g.closePath();
        g.fill();
        diamond(g, x, 25, 6, "#a4623c");
      }
      g.fillStyle = "#c9a27c";
      g.fillRect(0, 7, 256, 4);
      g.fillRect(0, 53, 256, 4);
    },
    true,
  );
}

export function rugTexture(v: number) {
  const palettes = [
    ["#8f211b", "#f0d9a6", "#1f3a5a", "#d0732f"],
    ["#1f3a5f", "#e9c46a", "#93231f", "#f4efe1"],
    ["#671c30", "#f3e0be", "#2c5c4e", "#d98c3f"],
  ];
  const [base, cream, accent, warm] = palettes[v % 3];
  return make(`rug${v % 3}`, 256, 256, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = cream;
    g.lineWidth = 6;
    g.strokeRect(9, 9, 238, 238);
    g.strokeStyle = accent;
    g.lineWidth = 20;
    g.strokeRect(27, 27, 202, 202);
    g.strokeStyle = cream;
    g.lineWidth = 3;
    g.strokeRect(41, 41, 174, 174);
    for (let i = 0; i <= 10; i++) {
      const p = 27 + i * 20.2;
      diamond(g, p, 27, 7, cream);
      diamond(g, p, 229, 7, cream);
      diamond(g, 27, p, 7, cream);
      diamond(g, 229, p, 7, cream);
    }
    diamond(g, 128, 128, 80, accent);
    diamond(g, 128, 128, 60, warm);
    diamond(g, 128, 128, 40, cream);
    diamond(g, 128, 128, 22, base);
    for (const [x, y] of [
      [66, 66],
      [190, 66],
      [66, 190],
      [190, 190],
    ]) {
      diamond(g, x, y, 18, cream);
      diamond(g, x, y, 9, accent);
    }
  });
}

/** Qamariya: the Yemeni half-moon stained glass window. */
export function qamariyaTexture(v: number) {
  const sets = [
    ["#d7263d", "#f4a300", "#1b998b", "#2e5eaa", "#f4d35e"],
    ["#2e5eaa", "#21a179", "#f4d35e", "#d7263d", "#8e44ad"],
    ["#1e8f5a", "#d7263d", "#2e5eaa", "#f4a300", "#2bb3c0"],
  ];
  const c = sets[v % 3];
  return make(`qam${v % 3}`, 256, 160, (g) => {
    const cx = 128;
    const cy = 150;
    g.fillStyle = "#fbf5e9";
    g.beginPath();
    g.arc(cx, cy, 126, Math.PI, Math.PI * 2);
    g.lineTo(cx + 126, 160);
    g.lineTo(cx - 126, 160);
    g.closePath();
    g.fill();
    const sector = (r0: number, r1: number, a0: number, a1: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(cx, cy, r1, a0, a1);
      g.arc(cx, cy, r0, a1, a0, true);
      g.closePath();
      g.fill();
    };
    for (let i = 0; i < 7; i++)
      sector(72, 114, Math.PI + (i * Math.PI) / 7 + 0.04, Math.PI + ((i + 1) * Math.PI) / 7 - 0.04, c[i % 5]);
    for (let i = 0; i < 5; i++)
      sector(32, 63, Math.PI + (i * Math.PI) / 5 + 0.06, Math.PI + ((i + 1) * Math.PI) / 5 - 0.06, c[(i + 2) % 5]);
    sector(0, 23, Math.PI, Math.PI * 2, c[4]);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + ((i + 0.5) * Math.PI) / 7;
      const x = cx + Math.cos(a) * 94;
      const y = cy + Math.sin(a) * 94;
      g.fillStyle = "#fbf5e9";
      g.beginPath();
      g.arc(x, y, 11, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = c[(i + 3) % 5];
      g.beginPath();
      g.arc(x, y, 5, 0, Math.PI * 2);
      g.fill();
    }
  });
}

export function cushionTexture() {
  return make(
    "cushion",
    128,
    128,
    (g) => {
      const stripes: [string, number][] = [
        ["#9e1e22", 30],
        ["#f2c14e", 6],
        ["#1f1a1a", 10],
        ["#f7eedc", 4],
        ["#9e1e22", 30],
        ["#2f6050", 16],
        ["#f7eedc", 4],
        ["#1f1a1a", 6],
        ["#d9822b", 22],
      ];
      let x = 0;
      for (const [color, w] of stripes) {
        g.fillStyle = color;
        g.fillRect(x, 0, w, 128);
        x += w;
      }
      for (let y = 8; y < 128; y += 24) {
        diamond(g, 15, y, 6, "#f2c14e");
        diamond(g, 65, y + 12, 6, "#f2c14e");
      }
    },
    true,
  );
}

export function sitaraTexture(v: number) {
  const palettes = [
    ["#1f2f6b", "#d7263d", "#f7f0e2"],
    ["#6d1a36", "#f4a300", "#1b998b"],
    ["#161616", "#c0392b", "#f2e9d8"],
    ["#0f5e4d", "#f4d35e", "#e76f51"],
  ];
  const [base, a, b] = palettes[v % 4];
  const t = make(
    `sitara${v % 4}`,
    128,
    128,
    (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          const x = i * 32 + 16;
          const y = j * 32 + 16;
          diamond(g, x, y, 11, (i + j) % 2 ? a : b);
          diamond(g, x, y, 4, base);
        }
      g.fillStyle = a;
      g.fillRect(0, 0, 128, 4);
      g.fillStyle = b;
      g.fillRect(0, 62, 128, 3);
    },
    true,
  );
  t.repeat.set(3, 2);
  return t;
}

export function shemaghTexture(v: number) {
  const palettes = [
    ["#f4efe4", "#b3242b"],
    ["#f4efe4", "#2b2b2b"],
    ["#2f5b47", "#e7d9b0"],
    ["#e9dfc8", "#8a5a2b"],
  ];
  const [base, line] = palettes[v % 4];
  const t = make(
    `shemagh${v % 4}`,
    64,
    64,
    (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = line;
      for (let i = 0; i < 64; i += 8)
        for (let j = 0; j < 64; j += 8) if ((i + j) % 16 === 0) g.fillRect(i, j, 6, 6);
      g.fillRect(0, 30, 64, 3);
    },
    true,
  );
  t.repeat.set(3, 2);
  return t;
}

export function woodTexture(kind: "table" | "dark" | "base" | "ground") {
  const colors = {
    table: ["#9c6235", "#5e351a"],
    dark: ["#5a3420", "#2e180d"],
    base: ["#4f2c19", "#23110a"],
    ground: ["#8a6248", "#5d3d2b"],
  }[kind];
  return make(
    `wood-${kind}`,
    512,
    256,
    (g) => {
      const r = rng(kind.length * 17);
      g.fillStyle = colors[0];
      g.fillRect(0, 0, 512, 256);
      g.strokeStyle = colors[1];
      for (let i = 0; i < 70; i++) {
        g.globalAlpha = 0.15 + r() * 0.35;
        g.lineWidth = 1 + r() * 3;
        const y = r() * 256;
        const amp = 2 + r() * 6;
        const ph = r() * 6;
        g.beginPath();
        for (let x = 0; x <= 512; x += 16) {
          const yy = y + Math.sin((x / 512) * Math.PI * 4 + ph) * amp;
          if (x === 0) g.moveTo(x, yy);
          else g.lineTo(x, yy);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
    },
    true,
  );
}

function roundRect(g: Ctx, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

export function signTexture() {
  return make("sign", 1024, 288, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 288);
    grd.addColorStop(0, "#4a2414");
    grd.addColorStop(1, "#2a1209");
    g.fillStyle = grd;
    g.fillRect(0, 0, 1024, 288);
    g.strokeStyle = "#e9b44c";
    g.lineWidth = 12;
    roundRect(g, 16, 16, 992, 256, 40);
    g.stroke();
    g.lineWidth = 3;
    roundRect(g, 36, 36, 952, 216, 26);
    g.stroke();
    for (const x of [100, 924]) {
      diamond(g, x, 144, 40, "#e9b44c");
      diamond(g, x, 144, 26, "#9e1e22");
      diamond(g, x, 144, 10, "#f7eedc");
    }
    g.direction = "rtl";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '700 138px "Aref Ruqaa", serif';
    g.fillStyle = "#1a0a04";
    g.fillText("مطعم يمني", 516, 122);
    g.fillStyle = "#ffdc8a";
    g.fillText("مطعم يمني", 512, 116);
    g.font = '700 40px "Tajawal", sans-serif';
    g.fillStyle = "#f6e7c8";
    g.fillText("مندي • سلتة • شاي عدني", 512, 222);
  });
}

export function plaqueTexture() {
  return make("plaque", 768, 112, (g) => {
    const grd = g.createLinearGradient(0, 0, 768, 112);
    grd.addColorStop(0, "#9c7430");
    grd.addColorStop(0.45, "#f1d488");
    grd.addColorStop(1, "#a57c34");
    g.fillStyle = grd;
    g.fillRect(0, 0, 768, 112);
    g.strokeStyle = "#5c4017";
    g.lineWidth = 5;
    g.strokeRect(10, 10, 748, 92);
    for (const [x, y] of [
      [26, 26],
      [742, 26],
      [26, 86],
      [742, 86],
    ]) {
      g.fillStyle = "#5c4017";
      g.beginPath();
      g.arc(x, y, 6, 0, Math.PI * 2);
      g.fill();
    }
    g.direction = "rtl";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '700 52px "Aref Ruqaa", serif';
    g.fillStyle = "#3f2a0c";
    g.fillText("ماكيت • مطعم يمني", 384, 58);
  });
}

export function stationSignTexture(name: string) {
  return make(`sign-${name}`, 384, 112, (g) => {
    g.fillStyle = "#3a1d10";
    roundRect(g, 0, 0, 384, 112, 24);
    g.fill();
    g.strokeStyle = "#e9b44c";
    g.lineWidth = 6;
    roundRect(g, 7, 7, 370, 98, 18);
    g.stroke();
    g.direction = "rtl";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '800 56px "Tajawal", sans-serif';
    g.fillStyle = "#fff0cc";
    g.fillText(name, 192, 60, 340);
  });
}

export function softDotTexture() {
  return make("dot", 64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.5, "rgba(255,255,255,0.45)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  });
}

export function skyTexture(mood: Mood) {
  const stops: Record<Mood, string[]> = {
    morning: ["#8fc3df", "#cfe6e6", "#f5d9ae"],
    noon: ["#6fb2e0", "#b9ddee", "#f1e2c2"],
    sunset: ["#3f2a63", "#b4506f", "#f4a261"],
    night: ["#060a1f", "#161d47", "#3a2a55"],
  };
  return make(`sky-${mood}`, 512, 512, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 512);
    stops[mood].forEach((c, i) => grd.addColorStop(i / 2, c));
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 512);
    if (mood === "night") {
      const r = rng(99);
      g.fillStyle = "#fff6d8";
      for (let i = 0; i < 160; i++) {
        g.globalAlpha = 0.3 + r() * 0.7;
        g.fillRect(r() * 512, r() * 320, r() < 0.1 ? 3 : 1.5, r() < 0.1 ? 3 : 1.5);
      }
      g.globalAlpha = 1;
    }
  });
}

const NOTE_COLORS: Record<number, [string, string, string]> = {
  1000: ["#e3bd88", "#8a4b23", "#2f6b52"],
  500: ["#a9cbe2", "#285a8c", "#a3432b"],
  250: ["#f0c67c", "#b5651d", "#7a2430"],
  200: ["#a8d6b0", "#23704a", "#a8741d"],
  100: ["#deafc6", "#7d2f5b", "#2b5c7a"],
  50: ["#d8d296", "#6b6a24", "#8c3a22"],
};

/** Stylised toy Yemeni rial note: tower houses, a qamariya rosette and Arabic numerals. */
export function banknoteTexture(value: number) {
  const [paper, ink, accent] = NOTE_COLORS[value] ?? NOTE_COLORS[100];
  return make(`note${value}`, 384, 180, (g) => {
    const grd = g.createLinearGradient(0, 0, 384, 180);
    grd.addColorStop(0, paper);
    grd.addColorStop(0.5, "#fbeed6");
    grd.addColorStop(1, paper);
    g.fillStyle = grd;
    g.fillRect(0, 0, 384, 180);

    // fine guilloche lines
    g.strokeStyle = accent;
    g.globalAlpha = 0.2;
    g.lineWidth = 1.2;
    for (let k = 0; k < 9; k++) {
      g.beginPath();
      for (let x = 0; x <= 384; x += 6) {
        const y = 90 + Math.sin(x / 26 + k * 0.7) * (16 + k * 6);
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.globalAlpha = 1;

    g.strokeStyle = ink;
    g.lineWidth = 7;
    g.strokeRect(6, 6, 372, 168);
    g.lineWidth = 2;
    g.strokeRect(15, 15, 354, 150);

    // Sana'ani tower houses
    for (const [x, w, h] of [
      [28, 28, 70],
      [58, 32, 94],
      [92, 26, 60],
    ]) {
      g.fillStyle = ink;
      g.fillRect(x, 150 - h, w, h);
      g.fillStyle = paper;
      g.fillRect(x, 150 - h + 5, w, 3);
      for (let y = 150 - h + 16; y < 140; y += 18)
        for (const wx of [x + w * 0.28, x + w * 0.72]) {
          g.beginPath();
          g.arc(wx, y, 3.4, Math.PI, 0);
          g.rect(wx - 3.4, y, 6.8, 6);
          g.fill();
        }
    }

    // rosette
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      diamond(g, 318 + Math.cos(a) * 24, 62 + Math.sin(a) * 24, 8, i % 2 ? ink : accent);
    }
    diamond(g, 318, 62, 13, accent);
    diamond(g, 318, 62, 6, paper);

    g.direction = "rtl";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = ink;
    g.font = `800 ${value >= 1000 ? 58 : 72}px "Tajawal", sans-serif`;
    g.fillText(value.toLocaleString("ar-EG", { useGrouping: false }), 202, 76);
    g.fillStyle = accent;
    g.font = '700 34px "Aref Ruqaa", serif';
    g.fillText("ريال يمني", 210, 130);
    g.direction = "ltr";
    g.fillStyle = ink;
    g.font = '700 26px "Tajawal", sans-serif';
    g.fillText(String(value), 322, 140);
  });
}

const noteUrls = new Map<number, string>();

/** Same artwork as an image URL for the HTML interface. */
export function banknoteUrl(value: number) {
  let url = noteUrls.get(value);
  if (!url) {
    url = (banknoteTexture(value).image as HTMLCanvasElement).toDataURL("image/png");
    noteUrls.set(value, url);
  }
  return url;
}
