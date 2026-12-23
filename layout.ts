export interface Vec {
  x: number;
  z: number;
}

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface StationSlot {
  x: number;
  z: number;
  rot: number;
  front: Vec;
  scale: number;
}

export interface Layout {
  portrait: boolean;
  W: number;
  D: number;
  /** Indexed like STATION_ORDER */
  stations: StationSlot[];
  tables: Vec[];
  doorZ: number;
  bounds: Rect;
  blocks: Rect[];
}

function landscape(): Layout {
  const W = 14;
  const D = 10;
  const stations = Array.from({ length: 7 }, (_, i) => {
    const x = -5.7 + i * 1.9;
    return { x, z: -4.2, rot: 0, front: { x, z: -3.2 }, scale: 1 };
  });
  const tables: Vec[] = [
    { x: -1.6, z: -0.45 },
    { x: 1.6, z: -0.45 },
    { x: -1.6, z: 2.75 },
    { x: 1.6, z: 2.75 },
    { x: -4.8, z: -0.45 },
    { x: 4.8, z: -0.45 },
    { x: -4.8, z: 2.75 },
    { x: 4.8, z: 2.75 },
  ];
  return {
    portrait: false,
    W,
    D,
    stations,
    tables,
    doorZ: 1.15,
    bounds: { minX: -6.6, maxX: 6.6, minZ: -3.35, maxZ: 4.65 },
    blocks: [{ minX: -7, maxX: 7, minZ: -5, maxZ: -3.65 }],
  };
}

function portrait(): Layout {
  const W = 9;
  const D = 13;
  // five slightly narrower counters on the back wall, one on each side
  const back = (x: number): StationSlot => ({ x, z: -5.75, rot: 0, front: { x, z: -4.75 }, scale: 0.86 });
  const stations: StationSlot[] = [
    { x: -3.75, z: -3.25, rot: Math.PI / 2, front: { x: -2.75, z: -3.25 }, scale: 1 },
    back(-3.32),
    back(-1.66),
    back(0),
    back(1.66),
    back(3.32),
    { x: 3.75, z: -3.25, rot: -Math.PI / 2, front: { x: 2.75, z: -3.25 }, scale: 1 },
  ];
  const tables: Vec[] = [
    { x: -2.2, z: -0.95 },
    { x: 2.2, z: -0.95 },
    { x: -2.2, z: 2.1 },
    { x: 2.2, z: 2.1 },
    { x: -2.2, z: 5.15 },
    { x: 2.2, z: 5.15 },
  ];
  return {
    portrait: true,
    W,
    D,
    stations,
    tables,
    doorZ: 3.6,
    bounds: { minX: -4.15, maxX: 4.15, minZ: -4.9, maxZ: 6.2 },
    blocks: [
      { minX: -4.5, maxX: 4.5, minZ: -6.5, maxZ: -5.2 },
      { minX: -4.5, maxX: -3.2, minZ: -4.15, maxZ: -2.35 },
      { minX: 3.2, maxX: 4.5, minZ: -4.15, maxZ: -2.35 },
    ],
  };
}

export const makeLayout = (isPortrait: boolean) => (isPortrait ? portrait() : landscape());
