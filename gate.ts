/**
 * Cổng mật khẩu chạy trên máy chủ Vite (dev lẫn preview).
 * Mật khẩu chỉ nằm trong .env; trình duyệt không bao giờ nhận được nó.
 * Chưa đăng nhập thì mọi đường dẫn, kể cả mã nguồn, đều chỉ trả về trang đăng nhập.
 */
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const COOKIE = 'loc_phien';
const DAYS = 7;
const MAX_FAILS = 8;
const LOCK_MS = 5 * 60_000;

const font = (subset: string) => {
  const url = new URL(`./node_modules/@fontsource/charm/files/charm-${subset}-700-normal.woff2`, import.meta.url);
  return `url(data:font/woff2;base64,${readFileSync(url).toString('base64')}) format('woff2')`;
};

function page(message: string) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Thiên Tử Ban Lộc</title><style>
@font-face{font-family:Charm;font-weight:700;src:${font('vietnamese')};unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB}
@font-face{font-family:Charm;font-weight:700;src:${font('latin')};unicode-range:U+0000-00FF}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;color:#ffeccb;font:16px/1.5 system-ui,sans-serif;background:radial-gradient(circle at 50% 38%,#b3261c,#6a0d13 48%,#1d0408)}
form{width:min(400px,100%);text-align:center}h1{font:700 clamp(40px,11vw,62px)/1.35 Charm,serif;margin:0 0 18px;color:#f3c55a}
label{display:block;text-align:left;margin-bottom:6px;font-weight:600}input,button{width:100%;min-height:50px;border-radius:6px;font:inherit}
input{padding:0 14px;color:#fff;background:#2a060b;border:1px solid #b98a3a}button{margin-top:14px;border:1px solid #ffe7a3;background:linear-gradient(170deg,#fff4c4 8%,#f3c04a 40%,#c98422 62%,#ffe08c 85%);color:#4a0508;font-weight:700;cursor:pointer}
:focus-visible{outline:3px solid #fff0b8;outline-offset:3px}p{margin:14px 0 0;color:#ffd0c4;min-height:1.5em}</style></head><body>
<form method="post" action="/dang-nhap"><h1>Thiên Tử<br>Ban Lộc</h1><label for="p">Mật khẩu</label><input id="p" name="password" type="password" autocomplete="current-password" required autofocus><button>Vào hái lộc</button><p role="alert">${message}</p></form></body></html>`;
}

export function gate(password: string | undefined): Plugin {
  const key = password ? scryptSync(password, 'thien-tu-ban-loc', 32) : null;
  const sign = (exp: string) => createHmac('sha256', key!).update(exp).digest('hex');
  const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);
  const fails = new Map<string, { n: number; until: number }>();

  const authed = (req: IncomingMessage) => {
    const raw = req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    const [exp, mac] = raw?.split('.') ?? [];
    return !!exp && !!mac && Number(exp) > Date.now() && same(Buffer.from(mac), Buffer.from(sign(exp)));
  };
  const send = (res: ServerResponse, status: number, message = '') => {
    res.writeHead(status, {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
    });
    res.end(page(message));
  };

  async function login(req: IncomingMessage, res: ServerResponse) {
    const who = String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress);
    const now = Date.now();
    for (const [k, f] of fails) if (f.until < now) fails.delete(k);
    const f = fails.get(who);
    if (f && f.n >= MAX_FAILS) return send(res, 429, 'Sai quá nhiều lần. Hãy thử lại sau 5 phút.');
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 2000) return send(res, 413, 'Mật khẩu chưa đúng.');
    }
    const given = new URLSearchParams(body).get('password') ?? '';
    if (!same(scryptSync(given, 'thien-tu-ban-loc', 32), key!)) {
      fails.set(who, { n: (f?.n ?? 0) + 1, until: now + LOCK_MS });
      return send(res, 401, 'Mật khẩu chưa đúng.');
    }
    fails.delete(who);
    const exp = String(now + DAYS * 864e5);
    const back = /^https?:\/\/[^/]+\/camera\/?$/.test(req.headers.referer ?? '') ? '/camera' : '/';
    const https = req.headers['x-forwarded-proto'] === 'https';
    res.writeHead(303, {
      Location: back, 'Cache-Control': 'no-store',
      'Set-Cookie': `${COOKIE}=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${https ? '; Secure' : ''}`,
    });
    res.end();
  }

  const guard = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!key) return send(res, 503, 'Chưa đặt SITE_PASSWORD trong file .env.');
    if (req.method === 'POST' && req.url === '/dang-nhap') {
      login(req, res).catch(() => !res.headersSent && send(res, 400, 'Chưa đăng nhập được, hãy thử lại.'));
      return;
    }
    if (authed(req)) {
      // Cloudflare tự đổi "no-cache" của file .css thành giữ vài giờ, điện thoại sẽ chạy mã mới với giao diện cũ.
      // "no-store" thì được giữ nguyên. Nhạc nặng nên vẫn cho lưu.
      if (!/\.mp3(\?|$)/.test(req.url ?? '')) {
        const set = res.setHeader.bind(res);
        res.setHeader = (k, v) => set(k, k.toLowerCase() === 'cache-control' && v === 'no-cache' ? 'no-store' : v);
      }
      return next();
    }
    send(res, 401);
  };
  return {
    name: 'cong-mat-khau',
    configureServer: (s) => void s.middlewares.use(guard),
    configurePreviewServer: (s) => void s.middlewares.use(guard),
  };
}
