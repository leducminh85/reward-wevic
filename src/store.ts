import { check, createSession, DEFAULT_CONFIG, drawAll, type Session } from './logic.ts';

export type Mode = 'real' | 'practice';
const MODE = 'li-xi-mai:mode';
export const keyOf = (m: Mode) => `li-xi-mai:v2:${m}`;

export const getMode = (): Mode => (localStorage.getItem(MODE) === 'practice' ? 'practice' : 'real');
export const setMode = (m: Mode) => localStorage.setItem(MODE, m);

export function save(m: Mode, s: Session) {
  localStorage.setItem(keyOf(m), JSON.stringify(s));
}
export function load(m: Mode): Session {
  const raw = localStorage.getItem(keyOf(m));
  if (raw) {
    try {
      const s = JSON.parse(raw) as Session;
      if (Array.isArray(s.packs) && !check(s.config).errors.length) {
        if (Array.isArray(s.last)) return s;
        const full = drawAll(s);
        save(m, full);
        return full;
      }
    } catch {
      /* rơi xuống phần giữ bản hỏng */
    }
    localStorage.setItem(`${keyOf(m)}:hong-${Date.now()}`, raw); // không bao giờ xoá kết quả cũ
  }
  const s = createSession(DEFAULT_CONFIG);
  save(m, s);
  return s;
}
