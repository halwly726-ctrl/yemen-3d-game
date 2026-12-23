import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { AudioEngine } from "./audio";
import {
  ar,
  DISHES,
  getLevel,
  money,
  STATION_ORDER,
  toNotes,
  unlockLevel,
  type DishId,
  type LevelDef,
  type Mood,
} from "./data";
import { add, cyl, disposeTree, mat } from "./geo";
import { Input } from "./input";
import { makeLayout, type Layout, type Rect, type StationSlot, type Vec } from "./layout";
import { animateSeated, animateWalk, makeCustomer, makeWaiter, type Person } from "./models/characters";
import { buildDish } from "./models/dishes";
import { buildEnvironment } from "./models/environment";
import { makeLockedStation, makeStation, makeTable, SEATS, TABLE_SPOTS } from "./models/furniture";
import { NavGrid } from "./pathfinding";
import { banknoteTexture, banknoteUrl, rng, skyTexture, softDotTexture, woodTexture } from "./textures";
import { orderLine, REMARKS, type Line } from "./voice";

export type Phase = "menu" | "intro" | "playing" | "paused" | "won" | "lost";

export interface LevelStats {
  served: number;
  lost: number;
  tips: number;
  /** Everything customers paid this level, tips included. */
  earned: number;
  bonus: number;
  stars: number;
}

export interface HudState {
  phase: Phase;
  level: number;
  score: number;
  best: number;
  hearts: number;
  served: number;
  quota: number;
  tray: DishId[];
  capacity: number;
  combo: number;
  prompt: string | null;
  toastId: number;
  toast: string;
  muted: boolean;
  stats: LevelStats;
}

export interface SaveData {
  best: number;
  nextLevel: number;
  score: number;
}

const SAVE_KEY = "yemeni-restaurant-save-yer";
/** Saves made before prices moved to Yemeni rials, worth a tenth of today's amounts. */
const OLD_SAVE_KEY = "yemeni-restaurant-save";

export function loadSave(): SaveData {
  try {
    const current = localStorage.getItem(SAVE_KEY);
    const scale = current ? 1 : 10;
    const s = JSON.parse(current ?? localStorage.getItem(OLD_SAVE_KEY) ?? "{}") as Partial<SaveData>;
    return {
      best: (Number(s.best) || 0) * scale,
      nextLevel: Number(s.nextLevel) || 1,
      score: (Number(s.score) || 0) * scale,
    };
  } catch {
    return { best: 0, nextLevel: 1, score: 0 };
  }
}

function writeSave(s: SaveData) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: the score simply isn't kept */
  }
}

interface Customer {
  person: Person;
  path: Vec[];
  delay: number;
  speed: number;
  seatPos: THREE.Vector3;
  seatRot: number;
  approach: Vec;
  seated: boolean;
  leaving: boolean;
}

type TableState = "free" | "coming" | "reading" | "waiting" | "eating" | "coins";

interface Table {
  pos: Vec;
  state: TableState;
  party: Customer[];
  order: { dish: DishId; done: boolean }[];
  patience: number;
  maxPatience: number;
  timer: number;
  total: number;
  /** What the table owes so far, including the combo bonus. */
  bill: number;
  tip: number;
  servedAt: number;
  food: THREE.Group;
  bubble: CSS2DObject | null;
  bar: HTMLElement | null;
  barValue: number;
  /** What the man at the head of the table is saying right now. */
  speech: { text: string; delay: number; left: number; shown: boolean } | null;
  voiceRate: number;
  hurried: boolean;
}

interface Station {
  dish: DishId;
  locked: boolean;
  slot: StationSlot;
  stock: number;
  timer: number;
  portions: THREE.Object3D[];
  label: HTMLElement | null;
  ring: HTMLElement | null;
  shown: string;
}

type Target = { kind: "station"; s: Station } | { kind: "table"; t: Table };

interface Steam {
  sprite: THREE.Sprite;
  origin: THREE.Vector3;
  phase: number;
}

interface World {
  root: THREE.Group;
  layout: Layout;
  tables: Table[];
  stations: Station[];
  hitboxes: THREE.Object3D[];
  waiter: Person;
  trayItems: THREE.Object3D[];
  pos: Vec;
  path: Vec[];
  pending: Target | null;
  stuck: number;
  moving: boolean;
  nav: NavGrid;
  leaving: Customer[];
  steam: Steam[];
  flames: THREE.Mesh[];
  floats: { obj: CSS2DObject; ttl: number }[];
  focusRing: THREE.Mesh;
  selfRing: THREE.Mesh;
  marker: THREE.Mesh;
  markerT: number;
}

const LIGHT: Record<
  Mood,
  { sky: string; ground: string; hemi: number; sun: string; sunI: number; dir: [number, number, number]; lamp: number }
> = {
  morning: { sky: "#fff3df", ground: "#8d6b4f", hemi: 1.05, sun: "#ffe0b0", sunI: 2.1, dir: [-8, 11, 7], lamp: 1.5 },
  noon: { sky: "#ffffff", ground: "#9a7a5a", hemi: 1.1, sun: "#fff2dc", sunI: 2.15, dir: [-5, 13, 6], lamp: 1 },
  sunset: { sky: "#ffd9b8", ground: "#5c3a3c", hemi: 0.95, sun: "#ffa45c", sunI: 2.1, dir: [-11, 8, 6], lamp: 6 },
  night: { sky: "#a9baff", ground: "#4a2d35", hemi: 0.8, sun: "#b4c6ff", sunI: 0.85, dir: [6, 12, 7], lamp: 12 },
};

const TABLE_R = 1.25;
const SPEED = 4.7;

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
const inRect = (x: number, z: number, r: Rect, m: number) =>
  x > r.minX - m && x < r.maxX + m && z > r.minZ - m && z < r.maxZ + m;

/** Moves `pos` along the waypoint list and returns the heading of the last step. */
function follow(pos: Vec, path: Vec[], step: number) {
  let heading: number | null = null;
  while (step > 0 && path.length) {
    const p = path[0];
    const dx = p.x - pos.x;
    const dz = p.z - pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 1e-3) heading = Math.atan2(dx, dz);
    if (d <= step) {
      pos.x = p.x;
      pos.z = p.z;
      path.shift();
      step -= d;
    } else {
      pos.x += (dx / d) * step;
      pos.z += (dz / d) * step;
      step = 0;
    }
  }
  return heading;
}

function turnTowards(obj: THREE.Object3D, heading: number, k: number) {
  const diff = Math.atan2(Math.sin(heading - obj.rotation.y), Math.cos(heading - obj.rotation.y));
  obj.rotation.y += diff * Math.min(1, k);
}

function tiltShader(x: number, y: number) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      dir: { value: new THREE.Vector2(x, y) },
      center: { value: 0.5 },
      band: { value: 0.3 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec2 dir;
      uniform float center;
      uniform float band;
      varying vec2 vUv;
      void main() {
        float k = smoothstep(band, band + 0.22, abs(vUv.y - center));
        vec2 o = dir * k;
        vec4 c = texture2D(tDiffuse, vUv) * 0.227027;
        c += (texture2D(tDiffuse, vUv + o * 1.3846) + texture2D(tDiffuse, vUv - o * 1.3846)) * 0.316216;
        c += (texture2D(tDiffuse, vUv + o * 3.2308) + texture2D(tDiffuse, vUv - o * 3.2308)) * 0.070270;
        gl_FragColor = c;
      }`,
  };
}

export class Game {
  readonly audio = new AudioEngine();
  private host: HTMLElement;
  private thumbs: Record<DishId, string>;
  private onHud: (s: HudState) => void;

  private renderer: THREE.WebGLRenderer;
  private css = new CSS2DRenderer();
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(27, 1, 1, 400);
  private composer: EffectComposer | null = null;
  private tilt: ShaderPass[] = [];
  private hemi = new THREE.HemisphereLight();
  private sun = new THREE.DirectionalLight();
  private lamps: THREE.PointLight[] = [];
  private envMap: THREE.WebGLRenderTarget;
  private input: Input;
  private observer: ResizeObserver;
  private raycaster = new THREE.Raycaster();
  private hitMat = new THREE.MeshBasicMaterial();

  private world: World | null = null;
  private phase: Phase = "menu";
  private level: LevelDef = getLevel(1);
  private score = 0;
  private levelStartScore = 0;
  private hearts = 3;
  private served = 0;
  private lost = 0;
  private tips = 0;
  private earned = 0;
  private stats: LevelStats = { served: 0, lost: 0, tips: 0, earned: 0, bonus: 0, stars: 0 };
  private tray: DishId[] = [];
  private combo = 0;
  private lastServe = -99;
  private spawnTimer = 0;
  private spawned = 0;
  private endTimer = -1;
  private focus: Target | null = null;
  private prompt: string | null = null;
  private toast = "";
  private toastId = 0;
  private time = 0;
  private playTime = 0;
  private lastTs = 0;
  private lastHud = "";
  private touch = false;
  private best = loadSave().best;
  private view = { dist: 30, pitch: 0.9 };
  private readonly lookAt = new THREE.Vector3(0, 0.5, 0);

  constructor(host: HTMLElement, thumbs: Record<DishId, string>, onHud: (s: HudState) => void) {
    this.host = host;
    this.thumbs = thumbs;
    this.onHud = onHud;

    const coarse = window.matchMedia("(pointer: coarse)").matches;
    this.touch = coarse;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.6 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.domElement.className = "game-canvas";
    host.appendChild(this.renderer.domElement);
    this.css.domElement.className = "game-labels";
    host.appendChild(this.css.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envMap = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.envMap.texture;
    this.scene.environmentIntensity = 0.28;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    for (let i = 0; i < 2; i++) {
      const lamp = new THREE.PointLight("#ffab45", 0, 9, 1.7);
      this.lamps.push(lamp);
      this.scene.add(lamp);
    }

    // the table top that the maquette sits on
    const groundGeo = new THREE.PlaneGeometry(120, 90);
    const uv = groundGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 12);
    const ground = add(this.scene, groundGeo, mat("#ffffff", { map: woodTexture("ground"), rough: 0.75 }), 0, -1.07, -12);
    ground.rotation.x = -Math.PI / 2;
    ground.castShadow = false;

    if (!coarse) {
      const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.tilt = [new ShaderPass(tiltShader(1, 0)), new ShaderPass(tiltShader(0, 1))];
      this.tilt.forEach((p) => this.composer!.addPass(p));
      this.composer.addPass(new OutputPass());
    }

    this.input = new Input({
      action: () => this.action(),
      drop: () => this.dropItem(),
      pause: () => this.togglePause(),
      mute: () => this.toggleMute(),
      isPlaying: () => this.phase === "playing",
    });

    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.buildMenuWorld();
    this.observer = new ResizeObserver(() => this.onResize());
    this.observer.observe(host);
    this.fit();
    this.emit();
    this.renderer.setAnimationLoop(this.tick);
  }

  // ------------------------------------------------------------------ public

  startLevel(n: number, score: number) {
    this.level = getLevel(n);
    this.score = score;
    this.levelStartScore = score;
    this.hearts = 3;
    this.served = 0;
    this.lost = 0;
    this.tips = 0;
    this.earned = 0;
    this.tray = [];
    this.combo = 0;
    this.lastServe = -99;
    this.playTime = 0;
    this.spawnTimer = 0.7;
    this.spawned = 0;
    this.endTimer = -1;
    this.prompt = null;
    this.focus = null;
    this.toast = "";
    this.audio.unlock();
    this.audio.stopMusic();
    this.audio.stopSpeaking();
    this.input.clear();
    this.phase = "intro";
    this.buildWorld(this.level);
    this.fit();
    this.emit();
  }

  begin() {
    if (this.phase !== "intro") return;
    this.phase = "playing";
    this.audio.unlock();
    this.audio.startMusic();
    this.input.clear();
    this.emit();
  }

  restartLevel() {
    this.startLevel(this.level.n, this.levelStartScore);
    this.begin();
  }

  nextLevel() {
    this.startLevel(this.level.n + 1, this.score);
  }

  toMenu() {
    this.rememberBest();
    this.phase = "menu";
    this.audio.stopMusic();
    this.audio.stopSpeaking();
    this.input.clear();
    this.prompt = null;
    this.toast = "";
    this.buildMenuWorld();
    this.fit();
    this.emit();
  }

  togglePause() {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.audio.stopMusic();
      this.audio.stopSpeaking();
    } else if (this.phase === "paused") {
      this.phase = "playing";
      this.audio.unlock();
      this.audio.startMusic();
    } else return;
    this.input.clear();
    this.emit();
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    this.emit();
  }

  setStick(x: number, z: number) {
    this.input.setStick(x, z);
  }

  setTouch(touch: boolean) {
    if (this.touch === touch) return;
    this.touch = touch;
    this.fit();
  }

  action() {
    if (this.phase !== "playing" || !this.world) return;
    if (this.focus) {
      this.face(this.focus);
      this.interact(this.focus, false);
    } else {
      this.say("اقترب من محطة في المطبخ أو من طاولة");
    }
    this.emit();
  }

  dropItem(index?: number) {
    const w = this.world;
    if (this.phase !== "playing" || !w || !this.tray.length) return;
    const [dish] = this.tray.splice(index ?? this.tray.length - 1, 1);
    if (!dish) return;
    const s = w.stations.find((st) => st.dish === dish);
    if (s && s.stock < DISHES[dish].maxStock) {
      s.stock++;
      this.showPortions(s);
    }
    this.audio.sfx("drop");
    this.syncTray(w);
    this.emit();
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.observer.disconnect();
    this.input.dispose();
    this.audio.dispose();
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.clearWorld();
    this.composer?.dispose();
    this.envMap.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.css.domElement.remove();
  }

  // ------------------------------------------------------------------ world

  private isPortrait() {
    return this.host.clientWidth / Math.max(1, this.host.clientHeight) < 0.92;
  }

  private clearWorld() {
    const w = this.world;
    if (!w) return;
    w.root.traverse((o) => {
      if (o instanceof CSS2DObject) o.element.remove();
      if (o instanceof THREE.Sprite) o.material.dispose();
    });
    disposeTree(w.root);
    this.scene.remove(w.root);
    this.world = null;
  }

  private buildWorld(level: LevelDef) {
    this.clearWorld();
    const layout = makeLayout(this.isPortrait());
    const root = new THREE.Group();
    this.scene.add(root);
    const env = buildEnvironment(layout, level.mood);
    root.add(env.group);

    const steam: Steam[] = [];
    const flames: THREE.Mesh[] = [];
    const hitboxes: THREE.Object3D[] = [];
    const hit = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rot: number, target: Target) => {
      const m = new THREE.Mesh(geo, this.hitMat);
      m.position.set(x, y, z);
      m.rotation.y = rot;
      m.visible = false;
      m.userData.target = target;
      root.add(m);
      hitboxes.push(m);
    };

    const stations: Station[] = STATION_ORDER.map((dish, i) => {
      const slot = layout.stations[i];
      const locked = !level.dishes.includes(dish);
      const def = DISHES[dish];
      const st: Station = {
        dish,
        locked,
        slot,
        stock: locked ? 0 : def.maxStock,
        timer: 0,
        portions: [],
        label: null,
        ring: null,
        shown: "",
      };
      // no floating labels behind the start screen
      const labelled = this.phase !== "menu";
      if (locked) {
        const g = makeLockedStation();
        g.position.set(slot.x, 0, slot.z);
        g.rotation.y = slot.rot;
        g.scale.setScalar(slot.scale);
        root.add(g);
        const el = document.createElement("div");
        el.className = "station-label locked";
        el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2 0h6V8a3 3 0 0 0-6 0Z"/></svg><span><em>مستوى </em>${ar(unlockLevel(dish))}</span>`;
        const obj = new CSS2DObject(el);
        obj.position.set(slot.x, 1.35, slot.z);
        if (labelled) root.add(obj);
      } else {
        const model = makeStation(dish);
        model.group.position.set(slot.x, 0, slot.z);
        model.group.rotation.y = slot.rot;
        model.group.scale.setScalar(slot.scale);
        root.add(model.group);
        for (const p of model.spots) {
          const portion = buildDish(dish);
          portion.position.copy(p);
          portion.scale.setScalar(0.8);
          model.group.add(portion);
          st.portions.push(portion);
        }
        flames.push(...model.flames);
        model.group.updateMatrixWorld(true);
        for (const s of model.steam) this.addSteam(root, model.group.localToWorld(s.clone()), steam);

        const el = document.createElement("div");
        el.className = "station-label";
        el.innerHTML = `<i></i><img src="${this.thumbs[dish]}" alt="${def.name}"/><span>${def.name}</span>`;
        el.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          if (this.phase === "playing") this.goTo({ kind: "station", s: st });
        });
        const obj = new CSS2DObject(el);
        obj.position.set(slot.x, 2.0, slot.z);
        if (labelled) root.add(obj);
        st.label = el;
        st.ring = el.querySelector("i");
      }
      hit(new THREE.BoxGeometry(2.0 * slot.scale, 2.0, 1.5), slot.x, 1.0, slot.z, slot.rot, { kind: "station", s: st });
      return st;
    });

    const tables: Table[] = layout.tables.slice(0, level.tables).map((pos, i) => {
      const g = makeTable(i);
      g.position.set(pos.x, 0, pos.z);
      root.add(g);
      const food = new THREE.Group();
      food.position.set(pos.x, 0, pos.z);
      root.add(food);
      const t: Table = {
        pos,
        state: "free",
        party: [],
        order: [],
        patience: 0,
        maxPatience: 1,
        timer: 0,
        total: 0,
        bill: 0,
        tip: 0,
        servedAt: -9,
        food,
        bubble: null,
        bar: null,
        barValue: -1,
        speech: null,
        voiceRate: 1,
        hurried: false,
      };
      hit(new THREE.CylinderGeometry(1.3, 1.3, 1.1, 12), pos.x, 0.55, pos.z, 0, { kind: "table", t });
      return t;
    });

    const waiter = makeWaiter();
    const pos = { x: 0, z: -2.4 };
    waiter.root.position.set(pos.x, 0, pos.z);
    root.add(waiter.root);

    const ringMat = (color: string, opacity: number) =>
      mat(color, { emissive: color, emissiveIntensity: 0.8, transparent: true, opacity });
    const flatRing = (inner: number, outer: number, material: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 48), material);
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.03;
      root.add(m);
      return m;
    };
    const selfRing = flatRing(0.34, 0.43, ringMat("#ffd23f", 0.9));
    const focusRing = flatRing(0.88, 1, ringMat("#fff3c4", 0.85));
    focusRing.visible = false;
    const marker = flatRing(0.16, 0.26, ringMat("#ffffff", 0.8));
    marker.visible = false;

    const nav = new NavGrid(
      layout.bounds,
      0.22,
      (x, z) =>
        tables.some((t) => Math.hypot(x - t.pos.x, z - t.pos.z) < TABLE_R + 0.02) ||
        layout.blocks.some((b) => inRect(x, z, b, 0.31)),
    );

    this.world = {
      root,
      layout,
      tables,
      stations,
      hitboxes,
      waiter,
      trayItems: [],
      pos,
      path: [],
      pending: null,
      stuck: 0,
      moving: false,
      nav,
      leaving: [],
      steam,
      flames,
      floats: [],
      focusRing,
      selfRing,
      marker,
      markerT: 0,
    };

    // lights and sky
    const l = LIGHT[level.mood];
    this.hemi.color.set(l.sky);
    this.hemi.groundColor.set(l.ground);
    this.hemi.intensity = l.hemi;
    this.sun.color.set(l.sun);
    this.sun.intensity = l.sunI;
    this.sun.position.set(...l.dir);
    const cam = this.sun.shadow.camera;
    const span = Math.max(layout.W, layout.D) / 2 + 3;
    cam.left = -span;
    cam.right = span;
    cam.top = span;
    cam.bottom = -span;
    cam.near = 1;
    cam.far = 45;
    cam.updateProjectionMatrix();
    this.lamps.forEach((lamp, i) => {
      lamp.position.copy(env.lanternPositions[i]).add(new THREE.Vector3(0, -0.1, 0.35));
      lamp.intensity = l.lamp;
    });
    this.scene.background = skyTexture(level.mood);
  }

  /** Attract mode behind the start screen. */
  private buildMenuWorld() {
    this.level = { ...getLevel(6), mood: "sunset", tables: 6 };
    this.tray = [];
    this.buildWorld(this.level);
    const w = this.world!;
    const r = rng(14);
    w.tables.forEach((t, i) => {
      if (i === 3) return;
      const size = 1 + Math.floor(r() * 3);
      t.party = [0, 1, 2].slice(0, Math.max(2, size)).map((seat) => {
        const c = this.makeGuest(w, t, seat, seat === 0 ? "man" : seat === 1 ? "woman" : "child", r);
        c.path = [];
        c.seated = true;
        c.person.root.position.copy(c.seatPos);
        c.person.root.rotation.y = c.seatRot;
        c.person.root.visible = true;
        return c;
      });
      [STATION_ORDER[(i * 2 + 1) % STATION_ORDER.length], STATION_ORDER[(i * 2 + 2) % STATION_ORDER.length]].forEach((dish, k) => {
        const d = buildDish(dish);
        d.position.copy(TABLE_SPOTS[k]);
        d.scale.setScalar(0.74);
        t.food.add(d);
      });
      t.state = "eating";
      t.timer = Infinity;
    });
    this.tray = ["saltah", "tea"];
    this.syncTray(w);
    this.tray = [];
  }

  private addSteam(root: THREE.Group, origin: THREE.Vector3, list: Steam[]) {
    for (let i = 0; i < 4; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: softDotTexture(), transparent: true, depthWrite: false, opacity: 0 }),
      );
      sprite.position.copy(origin);
      root.add(sprite);
      list.push({ sprite, origin, phase: i / 4 + Math.random() * 0.1 });
    }
  }

  // ------------------------------------------------------------------ camera

  private onResize() {
    if (this.world && this.world.layout.portrait !== this.isPortrait()) {
      // only rebuild when no progress can be lost
      if (this.phase === "menu") this.buildMenuWorld();
      else if (this.phase === "intro") this.buildWorld(this.level);
    }
    this.fit();
  }

  /** Frames the maquette inside the part of the screen not covered by the UI. */
  private fit() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h);
    this.css.setSize(w, h);
    this.composer?.setSize(w, h);
    const L = this.world?.layout;
    if (!L) return;

    let top = 0;
    let bottom = 0;
    let right = 0;
    if (this.phase === "menu") {
      if (w > h * 1.05) right = Math.min(470, w * 0.45);
      else {
        top = h * 0.05;
        bottom = h * 0.5;
      }
    } else if (L.portrait) {
      top = 112;
      bottom = this.touch ? 150 : 110;
    } else {
      const short = h < 520;
      top = short ? 46 : 76;
      bottom = short ? 6 : 86;
    }

    const pitch = THREE.MathUtils.degToRad(L.portrait ? 57 : 49);
    const hw = L.W / 2 + (L.portrait ? 0.25 : 0.7);
    const hd = L.D / 2;
    const pts = [
      [-hw, 3.5, -hd - 0.2],
      [hw, 3.5, -hd - 0.2],
      [-hw, 0, hd + 0.9],
      [hw, 0, hd + 0.9],
      [-hw, -0.75, hd + 0.9],
      [hw, -0.75, hd + 0.9],
    ];
    const camera = this.camera;
    camera.aspect = w / h;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    const v = new THREE.Vector3();
    const measure = (d: number) => {
      this.placeCamera(d, pitch, 0);
      const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      for (const [x, y, z] of pts) {
        v.set(x, y, z).project(camera);
        b.minX = Math.min(b.minX, v.x);
        b.maxX = Math.max(b.maxX, v.x);
        b.minY = Math.min(b.minY, v.y);
        b.maxY = Math.max(b.maxY, v.y);
      }
      return b;
    };
    const availW = w - right - 4;
    const availH = Math.max(120, h - top - bottom);
    let lo = 8;
    let hi = 300;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      const b = measure(mid);
      if (((b.maxX - b.minX) / 2) * w <= availW && ((b.maxY - b.minY) / 2) * h <= availH) hi = mid;
      else lo = mid;
    }
    const b = measure(hi);
    const cx = (((b.minX + b.maxX) / 2 + 1) / 2) * w;
    const cy = ((1 - (b.minY + b.maxY) / 2) / 2) * h;
    camera.setViewOffset(w, h, cx - (w - right) / 2, cy - (top + availH / 2), w, h);
    this.view = { dist: hi, pitch };

    if (this.tilt.length) {
      const pr = this.renderer.getPixelRatio();
      const strength = 1.5 * pr;
      this.tilt[0].uniforms.dir.value.set(strength / (w * pr), 0);
      this.tilt[1].uniforms.dir.value.set(0, strength / (h * pr));
      for (const p of this.tilt) {
        p.uniforms.center.value = 1 - (top + availH / 2) / h;
        p.uniforms.band.value = (availH / h) * 0.4;
      }
    }
  }

  private placeCamera(d: number, pitch: number, yaw: number) {
    this.camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * d,
      this.lookAt.y + Math.sin(pitch) * d,
      this.lookAt.z + Math.cos(yaw) * Math.cos(pitch) * d,
    );
    this.camera.lookAt(this.lookAt);
    this.camera.updateMatrixWorld();
  }

  // ------------------------------------------------------------------ loop

  private tick = (ts: number) => {
    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.update(dt);
    const yaw = this.phase === "menu" ? Math.sin(this.time * 0.22) * 0.14 : 0;
    this.placeCamera(this.view.dist, this.view.pitch, yaw);
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    this.css.render(this.scene, this.camera);
    this.emit();
  };

  private update(dt: number) {
    const w = this.world;
    if (!w || this.phase === "paused") return;
    this.time += dt;
    const t = this.time;

    if (this.phase === "playing") {
      this.playTime += dt;
      this.updateWaiter(w, dt);
      this.updateSpawn(w, dt);
      this.updateTables(w, dt);
      this.updateStations(w, dt);
      this.updateFocus(w);
      this.checkEnd(w, dt);
    } else if (this.phase === "menu") {
      this.patrol(w, dt);
    } else {
      w.moving = false;
      w.focusRing.visible = false;
    }

    animateWalk(w.waiter, t, w.moving);
    w.selfRing.position.set(w.pos.x, 0.03, w.pos.z);
    w.selfRing.scale.setScalar(1 + Math.sin(t * 4) * 0.06);
    w.selfRing.visible = this.phase !== "menu";

    for (const table of w.tables) {
      table.party.forEach((c, i) => {
        this.updateGuest(c, dt, table.state === "eating", i === 0 && !!table.speech?.shown);
      });
    }
    for (let i = w.leaving.length - 1; i >= 0; i--) {
      const c = w.leaving[i];
      this.updateGuest(c, dt, false);
      if (!c.path.length && c.delay <= 0) {
        w.root.remove(c.person.root);
        disposeTree(c.person.root);
        w.leaving.splice(i, 1);
      }
    }

    for (const s of w.steam) {
      const p = (s.phase + t * 0.42) % 1;
      s.sprite.position.set(s.origin.x + Math.sin(t * 1.6 + s.phase * 9) * 0.08 * p, s.origin.y + p * 0.8, s.origin.z);
      const size = 0.14 + p * 0.36;
      s.sprite.scale.set(size, size, 1);
      s.sprite.material.opacity = Math.sin(p * Math.PI) * 0.34;
    }
    w.flames.forEach((f, i) => {
      f.scale.set(1, 0.82 + Math.sin(t * 13 + i * 1.7) * 0.18 + Math.sin(t * 31 + i) * 0.1, 1);
    });
    for (let i = w.floats.length - 1; i >= 0; i--) {
      const f = w.floats[i];
      f.ttl -= dt;
      if (f.ttl <= 0) {
        w.root.remove(f.obj);
        w.floats.splice(i, 1);
      }
    }
    if (w.marker.visible) {
      w.markerT += dt;
      w.marker.scale.setScalar(1 + Math.sin(w.markerT * 8) * 0.18);
    }
  }

  private patrol(w: World, dt: number) {
    if (!w.path.length) {
      const b = w.layout.bounds;
      const goal = {
        x: b.minX + Math.random() * (b.maxX - b.minX),
        z: b.minZ + Math.random() * (b.maxZ - b.minZ),
      };
      w.path = w.nav.find(w.pos, goal);
    }
    const heading = follow(w.pos, w.path, 1.9 * dt);
    w.moving = heading !== null;
    w.waiter.root.position.set(w.pos.x, 0, w.pos.z);
    if (heading !== null) turnTowards(w.waiter.root, heading, dt * 8);
  }

  // ------------------------------------------------------------------ waiter

  private updateWaiter(w: World, dt: number) {
    const axis = this.input.axis();
    const before = { ...w.pos };
    let heading: number | null = null;
    if (Math.hypot(axis.x, axis.z) > 0.18) {
      w.path = [];
      w.pending = null;
      w.marker.visible = false;
      w.pos.x += axis.x * SPEED * dt;
      w.pos.z += axis.z * SPEED * dt;
      heading = Math.atan2(axis.x, axis.z);
    } else if (w.path.length) {
      heading = follow(w.pos, w.path, SPEED * dt);
      if (!w.path.length) this.arrive(w);
    }
    this.collide(w);
    const moved = dist(before, w.pos);
    w.moving = heading !== null && moved > SPEED * dt * 0.2;
    if (w.path.length) {
      w.stuck = moved < SPEED * dt * 0.25 ? w.stuck + dt : 0;
      if (w.stuck > 0.35) {
        w.path = [];
        this.arrive(w);
      }
    }
    w.waiter.root.position.set(w.pos.x, 0, w.pos.z);
    if (heading !== null) turnTowards(w.waiter.root, heading, dt * 16);
  }

  private collide(w: World) {
    const p = w.pos;
    const { bounds: b, blocks } = w.layout;
    for (let it = 0; it < 2; it++) {
      for (const t of w.tables) {
        const d = dist(p, t.pos);
        if (d < TABLE_R && d > 1e-4) {
          p.x = t.pos.x + ((p.x - t.pos.x) / d) * TABLE_R;
          p.z = t.pos.z + ((p.z - t.pos.z) / d) * TABLE_R;
        }
      }
      for (const r of blocks) {
        const m = 0.3;
        if (!inRect(p.x, p.z, r, m)) continue;
        const options = [
          { x: r.minX - m, z: p.z },
          { x: r.maxX + m, z: p.z },
          { x: p.x, z: r.minZ - m },
          { x: p.x, z: r.maxZ + m },
        ].filter((o) => o.x >= b.minX && o.x <= b.maxX && o.z >= b.minZ && o.z <= b.maxZ);
        options.sort((a, c) => dist(a, p) - dist(c, p));
        if (options[0]) {
          p.x = options[0].x;
          p.z = options[0].z;
        }
      }
      p.x = THREE.MathUtils.clamp(p.x, b.minX, b.maxX);
      p.z = THREE.MathUtils.clamp(p.z, b.minZ, b.maxZ);
    }
  }

  private face(target: Target) {
    const w = this.world!;
    const p = target.kind === "station" ? target.s.slot : target.t.pos;
    w.waiter.root.rotation.y = Math.atan2(p.x - w.pos.x, p.z - w.pos.z);
  }

  private approach(w: World, target: Target): Vec {
    if (target.kind === "station") return target.s.slot.front;
    const t = target.t;
    const { bounds: b, blocks } = w.layout;
    let best: Vec = { x: t.pos.x, z: t.pos.z + 1.34 };
    let bestD = Infinity;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const c = { x: t.pos.x + Math.cos(a) * 1.34, z: t.pos.z + Math.sin(a) * 1.34 };
      if (c.x < b.minX || c.x > b.maxX || c.z < b.minZ || c.z > b.maxZ) continue;
      if (blocks.some((r) => inRect(c.x, c.z, r, 0.31))) continue;
      if (w.tables.some((o) => o !== t && dist(c, o.pos) < TABLE_R + 0.02)) continue;
      const d = dist(c, w.pos);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private goTo(target: Target) {
    const w = this.world;
    if (!w || this.phase !== "playing") return;
    const close =
      target.kind === "station" ? dist(w.pos, target.s.slot.front) < 0.6 : dist(w.pos, target.t.pos) < 1.55;
    if (close) {
      w.path = [];
      w.pending = null;
      w.marker.visible = false;
      this.face(target);
      this.interact(target, true);
      return;
    }
    const goal = this.approach(w, target);
    w.path = w.nav.find(w.pos, goal);
    w.pending = target;
    w.stuck = 0;
    this.showMarker(w, goal);
    if (!w.path.length) this.arrive(w);
  }

  private showMarker(w: World, p: Vec) {
    w.marker.position.set(p.x, 0.035, p.z);
    w.marker.visible = true;
    w.markerT = 0;
  }

  private arrive(w: World) {
    const target = w.pending;
    w.pending = null;
    w.marker.visible = false;
    if (!target) return;
    const near =
      target.kind === "station" ? dist(w.pos, target.s.slot.front) < 0.9 : dist(w.pos, target.t.pos) < 1.85;
    if (near) {
      this.face(target);
      this.interact(target, true);
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    const w = this.world;
    if (!w || this.phase !== "playing") return;
    e.preventDefault();
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(w.hitboxes, false);
    if (hits.length) {
      this.goTo(hits[0].object.userData.target as Target);
      return;
    }
    const point = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!point) return;
    const b = w.layout.bounds;
    const goal = {
      x: THREE.MathUtils.clamp(point.x, b.minX, b.maxX),
      z: THREE.MathUtils.clamp(point.z, b.minZ, b.maxZ),
    };
    w.pending = null;
    w.stuck = 0;
    w.path = w.nav.find(w.pos, goal);
    this.showMarker(w, w.path[w.path.length - 1] ?? goal);
  };

  private onVisibility = () => {
    if (document.hidden && this.phase === "playing") this.togglePause();
  };

  // ------------------------------------------------------------------ guests

  private makeGuest(
    w: World,
    t: Table,
    seatIndex: number,
    kind: "man" | "woman" | "child",
    r: () => number,
  ): Customer {
    const seat = SEATS[seatIndex];
    const person = makeCustomer(kind, r);
    const seatPos = new THREE.Vector3(t.pos.x + seat.dx, 0, t.pos.z + seat.dz);
    person.root.visible = false;
    w.root.add(person.root);
    return {
      person,
      path: [],
      delay: 0,
      speed: 2.9 + r() * 0.4,
      seatPos,
      seatRot: seat.rot,
      approach: { x: t.pos.x + seat.dx * 1.55, z: t.pos.z + seat.dz * 1.55 },
      seated: false,
      leaving: false,
    };
  }

  private door(w: World) {
    const { W, doorZ } = w.layout;
    return { inside: { x: W / 2 - 0.5, z: doorZ }, outside: { x: W / 2 + 0.72, z: doorZ } };
  }

  private spawnParty(w: World, t: Table) {
    const lv = this.level;
    const r = rng(Math.floor(Math.random() * 1e9));
    let items = r() < lv.multiChance ? 2 : 1;
    if (lv.capacity >= 3 && lv.n >= 5 && r() < lv.multiChance * 0.25) items = 3;
    const order: DishId[] = Array.from({ length: items }, () => lv.dishes[Math.floor(r() * lv.dishes.length)]);
    if (lv.newDish && this.spawned < 2) order[0] = lv.newDish;
    if (lv.n === 1 && this.spawned === 0) order[0] = "fahsa";
    this.spawned++;

    const size = Math.max(items, r() < 0.45 ? 1 : r() < 0.82 ? 2 : 3);
    const seats = [0, 1, 2].sort(() => r() - 0.5).slice(0, size);
    const { inside, outside } = this.door(w);
    t.party = seats.map((seat, k) => {
      const roll = r();
      // the first guest does the ordering: a man, to match the voice
      const kind = k === 0 ? "man" : roll < 0.34 ? "child" : roll < 0.68 ? "man" : "woman";
      const c = this.makeGuest(w, t, seat, kind, r);
      c.person.root.position.set(outside.x, 0, outside.z);
      c.delay = k * 0.5 + 0.01;
      c.path = [inside, ...w.nav.find(inside, c.approach), { x: c.seatPos.x, z: c.seatPos.z }];
      return c;
    });
    t.order = order.map((dish) => ({ dish, done: false }));
    t.total = order.reduce((sum, d) => sum + DISHES[d].price, 0);
    t.bill = 0;
    t.tip = 0;
    t.speech = null;
    t.voiceRate = 0.9 + r() * 0.2;
    t.hurried = false;
    t.state = "coming";
  }

  private updateGuest(c: Customer, dt: number, eating: boolean, calling = false) {
    const root = c.person.root;
    if (c.delay > 0) {
      c.delay -= dt;
      return;
    }
    root.visible = true;
    if (c.path.length) {
      const pos = { x: root.position.x, z: root.position.z };
      const heading = follow(pos, c.path, c.speed * dt);
      root.position.set(pos.x, 0, pos.z);
      if (heading !== null) turnTowards(root, heading, dt * 12);
      animateWalk(c.person, this.time, true);
      if (!c.path.length && !c.leaving) {
        c.seated = true;
        root.position.copy(c.seatPos);
        root.rotation.y = c.seatRot;
      }
    } else if (c.seated) {
      animateSeated(c.person, this.time, eating, calling);
    }
  }

  private sendAway(w: World, t: Table) {
    const { inside, outside } = this.door(w);
    for (const c of t.party) {
      c.seated = false;
      c.leaving = true;
      c.delay = c.delay > 0 ? 0 : Math.random() * 0.4;
      c.path = [c.approach, ...w.nav.find(c.approach, inside), inside, outside];
      w.leaving.push(c);
    }
    t.party = [];
  }

  // ------------------------------------------------------------------ tables

  private updateSpawn(w: World, dt: number) {
    const pending = w.tables.filter((t) => t.state === "coming" || t.state === "reading" || t.state === "waiting").length;
    if (this.served + pending >= this.level.quota) return;
    if (pending === 0) this.spawnTimer = Math.min(this.spawnTimer, 1.4);
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    const free = w.tables.filter((t) => t.state === "free");
    if (!free.length) {
      this.spawnTimer = 0.6;
      return;
    }
    this.spawnParty(w, free[Math.floor(Math.random() * free.length)]);
    const { spawnMin, spawnMax } = this.level;
    this.spawnTimer = spawnMin + Math.random() * (spawnMax - spawnMin);
  }

  private updateTables(w: World, dt: number) {
    for (const t of w.tables) {
      if (t.state === "coming" && t.party.every((c) => c.seated)) {
        t.state = "reading";
        t.timer = 1.3;
        this.setBubble(w, t, "think");
      } else if (t.state === "reading") {
        t.timer -= dt;
        if (t.timer <= 0) {
          t.state = "waiting";
          t.maxPatience = this.level.patience + (t.order.length - 1) * 6;
          t.patience = t.maxPatience;
          this.setBubble(w, t, "order");
          const line = orderLine(t.order.map((o) => o.dish));
          if (!this.speak(t, line, true)) this.audio.sfx("order");
          if (this.level.n === 1 && this.served === 0 && !this.tray.length) {
            this.say(`طلبوا ${DISHES[t.order[0].dish].name}! خذ الطبق من المطبخ وقدّمه لهم`);
          }
        }
      } else if (t.state === "waiting") {
        t.patience -= dt;
        this.updateBar(t);
        if (t.patience <= 0) this.angry(w, t);
        else if (!t.hurried && t.patience < t.maxPatience * 0.3) {
          t.hurried = true;
          this.speak(t, REMARKS.hurry, false);
        }
      } else if (t.state === "eating") {
        t.timer -= dt;
        if (t.timer <= 0) this.finishEating(w, t);
      }
      this.updateSpeech(t, dt);
      // auto serve / collect when the waiter walks right up to the table
      if (dist(w.pos, t.pos) < TABLE_R + 0.16) {
        if (t.state === "coins") this.collect(w, t);
        else if (t.state === "waiting" && t.order.some((o) => !o.done && this.tray.includes(o.dish))) this.serve(w, t);
      }
    }
  }

  private removeBubble(t: Table) {
    if (t.bubble) {
      t.bubble.removeFromParent();
      t.bubble = null;
      t.bar = null;
    }
  }

  private setBubble(w: World, t: Table, kind: "think" | "order" | "coins") {
    this.removeBubble(t);
    const el = document.createElement("div");
    el.className = `bubble ${kind}`;
    if (kind === "think") {
      el.innerHTML = "<b></b><b></b><b></b>";
    } else if (kind === "order") {
      el.innerHTML =
        `<div class="items">${t.order
          .map(
            (o) =>
              `<figure class="${o.done ? "done" : ""}"><img src="${this.thumbs[o.dish]}" alt=""/><figcaption>${DISHES[o.dish].name}</figcaption></figure>`,
          )
          .join("")}</div>` + `<div class="bar"><i></i></div>`;
    } else {
      const due = t.bill + t.tip;
      el.innerHTML = `<div class="due"><img src="${banknoteUrl(toNotes(due, 1)[0] ?? 50)}" alt=""/><em>${money(due)}</em></div>`;
    }
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.goTo({ kind: "table", t });
    });
    const obj = new CSS2DObject(el);
    obj.center.set(0.5, 1);
    obj.position.set(t.pos.x, 1.7, t.pos.z - 0.62);
    w.root.add(obj);
    t.bubble = obj;
    t.bar = el.querySelector(".bar i");
    t.barValue = -1;
    this.showWords(t);
  }

  /** The man at the table speaks. Returns false when there is no sound for it. */
  private speak(t: Table, line: Line, important: boolean) {
    const played = this.audio.speak(line.clips, t.voiceRate, important);
    // unimportant remarks that would talk over someone are dropped entirely
    if (!played && !important && !this.audio.muted) return false;
    const duration = played ? played.duration : 2;
    t.speech = { text: line.text, delay: played?.delay ?? 0, left: Math.max(2.4, duration + 0.5), shown: false };
    this.updateSpeech(t, 0);
    return !!played;
  }

  private updateSpeech(t: Table, dt: number) {
    const speech = t.speech;
    if (!speech) return;
    if (speech.delay > 0.1) {
      speech.delay -= dt;
      return;
    }
    if (!speech.shown) {
      speech.shown = true;
      this.showWords(t);
    }
    speech.left -= dt;
    if (speech.left <= 0) {
      t.speech = null;
      t.bubble?.element.querySelector(".call")?.remove();
    }
  }

  private showWords(t: Table) {
    const el = t.bubble?.element;
    if (!el || !t.speech?.shown) return;
    el.querySelector(".call")?.remove();
    const words = document.createElement("p");
    words.className = "call";
    words.textContent = t.speech.text;
    el.prepend(words);
  }

  private updateBar(t: Table) {
    if (!t.bar || !t.bubble) return;
    const p = Math.max(0, t.patience / t.maxPatience);
    const v = Math.round(p * 100);
    if (v === t.barValue) return;
    t.barValue = v;
    t.bar.style.transform = `scaleX(${p})`;
    t.bar.style.background = p > 0.5 ? "#2f9e5b" : p > 0.25 ? "#e59f0c" : "#d8342c";
    t.bubble.element.classList.toggle("urgent", p <= 0.25);
  }

  private clearFood(t: Table) {
    for (const child of [...t.food.children]) {
      t.food.remove(child);
      disposeTree(child);
    }
  }

  private angry(w: World, t: Table) {
    this.hearts = Math.max(0, this.hearts - 1);
    this.lost++;
    this.combo = 0;
    this.audio.sfx("angry");
    this.audio.speak(REMARKS.angry.clips, t.voiceRate, false, 0.45);
    this.floatText(w, t.pos, REMARKS.angry.text, "bad");
    t.speech = null;
    this.sendAway(w, t);
    this.clearFood(t);
    this.removeBubble(t);
    t.order = [];
    t.state = "free";
  }

  private serve(w: World, t: Table) {
    let any = false;
    for (const item of t.order) {
      if (item.done) continue;
      const k = this.tray.indexOf(item.dish);
      if (k < 0) continue;
      this.tray.splice(k, 1);
      item.done = true;
      any = true;
      this.combo = this.playTime - this.lastServe < 8 ? this.combo + 1 : 1;
      this.lastServe = this.playTime;
      const price = DISHES[item.dish].price * (1 + Math.min(this.combo - 1, 5) * 0.2);
      t.bill += Math.round(price / 50) * 50;
      const done = t.order.filter((o) => o.done).length - 1;
      this.floatText(w, { x: t.pos.x + (done - 0.5) * 0.5, z: t.pos.z }, `✓ ${DISHES[item.dish].name}`, "good");
      const dish = buildDish(item.dish);
      dish.position.copy(TABLE_SPOTS[done % 3]);
      dish.scale.setScalar(0.74);
      t.food.add(dish);
    }
    if (!any) return false;
    this.audio.sfx("serve");
    this.syncTray(w);
    t.servedAt = this.playTime;
    if (t.order.every((o) => o.done)) {
      this.served++;
      const ratio = THREE.MathUtils.clamp(t.patience / t.maxPatience, 0, 1);
      t.tip = Math.round((t.total * 0.6 * ratio) / 50) * 50;
      t.state = "eating";
      t.timer = 3.8 + t.order.length * 0.7;
      this.removeBubble(t);
      t.speech = null;
      this.audio.speak(REMARKS.thanks.clips, t.voiceRate, false, 0.3);
      this.floatText(w, { x: t.pos.x, z: t.pos.z - 0.7 }, REMARKS.thanks.text, "love");
    } else {
      t.patience = Math.min(t.maxPatience, t.patience + 6);
      this.setBubble(w, t, "order");
      this.updateBar(t);
    }
    return true;
  }

  private finishEating(w: World, t: Table) {
    this.clearFood(t);
    const plate = mat("#f1ece0", { rough: 0.3 });
    const crumb = mat("#b98a4a");
    t.order.forEach((_, i) => {
      const s = TABLE_SPOTS[i % 3];
      cyl(t.food, 0.17, 0.13, 0.025, plate, s.x, s.y + 0.012, s.z, 24);
      cyl(t.food, 0.04, 0.05, 0.02, crumb, s.x + 0.04, s.y + 0.032, s.z - 0.02, 7);
    });
    const gold = mat("#f3bd35", { metal: 0.75, rough: 0.28, emissive: "#6a4300", emissiveIntensity: 0.6 });
    [
      [-0.13, 0.36, 4],
      [0.02, 0.4, 6],
      [0.17, 0.34, 3],
    ].forEach(([x, z, n]) => {
      for (let i = 0; i < n; i++) cyl(t.food, 0.075, 0.075, 0.022, gold, x, 0.435 + i * 0.026, z, 16);
    });
    // the notes lie across the empty plates, biggest on top
    toNotes(t.bill + t.tip, 4)
      .reverse()
      .forEach((value, i, all) => {
        const paper = mat("#ffffff", { map: banknoteTexture(value), rough: 0.85, side: THREE.DoubleSide });
        const k = i - (all.length - 1) / 2;
        const note = add(t.food, new THREE.PlaneGeometry(0.62, 0.29), paper, k * 0.1, 0.482 + i * 0.006, 0.06 - k * 0.05);
        note.rotation.set(-Math.PI / 2, 0, -k * 0.24);
      });
    t.state = "coins";
    this.setBubble(w, t, "coins");
    this.speak(t, REMARKS.bill, false);
    if (this.level.n === 1 && this.tips === 0) this.say("خلصوا الأكل، اجمع الحساب من الطاولة");
  }

  private collect(w: World, t: Table) {
    const paid = t.bill + t.tip;
    this.score += paid;
    this.earned += paid;
    this.tips += t.tip;
    this.audio.sfx("coin");
    this.floatText(w, t.pos, `+${money(paid)}`, "coin", banknoteUrl(toNotes(paid, 1)[0] ?? 50));
    this.sendAway(w, t);
    t.speech = null;
    this.clearFood(t);
    this.removeBubble(t);
    t.order = [];
    t.state = "free";
  }

  private interact(target: Target, fromTap: boolean) {
    const w = this.world;
    if (!w || this.phase !== "playing") return;
    if (target.kind === "station") {
      this.takeFrom(w, target.s);
      return;
    }
    const t = target.t;
    if (t.state === "coins") {
      this.collect(w, t);
    } else if (t.state === "waiting") {
      if (!this.serve(w, t) && this.playTime - t.servedAt > 0.9) {
        const names = t.order.filter((o) => !o.done).map((o) => DISHES[o.dish].name);
        this.say(`طلبهم: ${names.join(" و ")}`);
        this.audio.sfx("deny");
      }
    } else if (!fromTap) {
      if (t.state === "coming" || t.state === "reading") this.say("لحظة… ما طلبوا بعد");
      else if (t.state === "eating" && this.playTime - t.servedAt > 0.9) this.say("يأكلون الآن، انتظر الحساب");
    }
  }

  // ------------------------------------------------------------------ kitchen

  private takeFrom(w: World, s: Station) {
    const def = DISHES[s.dish];
    if (s.locked) {
      this.say("هذه المحطة تُفتح في مستوى قادم");
      this.audio.sfx("deny");
    } else if (this.tray.length >= this.level.capacity) {
      this.say("الصينية ممتلئة! اضغط على طبق فيها (أو Q) لإرجاعه");
      this.audio.sfx("deny");
    } else if (s.stock <= 0) {
      this.say(`${def.name} على النار، لم يجهز بعد…`);
      this.audio.sfx("deny");
    } else {
      s.stock--;
      this.tray.push(s.dish);
      this.showPortions(s);
      this.audio.sfx("pick");
      this.syncTray(w);
    }
  }

  private showPortions(s: Station) {
    s.portions.forEach((p, i) => {
      const visible = i < s.stock;
      if (visible && !p.visible) p.scale.setScalar(0.2);
      p.visible = visible;
    });
  }

  private updateStations(w: World, dt: number) {
    for (const s of w.stations) {
      if (s.locked) continue;
      const def = DISHES[s.dish];
      if (s.stock < def.maxStock) {
        s.timer += dt;
        if (s.timer >= def.cookTime) {
          s.timer = 0;
          s.stock++;
          this.showPortions(s);
        }
      } else s.timer = 0;
      for (const p of s.portions) if (p.scale.x < 0.8) p.scale.setScalar(Math.min(0.8, p.scale.x + dt * 3));

      const progress = s.stock >= def.maxStock ? 100 : Math.round((s.timer / def.cookTime) * 25) * 4;
      const key = `${s.stock}|${progress}`;
      if (key !== s.shown && s.ring && s.label) {
        s.shown = key;
        s.ring.style.setProperty("--p", `${progress}%`);
        s.ring.dataset.n = ar(s.stock);
        s.label.classList.toggle("empty", s.stock === 0);
      }
    }
  }

  private syncTray(w: World) {
    const tray = w.waiter.tray!;
    for (const item of w.trayItems) {
      tray.remove(item);
      disposeTree(item);
    }
    const spots =
      this.tray.length === 1
        ? [[0, 0]]
        : this.tray.length === 2
          ? [
              [-0.15, 0],
              [0.15, 0],
            ]
          : [
              [-0.15, 0.08],
              [0.15, 0.08],
              [0, -0.16],
            ];
    w.trayItems = this.tray.map((id, i) => {
      const d = buildDish(id);
      d.position.set(spots[i][0], 0.02, spots[i][1]);
      d.scale.setScalar(this.tray.length === 1 ? 0.72 : 0.52);
      tray.add(d);
      return d;
    });
  }

  // ------------------------------------------------------------------ focus, end

  private updateFocus(w: World) {
    let best: Target | null = null;
    let bestScore = Infinity;
    for (const s of w.stations) {
      if (s.locked) continue;
      const score = dist(w.pos, s.slot.front) / 0.95;
      if (score < 1 && score < bestScore) {
        bestScore = score;
        best = { kind: "station", s };
      }
    }
    for (const t of w.tables) {
      if (t.state === "free") continue;
      const score = (dist(w.pos, t.pos) - 1.1) / 0.7;
      if (score < 1 && score < bestScore) {
        bestScore = score;
        best = { kind: "table", t };
      }
    }
    this.focus = best;

    const ring = w.focusRing;
    ring.visible = !!best;
    this.prompt = null;
    if (!best) return;
    const pulse = 1 + Math.sin(this.time * 6) * 0.04;
    if (best.kind === "station") {
      const s = best.s;
      ring.position.set(s.slot.front.x, 0.032, s.slot.front.z);
      ring.scale.setScalar(0.55 * pulse);
      const name = DISHES[s.dish].name;
      this.prompt = s.stock > 0 ? `خذ ${name}` : `${name} على النار…`;
    } else {
      const t = best.t;
      ring.position.set(t.pos.x, 0.032, t.pos.z);
      ring.scale.setScalar(1.28 * pulse);
      if (t.state === "coins") this.prompt = `اجمع الحساب: ${money(t.bill + t.tip)}`;
      else if (t.state === "waiting") {
        const wanted = t.order.filter((o) => !o.done);
        this.prompt = wanted.some((o) => this.tray.includes(o.dish))
          ? "قدّم الطلب"
          : `طلبهم: ${wanted.map((o) => DISHES[o.dish].name).join(" و ")}`;
      } else if (t.state === "eating") this.prompt = "بالعافية…";
      else this.prompt = "زبائن جدد";
    }
  }

  private checkEnd(w: World, dt: number) {
    if (this.endTimer >= 0) {
      this.endTimer -= dt;
      if (this.endTimer < 0) {
        if (this.hearts <= 0) this.lose();
        else this.win();
      }
      return;
    }
    if (this.hearts <= 0) this.endTimer = 0.9;
    else if (this.served >= this.level.quota && w.tables.every((t) => t.state === "free")) this.endTimer = 1.1;
  }

  private win() {
    const bonus = this.hearts * 1000 + this.level.n * 500;
    this.score += bonus;
    this.stats = { served: this.served, lost: this.lost, tips: this.tips, earned: this.earned, bonus, stars: this.hearts };
    this.phase = "won";
    this.prompt = null;
    this.audio.stopMusic();
    this.audio.sfx("win");
    this.best = Math.max(this.best, this.score);
    writeSave({ best: this.best, nextLevel: this.level.n + 1, score: this.score });
  }

  private lose() {
    this.stats = { served: this.served, lost: this.lost, tips: this.tips, earned: this.earned, bonus: 0, stars: 0 };
    this.phase = "lost";
    this.prompt = null;
    this.audio.stopMusic();
    this.audio.sfx("lose");
    this.rememberBest();
  }

  private rememberBest() {
    const save = loadSave();
    this.best = Math.max(this.best, save.best, this.score);
    writeSave({ ...save, best: this.best });
  }

  // ------------------------------------------------------------------ feedback

  private say(text: string) {
    this.toast = text;
    this.toastId++;
  }

  private floatText(w: World, p: Vec, text: string, kind: "good" | "bad" | "coin" | "love", image?: string) {
    const el = document.createElement("div");
    el.className = `float ${kind}`;
    const span = document.createElement("span");
    span.textContent = text;
    if (image) {
      const img = document.createElement("img");
      img.src = image;
      img.alt = "";
      span.prepend(img);
    }
    el.appendChild(span);
    const obj = new CSS2DObject(el);
    obj.position.set(p.x, 1.15, p.z);
    w.root.add(obj);
    w.floats.push({ obj, ttl: 1.25 });
  }

  private emit() {
    const state: HudState = {
      phase: this.phase,
      level: this.level.n,
      score: this.score,
      best: Math.max(this.best, this.score),
      hearts: this.hearts,
      served: this.served,
      quota: this.level.quota,
      tray: [...this.tray],
      capacity: this.level.capacity,
      combo: this.playTime - this.lastServe < 8 ? this.combo : 0,
      prompt: this.phase === "playing" ? this.prompt : null,
      toastId: this.toastId,
      toast: this.toast,
      muted: this.audio.muted,
      stats: this.stats,
    };
    const key = JSON.stringify(state);
    if (key !== this.lastHud) {
      this.lastHud = key;
      this.onHud(state);
    }
  }
}
