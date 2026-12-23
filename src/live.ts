/** Báo cho máy chủ biết bao đang mở, để trang /camera đối chiếu. Hỏng mạng cũng không được làm đứng màn hình lớn. */
import type { Bag, Live } from '../claims.ts';
import { type Session } from './logic.ts';
import { bagName } from './names.ts';
import type { Mode } from './store.ts';

/** Mã riêng của từng cây (FNV-1a trên toàn bộ số đã bốc), để cây mới có sổ đã nhận mới. */
function keyOf(s: Session, mode: Mode) {
  let h = 0xcbf29ce484222325n;
  for (const c of JSON.stringify([s.last, s.packs.map((p) => [p.amount, p.drawn])])) h = ((h ^ BigInt(c.charCodeAt(0))) * 0x100000001b3n) & 0xffffffffffffffffn;
  return `${mode}-${h.toString(16)}`;
}

let next: Live | null = null, sending = false;
async function flush() {
  if (sending) return;
  sending = true;
  while (next) {
    const now = next;
    try {
      const r = await fetch('/api/bao', { method: 'POST', body: JSON.stringify(now), signal: AbortSignal.timeout(8000) });
      if (!r.ok && r.status >= 500) throw new Error(String(r.status));
      if (!r.ok) console.warn('Máy chủ không nhận bao đang mở', r.status);
      if (next === now) next = null;
    } catch {
      await new Promise((r) => setTimeout(r, 1500)); // thử lại với bản mới nhất
    }
  }
  sending = false;
}

export function announce(s: Session, mode: Mode, id: number | 'grand', open: boolean) {
  const bags = s.packs.filter((p) => p.numbers).map((p) => ({ id: p.id as number | 'grand', name: bagName(s.packs, p.id), amount: p.amount as number | null, numbers: p.numbers! }));
  const bag = id === 'grand' ? { name: 'Thiên Tử', amount: null, numbers: s.last } : bags.find((b) => b.id === id)!;
  const strip = (b: Bag): Bag => ({ name: b.name, amount: b.amount, numbers: b.numbers });
  next = {
    key: keyOf(s, mode), practice: mode === 'practice', from: s.config.from, to: s.config.to, open,
    bag: open ? strip(bag) : { name: bag.name, amount: null, numbers: [] },
    past: bags.filter((b) => b.id !== id).map(strip),
  };
  void flush();
}
