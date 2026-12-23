import '@fontsource/charm/700.css';
import '@fontsource/yeseva-one/400.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import './man-hinh.css';
import gsap from 'gsap';
import { createAudio } from './audio.ts';
import { createFx } from './fx.ts';
import { createGrand } from './grand.ts';
import { createSession, grandTiers, openPack, participants, randomInt, remaining, summary, type Session } from './logic.ts';
import { announce } from './live.ts';
import { bagName } from './names.ts';
import { createReveal } from './reveal.ts';
import { createScene } from './scene.ts';
import { getMode, keyOf, load, save, setMode } from './store.ts';
import { openResults, openSettings, renderHud, setupDialogs } from './ui.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

let mode = getMode();
let session: Session = load(mode);
renderHud(session);
setupDialogs();

// Canvas cần phông tải xong mới vẽ được chữ Việt.
const VI = 'Tân niên hạnh phúc bình an tiến Xuân nhật vinh hoa phú quý lai Tết Thiên Tử Ban · Lộc Thọ Tài triệu 0123456789K';
await Promise.all(['700 40px Charm', '40px "Yeseva One"', '600 16px "Be Vietnam Pro"'].map((f) => document.fonts.load(f, VI)));

const audio = createAudio();
const fx = createFx($<HTMLCanvasElement>('#fx'));
const scene = await createScene($('#scene'));
const reveal = createReveal(scene, fx, audio);
const grand = createGrand(scene, fx, audio);
let busy = true;

function mount() {
  scene.setPacks(session.packs);
  $('#practice').hidden = mode !== 'practice';
  updateCrown();
  renderHud(session);
}
function updateCrown() {
  scene.setGrand(grandTiers(session.config).length > 0, !summary(session).packsLeft);
}
mount();
scene.lock(true);
// ẩn bao tới khi cây mọc xong
session.packs.forEach((p) => scene.setVisible(p.id, false));

async function pick(id: number) {
  if (busy) return;
  busy = true;
  // Lấy bản mới nhất phòng khi mở hai cửa sổ, rồi LƯU TRƯỚC khi chạy hiệu ứng.
  session = load(mode);
  const before = session.packs.find((p) => p.id === id)!;
  const replay = !!before.numbers;
  const used = new Set(session.packs.flatMap((p) => p.numbers ?? []));
  const pool = participants(session.config).filter((n) => !used.has(n));
  if (!replay) {
    try {
      const next = openPack(session, id);
      save(mode, next);
      session = next;
    } catch (e) {
      busy = false;
      alert(`Chưa lưu được kết quả nên chưa mở bao này. ${(e as Error).message}`);
      return;
    }
  }
  const pack = session.packs.find((p) => p.id === id)!;
  if (!replay) announce(session, mode, id, false); // điện thoại chờ, chưa được biết số
  const shown = reveal.open(pack, bagName(session.packs, id), pool, replay, () => announce(session, mode, id, true));
  if (!replay) scene.updatePack(pack);
  await shown;
  renderHud(session);
  if (!replay && !summary(session).packsLeft) {
    // hết bao trên cây: bao Thiên Tử bừng sáng, chờ người dẫn bấm mới mở
    scene.lock(true);
    updateCrown();
    scene.glory(4);
    audio.gong();
    await new Promise((r) => gsap.delayedCall(2.4, r));
    scene.lock(false);
    if (!remaining(session).length) openResults(session);
  }
  busy = false;
}

function openGrand(how: 'finale' | 'early' | 'replay') {
  announce(session, mode, 'grand', false);
  return grand.open(session, how, () => announce(session, mode, 'grand', true));
}
async function showGrand() {
  if (busy) return;
  busy = true;
  session = load(mode);
  const how = summary(session).packsLeft ? 'early' : session.finale ? 'replay' : 'finale';
  if (how === 'finale') {
    session = { ...session, finale: true };
    save(mode, session);
  }
  await openGrand(how);
  busy = false;
}

const grow = (fast: boolean) => scene.grow(fast, (name, v) => {
  if (name === 'grow') audio.growTree(v);
  else if (name === 'bloom') audio.bloom(v);
  else if (name === 'pack') audio.pop(v);
  else {
    audio.fanfare(1);
    audio.coins(8);
  }
});

async function replant() {
  busy = true;
  mount();
  scene.lock(true);
  await grow(true);
  scene.lock(false);
  busy = false;
}

scene.onPick((id) => void pick(id));
scene.onGrand(() => void showGrand());
scene.onHover(() => audio.hover());
$('#random').onclick = () => {
  const left = session.packs.filter((p) => !p.numbers);
  if (left.length) void pick(left[randomInt(left.length)].id);
};
$('#btn-results').onclick = () => openResults(session);
$('#btn-settings').onclick = () => {
  if (busy) return;
  openSettings(session, {
    practice: mode === 'practice',
    onSave(config) {
      session = createSession(config);
      save(mode, session);
      void replant();
    },
    onReset() {
      localStorage.setItem(`${keyOf(mode)}:truoc-khi-lam-lai`, JSON.stringify(session));
      session = createSession(session.config);
      save(mode, session);
      void replant();
    },
    onPractice(on) {
      const config = session.config;
      mode = on ? 'practice' : 'real';
      setMode(mode);
      if (on) save(mode, createSession(config)); // diễn tập luôn bắt đầu mới, cùng cơ cấu giải
      session = load(mode);
      void replant();
    },
  });
};
const soundIcon = () => {
  $('#btn-sound').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="${audio.on ? 'M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11' : 'M17 9.5l5 5M22 9.5l-5 5'}"/></svg><span>${audio.on ? 'Tắt tiếng' : 'Bật tiếng'}</span>`;
};
soundIcon();
$('#btn-sound').onclick = () => {
  audio.toggle();
  soundIcon();
};
// Màn cảm ứng không rê chuột được: chạm để mở, chạm ra ngoài để đóng.
$('#menu-btn').addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && $('#menu').classList.toggle('open'));
window.addEventListener('pointerdown', (e) => {
  if (!$('#menu').contains(e.target as Node)) $('#menu').classList.remove('open');
});
// Tiếng cho mọi nút, bảng nút và hộp thoại
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button');
  if (b && b.id !== 'start') audio.click();
}, true);
$('#menu').addEventListener('pointerenter', () => audio.fan());
document.querySelectorAll('dialog').forEach((d) => {
  new MutationObserver(() => audio.paper(d.open)).observe(d, { attributeFilter: ['open'] });
});
const toggleFull = () => {
  const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  p.catch((e) => console.warn('Không đổi được toàn màn hình', e));
};
$('#btn-full').onclick = toggleFull;
document.addEventListener('fullscreenchange', () => {
  const label = document.fullscreenElement ? 'Thoát toàn màn hình' : 'Toàn màn hình';
  $('#btn-full').title = label;
  $('#btn-full').setAttribute('aria-label', label);
});
window.addEventListener('storage', (e) => {
  if (e.key !== keyOf(mode) || busy) return;
  session = load(mode);
  mount();
  scene.lock(false);
});

const start = $<HTMLButtonElement>('#start');
function showIntro() {
  start.disabled = false;
  start.textContent = summary(session).peopleDone ? 'Hái lộc tiếp' : 'Khai hội';
  $('#intro').hidden = false;
  gsap.set('#intro', { opacity: 1, scale: 1 });
  start.focus({ preventScroll: true });
  gsap.fromTo('.intro-in > *', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, stagger: 0.15, ease: 'power3.out' });
}
showIntro();
// mọi thứ đã sẵn sàng mới hạ màn chờ (màn chờ nằm thẳng trong index.html)
document.documentElement.classList.add('ready');
setTimeout(() => $('#boot').remove(), 600);
$('#btn-home').onclick = async () => {
  if (busy) return;
  busy = true;
  scene.lock(true);
  $('#hud').hidden = true;
  audio.sunrise(1.9);
  await scene.dawn();
  showIntro();
};
start.onclick = async () => {
  start.disabled = true;
  audio.start();
  audio.drum(1);
  setTimeout(() => audio.gong(), 180);
  fx.burst('petal', innerWidth / 2, innerHeight / 2, 90, innerHeight * 1.2, 100);
  fx.burst('spark', innerWidth / 2, innerHeight / 2, 120, innerHeight);
  gsap.to('#intro', { opacity: 0, scale: 1.15, duration: 0.8, ease: 'power2.in', onComplete: () => void ($('#intro').hidden = true) });
  // đêm buông trước, cây mọc lên khi trời đã sẫm nửa trên
  const resumed = summary(session).peopleDone > 0;
  scene.nightfall(resumed ? 2 : 4.2);
  audio.nightfall(resumed ? 2 : 4.2);
  await new Promise((r) => setTimeout(r, resumed ? 500 : 1500));
  await grow(resumed);
  $('#hud').hidden = false;
  gsap.from('#hud', { y: 90, opacity: 0, duration: 0.7, ease: 'power3.out' });
  scene.lock(false);
  busy = false;
};
if (import.meta.env.DEV) Object.assign(window, { __app: { gsap, scene, pick, get session() { return session; } } });
