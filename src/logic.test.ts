import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, check, createSession, drawAll, openPack, participants, randomInt, shuffle, splitPeople, remaining, summary, toCSV } from './logic.ts';
import { BAGS, bagName } from './names.ts';

test('cấu hình mặc định: đúng 60 triệu, 207 người, 17 bao trên cây, 7 suất lộc lớn', () => {
  const c = check(DEFAULT_CONFIG);
  assert.deepEqual([c.total, c.slots, c.people, c.packs, c.grandSlots], [60000, 207, 207, 17, 7]);
  assert.deepEqual([c.errors, c.warnings], [[], []]);
});

test('mở hết cây: còn đúng 7 số cuối, không trùng, không lẫn lộc lớn (200 lượt)', () => {
  for (let r = 0; r < 200; r++) {
    let s = createSession(DEFAULT_CONFIG);
    for (const id of shuffle(s.packs.map((p) => p.id))) s = openPack(s, id);
    const last = remaining(s);
    assert.equal(last.length, 7);
    const all = [...s.packs.flatMap((p) => p.numbers!), ...last].sort((a, b) => a - b);
    assert.deepEqual(all, participants(DEFAULT_CONFIG));
    assert.equal(summary(s).paid, 47000);
    assert.ok(s.packs.every((p) => p.amount < 1000));
    assert.equal(toCSV(s).split('\r\n').length, 208);
  }
});

test('mở lại bao đã mở không bốc số mới', () => {
  const s = openPack(createSession(DEFAULT_CONFIG), 3);
  assert.equal(openPack(s, 3), s);
});

test('số vắng mặt không bao giờ được bốc', () => {
  const tiers = DEFAULT_CONFIG.tiers.map((t) => (t.amount === 200 ? { ...t, people: 148 } : t));
  const cfg = { ...DEFAULT_CONFIG, excluded: [7, 207], tiers };
  assert.deepEqual(check(cfg).errors, []);
  let s = createSession(cfg);
  for (const p of s.packs) s = openPack(s, p.id);
  const all = s.packs.flatMap((p) => p.numbers!);
  assert.equal(new Set(all).size, 198);
  assert.ok(!all.includes(7) && !all.includes(207));
});

test('báo lỗi khi suất nhiều hơn người', () => {
  assert.equal(check({ ...DEFAULT_CONFIG, excluded: [1] }).errors.length, 1);
});

test('chia bao chênh nhau tối đa 1', () => {
  assert.deepEqual(splitPeople(148, 10), [15, 15, 15, 15, 15, 15, 15, 15, 14, 14]);
});

test('giải 5 triệu chia đều cơ hội cho mọi số', () => {
  const N = 207 * 200;
  const hit = new Array(207).fill(0);
  for (let i = 0; i < N; i++) hit[randomInt(207)]++;
  const chi = hit.reduce((a, h) => a + (h - 200) ** 2 / 200, 0);
  assert.ok(chi < 310, `chi2=${chi}`); // bậc tự do 206, ngưỡng rất rộng
});

test('số bốc sẵn từ đầu: mở theo thứ tự nào cũng ra đúng số đó', () => {
  const s0 = createSession(DEFAULT_CONFIG);
  assert.equal(s0.last.length, 7);
  assert.equal(new Set([...s0.last, ...s0.packs.flatMap((p) => p.drawn)]).size, 207);
  let s = s0;
  for (const id of shuffle(s.packs.map((p) => p.id))) s = openPack(s, id);
  s.packs.forEach((p, i) => assert.deepEqual(p.numbers, s0.packs[i].drawn));
  assert.deepEqual(remaining(s), s0.last);
});

test('nâng cấp cây cũ giữ nguyên bao đã mở', () => {
  const s0 = openPack(openPack(createSession(DEFAULT_CONFIG), 2), 5);
  const old = { config: s0.config, packs: s0.packs.map(({ drawn: _, ...p }) => p) };
  const s = drawAll(old);
  assert.deepEqual(s.packs[2].numbers, s0.packs[2].numbers);
  assert.deepEqual(s.packs[5].drawn, s0.packs[5].numbers);
  assert.equal(new Set([...s.last, ...s.packs.flatMap((p) => p.drawn)]).size, 207);
});

test('17 bao có 17 tên khác nhau, tên luôn chứa chữ in trên bao', () => {
  for (const b of BAGS) for (const n of b.names) assert.ok(n.split(' ').includes(b.word) && n.split(' ').length === 2, n);
  assert.equal(new Set(BAGS.flatMap((b) => b.names)).size, 36);
  for (let r = 0; r < 50; r++) {
    const { packs } = createSession(DEFAULT_CONFIG);
    assert.equal(new Set(packs.map((p) => bagName(packs, p.id))).size, 17);
  }
});
