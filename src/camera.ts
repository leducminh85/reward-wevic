/**
 * Trang quét số trên điện thoại. Khung hình được gửi gối đầu nhau, không chờ khung trước về, nên mạng xa vẫn nhanh.
 * Máy chủ đọc số, thấy hai khung trùng nhau thì đối chiếu với bao đang mở. Có kết quả thì dừng, chạm một cái để quét tiếp.
 */
import '@fontsource/charm/700.css';
import '@fontsource/yeseva-one/400.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import './quet.css';
import type { Verdict, View } from '../claims.ts';
import { drumRings, mountains } from './art.ts';
import { money } from './logic.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const app = $('#app'), video = $<HTMLVideoElement>('#video'), undo = $<HTMLButtonElement>('#undo');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const device = localStorage.getItem('li-xi-mai:may') ?? crypto.randomUUID();
localStorage.setItem('li-xi-mai:may', device);

let view: View | null = null;
let stream: MediaStream | null = null;
let shown: Exclude<Verdict, { kind: 'wait' }> | null = null;
/** Lượt quét, luôn tăng kể cả khi tải lại trang. */
let turn = Date.now();
let lost = false;

async function call<T>(path: string, body?: BodyInit, extra = ''): Promise<T> {
  const r = await fetch(`/api/${path}?may=${device}${extra}`, { method: body === undefined ? 'GET' : 'POST', body, signal: AbortSignal.timeout(6000) });
  if (r.status === 401) location.reload(); // hết phiên: quay lại trang nhập mật khẩu
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

const clock = (t: number) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

function render() {
  const v = view, open = v?.phase === 'open';
  $('#name').textContent = !v || v.phase === 'none' ? 'Thiên Tử Ban Lộc' : v.name;
  const got = v?.numbers.filter((x) => x.at).length;
  $('#info').textContent = lost ? 'Mất kết nối, đang thử lại…'
    : !v ? 'Đang kết nối…'
    : (v.practice ? 'Diễn tập · ' : '') + (v.phase === 'none' ? 'Chưa mở bao nào' : !open ? 'Đang mở bao…' : `${v.amount === null ? 'Lộc lớn' : money(v.amount)} · Đã nhận ${got}/${v.numbers.length}`);
}
function show(v: View) {
  if (view && v.rev <= view.rev) return; // các khung gửi gối đầu có thể về lộn thứ tự
  const changed = view && (view.name !== v.name || view.phase !== v.phase);
  view = v;
  if (changed) again();
  render();
}
function setLost(on: boolean) {
  if (lost === on) return;
  lost = on;
  render();
}

/* Tiếng báo: đúng thì hai nốt lên, sai thì trầm, đã nhận thì hai nốt bằng */
let ac: AudioContext | null = null;
function beep(kind: 'ok' | 'wrong' | 'again') {
  navigator.vibrate?.({ ok: [90], wrong: [260, 90, 260], again: [90, 70, 90] }[kind]);
  if (!ac) return;
  void ac.resume();
  const notes = { ok: [880, 1320], wrong: [190, 150], again: [560, 560] }[kind];
  notes.forEach((f, i) => {
    const o = ac!.createOscillator(), g = ac!.createGain(), t = ac!.currentTime + i * 0.16;
    o.type = kind === 'wrong' ? 'sawtooth' : 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'wrong' ? 0.32 : 0.2));
    o.connect(g).connect(ac!.destination);
    o.start(t);
    o.stop(t + 0.35);
  });
}

const ICON = { ok: 'M4 12.5l5.5 5.5L20 7', wrong: 'M5 5l14 14M19 5L5 19', again: 'M12 4v10M12 19.5v.01' };
function result(v: Exclude<Verdict, { kind: 'wait' }>) {
  shown = v;
  app.dataset.kind = v.kind;
  $('#v-icon').setAttribute('d', ICON[v.kind]);
  $('#v-n').textContent = String(v.n);
  $('#v-title').textContent = { ok: 'Đúng, trao lì xì', wrong: 'Không có trong bao này', again: 'Số này đã nhận rồi' }[v.kind];
  $('#v-text').textContent =
    v.kind === 'ok' ? `${view!.name} · ${view!.amount === null ? 'Lộc lớn' : money(view!.amount)}`
    : v.kind === 'again' ? `${v.mine ? 'Máy này' : 'Máy khác'} đã ghi nhận lúc ${clock(v.at)}`
    : v.past ? `Thuộc bao ${v.past.name}${v.past.amount ? ` (${money(v.past.amount)})` : ''} đã mở trước đó`
    : 'Chưa có trong bao nào đã mở';
  $('#next').textContent = v.kind === 'ok' ? 'Chạm để quét tiếp' : 'Chạm để quét lại';
  undo.textContent = v.kind === 'ok' ? 'Nhầm, bỏ ghi nhận' : 'Bỏ ghi nhận số này';
  undo.hidden = v.kind === 'wrong';
  $('#idle').hidden = true;
  $('#verdict').hidden = $('#next').hidden = false;
  beep(v.kind);
}
/** Sang lượt quét mới. */
function again() {
  turn = Math.max(turn + 1, Date.now());
  shown = null;
  delete app.dataset.kind;
  $('#idle').hidden = false;
  $('#verdict').hidden = $('#next').hidden = undo.hidden = true;
}
document.addEventListener('click', (e) => {
  if (shown && !undo.contains(e.target as Node)) again();
});
undo.onclick = async () => {
  if (!shown) return;
  undo.disabled = true;
  try {
    const r = await call<{ view: View }>('bo', JSON.stringify({ n: shown.n }));
    again();
    show(r.view);
  } catch {
    $('#v-text').textContent = 'Chưa bỏ được vì mất kết nối, hãy bấm lại';
  }
  undo.disabled = false;
};

/* Camera */
const SIZE = 448;
const canvas = document.createElement('canvas');
canvas.width = canvas.height = SIZE;
const ctx = canvas.getContext('2d')!;
function shoot(): Promise<Blob | null> {
  const s = Math.min(video.videoWidth, video.videoHeight); // đúng phần vuông đang thấy trên màn hình
  ctx.drawImage(video, (video.videoWidth - s) / 2, (video.videoHeight - s) / 2, s, s, 0, 0, SIZE, SIZE);
  return new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.6));
}
async function openCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  video.srcObject = stream;
  await video.play();
}
const awake = () => void navigator.wakeLock?.request('screen').catch(() => {});

const start = $<HTMLButtonElement>('#start');
start.onclick = async () => {
  start.disabled = true;
  ac ??= new AudioContext();
  void ac.resume();
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
    await openCamera();
    awake();
    $('#welcome').hidden = true;
  } catch (e) {
    const name = (e as DOMException).name;
    $('#w-text').hidden = false;
    $('#w-text').textContent =
      name === 'NotAllowedError' ? 'Camera đang bị chặn. Hãy cho phép camera cho trang này trong cài đặt trình duyệt rồi bấm lại.'
      : name === 'NotSupportedError' ? 'Trình duyệt này không mở được camera. Hãy mở trang bằng Safari hoặc Chrome, đừng mở trong Zalo hay Facebook.'
      : name === 'NotFoundError' ? 'Không tìm thấy camera trên máy này.'
      : 'Chưa mở được camera. Hãy tắt ứng dụng khác đang dùng camera rồi bấm lại.';
    start.textContent = 'Thử lại';
  }
  start.disabled = false;
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !stream) return;
  awake();
  const t = stream.getVideoTracks()[0];
  if (t.readyState === 'ended') openCamera().catch(() => ($('#welcome').hidden = false));
  else void video.play().catch(() => {});
});

/** Mỗi 80 ms một khung, tối đa 5 khung đang trên đường. */
const GAP = 80, FLIGHT = 5;
let flying = 0, fails = 0;
const scanning = () => !!stream && $('#welcome').hidden && view?.phase === 'open' && !shown && !document.hidden && video.videoWidth > 0;
async function send() {
  const at = turn;
  flying++;
  try {
    const img = await shoot();
    if (!img) return;
    const r = await call<{ verdict: Verdict | null; view: View | null }>('doc', img, `&rev=${view!.rev}&luot=${at}`);
    fails = 0;
    setLost(false);
    if (r.view) show(r.view);
    if (r.verdict && r.verdict.kind !== 'wait' && at === turn && !shown) result(r.verdict);
  } catch (e) {
    if ((e as Error).message !== '503' && ++fails >= 3) setLost(true);
    await sleep(300);
  } finally {
    flying--;
  }
}
setInterval(() => scanning() && flying < FLIGHT && void send(), GAP);
void (async () => {
  for (;;) {
    if (!scanning() && !document.hidden)
      try {
        show(await call<View>('bao'));
        setLost(false);
      } catch {
        setLost(true);
      }
    await sleep(600);
  }
})();

/* Nền sơn son: mặt trống đồng sau khung camera, núi ở chân, cùng nét với màn Thiên Tử Ban Lộc */
function paint() {
  const c = $<HTMLCanvasElement>('#bg'), k = Math.min(2, devicePixelRatio), W = (c.width = innerWidth * k), H = (c.height = innerHeight * k), g = c.getContext('2d')!;
  const f = $('#cam').getBoundingClientRect(), cx = (f.x + f.width / 2) * k, cy = (f.y + f.height / 2) * k;
  const sky = g.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(W, H) * 0.62);
  sky.addColorStop(0, '#d8361f');
  sky.addColorStop(0.45, '#a51a19');
  sky.addColorStop(1, '#3d070d');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,190,90,.055)';
  for (let i = 0; i < 24; i += 2) {
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, W + H, (i * Math.PI) / 12, ((i + 1) * Math.PI) / 12);
    g.fill();
  }
  const R = f.width * k * 1.62;
  g.globalAlpha = 0.5;
  for (const r of drumRings(1000)) g.drawImage(r, cx - R / 2, cy - R / 2, R, R);
  g.globalAlpha = 1;
  const mw = Math.max(W, H * 0.8), mh = mw * 0.16;
  for (const l of [0, 1] as const) g.drawImage(mountains(1920, 300, l, 'red'), (W - mw) / 2, H - mh * (l ? 0.85 : 1), mw, mh);
}
render();
paint();
addEventListener('resize', paint);
document.documentElement.classList.add('ready');
setTimeout(() => $('#boot').remove(), 600);
