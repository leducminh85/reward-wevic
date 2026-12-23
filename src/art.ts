/** Toàn bộ hình vẽ bằng canvas: không cần ảnh ngoài, chạy được khi mất mạng. */
import { BAGS } from './names.ts';

export type Ctx = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;

export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return [c, c.getContext('2d')!];
}

export function gold(ctx: Ctx, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#fff2b4');
  g.addColorStop(0.28, '#f0bd48');
  g.addColorStop(0.55, '#b87a1e');
  g.addColorStop(0.78, '#ffdf86');
  g.addColorStop(1, '#c98a28');
  return g;
}

/* ───────── Hoa mai ───────── */

function petalPath(ctx: Ctx, r: number, wob: number) {
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.08);
  ctx.bezierCurveTo(-r * 0.3, -r * 0.3, -r * (0.56 + wob * 0.05), -r * 0.62, -r * 0.33, -r * 0.92);
  ctx.quadraticCurveTo(-r * 0.16, -r * (1.05 + wob * 0.04), 0, -r * 0.95);
  ctx.quadraticCurveTo(r * 0.18, -r * (1.06 - wob * 0.04), r * 0.34, -r * 0.9);
  ctx.bezierCurveTo(r * (0.56 - wob * 0.05), -r * 0.6, r * 0.3, -r * 0.3, 0, -r * 0.08);
  ctx.closePath();
}

export function drawBlossom(ctx: Ctx, cx: number, cy: number, r: number, seed = 1, squash = 1, tilt = 0) {
  const rand = rng(seed);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.scale(1, squash);
  const start = rand() * TAU;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate(start + (i * TAU) / 5 + (rand() - 0.5) * 0.14);
    petalPath(ctx, r * (0.95 + rand() * 0.08), rand() * 2 - 1);
    const g = ctx.createRadialGradient(0, 0, r * 0.08, 0, -r * 0.35, r * 0.85);
    g.addColorStop(0, '#e88a06');
    g.addColorStop(0.3, '#ffbf10');
    g.addColorStop(0.7, '#ffd92e');
    g.addColorStop(1, '#fff08a');
    ctx.shadowColor = 'rgba(110,40,0,.55)';
    ctx.shadowBlur = r * 0.12;
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(205,110,0,.34)';
    ctx.lineWidth = r * 0.018;
    for (const k of [-0.2, -0.07, 0.07, 0.2]) {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.18);
      ctx.quadraticCurveTo(k * r * 0.9, -r * 0.5, k * r * 1.2, -r * 0.82);
      ctx.stroke();
    }
    ctx.restore();
  }
  // nhuỵ
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU + rand() * 0.25;
    const d = r * (0.2 + rand() * 0.14);
    ctx.strokeStyle = '#d9670a';
    ctx.lineWidth = r * 0.022;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    ctx.stroke();
    ctx.fillStyle = i % 3 ? '#c2410c' : '#ffcf5a';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.04, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#a3b52a';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.075, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawBud(ctx: Ctx, cx: number, cy: number, r: number, open: number) {
  ctx.save();
  ctx.translate(cx, cy);
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#fff08a');
  g.addColorStop(0.55, '#fdc31c');
  g.addColorStop(1, '#8fa02c');
  ctx.fillStyle = g;
  for (const s of [-1, 1, 0]) {
    ctx.save();
    ctx.rotate(s * 0.42 * open);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.7);
    ctx.bezierCurveTo(-r * 0.7, r * 0.2, -r * 0.4, -r * 0.6, 0, -r * 0.85);
    ctx.bezierCurveTo(r * 0.4, -r * 0.6, r * 0.7, r * 0.2, 0, r * 0.7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(170,90,0,.4)';
    ctx.lineWidth = r * 0.04;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#6d7f22';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.6, r * 0.24, r * 0.26, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawLeaf(ctx: Ctx, cx: number, cy: number, r: number, c0: string, c1: string) {
  ctx.save();
  ctx.translate(cx, cy);
  const g = ctx.createLinearGradient(-r * 0.4, 0, r * 0.4, 0);
  g.addColorStop(0, c0);
  g.addColorStop(1, c1);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.9);
  ctx.bezierCurveTo(-r * 0.55, r * 0.3, -r * 0.4, -r * 0.5, 0, -r * 0.95);
  ctx.bezierCurveTo(r * 0.4, -r * 0.5, r * 0.55, r * 0.3, 0, r * 0.9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,140,.5)';
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.9);
  ctx.lineTo(0, -r * 0.8);
  ctx.stroke();
  ctx.restore();
}

function drawPetal(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.translate(cx, cy + r * 0.5);
  petalPath(ctx, r, 0.4);
  const g = ctx.createLinearGradient(0, 0, 0, -r);
  g.addColorStop(0, '#f59e0b');
  g.addColorStop(1, '#fff08a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

/** Atlas: 0-2 hoa chính diện, 3-4 hoa nghiêng, 5 hé nở, 6 nụ, 7-8 lá, 9 cánh rời, 10 đốm sáng, 11 sao lấp lánh. */
export const CELL = 128;
export function blossomAtlas(): HTMLCanvasElement {
  const [c, ctx] = canvas(CELL * 4, CELL * 3);
  const at = (i: number): [number, number] => [(i % 4) * CELL + CELL / 2, Math.floor(i / 4) * CELL + CELL / 2];
  const R = CELL * 0.44;
  [11, 27, 43].forEach((s, i) => drawBlossom(ctx, ...at(i), R, s));
  drawBlossom(ctx, ...at(3), R, 58, 0.62, 0.5);
  drawBlossom(ctx, ...at(4), R, 73, 0.72, -0.7);
  drawBud(ctx, ...at(5), R * 0.85, 1);
  drawBud(ctx, ...at(6), R * 0.62, 0.2);
  drawLeaf(ctx, ...at(7), R * 0.9, '#5d8a2a', '#a9c64a');
  drawLeaf(ctx, ...at(8), R * 0.8, '#8a3b1c', '#d8783a');
  drawPetal(ctx, ...at(9), R * 0.85);
  const [dx, dy] = at(10);
  const g = ctx.createRadialGradient(dx, dy, 0, dx, dy, CELL * 0.48);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,.65)');
  g.addColorStop(0.45, 'rgba(255,255,255,.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(dx - 64, dy - 64, CELL, CELL);
  const [sx, sy] = at(11);
  star4(ctx, sx, sy, CELL * 0.47);
  return c;
}

export function star4(ctx: Ctx, x: number, y: number, r: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4;
    const b = a + TAU / 8;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.lineTo(x + Math.cos(b) * r * 0.09, y + Math.sin(b) * r * 0.09);
  }
  ctx.fill();
}

/* ───────── Mặt trống đồng Đông Sơn ───────── */

function lacBird(ctx: Ctx, s: number) {
  ctx.beginPath();
  ctx.moveTo(-62 * s, -3 * s); // mỏ dài
  ctx.lineTo(-26 * s, -11 * s);
  ctx.quadraticCurveTo(-14 * s, -26 * s, 4 * s, -24 * s); // mào
  ctx.quadraticCurveTo(-8 * s, -16 * s, -10 * s, -8 * s);
  ctx.lineTo(0, -7 * s);
  ctx.lineTo(26 * s, -40 * s); // cánh trên
  ctx.lineTo(27 * s, -7 * s);
  ctx.lineTo(74 * s, -13 * s); // đuôi
  ctx.lineTo(66 * s, 0);
  ctx.lineTo(74 * s, 11 * s);
  ctx.lineTo(27 * s, 6 * s);
  ctx.lineTo(22 * s, 34 * s); // cánh dưới
  ctx.lineTo(0, 6 * s);
  ctx.quadraticCurveTo(-18 * s, 5 * s, -28 * s, -3 * s);
  ctx.closePath();
}

/** Ba vòng tách rời để xoay ngược chiều nhau. */
export function drumRings(size: number): HTMLCanvasElement[] {
  const make = (paint: (ctx: Ctx, R: number) => void) => {
    const [c, ctx] = canvas(size, size);
    ctx.translate(size / 2, size / 2);
    ctx.strokeStyle = ctx.fillStyle = gold(ctx, -size / 2, -size / 2, size / 2, size / 2);
    paint(ctx, size / 2 - 4);
    return c;
  };
  const ring = (ctx: Ctx, r: number, w: number) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
  };
  const dots = (ctx: Ctx, r: number, n: number, d: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, d, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, d * 0.3, 0, TAU);
      ctx.fill();
    }
  };
  const teeth = (ctx: Ctx, r0: number, r1: number, n: number) => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, w = TAU / n / 2;
      ctx.moveTo(Math.cos(a - w) * r0, Math.sin(a - w) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a + w) * r0, Math.sin(a + w) * r0);
    }
    ctx.fill();
  };
  return [
    make((ctx, R) => {
      ring(ctx, R * 0.99, 5);
      teeth(ctx, R * 0.97, R * 0.925, 120);
      ring(ctx, R * 0.915, 2);
      dots(ctx, R * 0.885, 100, R * 0.017);
      ring(ctx, R * 0.855, 3);
      for (let i = 0; i < 18; i++) {
        ctx.save();
        ctx.rotate((i / 18) * TAU);
        ctx.translate(0, -R * 0.765);
        lacBird(ctx, (R / 640) * 1.32);
        ctx.fill();
        ctx.restore();
      }
      ring(ctx, R * 0.67, 3);
    }),
    make((ctx, R) => {
      dots(ctx, R * 0.64, 72, R * 0.017);
      ring(ctx, R * 0.612, 2);
      for (let i = 0; i < 40; i++) {
        // hoa văn chữ S
        ctx.save();
        ctx.rotate((i / 40) * TAU);
        ctx.translate(0, -R * 0.56);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-R * 0.016, 0, R * 0.018, 0.4, TAU * 0.8);
        ctx.arc(R * 0.018, 0, R * 0.018, Math.PI + 0.4, Math.PI + TAU * 0.8);
        ctx.stroke();
        ctx.restore();
      }
      ring(ctx, R * 0.51, 2);
      teeth(ctx, R * 0.5, R * 0.45, 72);
      ring(ctx, R * 0.44, 4);
    }),
    make((ctx, R) => {
      const n = 14;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU - Math.PI / 2, w = TAU / n / 2;
        ctx.lineTo(Math.cos(a) * R * 0.4, Math.sin(a) * R * 0.4);
        ctx.lineTo(Math.cos(a + w) * R * 0.15, Math.sin(a + w) * R * 0.15);
      }
      ctx.closePath();
      ctx.fill();
      ring(ctx, R * 0.42, 2);
      ctx.lineWidth = 2;
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * TAU - Math.PI / 2;
        for (const k of [0.27, 0.31, 0.35]) {
          ctx.beginPath();
          ctx.arc(Math.cos(a) * R * k, Math.sin(a) * R * k, R * (k - 0.22) * 0.32, a - 1.9, a + 1.9, true);
          ctx.stroke();
        }
      }
    }),
  ];
}

/* ───────── Nền trời, núi, mái đình, mây ───────── */

/** 'red': hoàng hôn son đỏ lúc mở màn. 'night': đêm chàm lục làm nền cho cây mai. */
export type Mood = 'red' | 'night';
const PAL = {
  red: {
    sky: ['#1d0408', '#560a11', '#a01319', '#cf3a1f', '#f08a35'],
    halo: ['rgba(255,160,60,.55)', 'rgba(225,65,28,.3)', 'rgba(120,10,15,0)'],
    hills: [['#a5281f', '#cf5a2a'], ['#741420', '#a8301f'], ['#3f0a14', '#74191a']],
    temple: '#2b0710',
    cloud: ['#a32019', '#5f0d14'],
    ground: ['#5e1f12', '#34090d', '#130307'],
    mound: ['#5a2012', '#2b080c', 'rgba(20,4,8,0)'],
    grass: '#6b2a14',
  },
  night: {
    sky: ['#040a18', '#08192e', '#0d3447', '#1c5a62', '#5f8a72'],
    halo: ['rgba(70,160,165,.5)', 'rgba(30,105,125,.32)', 'rgba(8,30,50,0)'],
    hills: [['#1b5560', '#2f7272'], ['#103c4b', '#1d5a62'], ['#08202f', '#123f4b']],
    temple: '#071521',
    cloud: ['#17505b', '#0b2c3c'],
    ground: ['#2c3420', '#121c1c', '#050b14'],
    mound: ['#2b341f', '#101a1b', 'rgba(5,11,20,0)'],
    grass: '#3d5429',
  },
} as const;

export const SKY_W = 1600;
export const SKY_H = 900;
export function sky(mood: Mood): HTMLCanvasElement {
  const P = PAL[mood];
  const W = SKY_W, H = SKY_H;
  const [c, ctx] = canvas(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, P.sky[0]);
  g.addColorStop(0.3, P.sky[1]);
  g.addColorStop(0.62, P.sky[2]);
  g.addColorStop(0.84, P.sky[3]);
  g.addColorStop(1, P.sky[4]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const h = ctx.createRadialGradient(W / 2, H * 0.45, 30, W / 2, H * 0.45, W * 0.46);
  h.addColorStop(0, P.halo[0]);
  h.addColorStop(0.45, P.halo[1]);
  h.addColorStop(1, P.halo[2]);
  ctx.fillStyle = h;
  ctx.fillRect(0, 0, W, H);
  // vàng quỳ dát vụn như tranh sơn mài
  const r = rng(9);
  for (let i = 0; i < 900; i++) {
    const x = r() * W, y = Math.pow(r(), 1.5) * H * 0.9, s = 0.5 + r() * r() * 3;
    ctx.fillStyle = `rgba(255,${190 + r() * 50},${90 + r() * 60},${0.1 + r() * 0.4})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + s * r() * 2, y + s * r());
    ctx.lineTo(x + s * r(), y + s * 1.6 * r());
    ctx.fill();
  }
  return c;
}

function roof(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x - w * 0.6, y - h * 0.22); // đầu đao cong vút
  ctx.quadraticCurveTo(x - w * 0.5, y + h * 0.02, x - w * 0.36, y - h * 0.12);
  ctx.quadraticCurveTo(x - w * 0.26, y - h * 0.6, x - w * 0.24, y - h);
  ctx.lineTo(x + w * 0.24, y - h);
  ctx.quadraticCurveTo(x + w * 0.26, y - h * 0.6, x + w * 0.36, y - h * 0.12);
  ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.02, x + w * 0.6, y - h * 0.22);
  ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.3, x + w * 0.4, y + h * 0.14);
  ctx.lineTo(x - w * 0.4, y + h * 0.14);
  ctx.quadraticCurveTo(x - w * 0.5, y + h * 0.3, x - w * 0.6, y - h * 0.22);
  ctx.fill();
}

function temple(ctx: Ctx, x: number, y: number, s: number, body: string) {
  ctx.fillStyle = body;
  ctx.fillRect(x - 78 * s, y - 62 * s, 156 * s, 64 * s);
  ctx.fillStyle = '#a8742a';
  roof(ctx, x, y - 60 * s, 210 * s, 44 * s);
  ctx.fillStyle = body;
  ctx.fillRect(x - 40 * s, y - 134 * s, 80 * s, 32 * s);
  ctx.fillStyle = '#bb8433';
  roof(ctx, x, y - 130 * s, 120 * s, 34 * s);
  ctx.save();
  ctx.shadowColor = '#ff9d2e';
  ctx.shadowBlur = 16 * s;
  ctx.fillStyle = '#ffc45a';
  for (const k of [-52, -18, 18, 52]) ctx.fillRect(x + (k - 9) * s, y - 40 * s, 18 * s, 38 * s);
  for (const k of [-18, 18]) ctx.fillRect(x + (k - 7) * s, y - 122 * s, 14 * s, 15 * s);
  ctx.restore();
}

/** Dãy núi, trải rộng hơn khung 1920 để màn siêu rộng không hở. */
export function mountains(W: number, H: number, layer: 0 | 1 | 2, mood: Mood): HTMLCanvasElement {
  const [c, ctx] = canvas(W, H);
  const r = rng(31 + layer * 17);
  const col = PAL[mood].hills[layer];
  const base = [150, 105, 58][layer], amp = [120, 85, 38][layer];
  const p = [r() * 9, r() * 9, r() * 9];
  const g = ctx.createLinearGradient(0, H - base - amp, 0, H);
  g.addColorStop(0, col[0]);
  g.addColorStop(1, col[1]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, H);
  const top = (x: number) => {
    const u = x / W;
    const edge = 0.45 + Math.pow(Math.abs(u - 0.5) * 2, 1.2) * 0.9;
    const n = Math.pow(Math.abs(Math.sin(u * 13 + p[0])), 1.6) * 0.75 + Math.abs(Math.sin(u * 31 + p[1])) * 0.3 + Math.sin(u * 97 + p[2]) * 0.05 + Math.sin(u * 231) * 0.02;
    return H - base - amp * n * edge;
  };
  for (let x = 0; x <= W; x += 6) ctx.lineTo(x, top(x));
  ctx.lineTo(W, H);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,90,.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 6) ctx.lineTo(x, top(x));
  ctx.stroke();
  if (layer === 2) {
    temple(ctx, W / 2 - 610, H - 48, 1.15, PAL[mood].temple);
    temple(ctx, W / 2 + 640, H - 48, 0.92, PAL[mood].temple);
  }
  return c;
}

/** Mây cuộn vẽ nét vàng kiểu tranh dân gian. */
export function cloud(seed: number, mood: Mood): HTMLCanvasElement {
  const W = 560, H = 190;
  const [c, ctx] = canvas(W, H);
  const r = rng(seed);
  const puffs: [number, number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    const rad = 26 + Math.sin(u * Math.PI) * 44 + r() * 12;
    puffs.push([50 + u * 460, H - 34 - Math.sin(u * Math.PI) * 34 - r() * 8, rad]);
  }
  puffs.sort((a, b) => a[1] - b[1]);
  ctx.beginPath();
  ctx.rect(0, 0, W, H - 26);
  ctx.clip();
  for (const [x, y, rad] of puffs) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, PAL[mood].cloud[0]);
    g.addColorStop(1, PAL[mood].cloud[1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = gold(ctx, x - rad, y - rad, x + rad, y + rad);
    for (let k = 0; k < 4; k++) {
      ctx.lineWidth = k ? 1.6 : 3;
      ctx.beginPath();
      ctx.arc(x, y, rad * (1 - k * 0.24), 0, TAU);
      ctx.stroke();
    }
  }
  return c;
}

export function ground(W: number, H: number, mood: Mood): HTMLCanvasElement {
  const [c, ctx] = canvas(W, H);
  const mid = W / 2;
  const y = (x: number) => 70 - 46 * Math.exp(-(((x - mid) / 430) ** 2)) + 10 * Math.sin(x * 0.004) + 3 * Math.sin(x * 0.021);
  const path = () => {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) ctx.lineTo(x, y(x));
  };
  path();
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  const g = ctx.createLinearGradient(0, 20, 0, H);
  g.addColorStop(0, PAL[mood].ground[0]);
  g.addColorStop(0.3, PAL[mood].ground[1]);
  g.addColorStop(1, PAL[mood].ground[2]);
  ctx.fillStyle = g;
  ctx.fill();
  path();
  ctx.strokeStyle = 'rgba(255,190,80,.75)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // cỏ và cánh mai rụng
  const r = rng(77);
  for (let i = 0; i < 1500; i++) {
    const x = r() * W, h = 6 + r() * 15;
    ctx.strokeStyle = r() < 0.3 ? 'rgba(235,165,60,.55)' : PAL[mood].grass;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y(x) + 5);
    ctx.quadraticCurveTo(x + 2, y(x) - h * 0.5, x + (r() - 0.5) * 16, y(x) - h);
    ctx.stroke();
  }
  for (let i = 0; i < 700; i++) {
    const x = mid + (r() + r() + r() - 1.5) * 1100;
    const py = y(x) + 4 + r() * r() * 90;
    ctx.save();
    ctx.translate(x, py);
    ctx.rotate(r() * TAU);
    ctx.scale(1, 0.5);
    ctx.globalAlpha = 0.5 + r() * 0.5;
    drawPetal(ctx, 0, 0, 6 + r() * 7);
    ctx.restore();
  }
  return c;
}

/** Ụ đất phủ cỏ và cánh mai, che chỗ thân cây cắm xuống. */
export function mound(mood: Mood): HTMLCanvasElement {
  const W = 760, H = 150;
  const [c, ctx] = canvas(W, H);
  const r = rng(3);
  const y = (x: number) => H - 14 - 78 * Math.pow(Math.max(0, Math.sin((x / W) * Math.PI)), 0.8) + Math.sin(x * 0.05) * 3;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 5) ctx.lineTo(x, y(x));
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  const g = ctx.createLinearGradient(0, 40, 0, H);
  g.addColorStop(0, PAL[mood].mound[0]);
  g.addColorStop(0.6, PAL[mood].mound[1]);
  g.addColorStop(1, PAL[mood].mound[2]);
  ctx.fillStyle = g;
  ctx.fill();
  for (let i = 0; i < 420; i++) {
    const x = r() * W, h = 8 + r() * 20;
    ctx.strokeStyle = r() < 0.35 ? 'rgba(240,170,64,.7)' : PAL[mood].grass;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(x, y(x) + 6);
    ctx.quadraticCurveTo(x + 2, y(x) - h * 0.5, x + (r() - 0.5) * 18, y(x) - h);
    ctx.stroke();
  }
  for (let i = 0; i < 190; i++) {
    const x = W * (0.12 + r() * 0.76);
    ctx.save();
    ctx.translate(x, y(x) + 3 + r() * r() * 60);
    ctx.rotate(r() * TAU);
    ctx.scale(1, 0.55);
    if (i % 9) drawPetal(ctx, 0, 0, 8 + r() * 8);
    else drawBlossom(ctx, 0, 0, 14 + r() * 5, 11 + i);
    ctx.restore();
  }
  return c;
}

/* ───────── Đồ Tết ───────── */

export function lantern(): HTMLCanvasElement {
  const [c, ctx] = canvas(240, 400);
  ctx.translate(120, 0);
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 50);
  ctx.stroke();
  const body = ctx.createRadialGradient(0, 140, 8, 0, 140, 108);
  body.addColorStop(0, '#fff0a8');
  body.addColorStop(0.25, '#ffb03a');
  body.addColorStop(0.62, '#ea2a1c');
  body.addColorStop(1, '#9c0d14');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 140, 104, 80, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,100,.75)';
  ctx.lineWidth = 2;
  for (const k of [0, 0.32, 0.6, 0.84, 1]) {
    ctx.beginPath();
    ctx.ellipse(0, 140, 104 * k, 80, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.font = '700 76px Charm';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7a0a0f';
  ctx.fillText('Tết', 0, 140);
  ctx.fillStyle = gold(ctx, -50, 50, 50, 80);
  ctx.fillRect(-46, 52, 92, 18);
  ctx.fillRect(-46, 210, 92, 18);
  for (let i = -9; i <= 9; i++) {
    ctx.strokeStyle = i % 2 ? '#e3262b' : '#f5b942';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(i * 3.4, 228);
    ctx.quadraticCurveTo(i * 4.6, 300, i * 4, 370 - Math.abs(i) * 3);
    ctx.stroke();
  }
  ctx.fillStyle = '#f5b942';
  ctx.beginPath();
  ctx.arc(0, 240, 11, 0, TAU);
  ctx.fill();
  return c;
}

/** Câu đối đỏ, mỗi chữ một hàng. */
export function couplet(words: string[]): HTMLCanvasElement {
  const W = 200, step = 184, H = 150 + words.length * step;
  const [c, ctx] = canvas(W, H + 40);
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#8d0b12');
  g.addColorStop(0.5, '#cf1a1e');
  g.addColorStop(1, '#8d0b12');
  ctx.fillStyle = g;
  ctx.fillRect(14, 30, W - 28, H - 40);
  ctx.strokeStyle = gold(ctx, 0, 0, W, H);
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 40, W - 48, H - 60);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(33, 49, W - 66, H - 78);
  ctx.fillStyle = gold(ctx, 0, 0, W, 60);
  for (const y of [12, H - 22]) {
    ctx.beginPath();
    ctx.roundRect(0, y, W, 24, 12);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  words.forEach((w, i) => {
    const y = 140 + i * step;
    let size = 92;
    ctx.font = `700 ${size}px Charm`;
    while (ctx.measureText(w).width > W - 70 && size > 40) ctx.font = `700 ${(size -= 3)}px Charm`;
    ctx.shadowColor = 'rgba(50,0,0,.8)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = gold(ctx, 0, y - 60, W, y + 60);
    ctx.fillText(w, W / 2, y);
    ctx.shadowBlur = 0;
  });
  return c;
}

/** Bánh chưng xếp chồng. */
export function banhChung(): HTMLCanvasElement {
  const [c, ctx] = canvas(330, 250);
  const cake = (x: number, y: number, s: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    const face = (pts: number[][], a: string, b: string) => {
      const g = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[2][0], pts[2][1]);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      ctx.fillStyle = g;
      ctx.beginPath();
      pts.forEach((p) => ctx.lineTo(p[0], p[1]));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,40,10,.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    };
    face([[-80, 0], [0, 34], [0, 82], [-80, 46]], '#3f6b22', '#27481a');
    face([[80, 0], [0, 34], [0, 82], [80, 46]], '#2f5419', '#1b3410');
    face([[-80, 0], [0, -34], [80, 0], [0, 34]], '#7fa83a', '#4d7a28');
    ctx.strokeStyle = '#f0c860';
    ctx.lineWidth = 4;
    for (const k of [-0.33, 0.33]) {
      ctx.beginPath();
      ctx.moveTo(-40 + k * 80, 17 + k * 34 + 47);
      ctx.lineTo(-40 + k * 80, 17 + k * 34);
      ctx.lineTo(40 + k * 80, -17 + k * 34);
      ctx.moveTo(40 + k * 80, 17 - k * 34 + 47);
      ctx.lineTo(40 + k * 80, 17 - k * 34);
      ctx.lineTo(-40 + k * 80, -17 - k * 34);
      ctx.stroke();
    }
    ctx.restore();
  };
  cake(95, 150, 1);
  cake(235, 158, 1);
  cake(165, 84, 1);
  ctx.save();
  ctx.translate(165, 82);
  ctx.transform(0.78, -0.33, 0.78, 0.33, 0, 0);
  ctx.fillStyle = '#d3171d';
  ctx.fillRect(-25, -25, 50, 50);
  ctx.strokeStyle = '#ffd36b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-20, -20, 40, 40);
  ctx.restore();
  return c;
}

export function duaHau(): HTMLCanvasElement {
  const [c, ctx] = canvas(330, 210);
  const melon = (x: number, y: number, r: number, word: string) => {
    ctx.save();
    ctx.translate(x, y);
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.15);
    g.addColorStop(0, '#6fa03c');
    g.addColorStop(0.5, '#2c5a22');
    g.addColorStop(1, '#0d2410');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.1, r, 0, 0, TAU);
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = 'rgba(10,38,14,.75)';
    ctx.lineWidth = r * 0.09;
    for (const k of [-0.9, -0.55, -0.2, 0.2, 0.55, 0.9]) {
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) {
        const t = (i / 14) * 2 - 1;
        ctx.lineTo(Math.sqrt(1 - t * t) * k * r * 1.1 + (i % 2 ? 4 : -4), t * r);
      }
      ctx.stroke();
    }
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#d3171d';
    ctx.fillRect(-r * 0.44, -r * 0.44, r * 0.88, r * 0.88);
    ctx.strokeStyle = '#ffd36b';
    ctx.lineWidth = 3;
    ctx.strokeRect(-r * 0.38, -r * 0.38, r * 0.76, r * 0.76);
    ctx.rotate(-Math.PI / 4);
    ctx.font = `700 ${r * 0.5}px Charm`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(word, 0, 0);
    ctx.restore();
  };
  melon(100, 114, 86, 'Phúc');
  melon(236, 128, 72, 'Lộc');
  return c;
}

/* ───────── Bao lì xì (hệ toạ độ gốc 300×440) ───────── */

export const ENV_W = 300;
export const ENV_H = 440;

function flapPath(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(6, 12);
  ctx.quadraticCurveTo(6, 2, 18, 2);
  ctx.lineTo(282, 2);
  ctx.quadraticCurveTo(294, 2, 294, 12);
  ctx.lineTo(294, 58);
  ctx.quadraticCurveTo(214, 74, 150, 128);
  ctx.quadraticCurveTo(86, 74, 6, 58);
  ctx.closePath();
}

export function drawFlap(ctx: Ctx) {
  ctx.save();
  ctx.shadowColor = 'rgba(50,0,0,.7)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  flapPath(ctx);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#b80f17');
  g.addColorStop(1, '#ee3a30');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = gold(ctx, 0, 0, 300, 120);
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
  drawBlossom(ctx, 150, 100, 32, 27);
}

export function drawBody(ctx: Ctx, look: number) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(4, 4, 292, 432, 14);
  const g = ctx.createLinearGradient(0, 0, 300, 440);
  g.addColorStop(0, '#e8262a');
  g.addColorStop(0.5, '#cc1219');
  g.addColorStop(1, '#8f0a12');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,190,90,.16)';
  ctx.lineWidth = 1.6;
  for (let j = 0; j < 20; j++)
    for (let i = -1; i < 9; i++)
      for (const k of [24, 16, 8]) {
        ctx.beginPath();
        ctx.arc(i * 44 + (j % 2) * 22, 26 + j * 24, k, Math.PI, 0);
        ctx.stroke();
      }
  ctx.restore();
  const au = gold(ctx, 0, 0, 300, 440);
  ctx.strokeStyle = au;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(17, 17, 266, 406, 7);
  ctx.stroke();
  // góc triện
  ctx.lineWidth = 3.5;
  for (const [x, y, sx, sy] of [[26, 414, 1, -1], [274, 414, -1, -1]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.beginPath();
    for (const p of [[0, 48], [0, 0], [48, 0], [48, 26], [18, 26], [18, 13], [34, 13]]) ctx.lineTo(p[0], p[1]);
    ctx.stroke();
    ctx.restore();
  }
  // ấn tròn
  ctx.fillStyle = '#8c0910';
  ctx.beginPath();
  ctx.arc(150, 252, 88, 0, TAU);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(150, 252, 77, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = gold(ctx, 80, 190, 220, 320);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    ctx.beginPath();
    ctx.arc(150 + Math.cos(a) * 82.5, 252 + Math.sin(a) * 82.5, 2.2, 0, TAU);
    ctx.fill();
  }
  const word = BAGS[look % BAGS.length].word;
  ctx.font = `700 ${word.length > 3 ? 70 : 84}px Charm`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(40,0,0,.9)';
  ctx.shadowBlur = 5;
  ctx.fillText(word, 150, 252);
  ctx.shadowBlur = 0;
  drawBlossom(ctx, 74, 356, 25, 11 + look);
  drawBlossom(ctx, 112, 382, 19, 43 + look, 0.8, 0.4);
  drawBlossom(ctx, 226, 366, 28, 27 + look);
  drawBlossom(ctx, 190, 390, 16, 73 + look, 0.7, -0.4);
  ctx.restore();
}

/** Mặt trong bao: phần thấy được sau khi mở nắp. */
export function drawInside(ctx: Ctx) {
  ctx.beginPath();
  ctx.roundRect(4, 4, 292, 432, 14);
  const g = ctx.createLinearGradient(0, 0, 0, 200);
  g.addColorStop(0, '#7d0810');
  g.addColorStop(1, '#3a0308');
  ctx.fillStyle = g;
  ctx.fill();
}

export function envelope(look: number, scale: number): HTMLCanvasElement {
  const [c, ctx] = canvas(ENV_W * scale, ENV_H * scale);
  ctx.scale(scale, scale);
  drawBody(ctx, look);
  drawFlap(ctx);
  return c;
}

/** Bao đã mở treo lại trên cây, hiện mệnh giá. */
export function openedEnvelope(label: string, scale: number): HTMLCanvasElement {
  const [c, ctx] = canvas(ENV_W * scale, ENV_H * scale);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.roundRect(4, 4, 292, 432, 14);
  ctx.fillStyle = '#3c0a10';
  ctx.fill();
  ctx.strokeStyle = '#c08a34';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = gold(ctx, 0, 100, 300, 340);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const [num, unit] = label.split(' ');
  let size = 150;
  ctx.font = `${size}px "Yeseva One"`;
  while (ctx.measureText(num).width > 240) ctx.font = `${(size -= 4)}px "Yeseva One"`;
  ctx.fillText(num, 150, unit ? 180 : 215);
  if (unit) {
    ctx.font = '88px "Yeseva One"';
    ctx.fillText(unit, 150, 295);
  }
  return c;
}

/** Bao Thiên Tử: gấm vàng, nắp son, treo trên ngọn cây. Hệ toạ độ 300×440. */
export function grandEnvelope(scale: number): HTMLCanvasElement {
  const [c, ctx] = canvas(ENV_W * scale, ENV_H * scale);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.roundRect(5, 5, 290, 430, 16);
  const g = ctx.createLinearGradient(0, 0, 300, 440);
  g.addColorStop(0, '#ffe9a0');
  g.addColorStop(0.35, '#efb93f');
  g.addColorStop(0.7, '#c8851f');
  g.addColorStop(1, '#f7cf66');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // sóng nước thuỷ ba như chân long bào
  ctx.lineWidth = 3;
  for (let j = 0; j < 5; j++)
    for (let i = -1; i < 7; i++) {
      const x = i * 56 + (j % 2) * 28, y = 446 - j * 22;
      for (const [k, col] of [[30, '#a30d14'], [21, '#ffe9a0'], [12, '#0f4a58']] as const) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x, y, k, Math.PI, 0);
        ctx.fill();
      }
    }
  ctx.strokeStyle = 'rgba(140,70,5,.3)';
  ctx.lineWidth = 1.6;
  for (let j = 0; j < 13; j++)
    for (let i = 0; i < 8; i++) {
      const x = i * 44 + (j % 2) * 22, y = 40 + j * 24;
      ctx.beginPath();
      ctx.moveTo(x - 22, y);
      ctx.lineTo(x, y - 12);
      ctx.lineTo(x + 22, y);
      ctx.lineTo(x, y + 12);
      ctx.closePath();
      ctx.stroke();
    }
  ctx.restore();
  ctx.strokeStyle = '#8c0910';
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = '#fff0b8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(15, 15, 270, 410, 9);
  ctx.stroke();
  ctx.fillStyle = '#a30d14';
  ctx.beginPath();
  ctx.arc(150, 246, 96, 0, TAU);
  ctx.fill();
  for (const [r, w] of [[96, 6], [84, 2]]) {
    ctx.strokeStyle = gold(ctx, 60, 150, 240, 340);
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(150, 246, r, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe9a6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 62px Charm';
  ctx.fillText('Thiên', 150, 218);
  ctx.fillText('Tử', 150, 278);
  drawFlap(ctx);
  return c;
}
