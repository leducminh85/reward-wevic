/** Màn mở bao: bay ra → hiện tên bao → rung → bật nắp → mệnh giá bay ra chính diện → lùi về sau → xổ từng số. */
import gsap from 'gsap';
import { drawBlossom, drawBody, drawFlap, drawInside, ENV_H, ENV_W, type Ctx } from './art.ts';
import type { Audio } from './audio.ts';
import type { Fx } from './fx.ts';
import { money, type Pack } from './logic.ts';
import type { Scene } from './scene.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
export const tierOf = (amount: number) => (amount >= 5000 ? 4 : amount >= 500 ? 3 : amount >= 300 ? 2 : 1);

let flowerUrls: string[] = [];
export function flowers() {
  if (!flowerUrls.length)
    flowerUrls = [11, 27, 43].map((s) => {
      const c = document.createElement('canvas');
      c.width = c.height = 480;
      drawBlossom(c.getContext('2d')!, 240, 240, 222, s);
      return c.toDataURL();
    });
  return flowerUrls;
}

/** Cỡ ô lớn nhất để n số nằm gọn trong khung. */
export function fit(n: number, w: number, h: number, max: number) {
  let best = { size: 0, cols: 1 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const size = Math.min(w / (cols * 1.1), h / (rows * 1.04), max);
    // khi bằng nhau thì ưu tiên hàng cuối đầy đặn
    if (size > best.size + 0.5 || (size > best.size - 0.5 && n % cols === 0 && n % best.cols !== 0)) best = { size, cols };
  }
  return best;
}

export function createReveal(scene: Scene, fx: Fx, audio: Audio) {
  const el = $('#reveal'), env = $('#env'), flap = $('#env-flap'), note = $('#env-note');
  const rays = $('#rays'), result = $('#result'), grid = $('#flowers'), closeBtn = $<HTMLButtonElement>('#close');
  let tl: gsap.core.Timeline | null = null;
  let done: (() => void) | null = null;
  let current: Pack | null = null;

  const paint = (id: string, f: (ctx: Ctx) => void) => {
    const c = $<HTMLCanvasElement>(id);
    c.width = ENV_W * 2;
    c.height = ENV_H * 2;
    const ctx = c.getContext('2d')!;
    ctx.scale(2, 2);
    f(ctx);
  };

  function build(pack: Pack, replay: boolean) {
    $('#amount').textContent = money(pack.amount);
    $('#note-amount').textContent = money(pack.amount);
    grid.replaceChildren();
    grid.style.removeProperty('--s');
    const tiles = pack.numbers!.map((n, i) => {
      const t = document.createElement('div');
      t.className = 'tile';
      const f = document.createElement('img');
      f.src = flowers()[i % 3];
      f.alt = '';
      const b = document.createElement('b');
      b.textContent = replay ? String(n) : '?'; // chưa quay thì không được lộ số
      t.append(f, b);
      grid.append(t);
      return { t, f, b, n };
    });
    return tiles;
  }
  function layout(n: number) {
    const r = grid.getBoundingClientRect();
    const { size, cols } = fit(n, r.width, r.height, n === 1 ? 460 : 330);
    grid.style.setProperty('--s', `${size}px`);
    grid.style.setProperty('--cols', String(cols));
  }
  window.addEventListener('resize', () => current && layout(current.count));

  const center = (n: Element) => {
    const r = n.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2] as const;
  };

  function open(pack: Pack, name: string, pool: number[], replay: boolean, onShown: () => void): Promise<void> {
    current = pack;
    const tier = tierOf(pack.amount);
    el.hidden = false;
    el.dataset.tier = String(tier);
    scene.lock(true);
    const tiles = build(pack, replay);
    gsap.set(result, { autoAlpha: 0 });
    gsap.set('#amount', { clearProps: 'transform' });
    gsap.set([closeBtn, '#bag'], { autoAlpha: 0 });
    $('#bag-name').textContent = name;
    layout(pack.count);
    const finish = new Promise<void>((r) => (done = r));
    const veil = $('#veil');

    if (replay) {
      onShown();
      gsap.set(env, { autoAlpha: 0 });
      gsap.set(tiles.map((x) => x.b), { color: '' });
      tiles.forEach((x) => x.t.classList.add('on'));
      tl = gsap.timeline()
        .fromTo(veil, { opacity: 0 }, { opacity: 1, duration: 0.3 })
        .fromTo(rays, { opacity: 0, scale: 0.6 }, { opacity: 0.6, scale: 1, duration: 0.5 }, 0)
        .to(result, { autoAlpha: 1, duration: 0.3 }, 0.1)
        .fromTo(tiles.map((x) => x.t), { scale: 0 }, { scale: 1, duration: 0.45, ease: 'back.out(1.8)', stagger: 0.02 }, 0.15)
        .to(closeBtn, { autoAlpha: 1, duration: 0.2, onComplete: () => closeBtn.focus({ preventScroll: true }) }, 0.4);
      return finish;
    }

    paint('#env-back', drawInside);
    paint('#env-body', (c) => drawBody(c, pack.look));
    paint('#env-flap', drawFlap);
    const from = scene.rectOf(pack.id);
    const H = window.innerHeight, W = window.innerWidth;
    const eh = Math.min(H * 0.56, 620, W * 1.1);
    env.style.setProperty('--h', `${eh}px`);
    scene.setVisible(pack.id, false);
    scene.drop(0, -500, 0);
    audio.duck(true);
    audio.whoosh();

    const wait = [0, 0.95, 1.25, 1.9, 3.2][tier];
    const mid = { x: W / 2, y: H * 0.56 };
    tl = gsap.timeline();
    tl.set(env, { autoAlpha: 1, x: from.x, y: from.y, scale: from.height / eh, rotation: (from.angle * 180) / Math.PI, rotationY: 0 })
      .set(flap, { rotationX: 0, zIndex: 3 }).set(note, { y: 0, autoAlpha: 1 }).set('#note-amount', { opacity: 1 })
      .fromTo(veil, { opacity: 0 }, { opacity: 1, duration: 0.7 }, 0)
      .fromTo(rays, { opacity: 0, scale: 0.3 }, { opacity: tier === 4 ? 0.15 : 0.5, scale: 0.8, duration: 0.9 }, 0.2)
      .to(env, { x: mid.x, duration: 0.85, ease: 'power2.inOut' }, 0)
      .to(env, { y: mid.y, duration: 0.85, ease: 'back.inOut(1.4)' }, 0)
      .to(env, { scale: 1, rotation: 0, duration: 0.85, ease: 'power2.inOut' }, 0)
      .to(env, { rotationY: 360, duration: 0.95, ease: 'power2.inOut' }, 0);

    // rung mỗi lúc một mạnh
    // tên bao đóng triện lên chính diện, đọc xong thì lướt đi
    const N0 = 0.9, READ = 1.4, T0 = N0 + READ + 0.35;
    tl.set('#bag', { autoAlpha: 1 }, N0)
      .fromTo('#bag', { '--open': 0 }, { '--open': 1, duration: 0.4, ease: 'power3.out' }, N0)
      .fromTo('#bag-name', { scale: 2.1, opacity: 0, x: 0 }, { scale: 1, opacity: 1, duration: 0.38, ease: 'power3.in' }, N0)
      .call(() => {
        audio.seal();
        fx.burst('spark', W / 2, H / 2, 46, H * 0.8);
        fx.burst('petal', W / 2, H / 2, 26, H * 0.7, 60);
      }, [], N0 + 0.36)
      .to('#bag-name', { scale: 1.05, duration: READ - 0.4, ease: 'none' }, N0 + 0.4)
      .to('#bag-name', { scale: 1.25, opacity: 0, duration: 0.3, ease: 'power2.in' }, N0 + READ)
      .to('#bag', { '--open': 0, duration: 0.3, ease: 'power2.in' }, N0 + READ + 0.05)
      .set('#bag', { autoAlpha: 0 }, T0);
    tl.call(() => (tier >= 3 ? audio.roll(wait) : audio.rustle()), [], T0);
    const shakes = Math.round(wait / 0.07);
    for (let i = 0; i < shakes; i++) {
      const k = (i + 1) / shakes, s = i % 2 ? 1 : -1;
      tl.to(env, { rotation: s * (1 + k * k * 7), x: mid.x + s * k * 9, scale: 1 + k * 0.09, duration: 0.07, ease: 'none' }, T0 + i * 0.07);
    }
    if (tier === 4) tl.to(veil, { '--dark': 0.95, duration: wait * 0.8 }, T0);
    if (tier >= 3)
      for (let i = 0; i < 8; i++) tl.call(() => fx.burst('star', mid.x + (Math.random() - 0.5) * eh, mid.y + (Math.random() - 0.5) * eh, 3, 40), [], T0 + (i / 8) * wait);

    // bật nắp, tờ lì xì trồi lên
    const T1 = T0 + shakes * 0.07;
    tl.to(env, { rotation: 0, x: mid.x, scale: 1, duration: 0.3, ease: 'elastic.out(1,.5)' }, T1)
      .to(flap, { rotationX: 180, duration: 0.4, ease: 'power2.in' }, T1)
      .set(flap, { zIndex: 0 }, T1 + 0.22)
      .set(veil, { '--dark': 0.8 }, T1 + 0.25)
      .to(note, { y: -eh * 0.56, duration: 0.75, ease: 'back.out(1.5)' }, T1 + 0.25)
      .to(env, { y: mid.y + eh * 0.16, duration: 0.6, ease: 'power2.out' }, T1 + 0.25)
      .to(rays, { opacity: 0.6 + tier * 0.1, scale: 1 + tier * 0.12, duration: 0.6, ease: 'back.out(1.6)' }, T1 + 0.25)
      .call(() => {
        scene.glory(tier);
        audio.gong();
        audio.fanfare(tier);
        fx.burst('petal', mid.x, mid.y - eh * 0.3, 40 + tier * 22, H * 1.1, H * 0.3);
        fx.burst('spark', mid.x, mid.y - eh * 0.3, 40 + tier * 45, H * (0.8 + tier * 0.2));
        if (tier > 1) {
          fx.burst('coin', mid.x, mid.y - eh * 0.2, tier * 16, H * 0.8, H * 0.9);
          audio.coins(tier * 6);
        }
      }, [], T1 + 0.3);
    if (tier >= 3 && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      tl.fromTo('#app', { x: 0 }, { x: 0, duration: 0.55, ease: 'none', onUpdate() {
        const k = (1 - this.progress()) * (tier === 4 ? 16 : 9);
        gsap.set('#app', { x: (Math.random() - 0.5) * k, y: (Math.random() - 0.5) * k });
      }, onComplete: () => void gsap.set('#app', { clearProps: 'transform' }) }, T1 + 0.3);

    // mệnh giá rời tờ lì xì, phóng lớn ra chính diện
    const T2 = T1 + 1.45 + (tier === 4 ? 0.7 : 0);
    const amount = $('#amount'), a = amount.getBoundingClientRect();
    const ax = a.x + a.width / 2, ay = a.y + a.height / 2;
    const big = Math.min((W * 0.84) / a.width, (H * 0.36) / a.height, 2.4);
    const hold = [0, 1.1, 1.3, 1.6, 2.2][tier];
    const TB = T2 + 0.75 + hold; // lúc bắt đầu lùi về sau
    tl.to(env, { y: H + eh, rotation: -8, duration: 0.55, ease: 'power2.in' }, T2)
      .set(env, { autoAlpha: 0 }, T2 + 0.56)
      .to(result, { autoAlpha: 1, duration: 0.12 }, T2)
      .set('#note-amount', { opacity: 0 }, T2)
      .fromTo(amount, { x: mid.x - ax, y: mid.y - eh * 0.7 - ay, scale: (eh * 0.1) / a.height }, { x: W / 2 - ax, y: H / 2 - ay, scale: big, duration: 0.75, ease: 'back.out(1.5)' }, T2)
      .call(() => {
        audio.drum(1);
        fx.burst('spark', W / 2, H / 2, 50 + tier * 25, H * 0.9);
        fx.burst('star', W / 2, H / 2, 10 + tier * 3, W * 0.3);
      }, [], T2 + 0.35)
      .to(amount, { scale: big * 1.06, duration: hold, ease: 'none' }, T2 + 0.75)
      .to(amount, { x: 0, y: 0, scale: 1, duration: 0.8, ease: 'power3.inOut' }, TB)
      .call(() => audio.whoosh(), [], TB + 0.1)
      .to(rays, { opacity: 0.55, duration: 0.6 }, TB)
      .fromTo(tiles.map((x) => x.t), { scale: 0, rotation: -40 }, { scale: 1, rotation: 0, duration: 0.45, ease: 'back.out(1.6)', stagger: Math.min(0.05, 0.6 / tiles.length) }, TB + 0.55);
    const each = Math.min(0.05, 0.6 / tiles.length);
    tiles.forEach((_, i) => tl!.call(() => audio.pop(i, 0.7), [], TB + 0.6 + i * each));

    const T3 = TB + 1.4;
    const n = tiles.length;
    const gap = n === 1 ? 0 : Math.max(0.12, Math.min(0.85, 4.6 / n));
    const spin = [0, 0.9, 1.3, 2.6, 3.8][tier];
    let lastTick = 0;
    tiles.forEach((x, i) => {
      const o = { p: 0 };
      const digits = String(x.n).padStart(3, '0');
      let last = 0;
      const dur = spin + i * gap;
      tl!.to(o, {
        p: 1, duration: dur, ease: 'none',
        onUpdate: () => {
          const now = performance.now();
          if (o.p >= 1 || now - last < 45 + o.p * 45) return;
          last = now;
          const r = String(pool[Math.floor(Math.random() * pool.length)] ?? x.n).padStart(3, '0');
          // giải lớn: khoá dần từng chữ số để hồi hộp
          const keep = tier >= 3 ? (o.p > 0.78 ? digits.length - 1 : o.p > 0.48 ? digits.length - 2 : 0) : 0;
          x.b.textContent = digits.slice(0, keep) + r.slice(-(digits.length - keep));
          if (now - lastTick > 60) {
            lastTick = now;
            audio.tick();
          }
        },
        onComplete: () => {
          x.b.textContent = String(x.n);
          x.t.classList.add('on');
          const [cx, cy] = center(x.t);
          audio.lock(i);
          if (tier > 1) audio.drum(0.6);
          fx.burst('spark', cx, cy, n > 8 ? 16 : 34, H * 0.42);
          fx.burst('petal', cx, cy, n > 8 ? 5 : 14, H * 0.36, H * 0.1);
          fx.burst('star', cx, cy, 4, 150);
        },
      }, T3)
        .fromTo(x.f, { scale: 0.45, rotation: -110, filter: 'brightness(.42) saturate(.7)' }, { scale: 1, rotation: 0, filter: 'brightness(1) saturate(1)', duration: 0.65, ease: 'back.out(2)' }, T3 + dur)
        .fromTo(x.b, { scale: 1 }, { keyframes: [{ scale: 1.45, duration: 0.12 }, { scale: 1, duration: 0.35, ease: 'back.out(2)' }] }, T3 + dur);
    });

    const T4 = T3 + spin + (n - 1) * gap + 0.35;
    tl.call(() => {
      onShown();
      audio.fanfare(tier);
      if (tier === 1) fx.rain('petal', 2.4, 55);
      else {
        fx.cannons(35 + tier * 22);
        fx.rain('petal', 3, 45);
        fx.rain('coin', tier * 1.1, 12 + tier * 13);
        audio.coins(tier * 8);
      }
      if (tier >= 3)
        for (let i = 0; i < (tier === 4 ? 16 : 7); i++) gsap.delayedCall(0.2 + i * 0.34, () => {
          if (el.hidden) return;
          fx.firework();
          audio.boom();
        });
      if (tier === 4) scene.glory(4);
    }, [], T4)
      .to(closeBtn, { autoAlpha: 1, duration: 0.3, onComplete: () => closeBtn.focus({ preventScroll: true }) }, T4 + 0.5);
    return finish;
  }

  function close() {
    if (!current || !tl || tl.progress() < 1) return;
    const id = current.id;
    current = null;
    fx.clear();
    audio.duck(false);
    audio.whoosh();
    gsap.to(el, {
      opacity: 0, duration: 0.35, onComplete: () => {
        el.hidden = true;
        gsap.set(el, { opacity: 1 });
        gsap.set(rays, { opacity: 0 });
        scene.setVisible(id, true);
        scene.lock(false);
        done?.();
      },
    });
  }
  closeBtn.onclick = close;
  window.addEventListener('keydown', (e) => {
    if (el.hidden) return;
    if (['Escape', ' ', 'Enter'].includes(e.key)) {
      e.preventDefault();
      if (!e.repeat) close(); // đang xổ thì close() tự bỏ qua
    }
  });
  return { open };
}
