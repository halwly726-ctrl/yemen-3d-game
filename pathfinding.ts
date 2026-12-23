import type { Rect, Vec } from "./layout";

/** Small grid A* used for tap-to-move and for customers walking to their seats. */
export class NavGrid {
  private cols: number;
  private rows: number;
  private blocked: Uint8Array;
  private b: Rect;
  private cell: number;

  constructor(bounds: Rect, cell: number, isBlocked: (x: number, z: number) => boolean) {
    this.b = bounds;
    this.cell = cell;
    this.cols = Math.floor((bounds.maxX - bounds.minX) / cell) + 1;
    this.rows = Math.floor((bounds.maxZ - bounds.minZ) / cell) + 1;
    this.blocked = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const p = this.point(c, r);
        this.blocked[r * this.cols + c] = isBlocked(p.x, p.z) ? 1 : 0;
      }
    }
  }

  private point(c: number, r: number): Vec {
    return { x: this.b.minX + c * this.cell, z: this.b.minZ + r * this.cell };
  }

  private free(c: number, r: number) {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows && !this.blocked[r * this.cols + c];
  }

  private nearestFree(p: Vec): [number, number] | null {
    const c0 = Math.max(0, Math.min(this.cols - 1, Math.round((p.x - this.b.minX) / this.cell)));
    const r0 = Math.max(0, Math.min(this.rows - 1, Math.round((p.z - this.b.minZ) / this.cell)));
    if (this.free(c0, r0)) return [c0, r0];
    for (let ring = 1; ring < 14; ring++) {
      let best: [number, number] | null = null;
      let bestD = Infinity;
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring || !this.free(c0 + dc, r0 + dr)) continue;
          const q = this.point(c0 + dc, r0 + dr);
          const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = [c0 + dc, r0 + dr];
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  private lineClear(a: Vec, b: Vec) {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(len / (this.cell * 0.4));
    for (let i = 0; i <= steps; i++) {
      const t = i / Math.max(1, steps);
      const c = Math.round((a.x + (b.x - a.x) * t - this.b.minX) / this.cell);
      const r = Math.round((a.z + (b.z - a.z) * t - this.b.minZ) / this.cell);
      if (!this.free(c, r)) return false;
    }
    return true;
  }

  /** Returns waypoints from `from` to (near) `to`, excluding the start point. */
  find(from: Vec, to: Vec): Vec[] {
    const s = this.nearestFree(from);
    const g = this.nearestFree(to);
    if (!s || !g) return [];
    const n = this.cols * this.rows;
    const gScore = new Float32Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const start = s[1] * this.cols + s[0];
    const goal = g[1] * this.cols + g[0];
    const h = (i: number) => {
      const dx = Math.abs((i % this.cols) - g[0]);
      const dz = Math.abs(Math.floor(i / this.cols) - g[1]);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };

    const heap: [number, number][] = [];
    const push = (f: number, i: number) => {
      heap.push([f, i]);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heap[p][0] <= heap[k][0]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top;
    };

    gScore[start] = 0;
    push(h(start), start);
    while (heap.length) {
      const [, cur] = pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cc = cur % this.cols;
      const cr = Math.floor(cur / this.cols);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if ((!dr && !dc) || !this.free(cc + dc, cr + dr)) continue;
          if (dr && dc && (!this.free(cc + dc, cr) || !this.free(cc, cr + dr))) continue;
          const ni = (cr + dr) * this.cols + cc + dc;
          const cost = gScore[cur] + (dr && dc ? 1.414 : 1);
          if (cost < gScore[ni]) {
            gScore[ni] = cost;
            came[ni] = cur;
            push(cost + h(ni), ni);
          }
        }
      }
    }
    if (goal !== start && came[goal] < 0) return [];

    const raw: Vec[] = [];
    for (let i = goal; i !== start && i >= 0; i = came[i]) raw.push(this.point(i % this.cols, Math.floor(i / this.cols)));
    raw.reverse();
    // replace the last grid point with the exact target when it is reachable
    const gp = this.point(g[0], g[1]);
    if (Math.hypot(gp.x - to.x, gp.z - to.z) <= this.cell) raw.push({ x: to.x, z: to.z });

    // string-pulling
    const out: Vec[] = [];
    let anchor = from;
    let i = 0;
    while (i < raw.length) {
      let j = raw.length - 1;
      while (j > i && !this.lineClear(anchor, raw[j])) j--;
      out.push(raw[j]);
      anchor = raw[j];
      i = j + 1;
    }
    return out;
  }
}
