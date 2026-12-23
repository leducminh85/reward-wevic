/**
 * Đọc số trong ảnh, chạy ngay trên máy chủ này bằng PP-OCRv4 (không gửi ảnh đi đâu, không lưu ảnh).
 * Hai bước: tìm các vùng có chữ, rồi đọc từng vùng và chỉ giữ vùng là một con số.
 */
import { readFileSync } from 'node:fs';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import sharp from 'sharp';

export type Read = { n: number; score: number; /** chiều cao chữ, tính theo ảnh */ h: number };
type Box = { x: number; y: number; w: number; h: number };

const DIR = new URL('./node_modules/@gutenye/ocr-models/assets/', import.meta.url);
const W = 320, H = 320, REC_H = 48, REC_W = 160;
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];

let ready: Promise<{ det: InferenceSession; rec: InferenceSession; chars: string[] }> | null = null;
export const loadOcr = () => (ready ??= (async () => {
  const open = (f: string) => InferenceSession.create(readFileSync(new URL(f, DIR)), { intraOpNumThreads: 2, graphOptimizationLevel: 'all', logSeverityLevel: 3 });
  const [det, rec] = await Promise.all([open('ch_PP-OCRv4_det_infer.onnx'), open('ch_PP-OCRv4_rec_infer.onnx')]);
  const keys = readFileSync(new URL('ppocr_keys_v1.txt', DIR), 'utf8').replace(/\r?\n$/, '').split(/\r?\n/);
  return { det, rec, chars: ['', ...keys, ' '] };
})().catch((e) => {
  ready = null;
  throw e;
}));

/** Cả vùng chữ phải là một con số; chấp nhận tiền tố "Số", "No.", "#". */
export function toNumber(text: string): number | null {
  const t = text.trim().replace(/^(?:s[ốôồoó]|no|n[°º]|stt)?[\s.:#№°º-]*(?=\S)/i, '').replace(/[\s.,'·-]+$/, '');
  if (!/^[0-9lI|丨Oo]{1,4}$/.test(t) || !/\d|^[lI|丨]$/.test(t)) return null;
  return Number(t.replace(/[lI|丨]/g, '1').replace(/[Oo]/g, '0')) || null;
}

/** Gom các điểm có chữ thành khung, rồi nới khung ra vì mô hình chỉ tô phần lõi của chữ. */
export function boxesOf(p: Float32Array, w: number, h: number): Box[] {
  const seen = new Uint8Array(p.length), out: Box[] = [], stack: number[] = [];
  for (let i = 0; i < p.length; i++) {
    if (seen[i] || p[i] < 0.3) continue;
    let x0 = w, x1 = 0, y0 = h, y1 = 0, sum = 0, n = 0;
    seen[i] = 1;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop()!, x = j % w, y = (j / w) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      sum += p[j]; n++;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w])
        if (k >= 0 && k < p.length && !seen[k] && p[k] >= 0.3) { seen[k] = 1; stack.push(k); }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const d = (bw * bh * 1.7) / (2 * (bw + bh));
    const x = Math.max(0, Math.floor(x0 - d)), y = Math.max(0, Math.floor(y0 - d));
    const b = { x, y, w: Math.min(w, Math.ceil(x1 + d)) - x, h: Math.min(h, Math.ceil(y1 + d)) - y };
    // sát mép ảnh thì có thể đã mất chữ số bên cạnh: 145 lệch khung sẽ thành 45
    const side = b.h * 0.35;
    if (b.x < side || b.x + b.w > w - side || y0 < 3 || y1 > h - 4) continue;
    out.push(b);
  }
  return out.sort((a, b) => b.h - a.h).slice(0, 6);
}

function planar(rgb: Buffer, w: number, h: number, mean: number[], std: number[]) {
  const n = w * h, a = new Float32Array(n * 3);
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) a[c * n + i] = (rgb[i * 3 + c] / 255 - mean[c]) / std[c];
  return new Tensor('float32', a, [1, 3, h, w]);
}

export async function readNumbers(jpeg: Buffer): Promise<Read[]> {
  const { det, rec, chars } = await loadOcr();
  const { data: full, info } = await sharp(jpeg, { limitInputPixels: 4e6 }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const raw = { width: info.width, height: info.height, channels: 3 as const };
  const rgb = await sharp(full, { raw }).resize(W, H, { fit: 'fill' }).raw().toBuffer();
  const kx = info.width / W, ky = info.height / H;
  const map = await det.run({ [det.inputNames[0]]: planar(rgb, W, H, MEAN, STD) });
  const out: Read[] = [];
  for (const b of boxesOf(map[det.outputNames[0]].data as Float32Array, W, H)) {
    const rw = Math.max(8, Math.min(REC_W, Math.round((b.w / b.h) * REC_H)));
    if (b.w / b.h > 6) continue; // dòng chữ dài, không phải số
    // đọc chữ từ ảnh gốc nét hơn, ảnh thu nhỏ chỉ để tìm vị trí
    const left = Math.floor(b.x * kx), top = Math.floor(b.y * ky);
    const line = await sharp(full, { raw })
      .extract({ left, top, width: Math.min(info.width - left, Math.ceil(b.w * kx)), height: Math.min(info.height - top, Math.ceil(b.h * ky)) }).resize(rw, REC_H, { fit: 'fill' })
      .extend({ right: REC_W - rw, background: '#808080' }).raw().toBuffer();
    const r = (await rec.run({ [rec.inputNames[0]]: planar(line, REC_W, REC_H, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]) }))[rec.outputNames[0]];
    const [, T, C] = r.dims, p = r.data as Float32Array;
    let text = '', prev = 0, sum = 0, n = 0;
    for (let t = 0; t < T; t++) {
      let k = 0;
      for (let c = 1; c < C; c++) if (p[t * C + c] > p[t * C + k]) k = c;
      if (k && k !== prev) { text += chars[k]; sum += p[t * C + k]; n++; }
      prev = k;
    }
    const v = toNumber(text), score = n ? sum / n : 0;
    if (process.env.OCR_LOG) console.log(JSON.stringify({ text, score: +score.toFixed(2), b }));
    if (v && score >= 0.6) out.push({ n: v, score, h: b.h / H });
  }
  return out;
}
