/** Lớp hiệu ứng phủ trên cùng: xu vàng, pháo giấy, cánh mai, pháo hoa. Chỉ chạy khi có hạt. */
import { drawBlossom, rng, star4, TAU, type Ctx } from './art.ts';

type Kind = 'coin' | 'confetti' | 'petal' | 'flower' | 'spark' | 'star';
type P = { k: Kind; x: number; y: number; vx: number; vy: number; g: number; drag: number; life: number; max: number; size: number; rot: number; vr: number; ph: number; col: string };

const sprite = (n: number, paint: (ctx: Ctx, n: number) => void) => {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  paint(c.getContext('2d')!, n);
  return c;
};

export function createFx(cv: HTMLCanvasElement) {
  const ctx = cv.getContext('2d')!;
  let W = 0, H = 0, running = false, last = 0;
  const ps: P[] = [];
  const rains: { kind: Kind; until: number; rate: number; acc: number }[] = [];
  const resize = () => {
    const d = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = W * d;
    cv.height = H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
  };
  window.addEventListener('resize', resize);
  resize();

  const coin = sprite(96, (c, n) => {
    const g = c.createLinearGradient(0, 0, n, n);
    ['#fff5c0', '#f3bd3f', '#a8650f', '#ffdc7a'].forEach((x, i) => g.addColorStop(i / 3, x));
    c.fillStyle = g;
    c.beginPath();
    c.arc(n / 2, n / 2, n * 0.47, 0, TAU);
    c.rect(n * 0.63, n * 0.37, -n * 0.26, n * 0.26); // tiền xu lỗ vuông
    c.fill('evenodd');
    c.strokeStyle = '#8a4f0a';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(n / 2, n / 2, n * 0.38, 0, TAU);
    c.stroke();
    c.strokeRect(n * 0.35, n * 0.35, n * 0.3, n * 0.3);
    for (const a of [0, 1, 2, 3]) {
      c.save();
      c.translate(n / 2, n / 2);
      c.rotate((a * TAU) / 4);
      c.fillStyle = '#8a4f0a';
      c.fillRect(-n * 0.06, -n * 0.32, n * 0.12, n * 0.035);
      c.fillRect(-n * 0.018, -n * 0.34, n * 0.036, n * 0.13);
      c.restore();
    }
  });
  const flowers = [11, 27, 43].map((s) => sprite(96, (c, n) => drawBlossom(c, n / 2, n / 2, n * 0.44, s)));
  const petal = sprite(64, (c, n) => {
    const g = c.createLinearGradient(0, n, 0, 0);
    g.addColorStop(0, '#f59e0b');
    g.addColorStop(1, '#fff08a');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(n / 2, n * 0.96);
    c.bezierCurveTo(-n * 0.1, n * 0.55, n * 0.1, 0, n / 2, n * 0.08);
    c.bezierCurveTo(n * 0.9, 0, n * 1.1, n * 0.55, n / 2, n * 0.96);
    c.fill();
  });
  const star = sprite(96, (c, n) => star4(c, n / 2, n / 2, n * 0.48));
  const COL = ['#ffd45a', '#ff4b36', '#fff1b8', '#ff9a2e', '#ff86a0', '#f7c948'];
  const pick = () => COL[Math.floor(Math.random() * COL.length)];

  const make = (k: Kind, x: number, y: number, vx: number, vy: number): P => {
    const slow = k === 'petal' || k === 'flower';
    const life = k === 'spark' ? 0.9 + Math.random() * 0.8 : k === 'star' ? 0.5 + Math.random() * 0.6 : 3 + Math.random() * 2.2;
    const unit = Math.min(W, H) / 1080;
    const base = { coin: 46, confetti: 15, petal: 26, flower: 44, spark: 4.5, star: 54 }[k];
    return {
      k, x, y, vx, vy, life, max: life, col: pick(),
      g: k === 'star' ? 0 : slow ? 210 : k === 'spark' ? 240 : k === 'confetti' ? 520 : 1300,
      drag: slow ? 1.6 : k === 'spark' ? 1.7 : k === 'confetti' ? 1.5 : 0.35,
      size: base * (0.7 + Math.random() * 0.6) * Math.max(0.6, unit),
      rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 7, ph: Math.random() * TAU,
    };
  };

  function frame(now: number) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, W, H);
    for (let i = rains.length - 1; i >= 0; i--) {
      const r = rains[i];
      r.acc += r.rate * dt;
      while (r.acc > 1 && ps.length < 1300) {
        r.acc--;
        ps.push(make(r.kind, Math.random() * W, -40, (Math.random() - 0.5) * 120, 120 + Math.random() * 260));
      }
      if (now > r.until) rains.splice(i, 1);
    }
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0 || p.y > H + 60) {
        ps[i] = ps[ps.length - 1];
        ps.pop();
        continue;
      }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d + p.g * dt;
      p.x += (p.vx + (p.g < 600 && p.k !== 'spark' ? Math.sin(p.ph + p.life * 3) * 50 : 0)) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const a = Math.min(1, (p.life / p.max) * (p.k === 'spark' ? 1.3 : 3.5));
      ctx.globalAlpha = a;
      if (p.k === 'spark') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = p.col;
        ctx.lineWidth = p.size * a;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        continue;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.k === 'coin' ? p.rot * 0.3 : p.rot);
      const flip = Math.cos(p.ph + p.life * (p.k === 'coin' ? 11 : 5));
      if (p.k === 'star') {
        const s = p.size * Math.sin((p.life / p.max) * Math.PI);
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(star, -s / 2, -s / 2, s, s);
      } else if (p.k === 'confetti') {
        ctx.scale(1, flip);
        ctx.fillStyle = p.col;
        ctx.fillRect(-p.size / 2, -p.size / 3.4, p.size, p.size / 1.7);
      } else {
        ctx.scale(p.k === 'flower' ? 1 : Math.abs(flip) < 0.08 ? 0.08 : flip, 1);
        const img = p.k === 'coin' ? coin : p.k === 'petal' ? petal : flowers[Math.floor(p.ph * 9) % 3];
        ctx.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (ps.length || rains.length) requestAnimationFrame(frame);
    else running = false;
  }
  const wake = () => {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };
  void rng;

  return {
    burst(k: Kind, x: number, y: number, n: number, power: number, up = 0) {
      for (let i = 0; i < n && ps.length < 1300; i++) {
        const a = Math.random() * TAU, v = power * Math.sqrt(Math.random());
        ps.push(make(k, x, y, Math.cos(a) * v, Math.sin(a) * v - up));
      }
      wake();
    },
    /** Pháo giấy bắn chéo từ hai góc dưới. */
    cannons(n: number) {
      for (const side of [0, 1])
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + (side ? -1 : 1) * (0.2 + Math.random() * 0.55), v = H * (0.9 + Math.random() * 1.5);
          ps.push(make(i % 4 ? 'confetti' : 'flower', side ? W + 10 : -10, H, Math.cos(a) * v, Math.sin(a) * v));
        }
      wake();
    },
    rain(kind: Kind, seconds: number, rate: number) {
      rains.push({ kind, until: performance.now() + seconds * 1000, rate, acc: 0 });
      wake();
    },
    firework() {
      const x = W * (0.1 + Math.random() * 0.8), y = H * (0.1 + Math.random() * 0.4), col = pick();
      for (let i = 0; i < 90; i++) {
        const a = (i / 90) * TAU, v = H * 0.55 * (i % 3 ? 1 : 0.55) * (0.85 + Math.random() * 0.3);
        const p = make('spark', x, y, Math.cos(a) * v, Math.sin(a) * v);
        p.col = i % 3 ? col : '#fff1b8';
        ps.push(p);
      }
      wake();
    },
    clear() {
      rains.length = 0;
    },
  };
}
export type Fx = ReturnType<typeof createFx>;
