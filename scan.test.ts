import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { choose, claim, empty, look, newEye, publish, unclaim, view, type Live } from './claims.ts';
import { readNumbers, toNumber } from './ocr.ts';

const live = (over: Partial<Live> = {}): Live => ({
  key: 'a', practice: false, from: 1, to: 207, open: true,
  bag: { name: 'Phát Lộc', amount: 200, numbers: [5, 45, 145] }, past: [{ name: 'Bình An', amount: 500, numbers: [9] }], ...over,
});

test('hai máy quét cùng một số: chỉ máy đầu được ghi nhận', () => {
  const d = empty();
  publish(d, live());
  assert.equal(claim(d, 45, 'm1', 'x', 1).kind, 'ok');
  assert.equal(claim(d, 45, 'm1', 'x', 2).kind, 'ok', 'gửi lại cùng lần quét');
  assert.deepEqual(claim(d, 45, 'm2', 'y', 3), { kind: 'again', n: 45, at: 1, mine: false });
  assert.equal(view(d, 'm2').numbers[1].mine, false);
  unclaim(d, 45);
  assert.equal(claim(d, 45, 'm2', 'y', 4).kind, 'ok');
});

test('số ngoài bao: chỉ ra bao đã mở trước đó nếu có', () => {
  const d = empty();
  assert.equal(claim(d, 9, 'm', 'x', 1).kind, 'wait');
  publish(d, live());
  assert.deepEqual(claim(d, 9, 'm', 'x', 1), { kind: 'wrong', n: 9, past: { name: 'Bình An', amount: 500 } });
  assert.deepEqual(claim(d, 10, 'm', 'x', 1), { kind: 'wrong', n: 10, past: null });
});

test('đang chạy hiệu ứng thì không lộ số và không ghi nhận', () => {
  const d = empty();
  publish(d, live({ open: false }));
  assert.deepEqual(view(d, 'm').numbers, []);
  assert.equal(claim(d, 45, 'm', 'x', 1).kind, 'wait');
});

test('mở lại bao cũ vẫn giữ người đã nhận, cây khác thì sổ riêng', () => {
  const d = empty();
  publish(d, live());
  claim(d, 5, 'm', 'x', 1);
  publish(d, live({ key: 'b' }));
  assert.equal(view(d, 'm').numbers[0].at, undefined);
  publish(d, live());
  assert.equal(view(d, 'm').numbers[0].at, 1);
});

test('mắt quét: hai khung trùng mới tính, mỗi lượt một kết quả, người vừa nhận còn đứng đó thì bỏ qua', () => {
  const d = empty(), e = newEye();
  publish(d, live());
  const see = (turn: number, n: number | null) => look(d, e, turn, n, 'm', 1)?.kind ?? null;
  assert.deepEqual([see(1, 45), see(1, 5), see(1, 45), see(1, 45)], [null, null, null, 'ok']);
  assert.equal(see(1, 9), 'ok', 'cùng lượt giữ nguyên kết quả');
  assert.deepEqual([see(2, 45), see(2, 45), see(1, 9)], [null, null, null], '45 chưa rời khung; khung cũ về muộn bị bỏ');
  assert.deepEqual([see(2, 9), see(2, 9)], [null, 'wrong']);
  for (let i = 0; i < 4; i++) see(3, null);
  assert.deepEqual([see(3, 45), see(3, 45)], [null, 'again']);
  assert.equal(choose([{ n: 5, h: 0.2 }, { n: 7, h: 0.19 }]), null);
  assert.equal(choose([{ n: 5, h: 0.1 }, { n: 7, h: 0.3 }]), 7);
});

test('chỉ nhận vùng chữ là một con số', () => {
  for (const [t, n] of [['45', 45], ['045', 45], ['Số 45', 45], ['No.7', 7], ['#207', 207], ['l2', 12], ['I', 1], ['2O', 20]] as const) assert.equal(toNumber(t), n, t);
  for (const t of ['Lộc', '12/5', '2027A', 'O', '', '10K', '0912345678']) assert.equal(toNumber(t), null, t);
});

const card = (text: string, x = 240) => sharp(Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><rect width="480" height="320" fill="#f4efe6"/><text x="${x}" y="205" font-size="130" text-anchor="middle" font-family="Arial" font-weight="700">${text}</text></svg>`)).jpeg().toBuffer();
test('đọc được số trong ảnh, bỏ qua số bị cắt ở mép', async () => {
  for (const n of [1, 6, 9, 45, 111, 207]) assert.deepEqual((await readNumbers(await card(String(n)))).map((r) => r.n), [n]);
  assert.deepEqual(await readNumbers(await card('145', 60)), []);
});
