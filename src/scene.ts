import {
  Application, Container, Geometry, Graphics, Mesh, Particle, ParticleContainer,
  Rectangle, Shader, Sprite, Texture,
} from 'pixi.js';
import gsap from 'gsap';
import * as art from './art.ts';
import { growTree, paintGrowth, paintTree, pickAnchors, TREE_H, TREE_W } from './tree.ts';
import { moneyShort, type Pack } from './logic.ts';

const W = TREE_W, H = TREE_H, TAU = Math.PI * 2;
const MAX_BIRTH = 1.75;
const HEART = { x: 960, y: 430 };

/** Gió: cùng một công thức cho thân cây (GLSL) và hoa, bao (TS) để mọi thứ đung đưa khớp nhau. */
const bend = (y: number) => {
  const k = Math.min(1, Math.max(0, (960 - y) / 860));
  return k * k * (3 - 2 * k);
};
const WIND_GLSL = `
vec2 wind(vec2 p, float t, float g){
  float k = clamp((960.0 - p.y) / 860.0, 0.0, 1.0); k = k*k*(3.0-2.0*k);
  float s = abs(p.x - 960.0) / 760.0;
  float a = sin(t*0.9 + p.x*0.004) + 0.45*sin(t*1.9 + p.y*0.011 + p.x*0.007);
  float b = sin(t*1.15 + p.x*0.0085);
  return vec2(a*k*(7.0 + g*16.0), b*s*k*(5.0 + g*10.0));
}`;
function wind(x: number, y: number, t: number, g: number): [number, number] {
  const k = bend(y), s = Math.abs(x - 960) / 760;
  const a = Math.sin(t * 0.9 + x * 0.004) + 0.45 * Math.sin(t * 1.9 + y * 0.011 + x * 0.007);
  return [a * k * (7 + g * 16), Math.sin(t * 1.15 + x * 0.0085) * s * k * (5 + g * 10)];
}

type Hung = {
  pack: Pack; x: number; y: number; scale: number; root: Container; swing: Container;
  env: Sprite; glow: Sprite; hover: number; vel: number; ang: number; phase: number; shown: number;
};

export type Scene = Awaited<ReturnType<typeof createScene>>;

export async function createScene(host: HTMLElement) {
  const app = new Application();
  await app.init({
    preference: 'webgl', resizeTo: host, antialias: true, autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2), backgroundColor: 0x040a18,
  });
  host.appendChild(app.canvas);

  const tex = (c: HTMLCanvasElement) => Texture.from(c);
  const atlas = tex(art.blossomAtlas());
  const cell = (i: number) =>
    new Texture({ source: atlas.source, frame: new Rectangle((i % 4) * art.CELL, Math.floor(i / 4) * art.CELL, art.CELL, art.CELL) });
  const cells = Array.from({ length: 12 }, (_, i) => cell(i));
  const DOT = cells[10], STAR = cells[11], PETAL = cells[9];

  /* Bầu trời: màn đêm hạ dần từ đỉnh xuống chân trời, viền ráng vàng ở chỗ giao nhau. */
  const skyShader = Shader.from({
    gl: {
      vertex: `
in vec2 aPosition; in vec2 aUV; out vec2 vUV;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
void main(){ vUV = aUV; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition,1.0)).xy, 0.0, 1.0); }`,
      fragment: `
in vec2 vUV;
uniform sampler2D uRed; uniform sampler2D uNight; uniform float uFall;
void main(){
  // mép đêm võng nhẹ và gợn như mây
  float y = vUV.y + 0.05*sin(vUV.x*9.0 + uFall*3.0) + 0.025*sin(vUV.x*23.0 - uFall*5.0) + 0.16*(1.0 - 4.0*(vUV.x-0.5)*(vUV.x-0.5));
  float edge = uFall * 2.0 - 0.35;
  float k = smoothstep(edge + 0.02, edge - 0.42, y);
  vec3 c = mix(texture2D(uRed, vUV).rgb, texture2D(uNight, vUV).rgb, k);
  float seam = k * (1.0 - k) * 4.0;
  c += vec3(0.42, 0.2, 0.05) * seam * seam * 0.7;
  gl_FragColor = vec4(c, 1.0);
}`,
    },
    resources: {
      uRed: tex(art.sky('red')).source,
      uNight: tex(art.sky('night')).source,
      s: { uFall: { value: 0, type: 'f32' } },
    },
  });
  const sky = new Mesh({
    geometry: new Geometry({
      attributes: { aPosition: [0, 0, art.SKY_W, 0, art.SKY_W, art.SKY_H, 0, art.SKY_H], aUV: [0, 0, 1, 0, 1, 1, 0, 1] },
      indexBuffer: [0, 1, 2, 0, 2, 3],
    }),
    shader: skyShader,
  });
  sky.eventMode = 'none';
  const skyU = skyShader.resources.s.uniforms as { uFall: number };

  /** Cặp hình đỏ/đêm chồng khít: bản đêm hiện dần khi `night` đi qua khoảng [from, to]. */
  const duos: { red: Sprite; dark: Sprite; from: number; to: number }[] = [];
  const duo = (paint: (m: art.Mood) => HTMLCanvasElement, from: number, to: number, ax: number, ay: number) => {
    const box = new Container();
    const [red, dark] = (['red', 'night'] as const).map((m) => {
      const s = new Sprite(tex(paint(m)));
      s.anchor.set(ax, ay);
      box.addChild(s);
      return s;
    });
    duos.push({ red, dark, from, to });
    return box;
  };
  const world = new Container();
  app.stage.addChild(sky, world);
  const layer = (depth: number) => {
    const c = new Container();
    (c as Container & { depth: number }).depth = depth;
    world.addChild(c);
    return c as Container & { depth: number };
  };
  const far = layer(0.25), mid = layer(0.5), hills = layer(0.7), treeL = layer(1), front = layer(1.5);
  const layers = [far, mid, hills, treeL, front];

  const glowSprite = (parent: Container, x: number, y: number, size: number, tint: number, alpha: number) => {
    const s = new Sprite(DOT);
    s.anchor.set(0.5);
    s.position.set(x, y);
    s.width = s.height = size;
    s.tint = tint;
    s.alpha = alpha;
    s.blendMode = 'add';
    parent.addChild(s);
    return s;
  };

  /* ── Mặt trống đồng làm vầng dương ── */
  const rays = new Graphics();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU, w = i % 2 ? 0.035 : 0.06;
    rays.poly([0, 0, Math.cos(a - w) * 1500, Math.sin(a - w) * 1500, Math.cos(a + w) * 1500, Math.sin(a + w) * 1500]).fill({ color: 0xffd98a, alpha: 0.035 });
  }
  rays.position.set(HEART.x, HEART.y);
  rays.blendMode = 'add';
  far.addChild(rays);
  const sunRed = glowSprite(far, HEART.x, HEART.y, 2100, 0xff7a24, 0.6);
  const sunGlow = glowSprite(far, HEART.x, HEART.y, 2100, 0x2c98a0, 0);
  const drum = art.drumRings(1400).map((c) => {
    const s = new Sprite(tex(c));
    s.anchor.set(0.5);
    s.position.set(HEART.x, HEART.y);
    s.alpha = 0.4;
    far.addChild(s);
    return s;
  });

  /* ── Hạt sáng: pháo hoa, bụi vàng ── */
  const pool = (parent: Container, n: number, texture: Texture, add = true) => {
    const pc = new ParticleContainer({ dynamicProperties: { position: true, rotation: true, vertex: true, color: true } });
    if (add) pc.blendMode = 'add';
    parent.addChild(pc);
    const ps = Array.from({ length: n }, () => {
      const p = new Particle({ texture, anchorX: 0.5, anchorY: 0.5, scaleX: 0, scaleY: 0, alpha: 0 });
      pc.addParticle(p);
      return p;
    });
    return ps;
  };
  const fwP = pool(far, 900, DOT);
  const fwS = fwP.map(() => ({ life: 0, max: 1, vx: 0, vy: 0, size: 1 }));
  let fwNext = 0;
  const spark = (x: number, y: number, vx: number, vy: number, life: number, size: number, tint: number) => {
    const i = fwNext++ % fwP.length;
    Object.assign(fwS[i], { life, max: life, vx, vy, size });
    fwP[i].x = x;
    fwP[i].y = y;
    fwP[i].tint = tint;
  };
  const COLORS = [0xffd45a, 0xff5a3c, 0xffe9a8, 0xff9a2e, 0xff7a9a, 0xfff2c8];
  function firework(x = Math.random() < 0.5 ? 120 + Math.random() * 480 : 1320 + Math.random() * 480, y = 90 + Math.random() * 270) {
    const obj = { y: 900 };
    const x0 = x + (Math.random() - 0.5) * 90;
    gsap.to(obj, {
      y, duration: 1, ease: 'power2.out',
      onUpdate: () => spark(x0 + ((x - x0) * (900 - obj.y)) / (900 - y), obj.y, 0, 20, 0.5, 0.13, 0xffd9a0),
      onComplete: () => {
        const tint = COLORS[Math.floor(Math.random() * COLORS.length)], tint2 = COLORS[Math.floor(Math.random() * COLORS.length)];
        const v = 190 + Math.random() * 110;
        spark(x, y, 0, 0, 0.45, 2.6, 0xffffff);
        for (let i = 0; i < 84; i++) {
          const a = (i / 84) * TAU, ring = i % 3 === 0 ? 0.5 : 1, s = v * ring * (0.9 + Math.random() * 0.2);
          spark(x, y, Math.cos(a) * s, Math.sin(a) * s, 1.3 + Math.random() * 0.8, 0.12 + Math.random() * 0.1, ring < 1 ? tint2 : tint);
        }
      },
    });
  }

  /* ── Mây, núi ── */
  const clouds = [[180, 640, 0.8, 5], [1720, 600, 0.9, 8], [560, 770, 0.55, 12], [1380, 775, 0.6, 21], [-160, 420, 0.7, 34], [2080, 380, 0.7, 45]].map(([x, y, s, seed]) => {
    const c = duo((m) => art.cloud(seed, m), 0.35, 0.8, 0.5, 0.5);
    c.position.set(x, y);
    c.scale.set(s);
    c.alpha = 0.72;
    mid.addChild(c);
    return { c, x, y };
  });
  const MW = 3200;
  ([0, 1, 2] as const).forEach((i) => {
    const m = duo((k) => art.mountains(MW, 420, i, k), 0.5 + i * 0.08, 0.86 + i * 0.05, 0.5, 1);
    m.position.set(960, 1010);
    (i ? hills : mid).addChild(m);
    glowSprite(i ? hills : mid, 960, 960, 1, 0xd9b46a, 0.13).setSize(3000, 210);
  });

  /* ── Cây mai ── */
  const tree = growTree();
  const mkBlooms = (back: boolean) => {
    const pc = new ParticleContainer({ dynamicProperties: { position: true, rotation: true, vertex: true, color: false } });
    treeL.addChild(pc);
    return tree.blooms.filter((b) => b.back === back).map((b) => {
      const p = new Particle({ texture: cells[b.kind], anchorX: 0.5, anchorY: 0.5, tint: b.tint, scaleX: 0, scaleY: 0, x: b.x, y: b.y });
      pc.addParticle(p);
      return { b, p, base: b.size / (art.CELL * 0.88), dist: Math.hypot(b.x - HEART.x, b.y - HEART.y), ph: Math.random() * TAU };
    });
  };
  const canopyGlow = [[620, 420, 900], [1310, 420, 900], [960, 260, 900]].map(([x, y, s]) => glowSprite(treeL, x, y, s, 0xff9a1e, 0));
  const blooms = mkBlooms(true);

  const texScale = Math.min(2, Math.max(1.25, (window.innerWidth * Math.min(window.devicePixelRatio || 1, 2)) / W));
  const treeTex = tex(paintTree(tree, texScale));
  const growTex = tex(paintGrowth(tree, 0.75, MAX_BIRTH));
  const GX = 48, GY = 30;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) {
    pos.push((i / GX) * W, (j / GY) * H);
    uv.push(i / GX, j / GY);
    if (i < GX && j < GY) {
      const a = j * (GX + 1) + i;
      idx.push(a, a + 1, a + GX + 1, a + 1, a + GX + 2, a + GX + 1);
    }
  }
  const shader = Shader.from({
    gl: {
      vertex: `
in vec2 aPosition; in vec2 aUV; out vec2 vUV;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
uniform float uTime; uniform float uGust;
${WIND_GLSL}
void main(){
  vUV = aUV;
  vec2 p = aPosition + wind(aPosition, uTime, uGust);
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(p,1.0)).xy, 0.0, 1.0);
}`,
      fragment: `
in vec2 vUV;
uniform sampler2D uTex; uniform sampler2D uGrowTex; uniform float uGrow; uniform float uShine;
void main(){
  vec4 c = texture2D(uTex, vUV);
  float b = texture2D(uGrowTex, vUV).r;
  float d = uGrow - b;
  c *= smoothstep(0.0, 0.012, d);
  float rim = exp(-max(d,0.0) * 26.0) * step(uGrow, 0.99);
  float lum = dot(c.rgb, vec3(0.4,0.5,0.1));
  c.rgb += vec3(1.0,0.72,0.28) * c.a * rim;
  c.rgb += vec3(1.0,0.62,0.2) * lum * uShine;
  gl_FragColor = c;
}`,
    },
    resources: {
      uTex: treeTex.source,
      uGrowTex: growTex.source,
      u: {
        uTime: { value: 0, type: 'f32' }, uGust: { value: 0, type: 'f32' },
        uGrow: { value: 0, type: 'f32' }, uShine: { value: 0, type: 'f32' },
      },
    },
  });
  const geometry = new Geometry({ attributes: { aPosition: pos, aUV: uv }, indexBuffer: idx });
  const treeMesh = new Mesh({ geometry, shader });
  const U = shader.resources.u.uniforms as { uTime: number; uGust: number; uGrow: number; uShine: number };

  const gnd = duo((m) => art.ground(MW, 260, m), 0.64, 0.98, 0.5, 0);
  gnd.position.set(960, 940);
  hills.addChild(gnd);
  treeL.addChild(treeMesh);
  const frontBlooms = mkBlooms(false);
  blooms.push(...frontBlooms);

  const mound = duo((m) => art.mound(m), 0.64, 0.98, 0.5, 1);
  mound.position.set(954, 1078);
  treeL.addChild(mound);
  for (const [c, x, y, s] of [[art.banhChung(), 700, 1022, 0.62], [art.duaHau(), 1222, 1022, 0.66]] as const) {
    const sh = new Sprite(DOT);
    sh.anchor.set(0.5);
    sh.position.set(x, y);
    sh.setSize(290, 46);
    sh.tint = 0x000000;
    sh.alpha = 0.8;
    const p = new Sprite(tex(c));
    p.anchor.set(0.5, 1);
    p.position.set(x, y + 8);
    p.scale.set(s);
    treeL.addChild(sh, p);
  }

  const packL = new Container();

  /* ── Lấp lánh trên hoa ── */
  const tw = pool(treeL, 70, STAR).map((p) => ({ p, t: Math.random() * 2, d: 1, f: frontBlooms[0], s: 0 }));

  treeL.addChild(packL);

  /* ── Câu đối, đèn lồng ── */
  const hang = (c: HTMLCanvasElement, x: number, y: number, s: number, amp: number) => {
    const sp = new Sprite(tex(c));
    sp.anchor.set(0.5, 0);
    sp.position.set(x, y);
    sp.scale.set(s);
    front.addChild(sp);
    return { sp, amp, x, y, ph: x * 0.01 };
  };
  const hung = [
    hang(art.couplet(['Tân', 'niên', 'hạnh', 'phúc', 'bình', 'an', 'tiến']), 74, 26, 0.52, 0.008),
    hang(art.couplet(['Xuân', 'nhật', 'vinh', 'hoa', 'phú', 'quý', 'lai']), 1846, 26, 0.52, 0.008),
  ];
  const couplets = [...hung];
  const lan = art.lantern();
  const lamps = [[212, -12, 0.62], [330, -90, 0.46], [1708, -12, 0.62], [1590, -90, 0.46]].map(([x, y, s]) => {
    const l = hang(lan, x, y, s, 0.05);
    hung.push(l);
    const g = glowSprite(front, x, y + 140 * s, 520 * s, 0xff6a24, 0.4);
    return { g, l, s };
  });

  /* ── Cánh hoa rơi và bụi vàng ── */
  const petals = pool(front, 130, PETAL, false).map((p) => {
    p.alpha = 1;
    return { p, x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, z: 0.5 + Math.random(), ph: Math.random() * TAU, spin: 0.6 + Math.random() * 2 };
  });
  const dust = pool(front, 170, DOT).map((p) => {
    p.tint = Math.random() < 0.5 ? 0xffd27a : 0xffa53c;
    return { p, x: Math.random() * W, y: Math.random() * H, v: 8 + Math.random() * 26, ph: Math.random() * TAU, s: 0.03 + Math.random() * 0.085 };
  });

  /* ── Bao lì xì ── */
  let items: Hung[] = [];
  let onPick: (id: number) => void = () => {};
  let onGrand: () => void = () => {};
  let onHover: () => void = () => {};
  let locked = true;
  const envCache = new Map<string, Texture>();
  const envTex = (p: Pack) => {
    const key = p.numbers ? moneyShort(p.amount) : `c${p.look}`;
    if (!envCache.has(key)) envCache.set(key, tex(p.numbers ? art.openedEnvelope(key, 0.8) : art.envelope(p.look, 0.8)));
    return envCache.get(key)!;
  };
  const ES = 96 / (art.ENV_W * 0.8);

  /* Bao Thiên Tử trên ngọn cây */
  const crown = { x: 960, y: 22, hover: 0, shown: 0, awake: 0, open: false, ready: false };
  const crownRoot = new Container(), crownSwing = new Container();
  const crownRays = new Graphics();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, w = i % 2 ? 0.07 : 0.12;
    crownRays.poly([0, 0, Math.cos(a - w) * 330, Math.sin(a - w) * 330, Math.cos(a + w) * 330, Math.sin(a + w) * 330]).fill({ color: 0xffe08a, alpha: 0.3 });
  }
  crownRays.y = 128;
  crownRays.blendMode = 'add';
  const crownShade = new Sprite(DOT); // quầng tối tách bao khỏi tán hoa
  crownShade.anchor.set(0.5);
  crownShade.position.set(0, 132);
  crownShade.setSize(620, 620);
  crownShade.tint = 0x041222;
  crownShade.alpha = 0.95;
  const crownGlow = new Sprite(DOT);
  crownGlow.anchor.set(0.5);
  crownGlow.position.set(0, 132);
  crownGlow.setSize(520, 560);
  crownGlow.tint = 0xffc850;
  crownGlow.blendMode = 'add';
  const crownEnv = new Sprite(tex(art.grandEnvelope(1.2)));
  crownEnv.anchor.set(0.5, 0);
  crownEnv.scale.set(154 / (art.ENV_W * 1.2));
  crownEnv.y = 14;
  for (const c of [crownRays, crownShade, crownGlow]) c.eventMode = 'none';
  crownSwing.addChild(crownShade, crownRays, crownGlow, crownEnv);
  crownRoot.addChild(crownSwing);
  crownRoot.position.set(crown.x, crown.y);
  crownEnv.eventMode = 'static';
  // Còn bao trên cây thì bao Thiên Tử nằm im, chỉ 5 lần bấm liên tiếp mới mở.
  const TAPS = 5, TAP_GAP = 700;
  let taps = 0, lastTap = 0;
  crownEnv.on('pointerover', () => {
    if (locked || !crown.ready) return;
    crown.hover = 1;
    onHover();
  });
  crownEnv.on('pointerout', () => (crown.hover = 0));
  crownEnv.on('pointertap', (e) => {
    e.stopPropagation();
    if (locked) return;
    const now = performance.now();
    taps = now - lastTap < TAP_GAP ? taps + 1 : 1;
    lastTap = now;
    if (!crown.ready && taps < TAPS) return;
    taps = 0;
    onGrand();
  });
  function setGrand(has: boolean, awake: boolean) {
    crown.open = has;
    crown.ready = awake;
    crown.hover = 0;
    crownEnv.cursor = awake ? 'pointer' : 'default';
    gsap.to(crown, { awake: awake ? 1 : 0, duration: 1.2 });
  }

  function setPacks(packs: Pack[], shown = 1) {
    packL.removeChild(crownRoot);
    packL.removeChildren().forEach((c) => c.destroy({ children: true }));
    packL.addChild(crownRoot);
    const { spots, gap } = pickAnchors(tree, packs.length);
    const size = Math.min(1.08, Math.max(0.62, gap / 158));
    items = packs.map((pack, i) => {
      const a = spots[i];
      const root = new Container(), swing = new Container();
      const line = new Graphics().moveTo(0, 0).lineTo(0, 30).stroke({ color: 0xf0bd48, width: 2.5 });
      const bow = new Sprite(cells[pack.look % 3]);
      bow.anchor.set(0.5);
      bow.setSize(34);
      const glow = new Sprite(DOT);
      glow.anchor.set(0.5);
      glow.position.set(0, 98);
      glow.setSize(300, 340);
      glow.tint = 0xffc040;
      glow.blendMode = 'add';
      const env = new Sprite(envTex(pack));
      env.anchor.set(0.5, 0);
      env.y = 28;
      env.scale.set(ES);
      for (const c of [glow, line, bow]) c.eventMode = 'none';
      swing.addChild(glow, line, env, bow);
      root.addChild(swing);
      root.position.set(a.x, a.y);
      packL.addChild(root);
      const it: Hung = { pack, x: a.x, y: a.y, scale: size, root, swing, env, glow, hover: 0, vel: 0, ang: 0, phase: Math.random() * TAU, shown };
      env.eventMode = 'static';
      env.cursor = "pointer";
      env.on('pointerover', () => {
        if (locked) return;
        it.hover = 1;
        it.vel += Math.random() < 0.5 ? 1.6 : -1.6;
        packL.addChild(root);
        onHover();
      });
      env.on('pointerout', () => (it.hover = 0));
      env.on('pointertap', (e) => {
        e.stopPropagation();
        if (!locked) onPick(pack.id);
      });
      return it;
    });
  }
  function updatePack(pack: Pack) {
    const it = items.find((i) => i.pack.id === pack.id);
    if (!it) return;
    it.pack = pack;
    it.env.texture = envTex(pack);
    it.env.scale.set(ES);
  }
  function rectOf(id: number) {
    const it = items.find((i) => i.pack.id === id)!;
    const b = it.env.getBounds();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, height: b.height, angle: it.ang };
  }
  const setVisible = (id: number, on: boolean) => {
    const it = items.find((i) => i.pack.id === id);
    if (it) gsap.to(it, { shown: on ? 1 : 0, duration: on ? 0.6 : 0.01, ease: 'back.out(2)' });
  };

  /* ── Khung nhìn, chuột ── */
  let vw = 0, vh = 0, S = 1, ox = 0, oy = 0;
  const layout = () => {
    vw = app.screen.width;
    vh = app.screen.height;
    S = Math.min(vw / W, vh / H);
    ox = (vw - W * S) / 2;
    oy = vh - H * S;
    const k = Math.max(vw / art.SKY_W, vh / art.SKY_H) * 1.04;
    sky.scale.set(k);
    sky.position.set((vw - art.SKY_W * k) / 2, vh - art.SKY_H * k);
  };
  app.renderer.on('resize', layout);
  layout();
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, wx: -999, wy: -999, speed: 0 };
  window.addEventListener('pointermove', (e) => {
    mouse.speed = Math.min(1, mouse.speed + Math.hypot(e.movementX, e.movementY) / 900);
    mouse.x = e.clientX / vw - 0.5;
    mouse.y = e.clientY / vh - 0.5;
    mouse.wx = (e.clientX - ox) / S;
    mouse.wy = (e.clientY - oy) / S;
  });

  /** Sóng nở lan từ một điểm. */
  const waves: { x: number; y: number; r: number; power: number }[] = [];
  function wave(x: number, y: number, power = 0.6, duration = 1.6) {
    const w = { x, y, r: 0, power };
    waves.push(w);
    gsap.to(w, { r: 1900, duration, ease: 'power1.out', onComplete: () => void waves.splice(waves.indexOf(w), 1) });
  }
  let shed = 0; // số cánh hoa bị rung rụng
  // Lớp trang trí không được nuốt cú bấm: chỉ bao lì xì (và nền cây) nhận chuột.
  for (const l of layers) if (l !== treeL) l.eventMode = 'none';
  for (const c of treeL.children) if (c !== packL) c.eventMode = 'none';
  app.stage.eventMode = 'static';
  app.stage.hitArea = { contains: () => true };
  app.stage.on('pointertap', (e) => {
    if (locked) return;
    const x = (e.global.x - ox) / S, y = (e.global.y - oy) / S;
    if (y > 860) return;
    wave(x, y, 0.45, 1.8);
    drop(x, y, 14);
  });
  function drop(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const p = petals[shed++ % petals.length];
      p.x = x + (Math.random() - 0.5) * 90;
      p.y = y + (Math.random() - 0.5) * 60;
      p.vx = (Math.random() - 0.5) * 240;
      p.vy = -Math.random() * 160;
    }
  }

  const st = { grow: 0, bloom: 0, gust: 0, shine: 0, night: 0 };
  let t = 0, nextFw = 4, twinkle = 0;

  app.ticker.add((tk) => {
    const dt = Math.min(0.05, tk.deltaMS / 1000);
    t += dt;
    mouse.speed *= Math.exp(-dt * 1.6);
    const g = st.gust + mouse.speed * 0.35 + 0.12 * (1 + Math.sin(t * 0.23));
    mouse.sx += (mouse.x - mouse.sx) * dt * 2.4;
    mouse.sy += (mouse.y - mouse.sy) * dt * 2.4;
    for (const l of layers) {
      l.scale.set(S);
      l.position.set(ox - mouse.sx * 30 * l.depth * S, oy - mouse.sy * 12 * l.depth * S);
    }
    U.uTime = t;
    U.uGust = g;
    U.uGrow = Math.min(1, (st.grow / MAX_BIRTH) * 0.945);
    U.uShine = 0.12 + st.shine * 0.9;

    drum[0].rotation = t * 0.016;
    drum[1].rotation = -t * 0.026;
    drum[2].rotation = t * 0.04;
    rays.rotation = t * 0.022;
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.8);
    const night = st.night;
    skyU.uFall = night;
    // câu đối chỉ có ở màn mở đầu, cuốn lên khi đêm xuống
    const away = Math.min(1, Math.max(0, (night - 0.12) / 0.4)) ** 2;
    for (const c of couplets) {
      c.sp.y = c.y - away * 900;
      c.sp.visible = away < 1;
    }
    for (const d of duos) {
      const k = Math.min(1, Math.max(0, (night - d.from) / (d.to - d.from)));
      d.dark.alpha = k;
      d.dark.visible = k > 0;
      d.red.visible = k < 1;
    }
    // mặt trời son loé lên rồi tắt, nhường chỗ cho ánh trăng lục
    sunRed.alpha = Math.max(0, 1 - night * 1.15) * (0.5 + pulse * 0.12) + Math.sin(Math.min(1, night * 1.6) * Math.PI) * 0.35;
    rays.alpha = 1 + (1 - night) * 1.6;
    sunGlow.alpha = night * (0.34 + pulse * 0.08) + st.shine * 0.4;
    drum.forEach((d) => (d.alpha = 0.4 + (1 - night) * 0.22 + st.shine * 0.5));
    canopyGlow.forEach((c, i) => (c.alpha = Math.min(1, st.bloom) * (0.1 + 0.04 * Math.sin(t * 0.7 + i * 2) + st.shine * 0.5)));
    clouds.forEach(({ c, x, y }, i) => c.position.set(x + Math.sin(t * 0.07 + i) * 60, y + Math.sin(t * 0.3 + i * 2) * 5));

    for (const o of blooms) {
      const { b, p } = o;
      const age = st.bloom - b.birth;
      if (age <= 0) {
        if (p.scaleX) p.scaleX = p.scaleY = 0;
        continue;
      }
      let s = 1;
      if (age < 0.4) {
        const k = age / 0.4 - 1;
        s = 1 + 2.7 * k * k * k + 1.7 * k * k;
      }
      for (const w of waves) {
        const d = (w.x === HEART.x && w.y === HEART.y ? o.dist : Math.hypot(b.x - w.x, b.y - w.y)) - w.r;
        if (d > -170 && d < 170) s *= 1 + w.power * Math.exp((-d * d) / 7000);
      }
      const [dx, dy] = wind(b.x, b.y, t, g);
      const fl = Math.sin(t * 2.1 + o.ph) * (0.7 + g * 2);
      p.x = b.x + dx + fl;
      p.y = b.y + dy + fl * 0.4;
      p.rotation = b.rot + Math.sin(t * 1.3 + o.ph) * (0.06 + g * 0.12);
      p.scaleX = p.scaleY = s * o.base;
    }

    for (const w of tw) {
      w.t -= dt;
      if (w.t <= 0 && st.bloom > 1) {
        w.f = frontBlooms[Math.floor(Math.random() * frontBlooms.length)];
        w.d = w.t = 0.5 + Math.random() * 1.1;
        w.s = 0.3 + Math.random() * 0.65;
        w.p.tint = Math.random() < 0.6 ? 0xfff6d0 : 0xffd06a;
      }
      const k = Math.sin((Math.max(0, w.t) / w.d) * Math.PI) * (st.bloom > 1 ? 1 : 0);
      w.p.x = w.f.p.x;
      w.p.y = w.f.p.y;
      w.p.alpha = k;
      w.p.scaleX = w.p.scaleY = k * w.s;
      w.p.rotation = t * 0.4;
    }

    twinkle += dt;
    items.forEach((it, i) => {
      const [dx, dy] = wind(it.x, it.y, t, g);
      it.root.position.set(it.x + dx, it.y + dy);
      it.vel += (-it.ang * 26 - it.vel * 1.5 + Math.sin(t * 1.2 + it.phase) * (0.5 + g * 3)) * dt;
      it.ang += it.vel * dt;
      it.swing.rotation = it.ang;
      const open = !!it.pack.numbers;
      const cur = it.root.scale.x / it.scale / Math.max(0.001, it.shown || 1);
      const target = 1 + it.hover * 0.2;
      it.root.scale.set(it.scale * it.shown * (cur > 0.3 ? cur + (target - cur) * Math.min(1, dt * 12) : 1));
      it.root.visible = it.shown > 0.01;
      const turn = Math.max(0, Math.sin(twinkle * 1.1 - i * 1.7)) ** 6;
      it.glow.alpha = open ? it.hover * 0.25 : 0.2 + turn * 0.4 + it.hover * 0.55;
      it.env.alpha = open ? 0.92 : 1;
    });

    crownRoot.visible = crown.open && crown.shown > 0.01;
    if (crownRoot.visible) {
      const [cx] = wind(crown.x, 60, t, g);
      crownRoot.position.set(crown.x + cx * 0.6, crown.y);
      crownRoot.scale.set(crown.shown * (1 + 0.025 * crown.awake * Math.sin(t * 3)));
      crownSwing.rotation = Math.sin(t * 0.75) * (0.018 + crown.awake * 0.02);
      crownEnv.scale.set((154 / (art.ENV_W * 1.2)) * (1 + crown.hover * 0.08));
      crownRays.rotation = t * 0.12;
      crownRays.alpha = 0.55 + crown.awake * 0.45;
      crownGlow.alpha = 0.22 + 0.1 * Math.sin(t * 1.6) + crown.hover * 0.25 + crown.awake * 0.4;
    }

    for (const l of hung) l.sp.rotation = Math.sin(t * 0.8 + l.ph) * l.amp * (1 + g * 2);
    for (const { g: gl, l, s } of lamps) {
      const a = l.sp.rotation;
      gl.position.set(l.x - Math.sin(a) * 140 * s, l.y + Math.cos(a) * 140 * s);
      gl.alpha = 0.36 + 0.07 * Math.sin(t * 7 + l.ph * 5) * Math.sin(t * 3.1 + l.ph);
    }

    for (const q of petals) {
      const near = Math.hypot(q.x - mouse.wx, q.y - mouse.wy);
      if (near < 170) {
        q.vx += ((q.x - mouse.wx) / (near + 1)) * mouse.speed * 1600 * dt;
        q.vy += ((q.y - mouse.wy) / (near + 1)) * mouse.speed * 1600 * dt;
      }
      q.vx += ((22 + g * 130) * q.z - q.vx) * dt * 1.3;
      q.vy += (46 * q.z - q.vy) * dt * 1.3;
      q.x += (q.vx + Math.sin(t * 1.5 + q.ph) * 36) * dt;
      q.y += q.vy * dt;
      if (q.y > H + 20 || q.x > W + 260) {
        const src = frontBlooms[Math.floor(Math.random() * frontBlooms.length)].b;
        q.x = src.x;
        q.y = Math.random() < 0.7 ? src.y : -20;
        q.vx = q.vy = 0;
      }
      const s = 0.2 * q.z * Math.min(1, st.bloom);
      q.p.x = q.x;
      q.p.y = q.y;
      q.p.rotation = t * q.spin * 0.6 + q.ph;
      q.p.scaleX = s * Math.cos(t * q.spin + q.ph);
      q.p.scaleY = s;
    }
    for (const d of dust) {
      d.y -= d.v * dt;
      if (d.y < -10) {
        d.y = H;
        d.x = Math.random() * W;
      }
      d.p.x = d.x + Math.sin(t * 0.6 + d.ph) * 26;
      d.p.y = d.y;
      d.p.alpha = 0.35 + 0.5 * Math.sin(t * 2.2 + d.ph);
      d.p.scaleX = d.p.scaleY = d.s;
    }

    nextFw -= dt;
    if (nextFw < 0 && !document.hidden) {
      nextFw = 2.8 + Math.random() * 3.4;
      if (st.bloom > 1.5) firework();
    }
    fwS.forEach((s, i) => {
      const p = fwP[i];
      if (s.life <= 0) {
        if (p.alpha) p.alpha = p.scaleX = p.scaleY = 0;
        return;
      }
      s.life -= dt;
      const drag = Math.exp(-dt * 1.5);
      s.vx *= drag;
      s.vy = s.vy * drag + 52 * dt;
      p.x += s.vx * dt;
      p.y += s.vy * dt;
      const k = Math.max(0, s.life / s.max);
      p.alpha = k;
      p.scaleX = p.scaleY = s.size * (0.5 + 0.5 * k);
    });
  });

  return {
    app, setPacks, setGrand, updatePack, rectOf, setVisible, firework, wave, drop,
    onPick: (f: typeof onPick) => (onPick = f),
    onGrand: (f: typeof onGrand) => (onGrand = f),
    onHover: (f: typeof onHover) => (onHover = f),
    lock: (v: boolean) => {
      locked = v;
      items.forEach((i) => {
        if (v) i.hover = 0;
        i.env.cursor = v ? 'default' : 'pointer';
      });
    },
    /** Hoàng hôn đỏ buông xuống thành đêm chàm lục. */
    nightfall(seconds: number) {
      gsap.to(st, { night: 1, duration: seconds, ease: 'sine.inOut' });
    },
    /** Ngược lại nightfall: cây thu mình, trời đỏ trở lại cho màn mở đầu. */
    async dawn() {
      gsap.killTweensOf(st);
      st.shine = st.gust = 0;
      const tl = gsap.timeline();
      tl.to([...items, crown], { shown: 0, duration: 0.4, ease: 'back.in(1.6)', stagger: 0.015 }, 0)
        .to(st, { bloom: 0, duration: 0.8, ease: 'power1.in' }, 0.2)
        .to(st, { grow: 0, duration: 1, ease: 'power2.in' }, 0.7)
        .to(st, { night: 0, duration: 1.8, ease: 'sine.inOut' }, 0.4);
      await tl;
    },
    /** Cây mọc, hoa nở, bao thả xuống. */
    async grow(fast: boolean, cue: (name: 'grow' | 'bloom' | 'pack' | 'crown', value: number) => void = () => {}) {
      const k = fast ? 0.35 : 1;
      items.forEach((i) => (i.shown = 0));
      crown.shown = 0;
      const tl = gsap.timeline();
      cue('grow', 3.4 * k);
      tl.call(() => cue('bloom', 3 * k), [], 1.6 * k);
      tl.to(crown, { shown: 1, duration: 1.2, ease: 'elastic.out(1,.6)', onStart: () => cue('crown', 0) }, 4.6 * k);
      tl.to(st, { grow: MAX_BIRTH * 1.06, duration: 3.4 * k, ease: 'power1.inOut' }, 0)
        .to(st, { bloom: 2.9, duration: 4.4 * k, ease: 'none' }, 0.9 * k)
        .to(st, { gust: 0.9, duration: 1.4 * k, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 2.4 * k)
        .to(st, { shine: 1, duration: 0.6, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 4 * k)
        .call(() => wave(HEART.x, HEART.y, 0.7, 2), [], 4 * k);
      items.forEach((i, n) => tl.to(i, { shown: 1, duration: 0.8, ease: 'back.out(2.2)', onStart: () => {
        i.vel = 2.4 * (n % 2 ? 1 : -1);
        cue('pack', n);
      } }, 3.9 * k + n * 0.06 * k));
      await tl;
    },
    /** Cả cây bừng sáng khi mở được bao, mạnh dần theo hạng giải. */
    glory(tier: number) {
      gsap.killTweensOf(st, 'shine,gust');
      gsap.timeline().to(st, { shine: 0.3 + tier * 0.4, gust: 0.25 * tier, duration: 0.35 }).to(st, { shine: 0, gust: 0, duration: 1.6 + tier * 0.8 });
      for (let i = 0; i < tier; i++) gsap.delayedCall(i * 0.45, wave, [HEART.x, HEART.y, 0.4 + tier * 0.18, 1.7]);
      if (tier > 1) for (let i = 0; i < tier * 3; i++) gsap.delayedCall(i * 0.28, () => firework());
    },
    stats: () => ({ blooms: blooms.length, branches: tree.branches.length, fps: app.ticker.FPS }),
  };
}
