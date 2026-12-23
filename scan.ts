/** Máy chủ cho trang /camera: nhận bao đang mở từ màn hình lớn, đọc số trong ảnh, ghi ai đã nhận. Luôn nằm sau cổng mật khẩu. */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { choose, empty, isLive, look, newEye, publish, unclaim, view, type Data, type Eye } from './claims.ts';
import { loadOcr, readNumbers } from './ocr.ts';

const DIR = new URL('./du-lieu/', import.meta.url), FILE = new URL('da-nhan.json', DIR);

function restore(): Data {
  try {
    const d = JSON.parse(readFileSync(FILE, 'utf8')) as Data;
    if (d.claims && (!d.live || (isLive(d.live) && d.claims[d.live.key]))) return { ...d, rev: Date.now() };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('Không đọc được sổ đã nhận, bắt đầu sổ mới:', e);
  }
  return { ...empty(), rev: Date.now() };
}

async function body(req: IncomingMessage, max: number) {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > max) throw new Error('Dữ liệu quá lớn');
    parts.push(c);
  }
  return Buffer.concat(parts);
}

export function scan(): Plugin {
  let data: Data | null = null;
  const eyes = new Map<string, Eye>();
  let queue: Promise<unknown> = Promise.resolve(), waiting = 0;
  const save = (d: Data) => {
    mkdirSync(DIR, { recursive: true });
    const tmp = new URL('da-nhan.tmp', DIR);
    writeFileSync(tmp, JSON.stringify(d));
    renameSync(tmp, FILE); // ghi xong mới thay, mất điện giữa chừng không hỏng sổ
  };

  async function api(path: string, req: IncomingMessage, res: ServerResponse, q: URLSearchParams) {
    const d = (data ??= restore());
    const device = (q.get('may') ?? '').slice(0, 40);
    const json = (status: number, v: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(v));
    };
    if (req.method === 'GET' && path === 'bao') return json(200, view(d, device));
    if (req.method !== 'POST') return json(405, {});
    if (path === 'doc') {
      const img = await body(req, 600_000);
      if (waiting >= 8) return json(503, {});
      waiting++;
      const job = queue.then(() => readNumbers(img));
      queue = job.catch(() => {});
      const reads = await job.finally(() => waiting--);
      const max = d.live?.to ?? 9999, min = d.live?.from ?? 1;
      let eye = eyes.get(device);
      if (!eye) {
        if (eyes.size > 50) eyes.clear();
        eyes.set(device, (eye = newEye()));
      }
      const rev = d.rev;
      const verdict = look(d, eye, Number(q.get('luot')) || 0, choose(reads.filter((r) => r.n >= min && r.n <= max)), device, Date.now());
      if (d.rev !== rev) save(d);
      return json(200, { verdict, view: Number(q.get('rev')) === d.rev ? null : view(d, device) });
    }
    const b = JSON.parse((await body(req, 100_000)).toString('utf8'));
    if (path === 'bao') {
      if (!isLive(b)) return json(400, {});
      publish(d, b);
      save(d);
      return json(200, {});
    }
    if (!Number.isInteger(b.n)) return json(400, {});
    if (path === 'bo') {
      unclaim(d, b.n);
      const eye = eyes.get(device); // người vừa bị bỏ ghi nhận còn đứng trước máy: chờ rời khung rồi mới đọc lại
      if (eye) Object.assign(eye, { skip: b.n, gone: 0 });
      save(d);
      return json(200, { view: view(d, device) });
    }
    json(404, {});
  }

  const handle = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const u = new URL(req.url ?? '/', 'http://x');
    if (u.pathname === '/camera/') {
      res.writeHead(302, { Location: '/camera' });
      return void res.end();
    }
    if (u.pathname === '/camera') {
      req.url = `/camera.html${u.search}`;
      return next();
    }
    if (!u.pathname.startsWith('/api/')) return next();
    api(u.pathname.slice(5), req, res, u.searchParams).catch((e) => {
      console.error('Lỗi /camera:', e);
      if (!res.headersSent) res.writeHead(500).end();
    });
  };
  const warm = () => void loadOcr().catch((e) => console.error('Chưa nạp được bộ đọc số:', e));
  return {
    name: 'quet-so',
    configureServer(s) { s.middlewares.use(handle); warm(); },
    configurePreviewServer(s) { s.middlewares.use(handle); warm(); },
  };
}
