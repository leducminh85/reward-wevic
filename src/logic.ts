/** Luật chia giải và bốc số. Không đụng DOM để kiểm thử được độc lập. Tiền tính theo nghìn đồng. */
export type Tier = {
  amount: number;
  people: number;
  packs: number;
  /** Lộc lớn: không treo trên cây, dành cho những số còn lại sau cùng. */
  grand?: boolean;
};
export type Config = {
  title: string;
  subtitle: string;
  from: number;
  to: number;
  excluded: number[];
  tiers: Tier[];
};
export type Pack = {
  id: number;
  amount: number;
  count: number;
  /** Số đã bốc sẵn từ lúc tạo cây, giữ kín tới khi mở bao. */
  drawn: number[];
  /** null = chưa mở */
  numbers: number[] | null;
  order: number | null;
  look: number;
};
export type Session = {
  config: Config;
  packs: Pack[];
  /** Các số của bao Thiên Tử, cũng bốc sẵn từ đầu. */
  last: number[];
  /** Đã công bố bao Thiên Tử sau khi hết cây; mở lần nữa là xem lại. */
  finale?: boolean;
};

export const MAX_PACKS = 40;

export const DEFAULT_CONFIG: Config = {
  title: 'Thiên Tử Ban Lộc',
  subtitle: 'Xuân Đinh Mùi 2027',
  from: 1,
  to: 207,
  excluded: [],
  tiers: [
    { amount: 5000, people: 1, packs: 1, grand: true },
    { amount: 2000, people: 2, packs: 1, grand: true },
    { amount: 1000, people: 4, packs: 1, grand: true },
    { amount: 500, people: 10, packs: 2 },
    { amount: 300, people: 40, packs: 5 },
    { amount: 200, people: 150, packs: 10 },
  ],
};

/** Số nguyên ngẫu nhiên [0, n), loại bỏ phần dư để mọi số có xác suất bằng nhau. */
export function randomInt(n: number): number {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

export function shuffle<T>(input: readonly T[]): T[] {
  const a = [...input];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function participants(c: Config): number[] {
  const skip = new Set(c.excluded);
  const out: number[] = [];
  for (let n = c.from; n <= c.to; n++) if (!skip.has(n)) out.push(n);
  return out;
}

/** Chia đều số người vào các bao, chênh nhau tối đa 1. */
export function splitPeople(people: number, packs: number): number[] {
  const base = Math.floor(people / packs);
  const extra = people % packs;
  return Array.from({ length: packs }, (_, i) => base + (i < extra ? 1 : 0));
}

export type Check = {
  errors: string[];
  warnings: string[];
  people: number;
  slots: number;
  total: number;
  packs: number;
  grandSlots: number;
};

export function check(c: Config): Check {
  const errors: string[] = [];
  const warnings: string[] = [];
  const whole = (n: number) => Number.isInteger(n) && n > 0;
  const rangeOk = whole(c.from) && whole(c.to) && c.to >= c.from && c.to <= 9999;
  if (!rangeOk) errors.push('Dải số chưa hợp lệ: số đầu phải nhỏ hơn số cuối, tối đa 9999.');
  const people = rangeOk ? participants(c).length : 0;
  let slots = 0, total = 0, packs = 0, grandSlots = 0;
  if (!c.tiers.length) errors.push('Cần ít nhất một mệnh giá.');
  for (const t of c.tiers) {
    if (!whole(t.amount) || !whole(t.people) || !whole(t.packs)) {
      errors.push('Mỗi dòng cần mệnh giá, số người và số bao là số nguyên lớn hơn 0.');
      continue;
    }
    if (!t.grand && t.packs > t.people) errors.push(`Mệnh giá ${money(t.amount)}: số bao nhiều hơn số người nhận.`);
    slots += t.people;
    total += t.people * t.amount;
    if (t.grand) grandSlots += t.people;
    else packs += t.packs;
  }
  if (c.tiers.length && !packs) errors.push('Cần ít nhất một mệnh giá treo trên cây.');
  if (packs > MAX_PACKS) errors.push(`Cây treo tối đa ${MAX_PACKS} bao, hiện có ${packs}.`);
  if (rangeOk && slots > people) errors.push(`Dư ${slots - people} suất so với ${people} người tham gia.`);
  if (rangeOk && slots < people) warnings.push(`${people - slots} người chưa có suất nào. Họ sẽ nằm chung trong các số cuối cùng.`);
  return { errors: [...new Set(errors)], warnings, people, slots, total, packs, grandSlots };
}

export function createSession(config: Config): Session {
  const c = structuredClone(config);
  const flat = c.tiers.filter((t) => !t.grand).flatMap((t) =>
    splitPeople(t.people, t.packs).map((count) => ({ amount: t.amount, count })),
  );
  const looks = shuffle(flat.map((_, i) => i % 6)); // chia đều 6 chữ để tên bao không trùng
  return drawAll({
    config: c,
    packs: shuffle(flat).map((p, id) => ({ id, ...p, numbers: null, order: null, look: looks[id] })),
  });
}

/**
 * Bốc một lượt cho mọi bao chưa mở và bao Thiên Tử; bao đã mở giữ nguyên số.
 * Cũng dùng để nâng cấp cây lưu từ bản cũ, vốn chỉ bốc lúc bấm mở.
 */
export function drawAll(s: { config: Config; packs: Omit<Pack, 'drawn'>[] }): Session {
  const used = new Set(s.packs.flatMap((p) => p.numbers ?? []));
  const deck = shuffle(participants(s.config).filter((n) => !used.has(n)));
  const packs = s.packs.map((p) => ({ ...p, drawn: p.numbers ?? deck.splice(0, p.count) }));
  if (packs.some((p) => p.drawn.length !== p.count)) throw new Error('Không đủ số để chia cho các bao');
  return { config: s.config, packs, last: deck.sort((a, b) => a - b) };
}

/** Mở một bao: lộ ra các số đã bốc sẵn. Bao đã mở thì giữ nguyên. */
export function openPack(s: Session, id: number): Session {
  const pack = s.packs.find((p) => p.id === id);
  if (!pack) throw new Error(`Không có bao ${id}`);
  if (pack.numbers) return s;
  const order = s.packs.filter((p) => p.numbers).length + 1;
  return { ...s, packs: s.packs.map((p) => (p.id === id ? { ...p, numbers: p.drawn, order } : p)) };
}

/** Các số chưa được xổ, từ nhỏ tới lớn. */
export function remaining(s: Session): number[] {
  const used = new Set(s.packs.flatMap((p) => p.numbers ?? []));
  return participants(s.config).filter((n) => !used.has(n));
}

export const grandTiers = (c: Config) => c.tiers.filter((t) => t.grand).sort((a, b) => b.amount - a.amount);

export function summary(s: Session) {
  const opened = s.packs.filter((p) => p.numbers);
  return {
    packsLeft: s.packs.length - opened.length,
    peopleDone: opened.reduce((a, p) => a + p.count, 0),
    peopleAll: s.packs.reduce((a, p) => a + p.count, 0),
    paid: opened.reduce((a, p) => a + p.count * p.amount, 0),
    total: s.packs.reduce((a, p) => a + p.count * p.amount, 0),
  };
}

export const money = (k: number) => `${(k * 1000).toLocaleString('vi-VN')}đ`;
export const moneyShort = (k: number) =>
  k >= 1000 ? `${(k / 1000).toLocaleString('vi-VN')} triệu` : `${k}K`;

export function toCSV(s: Session): string {
  const rows: [number, number | string, number | string][] = s.packs
    .filter((p) => p.numbers)
    .flatMap((p) => p.numbers!.map((n): [number, number, number] => [n, p.amount * 1000, p.order!]));
  // Mở hết cây thì ghi luôn các số cuối, để trống phần tiền vì trao bên ngoài.
  if (!summary(s).packsLeft) rows.push(...remaining(s).map((n): [number, string, string] => [n, '', 'Lộc lớn']));
  rows.sort((a, b) => a[0] - b[0]);
  return '\uFEFF' + ['Số,Tiền lì xì (đồng),Bao mở thứ', ...rows.map((r) => r.join(','))].join('\r\n');
}
