/** Bao đang mở và sổ ghi ai đã nhận. Không đụng mạng hay ổ đĩa để kiểm thử được độc lập. */
export type Bag = { name: string; /** nghìn đồng; null = bao Thiên Tử, giải trao riêng */ amount: number | null; numbers: number[] };
/** Màn hình lớn gửi lên. Lúc còn hiệu ứng thì open = false và bag.numbers rỗng để điện thoại không biết trước. */
export type Live = { key: string; practice: boolean; from: number; to: number; open: boolean; bag: Bag; /** các bao mở trước đó */ past: Bag[] };
export type Claim = { at: number; by: string; id: string };
export type Data = { rev: number; live: Live | null; claims: Record<string, Record<string, Claim>> };
export type View = {
  rev: number; phase: 'none' | 'opening' | 'open'; practice: boolean; to: number;
  name: string; amount: number | null; numbers: { n: number; at?: number; mine?: boolean }[];
};
export type Verdict =
  | { kind: 'ok'; n: number }
  | { kind: 'again'; n: number; at: number; mine: boolean }
  | { kind: 'wrong'; n: number; past: { name: string; amount: number | null } | null }
  | { kind: 'wait'; n: number };

export const empty = (): Data => ({ rev: 1, live: null, claims: {} });
const KEEP = 12;

const isNum = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 9999;
const isBag = (b: any): b is Bag =>
  !!b && typeof b.name === 'string' && b.name.length < 60 && (b.amount === null || isNum(b.amount) || Number.isInteger(b.amount)) && Array.isArray(b.numbers) && b.numbers.every(isNum);
export const isLive = (l: any): l is Live =>
  !!l && /^[\w-]{1,64}$/.test(l.key) && typeof l.practice === 'boolean' && typeof l.open === 'boolean' && isNum(l.from) && isNum(l.to) &&
  isBag(l.bag) && Array.isArray(l.past) && l.past.every(isBag);

export function publish(d: Data, live: Live) {
  d.live = live;
  const mine = d.claims[live.key] ?? {};
  delete d.claims[live.key];
  d.claims[live.key] = mine; // cây đang dùng luôn nằm cuối, cây cũ nhất bị bỏ trước
  for (const k of Object.keys(d.claims).slice(0, -KEEP)) delete d.claims[k];
  d.rev++;
}

export function view(d: Data, device: string): View {
  const l = d.live;
  if (!l) return { rev: d.rev, phase: 'none', practice: false, to: 0, name: '', amount: null, numbers: [] };
  const c = d.claims[l.key];
  return {
    rev: d.rev, phase: l.open ? 'open' : 'opening', practice: l.practice, to: l.to, name: l.bag.name,
    amount: l.open ? l.bag.amount : null,
    numbers: l.open ? l.bag.numbers.map((n) => (c[n] ? { n, at: c[n].at, mine: c[n].by === device } : { n })) : [],
  };
}

/** Đối chiếu một số; đúng thì ghi nhận luôn. `id` là mã của lần quét, gửi lại vì rớt mạng không bị tính hai lần. */
export function claim(d: Data, n: number, by: string, id: string, now: number): Verdict {
  const l = d.live;
  if (!l?.open) return { kind: 'wait', n };
  if (!l.bag.numbers.includes(n)) {
    const p = l.past.find((b) => b.numbers.includes(n));
    return { kind: 'wrong', n, past: p ? { name: p.name, amount: p.amount } : null };
  }
  const had = d.claims[l.key][n];
  if (had && had.id !== id) return { kind: 'again', n, at: had.at, mine: had.by === by };
  if (!had) {
    d.claims[l.key][n] = { at: now, by, id };
    d.rev++;
  }
  return { kind: 'ok', n };
}

export function unclaim(d: Data, n: number) {
  if (d.live && d.claims[d.live.key]?.[n]) {
    delete d.claims[d.live.key][n];
    d.rev++;
  }
}

/** Mắt của một điện thoại. Mỗi lần chạm để quét là một lượt mới, một lượt chỉ cho một kết quả. */
export type Eye = { turn: number; last: number; verdict: Verdict | null; /** vừa trao xong, chờ người này rời khung */ skip: number; gone: number };
export const newEye = (): Eye => ({ turn: 0, last: 0, verdict: null, skip: 0, gone: 0 });

/** Một khung hình vừa đọc xong: hai khung liền nhau ra cùng một số thì mới đối chiếu. */
export function look(d: Data, eye: Eye, turn: number, n: number | null, by: string, now: number): Verdict | null {
  if (turn < eye.turn) return null; // khung gửi từ lượt trước về muộn
  if (turn > eye.turn) Object.assign(eye, { turn, last: 0, verdict: null });
  if (eye.verdict) return eye.verdict;
  if (n === null) {
    eye.last = 0;
    if (eye.skip && ++eye.gone >= 4) eye.skip = 0;
    return null;
  }
  if (n === eye.skip) {
    eye.gone = eye.last = 0;
    return null;
  }
  if (n !== eye.last) {
    eye.last = n;
    return null;
  }
  const v = claim(d, n, by, `${by}:${turn}`, now);
  if (v.kind === 'wait') return null;
  if (v.kind === 'ok') Object.assign(eye, { skip: n, gone: 0 });
  return (eye.verdict = v);
}

/** Số to nhất trong khung; hai số to ngang nhau thì không đoán. */
export function choose(reads: { n: number; h: number }[]): number | null {
  const [a, b] = [...reads].sort((x, y) => y.h - x.h);
  return !a || (b && b.n !== a.n && a.h < b.h * 1.4) ? null : a.n;
}
