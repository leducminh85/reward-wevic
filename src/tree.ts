/** Sinh cây mai cổ thụ: thân, cành, vị trí hoa và chỗ treo bao. */
import { canvas, rng, TAU, type Ctx } from './art.ts';

export const TREE_W = 1920;
export const TREE_H = 1080;
export type Pt = { x: number; y: number; r: number; b: number };
type Branch = { pts: Pt[]; depth: number };
export type Bloom = { x: number; y: number; size: number; rot: number; kind: number; tint: number; birth: number; back: boolean };
export type Tree = { branches: Branch[]; blooms: Bloom[]; anchors: Pt[] };

type Knot = [number, number, number];

function spline(k: Knot[], birth: number, speed: number, rand: () => number, wob: number): Pt[] {
  const out: Pt[] = [];
  let b = birth;
  const ph = rand() * 9;
  for (let i = 0; i < k.length - 1; i++) {
    const p0 = k[Math.max(0, i - 1)], p1 = k[i], p2 = k[i + 1], p3 = k[Math.min(k.length - 1, i + 2)];
    const n = Math.max(3, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 5));
    for (let j = i ? 1 : 0; j <= n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      const f = (a: number) =>
        0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3);
      const s = out.length * 0.11 + ph;
      const w = wob * Math.min(1, out.length / 12);
      const p = { x: f(0) + Math.sin(s) * w, y: f(1) + Math.cos(s * 1.27) * w, r: Math.max(1, p1[2] + (p2[2] - p1[2]) * t), b };
      const q = out[out.length - 1];
      if (q) p.b = b = q.b + Math.hypot(p.x - q.x, p.y - q.y) / speed;
      out.push(p);
    }
  }
  return out;
}

export function growTree(seed = 20270206): Tree {
  const rand = rng(seed);
  const branches: Branch[] = [];
  const SPEED = 1500; // px trên một đơn vị thời gian mọc
  const trunk = spline(
    [[956, 1010, 96], [936, 940, 68], [972, 840, 57], [1004, 760, 51], [972, 680, 45], [958, 610, 37], [980, 540, 20], [996, 470, 5]],
    0, SPEED, rand, 4,
  );
  branches.push({ pts: trunk, depth: 0 });
  for (const [dx, dy, r] of [[-215, 30, 26], [-130, 48, 24], [135, 46, 24], [225, 28, 25]]) {
    const o = Math.sign(dx) * 34;
    branches.push({ pts: spline([[950 + o * 0.6, 925, r * 0.7], [950 + o * 1.7, 968, r], [950 + dx * 0.62, 984 + dy * 0.3, r * 0.6], [950 + dx, 990 + dy, 3]], 0, SPEED, rand, 3), depth: 0 });
  }

  const at = (y: number) => trunk.reduce((a, p) => (Math.abs(p.y - y) < Math.abs(a.y - y) ? p : a));
  const limbs: [number, Knot[]][] = [
    [760, [[830, 706, 29], [650, 704, 23], [470, 640, 16], [300, 662, 8], [222, 640, 3]]],
    [735, [[1140, 690, 29], [1310, 708, 22], [1480, 640, 15], [1640, 664, 8], [1712, 636, 3]]],
    [670, [[830, 566, 26], [660, 520, 20], [490, 430, 13], [330, 428, 7], [236, 372, 3]]],
    [650, [[1110, 560, 26], [1280, 506, 19], [1450, 414, 13], [1610, 420, 7], [1698, 360, 3]]],
    [600, [[872, 460, 22], [760, 350, 16], [610, 262, 11], [470, 238, 6], [372, 176, 3]]],
    [585, [[1070, 440, 22], [1190, 340, 16], [1330, 246, 11], [1470, 226, 6], [1562, 160, 3]]],
    [555, [[946, 430, 21], [1004, 310, 15], [952, 200, 9], [980, 84, 3]]],
    [575, [[900, 400, 15], [850, 270, 10], [760, 170, 6], [690, 92, 3]]],
    [560, [[1050, 390, 15], [1100, 260, 10], [1190, 160, 6], [1262, 88, 3]]],
  ];

  const sprout = (parent: Pt[], depth: number) => {
    let next = depth === 1 ? 20 + rand() * 12 : 5 + rand() * 4;
    let side = rand() < 0.5 ? 1 : -1;
    for (let i = 0; i < parent.length - 3; i++) {
      if (i < next) continue;
      const p = parent[i];
      next = i + (depth === 1 ? 8 : 6) + rand() * 7;
      side = -side;
      const q = parent[Math.min(parent.length - 1, i + 3)];
      const dir = Math.atan2(q.y - p.y, q.x - p.x);
      let a = dir + side * (0.55 + rand() * 0.6);
      const len = (depth === 1 ? 105 + rand() * 115 : 40 + rand() * 55) * (0.6 + 0.4 * (1 - i / parent.length));
      const r0 = Math.max(1.6, Math.min(p.r * 0.55, depth === 1 ? 8 : 3.2));
      const knots: Knot[] = [[p.x, p.y, r0]];
      let x = p.x, y = p.y;
      for (let s = 1; s <= 3; s++) {
        a += (rand() - 0.5) * 0.7 + (-Math.PI / 2 - a > -Math.PI && a < 0 ? 0.08 : -0.04) * side;
        x += (Math.cos(a) * len) / 3;
        y += (Math.sin(a) * len) / 3 - 5;
        knots.push([x, y, r0 * (1 - s * 0.27)]);
      }
      const pts = spline(knots, p.b, SPEED * 0.6, rand, 1.4);
      branches.push({ pts, depth: depth + 1 });
      if (depth < 2) sprout(pts.length > 14 ? pts : [], depth + 1);
    }
  };
  for (const [y, k] of limbs) {
    const s = at(y);
    const pts = spline([[s.x, s.y, k[0][2] * 1.12], ...k], s.b, SPEED, rand, 5);
    branches.push({ pts, depth: 1 });
    sprout(pts, 1);
  }

  const blooms: Bloom[] = [];
  const anchors: Pt[] = [];
  const clump = (x: number, y: number) => Math.sin(x * 0.021 + 1.3) * Math.cos(y * 0.027 + 0.4) + Math.sin(x * 0.009 - y * 0.013);
  const add = (p: Pt, spread: number, back: boolean) => {
    const a = rand() * TAU, d = Math.sqrt(rand()) * spread;
    const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.85 - 3;
    const k = rand();
    const kind = k < 0.2 ? 0 : k < 0.4 ? 1 : k < 0.58 ? 2 : k < 0.7 ? 3 : k < 0.82 ? 4 : k < 0.88 ? 5 : k < 0.93 ? 6 : k < 0.975 ? 7 : 8;
    // sáng ở phía trên trái, ngả cam ở dưới tán
    const lit = Math.min(1, Math.max(0, 0.62 - (y - 420) / 900 + clump(x, y) * 0.24 + (rand() - 0.5) * 0.3));
    const mix = (lo: number, hi: number) => Math.round(lo + (hi - lo) * lit);
    const tint = back ? (mix(120, 205) << 16) | (mix(52, 122) << 8) | mix(18, 44) : (mix(214, 255) << 16) | (mix(140, 255) << 8) | mix(80, 255);
    const size = (kind >= 5 ? 15 + rand() * 9 : 21 + rand() * rand() * 25) * (back ? 0.92 : 1);
    blooms.push({ x, y, size, rot: rand() * TAU, kind, tint, birth: p.b + 0.12 + rand() * 0.55, back });
  };
  for (const { pts, depth } of branches) {
    if (!depth) continue;
    pts.forEach((p, i) => {
      if (depth >= 2 && p.y < 690 && p.x > 250 && p.x < 1670 && p.y > 110) anchors.push(p);
      if (p.r > 9) return;
      const tip = i > pts.length * 0.7;
      if (rand() < (depth === 1 ? 0.55 : tip ? 0.8 : 0.42)) add(p, tip ? 19 : 14, false);
      if (rand() < 0.42) add(p, 40, true);
    });
  }
  blooms.sort((a, b) => a.y - b.y);
  return { branches, blooms, anchors };
}

/** Bản đồ thời điểm mọc: kênh đỏ = lúc điểm ảnh đó xuất hiện. */
export function paintGrowth(t: Tree, scale: number, maxB: number): HTMLCanvasElement {
  const [c, ctx] = canvas(TREE_W * scale, TREE_H * scale);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  for (const { pts } of [...t.branches].sort((a, b) => b.depth - a.depth))
    for (let i = pts.length - 1; i > 0; i--) {
      const v = Math.round(Math.min(1, pts[i].b / maxB) * 240);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.lineWidth = pts[i].r * 2 + 9;
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
  return c;
}

const RAMP = [[24, 9, 10], [58, 26, 19], [101, 55, 34], [158, 98, 54], [232, 170, 92]];
function bark(v: number): string {
  const x = Math.min(0.999, Math.max(0, v)) * (RAMP.length - 1), i = Math.floor(x), f = x - i;
  return `rgb(${RAMP[i].map((c, k) => Math.round(c + (RAMP[i + 1][k] - c) * f)).join()})`;
}

function paintBranch(ctx: Ctx, pts: Pt[], rand: () => number) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [grow, col] of [[3, 'rgba(18,4,6,.55)'], [0, '#2a100e']] as const)
    for (let i = 1; i < pts.length; i++) {
      ctx.strokeStyle = col;
      ctx.lineWidth = pts[i].r * 2 + grow;
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
  const R = Math.max(...pts.map((p) => p.r));
  const strands = Math.min(110, Math.max(3, Math.round(R * 2.1)));
  for (let s = 0; s < strands; s++) {
    let u = ((s + 0.5) / strands) * 2 - 1;
    u *= 0.94;
    const ph = rand() * 9, tone = (rand() - 0.5) * 0.3;
    let i = 1;
    while (i < pts.length - 1) {
      const run = 4 + Math.floor(rand() * 13), j = Math.min(pts.length - 1, i + run);
      const p = pts[i], q = pts[j];
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const nx = -(q.y - p.y) / l, ny = (q.x - p.x) / l;
      const light = u * (nx * -0.62 + ny * -0.78) * 0.62 + Math.sqrt(1 - u * u) * 0.36 + 0.06;
      ctx.strokeStyle = bark(light + tone + (rand() - 0.5) * 0.2);
      ctx.lineWidth = Math.max(0.8, (p.r * 2.5) / strands) * (0.6 + rand() * 0.8);
      ctx.beginPath();
      for (let k = i; k <= j; k++) {
        const a = pts[k], w = u + Math.sin(k * 0.13 + ph) * 0.07;
        ctx.lineTo(a.x + nx * a.r * w, a.y + ny * a.r * w);
      }
      ctx.stroke();
      i = j - (rand() < 0.3 ? 0 : 1);
      if (rand() < 0.12) i += 2;
    }
  }
}

export function paintTree(t: Tree, scale: number): HTMLCanvasElement {
  const [c, ctx] = canvas(TREE_W * scale, TREE_H * scale);
  ctx.scale(scale, scale);
  const rand = rng(5);
  const order = [...t.branches].sort((a, b) => b.depth - a.depth || a.pts.length - b.pts.length);
  for (const b of order) paintBranch(ctx, b.pts, rand);
  // mắt gỗ trên thân
  for (const [x, y, r] of [[952, 890, 17], [1000, 782, 14], [962, 668, 11]]) {
    for (let k = 5; k > 0; k--) {
      ctx.strokeStyle = bark(0.15 + (k % 2) * 0.35);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(x, y, (r * k) / 5, (r * 1.5 * k) / 5, 0.25, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = '#160507';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.34, r * 0.6, 0.25, 0, TAU);
    ctx.fill();
  }
  return c;
}

/** Rải n bao ra khắp tán, xa nhau nhất có thể. */
export function pickAnchors(t: Tree, n: number): { spots: Pt[]; gap: number } {
  const free = t.anchors.filter((p) => !(Math.abs(p.x - 960) < 205 && p.y < 300));
  const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, (a.y - b.y) * 0.82);
  let best: Pt[] = [], gap = 0;
  for (let run = 0; run < 24; run++) {
    const rand = rng(run * 97 + 5);
    const cand = free.filter(() => rand() < 0.35);
    const spots = [cand[Math.floor(rand() * cand.length)]];
    const d = cand.map((p) => dist(p, spots[0]));
    let min = Infinity;
    while (spots.length < n) {
      let k = 0;
      for (let i = 1; i < d.length; i++) if (d[i] > d[k]) k = i;
      min = Math.min(min, d[k]);
      spots.push(cand[k]);
      cand.forEach((p, i) => (d[i] = Math.min(d[i], dist(p, cand[k]))));
    }
    if (min > gap || !best.length) {
      gap = min;
      best = spots;
    }
  }
  return { spots: best.sort((a, b) => a.y - b.y), gap: Number.isFinite(gap) ? gap : 200 };
}
