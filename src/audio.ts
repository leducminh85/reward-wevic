/**
 * Nhạc nền là bản thu trong public/. Muốn đổi bài: chép file vào public/nhac-nen.mp3, file đó được ưu tiên.
 * Không có bài nào thì dùng khí nhạc tổng hợp bằng WebAudio. Hiệu ứng luôn là âm tổng hợp.
 */
const TRACKS = ['nhac-nen.mp3', 'rice-and-wine.mp3'];
const KEY = 'li-xi-mai:sound';
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Độ to trung bình của nhạc nền, bài nào cũng được đưa về mức này. */
const LOUDNESS = 0.15;
function rms(b: AudioBuffer) {
  const d = b.getChannelData(0);
  let e = 0, n = 0;
  for (let i = 0; i < d.length; i += 17, n++) e += d[i] * d[i];
  return Math.max(0.02, Math.sqrt(e / n));
}

/**
 * Tải trọn bài ngay khi mở trang rồi mới phát. Phát kiểu vừa tải vừa nghe thì
 * mạng nghẽn một nhịp là nhạc dừng luôn, phím media hay rút tai nghe cũng làm nhạc tắt.
 */
async function loadTrack(): Promise<AudioBuffer | null> {
  for (const src of TRACKS)
    for (let tries = 0; tries < 4; tries++) {
      try {
        const r = await fetch(src);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        if (!r.headers.get('content-type')?.startsWith('audio')) {
          void r.body?.cancel();
          break; // không có file này, thử bài kế
        }
        return await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await r.arrayBuffer());
      } catch (e) {
        console.warn('Chưa tải được nhạc nền, thử lại', src, e);
        await new Promise((f) => setTimeout(f, 1500 * (tries + 1)));
      }
    }
  return null;
}

export function createAudio() {
  const track = loadTrack();
  let ac: AudioContext | null = null;
  let master: GainNode, music: GainNode, side: GainNode, sfx: GainNode, noise: AudioBuffer;
  let on = localStorage.getItem(KEY) !== 'off';
  const LEVEL = 1;

  async function start() {
    if (ac) return void ac.resume();
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = on ? 0.9 : 0;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.008;
    comp.release.value = 0.25;
    // chặn đỉnh: nhiều tiếng dồn cùng lúc (pháo, trống, chuông) cũng không vỡ loa
    const lim = ac.createDynamicsCompressor();
    lim.threshold.value = -5;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.1;
    const out = ac.createGain();
    out.gain.value = 0.85;
    master.connect(comp).connect(lim).connect(out).connect(ac.destination);
    music = ac.createGain();
    music.gain.value = 0;
    music.gain.linearRampToValueAtTime(LEVEL, ac.currentTime + 3);
    sfx = ac.createGain();
    sfx.gain.value = 0.85;
    // không gian đại điện
    const rev = ac.createConvolver(), n = Math.floor(ac.sampleRate * 3.4), ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n, a = 0.55 - 0.45 * k; // đuôi vang tối dần
        lp += a * (Math.random() * 2 - 1 - lp);
        d[i] = lp * (1 - k) ** 3 * Math.min(1, i / 400);
      }
    }
    rev.buffer = ir;
    const wet = ac.createGain();
    wet.gain.value = 0.5;
    side = ac.createGain();
    music.connect(side);
    side.connect(master);
    sfx.connect(master);
    side.connect(rev);
    sfx.connect(rev);
    rev.connect(wet).connect(master);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    if (!(await playFile(rev))) compose();
  }

  /** Phát bản thu đã tải sẵn, lặp mãi; trả về false nếu không có bài nào. */
  async function playFile(wetSend: AudioNode) {
    const buffer = await track;
    if (!buffer) return false;
    side.disconnect(wetSend); // bản thu đã có độ vang sẵn
    const src = ac!.createBufferSource(), g = ac!.createGain();
    src.buffer = buffer;
    src.loop = true;
    g.gain.setValueAtTime(0, ac!.currentTime);
    g.gain.linearRampToValueAtTime(LOUDNESS / rms(buffer), ac!.currentTime + 2);
    src.connect(g).connect(music);
    src.start();
    return true;
  }

  /* ── Nhạc cụ ── */
  const env = (g: GainNode, t: number, vol: number, att: number, hold: number, rel: number) => {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + att);
    g.gain.setValueAtTime(vol, t + att + hold);
    g.gain.setTargetAtTime(0, t + att + hold, rel / 4);
  };
  /** Dàn dây / kèn: răng cưa lệch tông qua lọc mở dần. */
  function strings(notes: number[], t: number, dur: number, vol: number, bright: number, att: number, out: AudioNode) {
    const f = ac!.createBiquadFilter(), g = ac!.createGain();
    f.type = 'lowpass';
    f.Q.value = 0.4;
    f.frequency.setValueAtTime(bright * 0.4, t);
    f.frequency.linearRampToValueAtTime(bright, t + Math.min(dur * 0.6, att * 1.6));
    f.frequency.linearRampToValueAtTime(bright * 0.5, t + dur + 0.8);
    env(g, t, vol / Math.sqrt(notes.length), att, Math.max(0, dur - att), 1.6);
    f.connect(g).connect(out);
    const end = t + dur + 1.8;
    for (const n of notes)
      for (const [cents, pan] of [[-8, -0.6], [1, 0], [9, 0.6]]) {
        const o = ac!.createOscillator(), p = ac!.createStereoPanner(), v = ac!.createOscillator(), vg = ac!.createGain();
        o.type = 'sawtooth';
        o.frequency.value = hz(n);
        o.detune.value = cents;
        v.frequency.value = 4.6 + pan * 0.7;
        vg.gain.setValueAtTime(0, t);
        vg.gain.linearRampToValueAtTime(5, t + Math.min(1.2, dur));
        v.connect(vg).connect(o.detune);
        p.pan.value = pan;
        o.connect(p).connect(f);
        o.start(t);
        v.start(t);
        o.stop(end);
        v.stop(end);
      }
  }
  /** Chuông pha lê. */
  function bell(n: number, t: number, vol: number, dur: number, pan: number, out: AudioNode) {
    const p = ac!.createStereoPanner();
    p.pan.value = pan;
    p.connect(out);
    for (const [r, a, d] of [[1, 1, 1], [2, 0.32, 0.6], [3.01, 0.13, 0.32], [5.4, 0.04, 0.12]]) {
      const o = ac!.createOscillator(), g = ac!.createGain();
      o.frequency.value = hz(n) * r;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol * a, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * d);
      o.connect(g).connect(p);
      o.start(t);
      o.stop(t + dur * d + 0.02);
    }
  }
  function hiss(type: BiquadFilterType, f0: number, f1: number, t: number, att: number, dur: number, vol: number, out: AudioNode) {
    const s = ac!.createBufferSource(), f = ac!.createBiquadFilter(), g = ac!.createGain();
    s.buffer = noise;
    s.loop = true;
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }
  function taiko(t: number, v: number, out: AudioNode) {
    const o = ac!.createOscillator(), g = ac!.createGain();
    o.frequency.setValueAtTime(118, t);
    o.frequency.exponentialRampToValueAtTime(47, t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 1);
    hiss('lowpass', 900, 180, t, 0.002, 0.11, v * 0.5, out);
  }
  function sub(n: number, t: number, dur: number, vol: number) {
    const o = ac!.createOscillator(), g = ac!.createGain();
    o.type = 'triangle';
    o.frequency.value = hz(n);
    env(g, t, vol, 0.12, dur - 0.3, 0.8);
    o.connect(g).connect(music);
    o.start(t);
    o.stop(t + dur + 1);
  }

  /* ── Bản nhạc: 32 nhịp, dày dần rồi lắng xuống ── */
  const CHORDS: [number, number[]][] = [
    [38, [57, 62, 64, 69]], [35, [57, 62, 66, 69]], [43, [59, 62, 66, 69]], [33, [57, 62, 64, 69]],
    [40, [59, 62, 66, 67]], [43, [59, 62, 67, 69]], [42, [57, 62, 66, 69]], [45, [57, 61, 64, 71]],
  ];
  // [phách bắt đầu, độ dài, nốt] trên 8 nhịp
  const LEAD: [number, number, number][] = [
    [0, 3, 74], [3, 1, 76], [4, 2.5, 78], [6.5, 1.5, 76], [8, 3, 74], [11, 1, 71], [12, 4, 69],
    [16, 2, 71], [18, 2, 74], [20, 3, 79], [23, 1, 78], [24, 2, 78], [26, 2, 74], [28, 4, 76],
  ];
  const ARP = [0, 2, 1, 3, 2, 3, 1, 2];
  function compose() {
    const beat = 60 / 78;
    let bar = 0, next = ac!.currentTime + 0.15;
    const write = (b: number, t: number) => {
      const part = Math.floor(b / 8) % 4, i = b % 8, [root, ch] = CHORDS[i];
      const big = part === 1 || part === 2;
      strings(ch, t, beat * 4, big ? 0.17 : 0.13, [800, 1250, 1700, 900][part], 0.9, music);
      sub(root, t, beat * 4, big ? 0.24 : 0.17);
      ARP.forEach((k, j) => {
        if (part === 3 && j % 2) return;
        bell(ch[k] + 12, t + (j * beat) / 2, (j % 4 ? 0.045 : 0.07) * (part === 2 ? 1.25 : 1), 1.7, j % 2 ? 0.45 : -0.45, music);
      });
      if (big) for (const [p, v] of [[0, 0.5], [1.5, 0.2], [2, 0.34], [3.5, 0.18], ...(part === 2 ? [[2.75, 0.14], [3.75, 0.24]] : [])]) taiko(t + p * beat, v, music);
      if (part && part < 3)
        for (const [s, d, n] of LEAD)
          if (Math.floor(s / 4) === i) strings(part === 2 ? [n, n - 12] : [n], t + (s % 4) * beat, d * beat * 0.92, 0.1, 2300, 0.16, music);
      if (i === 7 && part < 2) hiss('highpass', 3000, 7000, t + beat * 1.5, beat * 2.4, beat * 2.7, 0.07, music);
      if (i === 0 && part) hiss('highpass', 5200, 3800, t, 0.01, 2.6, 0.05, music);
    };
    window.setInterval(() => {
      if (!ac || ac.state !== 'running') return;
      if (next < ac.currentTime) next = ac.currentTime + 0.1;
      if (next < ac.currentTime + 0.6) {
        write(bar++, next);
        next += beat * 4;
      }
    }, 150);
  }

  // máy ngủ dậy hay đổi loa có thể làm âm thanh tạm dừng: chạm vào trang là chạy lại
  window.addEventListener('pointerdown', () => void (ac && ac.state !== 'running' && ac.resume()));

  /* ── Hiệu ứng ── */
  const play = (f: (t: number) => void) => {
    if (ac && on) f(ac.currentTime + 0.005);
  };
  /** Hiệu ứng chính: nhạc né xuống trong `sec` giây rồi trở lại từ từ. */
  let dipEnd = 0;
  const hit = (sec: number, f: (t: number) => void) => play((t) => {
    dipEnd = Math.max(dipEnd, t + sec);
    side.gain.cancelScheduledValues(t);
    side.gain.setTargetAtTime(0.35, t, 0.04);
    side.gain.setTargetAtTime(1, dipEnd, 0.5);
    f(t);
  });
  const PENTA = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95];
  return {
    start: () => void start(),
    get on() {
      return on;
    },
    toggle() {
      on = !on;
      localStorage.setItem(KEY, on ? 'on' : 'off');
      if (ac) master.gain.setTargetAtTime(on ? 0.9 : 0, ac.currentTime, 0.05);
      return on;
    },
    duck: (v: boolean) => {
      if (ac) music.gain.setTargetAtTime(v ? LEVEL * 0.45 : LEVEL, ac.currentTime, 0.4);
    },
    drum: (v = 1) => hit(0.5, (t) => taiko(t, 0.75 * v, sfx)),
    /** Dồn trống hồi hộp: thưa rồi dày, kèm dây căng dần. */
    roll: (sec: number) => hit(sec, (t) => {
      for (let k = 0; k < sec;) {
        const u = k / sec;
        taiko(t + k, 0.12 + 0.4 * u * u, sfx);
        k += 0.3 - 0.2 * u;
      }
      strings([57, 58, 64], t, sec, 0.12, 2400, sec * 0.9, sfx);
      hiss('highpass', 1500, 6500, t, sec * 0.95, sec + 0.05, 0.1, sfx);
    }),
    hover: () => play((t) => bell(PENTA[2 + Math.floor(Math.random() * 4)], t, 0.045, 0.5, 0, sfx)),
    rustle: () => hit(0.5, (t) => {
      hiss('bandpass', 2600, 4200, t, 0.05, 0.2, 0.08, sfx);
      hiss('bandpass', 3400, 2400, t + 0.24, 0.05, 0.22, 0.07, sfx);
    }),
    whoosh: () => play((t) => hiss('bandpass', 350, 1700, t, 0.35, 0.75, 0.6, sfx)),
    tick: () => play((t) => {
      const o = ac!.createOscillator(), g = ac!.createGain();
      o.frequency.setValueAtTime(980, t);
      o.frequency.exponentialRampToValueAtTime(520, t + 0.03);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      o.connect(g).connect(sfx);
      o.start(t);
      o.stop(t + 0.04);
    }),
    lock: (i: number) => hit(0.6, (t) => {
      const n = PENTA[i % PENTA.length];
      bell(n, t, 0.2, 1.5, ((i % 5) - 2) * 0.25, sfx);
      bell(n - 12, t, 0.11, 1.1, 0, sfx);
      taiko(t, 0.18, sfx);
    }),
    coins: (n: number) => hit(Math.min(22, n) * 0.07, (t) => {
      for (let i = 0; i < Math.min(22, n); i++) bell(PENTA[Math.floor(Math.random() * 10)] + 12, t + i * 0.07 + Math.random() * 0.05, 0.035, 0.7, Math.random() * 1.6 - 0.8, sfx);
    }),
    /** Khoảnh khắc bung sáng. */
    gong: () => hit(1.6, (t) => {
      taiko(t, 0.95, sfx);
      hiss('highpass', 6500, 2600, t, 0.006, 2.6, 0.16, sfx);
      strings([38, 50, 57], t, 0.9, 0.2, 900, 0.02, sfx);
    }),
    /** Hợp âm khải hoàn, giải càng lớn càng dài. */
    fanfare: (tier: number) => hit(1.2 + tier * 0.5, (t) => {
      const seq = [[62, 66, 69, 74], [67, 71, 74, 79], [69, 73, 76, 81], [74, 78, 81, 86]];
      const use = tier === 1 ? [seq[3]] : tier === 2 ? [seq[2], seq[3]] : seq;
      const step = tier >= 4 ? 0.42 : 0.3;
      use.forEach((c, i) => {
        const last = i === use.length - 1, at = t + i * step;
        strings(c, at, last ? 0.8 + tier * 0.45 : step * 0.8, 0.19 + tier * 0.02, 2600 + tier * 350, 0.035, sfx);
        if (tier > 1) taiko(at, last ? 0.75 : 0.42, sfx);
        if (last) c.forEach((n, k) => bell(n + 12, at + k * 0.06, 0.08, 2.4, k * 0.4 - 0.6, sfx));
      });
    }),
    /** Trời đỏ buông thành đêm: gió hạ dần, dây trầm dâng, chuông rơi từ cao xuống. */
    nightfall: (sec: number) => play((t) => {
      hiss('bandpass', 2200, 190, t, sec * 0.3, sec, 0.3, sfx);
      strings([38, 50, 57, 62], t + 0.1, sec * 0.7, 0.2, 1500, sec * 0.35, sfx);
      for (let i = 0; i < 10; i++) bell(PENTA[9 - i] + (i % 2 ? 0 : 12), t + 0.25 + (i / 10) * sec * 0.75, 0.055, 1.8, i % 2 ? 0.5 : -0.5, sfx);
      taiko(t + sec * 0.62, 0.6, sfx);
    }),
    /** Đêm lùi, trời đỏ trở lại: ngược với nightfall. */
    sunrise: (sec: number) => play((t) => {
      hiss('bandpass', 220, 2400, t, sec * 0.7, sec, 0.26, sfx);
      strings([45, 57, 62, 66], t + sec * 0.2, sec * 0.7, 0.18, 2200, sec * 0.5, sfx);
      for (let i = 0; i < 8; i++) bell(PENTA[i], t + (i / 8) * sec * 0.8, 0.05, 1.5, i % 2 ? 0.4 : -0.4, sfx);
      taiko(t + sec, 0.6, sfx);
    }),
    /** Thân mai vươn lên: đất rung nhẹ, gỗ cựa mình, chuông leo dần. */
    growTree: (sec: number) => play((t) => {
      hiss('lowpass', 120, 520, t, sec * 0.5, sec, 0.35, sfx);
      for (let i = 0; i < 7; i++) hiss('bandpass', 420 + Math.random() * 300, 260, t + (i / 7) * sec * 0.9 + Math.random() * 0.08, 0.02, 0.13, 0.16, sfx);
      for (let i = 0; i < 12; i++) bell(PENTA[i % 5] + 12 * Math.floor(i / 5) - 12, t + sec * (i / 12) ** 0.8, 0.05, 1.3, (i % 3) * 0.4 - 0.4, sfx);
    }),
    /** Hoa nở rộ: tiếng lấp lánh thưa rồi dày. */
    bloom: (sec: number) => play((t) => {
      const n = Math.round(9 * sec);
      for (let i = 0; i < n; i++) bell(PENTA[Math.floor(Math.random() * 10)] + 12, t + sec * (i / n) ** 0.65, 0.022, 0.9, Math.random() * 1.8 - 0.9, sfx);
      hiss('highpass', 5000, 8000, t, sec * 0.8, sec, 0.03, sfx);
    }),
    /** Vật nhỏ bật ra: bao treo lên cành, bông hoa hiện ra. */
    pop: (i: number, v = 1) => play((t) => {
      const o = ac!.createOscillator(), g = ac!.createGain(), f = hz(PENTA[i % 6] - 12);
      o.type = 'triangle';
      o.frequency.setValueAtTime(f * 0.6, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.24 * v, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g).connect(sfx);
      o.start(t);
      o.stop(t + 0.26);
    }),
    /** Đóng triện: tên bao hiện ra. */
    seal: () => hit(1.4, (t) => {
      taiko(t, 0.7, sfx);
      hiss('bandpass', 1500, 500, t, 0.004, 0.16, 0.3, sfx);
      [74, 78, 81, 86].forEach((n, i) => bell(n, t + 0.05 + i * 0.075, 0.1, 1.9, i * 0.4 - 0.6, sfx));
      strings([50, 57, 62], t, 0.8, 0.13, 1700, 0.05, sfx);
    }),
    click: () => play((t) => {
      hiss('bandpass', 1900, 1100, t, 0.002, 0.05, 0.22, sfx);
      bell(81, t, 0.05, 0.3, 0, sfx);
    }),
    /** Bảng nút sổ ra như xoè quạt. */
    fan: () => play((t) => {
      for (let i = 0; i < 5; i++) hiss('bandpass', 1500 + i * 420, 1200 + i * 420, t + i * 0.035, 0.003, 0.045, 0.1, sfx);
    }),
    paper: (opening: boolean) => play((t) => {
      hiss('bandpass', opening ? 900 : 2600, opening ? 2800 : 800, t, 0.06, 0.26, 0.13, sfx);
      (opening ? [78, 86] : [86, 78]).forEach((n, i) => bell(n, t + 0.05 + i * 0.08, 0.05, 0.7, 0, sfx));
    }),
    boom: () => hit(0.5, (t) => {
      taiko(t, 0.45, sfx);
      hiss('lowpass', 900, 130, t, 0.01, 0.9, 0.2, sfx);
      hiss('highpass', 4200, 7000, t + 0.16, 0.05, 0.8, 0.035, sfx);
    }),
  };
}
export type Audio = ReturnType<typeof createAudio>;
