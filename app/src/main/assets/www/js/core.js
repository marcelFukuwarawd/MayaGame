// Núcleo: canvas, assets, entrada (toque + teclado), partículas e utilidades.
const VIEW_H = 270;
let VIEW_W = 480;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const buf = document.createElement('canvas');
const g = buf.getContext('2d');
let SCALE = 1, DPR = 1;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 3);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.round(w * DPR); canvas.height = Math.round(h * DPR);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  VIEW_W = Math.max(360, Math.min(640, Math.round(VIEW_H * w / h)));
  buf.width = VIEW_W; buf.height = VIEW_H;
  SCALE = canvas.height / VIEW_H;
  g.imageSmoothingEnabled = false;
}
window.addEventListener('resize', resize);
resize();

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sign = v => v > 0 ? 1 : v < 0 ? -1 : 0;
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ---------------- Assets ----------------
const IMG = {};
const IMG_NAMES = ['hunter_side', 'hunter_front', 'hunter_back', 'jaguar_side', 'jaguar_front', 'warrior_side', 'warrior_front',
  'skeleton_side', 'skeleton_front', 'pyramid', 'arch', 'bridge', 'stairs', 'palm1', 'palm2', 'palm3', 'palm4',
  'totem1', 'totem2', 'totem3', 'totem4', 'statue', 'rock1', 'rock2', 'rock3', 'rock4', 'pebble', 'flower', 'flower2',
  'plant1', 'plant2', 'plant3', 'plant4', 'tex_brick', 'tex_dirt', 'tex_grass', 'tex_water', 'tex_slab'];
// direção para a qual o sprite lateral original olha (1 = direita)
const BASE_FACING = { hunter_side: 1, warrior_side: 1, skeleton_side: -1, jaguar_side: -1 };

function loadAssets(done) {
  let n = IMG_NAMES.length + 1;
  const fin = () => { if (--n === 0) done(); };
  IMG_NAMES.forEach(name => { const im = new Image(); im.onload = fin; im.onerror = fin; im.src = 'img/' + name + '.png'; IMG[name] = im; });
  const bg = new Image(); bg.onload = fin; bg.onerror = fin; bg.src = 'img/background.jpg'; IMG.background = bg;
}

const _variants = new Map();
function variant(img, key, fn) {
  let m = _variants.get(img); if (!m) { m = {}; _variants.set(img, m); }
  if (!m[key]) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    fn(c.getContext('2d'), c); m[key] = c;
  }
  return m[key];
}
function tinted(img, color) {
  return variant(img, 'tint' + color, (x, c) => { x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); });
}
const whiteOf = img => tinted(img, '#ffffff');
const shadowOf = img => tinted(img, 'rgba(10,20,15,1)');

// Desenha um personagem com animação procedural: pernas em "tesoura", balanço, squash/stretch.
// (cx, by) = centro da base (pés). o.face = 1 direita / -1 esquerda.
function drawActor(img, name, cx, by, o = {}) {
  const w = img.width, h = img.height;
  const flip = (o.face || 1) !== (BASE_FACING[name] || 1);
  g.save();
  g.translate(Math.round(cx), Math.round(by));
  if (o.rot) g.rotate(o.rot);
  g.scale((flip ? -1 : 1) * (o.sx || 1) * (o.scale || 1), (o.sy || 1) * (o.scale || 1));
  if (o.alpha != null) g.globalAlpha = o.alpha;
  const src = o.flash ? whiteOf(img) : (o.tint ? tinted(img, o.tint) : img);
  const amp = o.leg || 0, ls = o.legSplit || 0.3, bob = o.bob || 0;
  if (amp !== 0) {
    const lh = Math.round(h * ls), top = h - lh, hw = Math.floor(w / 2);
    g.drawImage(src, 0, 0, w, top + 2, -w / 2, -h - bob, w, top + 2);
    for (const [sx0, sw, k] of [[0, hw, amp], [hw, w - hw, -amp]]) {
      g.save(); g.translate(0, -lh); g.transform(1, 0, k, 1, 0, 0);
      g.drawImage(src, sx0, top, sw, lh, -w / 2 + sx0, 0, sw, lh);
      g.restore();
    }
  } else {
    g.drawImage(src, -w / 2, -h - bob);
  }
  g.restore();
}

// ---------------- Entrada ----------------
const Input = {
  left: false, right: false, up: false, down: false, a: false, b: false,
  aP: false, bP: false, startP: false, upP: false, downP: false, leftP: false, rightP: false,
  _prev: {}, keys: {}, hits: {}, touch: {}, pad: {}, gp: {}, taps: [], touchActive: false, padActive: false, onPad: null,
};
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  KeyZ: 'a', Space: 'a', KeyK: 'a', KeyX: 'b', ShiftLeft: 'b', KeyJ: 'b', Enter: 'start', Escape: 'start', KeyP: 'start',
};
window.addEventListener('keydown', e => { const k = KEYMAP[e.code]; if (k) { Input.keys[k] = true; if (!e.repeat) Input.hits[k] = true; e.preventDefault(); } Sound.init(); });
window.addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) { Input.keys[k] = false; e.preventDefault(); } });

// Zonas de toque (em coordenadas de tela 0..1)
function touchButtons() {
  const W = window.innerWidth, H = window.innerHeight;
  const r = Math.min(W, H) * 0.115;
  return {
    left: { x: r * 1.35, y: H - r * 1.45, r },
    right: { x: r * 3.65, y: H - r * 1.45, r },
    b: { x: W - r * 3.6, y: H - r * 1.2, r },
    a: { x: W - r * 1.35, y: H - r * 1.9, r },
    pause: { x: W - r * 0.6, y: r * 0.6, r: r * 0.45 },
  };
}
function updateTouches(list) {
  const W = window.innerWidth, H = window.innerHeight;
  const B = touchButtons();
  const t = {};
  for (const p of list) {
    const x = p.clientX, y = p.clientY;
    if (y < H * 0.35) continue;
    if (x < W * 0.5) {
      // direcional: metade esquerda (zona generosa)
      const mid = (B.left.x + B.right.x) / 2;
      if (x < mid) t.left = true; else t.right = true;
      if (y < B.left.y - B.left.r * 1.6) t.up = true;
    } else {
      const da = Math.hypot(x - B.a.x, y - B.a.y), db = Math.hypot(x - B.b.x, y - B.b.y);
      if (da < db) t.a = true; else t.b = true;
    }
  }
  Input.touch = t;
}
function onTouch(e) {
  e.preventDefault();
  Sound.init();
  Input.touchActive = true; Input.padActive = false;
  updateTouches(e.touches);
  if (e.type === 'touchstart') {
    for (const p of e.changedTouches) Input.taps.push({ x: p.clientX, y: p.clientY });
  }
}
['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(ev => canvas.addEventListener(ev, onTouch, { passive: false }));
canvas.addEventListener('mousedown', e => { Sound.init(); Input.taps.push({ x: e.clientX, y: e.clientY }); });

// ---------------- Controle (gamepad) ----------------
// 1) Android: o MainActivity lê os botões nativamente e chama window.padKey(nome, apertado).
// 2) Navegador / WebView: Gamepad API (mapeamento padrão).
function markPad() {
  if (!Input.padActive) { Input.padActive = true; Input.touchActive = false; Input.onPad && Input.onPad(); }
}
window.padKey = (name, down) => {
  Input.pad[name] = !!down;
  if (down) { Input.hits[name] = true; markPad(); Sound.init(); }
};
window.addEventListener('gamepadconnected', () => markPad());
function pollGamepads() {
  const gp = {};
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    const b = i => pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5);
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    // Layout estilo Nintendo/Xbox: botões de baixo e da direita pulam; esquerda/cima/L/R = chicote (e correr)
    if (b(0) || b(1)) gp.a = true;
    if (b(2) || b(3) || b(4) || b(5) || b(6) || b(7)) gp.b = true;
    if (b(9) || b(8)) gp.start = true;
    if (b(14) || ax < -0.45) gp.left = true;
    if (b(15) || ax > 0.45) gp.right = true;
    if (b(12) || ay < -0.6) gp.up = true;
    if (b(13) || ay > 0.6) gp.down = true;
  }
  for (const k in gp) if (gp[k] && !Input.gp[k]) { markPad(); Sound.init(); }
  Input.gp = gp;
}

function pollInput() {
  pollGamepads();
  const k = Input.keys, t = Input.touch, p = Input._prev, hit = Input.hits, pd = Input.pad, gp = Input.gp;
  for (const n of ['left', 'right', 'up', 'down', 'a', 'b']) Input[n] = !!(k[n] || t[n] || hit[n] || pd[n] || gp[n]);
  const start = !!(k.start || hit.start || pd.start || gp.start);
  Input.aP = (Input.a && !p.a) || !!hit.a; Input.bP = (Input.b && !p.b) || !!hit.b; Input.startP = (start && !p.start) || !!hit.start;
  Input.upP = (Input.up && !p.up) || !!hit.up; Input.downP = (Input.down && !p.down) || !!hit.down;
  Input.leftP = (Input.left && !p.left) || !!hit.left; Input.rightP = (Input.right && !p.right) || !!hit.right;
  Input.hits = {};
  p.left = Input.left; p.right = Input.right; p.up = Input.up; p.down = Input.down; p.a = Input.a; p.b = Input.b; p.start = start;
}
function takeTaps() { const t = Input.taps; Input.taps = []; return t; }
function hitPauseButton(tap) { const P = touchButtons().pause; return Math.hypot(tap.x - P.x, tap.y - P.y) < P.r * 1.6; }

// ---------------- Partículas e efeitos ----------------
const FX = {
  list: [], shake: 0, hitstop: 0, flash: 0,
  add(p) { p.t = 0; p.life = p.life || 0.5; this.list.push(p); return p; },
  dust(x, y, n = 6, dir = 0) {
    for (let i = 0; i < n; i++) this.add({ k: 'dust', x: x + rand(-6, 6), y: y - rand(0, 3), vx: rand(-30, 30) + dir * rand(20, 60), vy: rand(-40, -10), r: rand(2, 4), life: rand(0.3, 0.55), c: '#e8dcc0' });
  },
  sparks(x, y, n = 8, c = '#fff6a0', spd = 140) {
    for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), s = rand(spd * 0.4, spd); this.add({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.2, 0.45), c, grav: 200 }); }
  },
  ring(x, y, c = '#ffffff', r = 18, life = 0.3) { this.add({ k: 'ring', x, y, r, life, c }); },
  text(x, y, s, c = '#fff') { this.add({ k: 'text', x, y, vy: -40, s, c, life: 0.9 }); },
  splash(x, y) {
    for (let i = 0; i < 18; i++) this.add({ k: 'drop', x: x + rand(-8, 8), y, vx: rand(-80, 80), vy: rand(-260, -80), life: rand(0.4, 0.8), c: i % 2 ? '#bfe9f2' : '#6fb7cf', grav: 700 });
    this.ring(x, y, '#d8f4ff', 14, 0.4);
  },
  // estilhaça um sprite em pedaços que voam girando
  shatter(img, name, cx, by, face, n = 3, power = 1, tint) {
    const flip = (face || 1) !== (BASE_FACING[name] || 1);
    const src = tint ? tinted(img, tint) : img;
    const cw = Math.ceil(img.width / n), ch = Math.ceil(img.height / n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const sx = i * cw, sy = j * ch;
      const lx = flip ? img.width - sx - cw : sx;
      const px = cx - img.width / 2 + lx + cw / 2, py = by - img.height + sy + ch / 2;
      this.add({ k: 'chunk', img: src, sx, sy, sw: cw, sh: ch, flip, x: px, y: py, vx: (px - cx) * 5 * power + rand(-40, 40), vy: rand(-280, -120) * power, rot: 0, vr: rand(-12, 12), life: rand(0.8, 1.3), grav: 900 });
    }
  },
  rocks(x, y, n = 6, c = '#b8a990') {
    for (let i = 0; i < n; i++) this.add({ k: 'rock', x: x + rand(-8, 8), y: y + rand(-8, 8), vx: rand(-120, 120), vy: rand(-300, -100), s: rand(3, 6), rot: 0, vr: rand(-10, 10), life: rand(0.7, 1.1), grav: 900, c });
  },
  update(dt) {
    for (const p of this.list) {
      p.t += dt;
      if (p.vx !== undefined) p.x += p.vx * dt;
      if (p.vy !== undefined) p.y += p.vy * dt;
      if (p.grav) p.vy += p.grav * dt;
      if (p.vr) p.rot += p.vr * dt;
      if (p.k === 'dust') { p.vx *= 0.92; p.vy *= 0.92; }
      if (p.k === 'leaf') { p.vx = p.bvx + Math.sin(p.t * 2 + p.ph) * 18; }
    }
    this.list = this.list.filter(p => p.t < p.life);
    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash = Math.max(0, this.flash - dt * 3);
  },
  draw(cx, cy) {
    for (const p of this.list) {
      const f = p.t / p.life, x = p.x - cx, y = p.y - cy;
      switch (p.k) {
        case 'dust': g.globalAlpha = 1 - f; g.fillStyle = p.c; g.beginPath(); g.arc(x, y, p.r * (1 + f), 0, 7); g.fill(); break;
        case 'spark': g.globalAlpha = 1 - f; g.fillStyle = p.c; g.fillRect(x - 1, y - 1, 2, 2); break;
        case 'drop': g.globalAlpha = 1 - f; g.fillStyle = p.c; g.fillRect(x - 1, y - 1, 2, 3); break;
        case 'ring': g.globalAlpha = 1 - f; g.strokeStyle = p.c; g.lineWidth = 2; g.beginPath(); g.arc(x, y, p.r * (0.3 + f), 0, 7); g.stroke(); break;
        case 'text': g.globalAlpha = 1 - f * f; drawSmallText(p.s, x, y, p.c); break;
        case 'chunk':
          g.globalAlpha = f > 0.7 ? (1 - f) / 0.3 : 1;
          g.save(); g.translate(x, y); g.rotate(p.rot); if (p.flip) g.scale(-1, 1);
          g.drawImage(p.img, p.sx, p.sy, p.sw, p.sh, -p.sw / 2, -p.sh / 2, p.sw, p.sh); g.restore(); break;
        case 'rock': g.globalAlpha = f > 0.7 ? (1 - f) / 0.3 : 1; g.save(); g.translate(x, y); g.rotate(p.rot); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-p.s / 2, p.s / 4, p.s, p.s / 4); g.restore(); break;
        case 'leaf': g.globalAlpha = Math.min(1, (1 - f) * 3); g.fillStyle = p.c; g.save(); g.translate(x, y); g.rotate(Math.sin(p.t * 3 + p.ph)); g.fillRect(-2, -1, 4, 2); g.restore(); break;
        case 'firefly': { const a = (Math.sin(p.t * 4 + p.ph) + 1) / 2 * Math.min(1, (1 - f) * 4); g.globalAlpha = a * 0.35; g.fillStyle = '#f8ff9a'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); g.globalAlpha = a; g.fillRect(x - 0.5, y - 0.5, 1.5, 1.5); break; }
        case 'ember': g.globalAlpha = 1 - f; g.fillStyle = f < 0.4 ? '#ffe36a' : '#ff7a2a'; g.fillRect(x, y, 1.5, 1.5); break;
        case 'star': { g.globalAlpha = 1; g.fillStyle = '#ffe96b'; const s = 2; g.fillRect(x - s, y, s * 2 + 1, 1); g.fillRect(x, y - s, 1, s * 2 + 1); break; }
      }
      g.globalAlpha = 1;
    }
  },
};

// Texto pequeno pixelado (desenhado no buffer de baixa resolução)
function drawSmallText(s, x, y, c = '#fff') {
  g.font = 'bold 9px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#1a1410'; g.fillText(s, x + 1, y + 1); g.fillText(s, x - 1, y); g.fillText(s, x + 1, y); g.fillText(s, x, y - 1);
  g.fillStyle = c; g.fillText(s, x, y);
}

// Texto de interface em alta resolução (contexto principal, coordenadas lógicas)
function uiText(s, x, y, size, color = '#fff', align = 'center', outline = '#2a1a10', font = 'sans-serif') {
  ctx.font = `900 ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, size * 0.22); ctx.strokeStyle = outline; ctx.strokeText(s, x, y);
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
