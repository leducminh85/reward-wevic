/**
 * Bao Thiên Tử, công bố các số nhận lộc lớn:
 * - 'finale': vừa hết cây, bảng số tan dần chỉ còn các số cuối
 * - 'early': mở sớm bằng 5 lần bấm, hoa nở ngay
 * - 'replay': xem lại, không pháo hoa
 */
import gsap from 'gsap';
import type { Audio } from './audio.ts';
import type { Fx } from './fx.ts';
import { grandTiers, moneyShort, participants, type Session } from './logic.ts';
import { fit, flowers } from './reveal.ts';
import type { Scene } from './scene.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

export function createGrand(scene: Scene, fx: Fx, audio: Audio) {
  const el = $('#grand'), board = $('#g-board'), last = $('#g-last'), text = $('#g-text'), title = $('#g-title');
  const closeBtn = $<HTMLButtonElement>('#g-close');
  let tl: gsap.core.Timeline | null = null;
  let done: (() => void) | null = null;
  let count = 0, lastCount = 0;

  function layout() {
    const W = board.parentElement!.clientWidth, H = board.parentElement!.clientHeight;
    let best = { w: 0, cols: 1 };
    for (let cols = 1; cols <= count; cols++) {
      const w = Math.min(W / cols, (H / Math.ceil(count / cols)) * 1.55, 96);
      if (w > best.w) best = { w, cols };
    }
    board.style.setProperty('--w', `${best.w}px`);
    board.style.setProperty('--cols', String(best.cols));
    const f = fit(Math.max(1, lastCount), W, H, 330);
    last.style.setProperty('--s', `${f.size}px`);
    last.style.setProperty('--cols', String(f.cols));
  }
  window.addEventListener('resize', () => !el.hidden && layout());

  function open(s: Session, mode: 'finale' | 'early' | 'replay', onShown: () => void): Promise<void> {
    const left = s.last, all = participants(s.config), tiers = grandTiers(s.config);
    const finale = mode === 'finale', party = mode !== 'replay';
    scene.lock(true);
    audio.duck(true);
    el.hidden = false;
    count = all.length;
    lastCount = left.length;
    $('#g-prizes').replaceChildren(...tiers.map((t) => {
      const li = document.createElement('li'), b = document.createElement('b'), i = document.createElement('span');
      b.textContent = moneyShort(t.amount);
      i.textContent = `${t.people} người`;
      li.append(b, i);
      return li;
    }));
    const before = () => {
      title.textContent = 'Lộc Thiên Tử';
      text.hidden = !finale;
      text.textContent = 'Cây mai đã hết lộc. Còn lại những ai?';
    };
    const after = () => {
      title.textContent = mode === 'early' ? 'Lộc Thiên Tử' : `${left.length} số cuối cùng`;
      text.hidden = true;
      layout(); // hoa được thêm chỗ của dòng chữ vừa ẩn
    };
    const alive = new Set(left);
    const chips = all.map((n) => {
      const c = document.createElement('i');
      c.textContent = String(n);
      return { c, n };
    });
    board.replaceChildren(...chips.map((x) => x.c));
    const tiles = left.map((n, i) => {
      const t = document.createElement('div'), f = document.createElement('img'), b = document.createElement('b');
      t.className = 'tile on';
      f.src = flowers()[i % 3];
      f.alt = '';
      b.textContent = String(n);
      t.append(f, b);
      return t;
    });
    last.replaceChildren(...tiles);
    before();
    layout();
    gsap.set([board, last], { autoAlpha: 0 });
    gsap.set(closeBtn, { autoAlpha: 0 });
    const finish = new Promise<void>((r) => (done = r));
    const showClose = () => gsap.to(closeBtn, { autoAlpha: 1, duration: 0.3, onComplete: () => closeBtn.focus({ preventScroll: true }) });

    tl = gsap.timeline({ onComplete: () => {
      onShown();
      void showClose();
    } });
    tl.fromTo('#grand .g-veil', { opacity: 0 }, { opacity: 1, duration: 0.5 }, 0)
      .fromTo('#g-title', { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: 'back.out(1.6)' }, 0.1)
      .fromTo('#g-prizes li', { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.55, ease: 'back.out(1.9)', stagger: 0.12 }, 0.25)
      .fromTo(text, { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.5);
    tl.call(() => audio.seal(), [], 0.2);
    tiers.forEach((_, i) => tl!.call(() => audio.pop(i + 1), [], 0.35 + i * 0.12));
    let at = party ? 1.3 : 0.6;
    if (mode === 'early') audio.roll(1.2);
    if (finale) {
      // cả bảng số hiện ra, các số đã có lộc bay dần, chỉ còn những số cuối
      const out = gsap.utils.shuffle(chips.filter((x) => !alive.has(x.n)).map((x) => x.c));
      const keep = chips.filter((x) => alive.has(x.n)).map((x) => x.c);
      tl.set(board, { autoAlpha: 1 }, 0.7)
        .fromTo(chips.map((x) => x.c), { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.3, stagger: { amount: 0.7, from: 'center', grid: 'auto' } }, 0.7)
        .call(() => audio.roll(3.6), [], 2.1)
        .to(out, { opacity: 0, scale: 0, y: -30, duration: 0.45, ease: 'power2.in', stagger: { amount: 3.2 } }, 2.2)
        .call(() => { for (let i = 0; i < 26; i++) gsap.delayedCall((i / 26) * 3.2, () => audio.tick()); }, [], 2.3)
        .to(keep, { scale: 1.45, backgroundColor: '#e02427', color: '#fff8dc', duration: 0.4, ease: 'back.out(2)', stagger: 0.05 }, 5.7)
        .call(() => audio.gong(), [], 5.7)
        .call(() => audio.whoosh(), [], 7)
        .to(board, { autoAlpha: 0, scale: 1.12, duration: 0.45, ease: 'power2.in' }, 7);
      at = 7.5; // bảng số đã tan hẳn
    }
    tl.set(board, { autoAlpha: 0, scale: 1 }, at + 0.2)
      .call(after, [], at)
      .fromTo('#g-title', { scale: 0.6 }, { scale: 1, duration: 0.6, ease: 'back.out(2)', immediateRender: false }, at)
      .set(last, { autoAlpha: 1 }, at);
    tiles.forEach((t, i) => {
      const s0 = at + 0.2 + i * (party ? 0.42 : 0.06);
      tl!.fromTo(t, { scale: 0, rotation: -120 }, { scale: 1, rotation: 0, duration: 0.7, ease: 'back.out(1.8)' }, s0);
      if (party) tl!.call(() => {
        const r = t.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
        audio.lock(i);
        fx.burst('spark', x, y, 34, innerHeight * 0.45);
        fx.burst('petal', x, y, 12, innerHeight * 0.35, 80);
        fx.burst('star', x, y, 5, 170);
      }, [], s0 + 0.18);
    });
    if (party) tl.call(() => {
      audio.fanfare(4);
      scene.glory(4);
      fx.cannons(120);
      fx.rain('coin', 4, 55);
      fx.rain('petal', 5, 45);
      for (let i = 0; i < 16; i++) gsap.delayedCall(0.3 + i * 0.36, () => {
        if (el.hidden) return;
        fx.firework();
        audio.boom();
      });
    }, [], at + 0.5 + tiles.length * 0.42);
    return finish;
  }

  function close() {
    if (el.hidden || !tl || tl.progress() < 1 || !done) return;
    const d = done;
    done = null;
    fx.clear();
    audio.duck(false);
    audio.whoosh();
    gsap.to(el, { opacity: 0, duration: 0.3, onComplete: () => {
      el.hidden = true;
      gsap.set(el, { opacity: 1 });
      scene.lock(false);
      d();
    } });
  }
  closeBtn.onclick = close;
  window.addEventListener('keydown', (e) => {
    if (el.hidden || !['Escape', ' ', 'Enter'].includes(e.key)) return;
    e.preventDefault();
    if (!e.repeat) close();
  });
  return { open };
}
