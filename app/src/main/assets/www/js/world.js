// Mundo: tiles pré-renderizados, fundo com parallax, decoração e colisão.
const TileArt = {};
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const _scaledCache = new Map();
function scaled(img, s) {
  let m = _scaledCache.get(img); if (!m) { m = {}; _scaledCache.set(img, m); }
  const key = s.toFixed(2);
  if (!m[key]) {
    const c = makeCanvas(Math.max(1, Math.round(img.width * s)), Math.max(1, Math.round(img.height * s)));
    const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, c.width, c.height); m[key] = c;
  }
  return m[key];
}

function buildTileArt() {
  const smooth = x => { x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return x; };
  // terra + grama (16 variações por vizinhança)
  for (let v = 0; v < 3; v++) for (let mask = 0; mask < 8; mask++) {
    const c = makeCanvas(T, T), x = smooth(c.getContext('2d'));
    x.drawImage(IMG.tex_dirt, 5, [6, 58, 113][v], 40, 40, 0, 0, T, T);
    x.fillStyle = 'rgba(95,50,25,0.28)'; x.fillRect(0, 0, T, T);
    x.imageSmoothingEnabled = false;
    // pontinhos/pedrinhas
    const r = seeded(v * 31 + mask);
    for (let i = 0; i < 4; i++) { x.fillStyle = r() < 0.5 ? '#7d5236' : '#b88a60'; x.fillRect(Math.floor(r() * 22), Math.floor(r() * 22), 2, 1); }
    if (mask & 2) { x.fillStyle = '#5e3c28'; x.fillRect(0, 0, 2, T); }
    if (mask & 4) { x.fillStyle = '#5e3c28'; x.fillRect(T - 2, 0, 2, T); }
    if (mask & 1) {
      // tampa de grama com borda serrilhada
      for (let px = 0; px < T; px++) {
        const d = 6 + ((px * 7 + v * 3) % 5 === 0 ? 2 : (px % 3 === 0 ? 1 : 0));
        x.fillStyle = '#3d7346'; x.fillRect(px, 0, 1, d + 1);
        x.fillStyle = '#6fae5a'; x.fillRect(px, 0, 1, d);
        x.fillStyle = '#8fca6c'; x.fillRect(px, 0, 1, 3);
      }
      x.fillStyle = '#b6e38c'; x.fillRect(0, 0, T, 1);
      x.fillStyle = '#2f5d3a';
      for (let i = 0; i < 3; i++) { const px = (i * 8 + v * 5) % 22 + 1; x.fillRect(px, 3, 1, 2); x.fillRect(px + 1, 2, 1, 1); }
      if (mask & 2) { x.fillStyle = '#3d7346'; x.fillRect(0, 0, 2, 8); }
      if (mask & 4) { x.fillStyle = '#3d7346'; x.fillRect(T - 2, 0, 2, 8); }
    }
    TileArt['g' + v + '_' + mask] = c;
  }
  // tijolos de pedra
  for (let v = 0; v < 3; v++) {
    const c = makeCanvas(T, T), x = smooth(c.getContext('2d'));
    x.drawImage(IMG.tex_brick, 3 + v * 52, 3, 46, 46, 0, 0, T, T);
    TileArt['b' + v] = c;
    const u = makeCanvas(T, T), ux = u.getContext('2d');
    ux.drawImage(c, 0, 0); ux.globalCompositeOperation = 'source-atop'; ux.fillStyle = 'rgba(40,25,20,0.45)'; ux.fillRect(0, 0, T, T);
    TileArt['used' + v] = u;
  }
  { // laje
    const c = makeCanvas(T, T), x = smooth(c.getContext('2d'));
    x.drawImage(IMG.tex_slab, 4, 20, 46, 46, 0, 0, T, T);
    x.fillStyle = '#8a7a66'; x.fillRect(0, 0, T, 1); x.fillRect(0, T - 1, T, 1);
    TileArt.slab = c;
  }
  { // bloco rachado
    const c = makeCanvas(T, T), x = c.getContext('2d');
    x.drawImage(TileArt.b1, 0, 0);
    x.strokeStyle = '#4a3a30'; x.lineWidth = 1; x.beginPath();
    x.moveTo(4, 2); x.lineTo(10, 9); x.lineTo(8, 14); x.lineTo(13, 21); x.moveTo(10, 9); x.lineTo(18, 7); x.lineTo(21, 3); x.moveTo(13, 15); x.lineTo(20, 17);
    x.stroke();
    TileArt.crack = c;
  }
  { // espinhos de pedra
    const c = makeCanvas(T, T), x = c.getContext('2d');
    for (let i = 0; i < 3; i++) {
      const bx = i * 8;
      x.fillStyle = '#5b544e'; x.beginPath(); x.moveTo(bx, T); x.lineTo(bx + 4, 6); x.lineTo(bx + 8, T); x.fill();
      x.fillStyle = '#b9b2a6'; x.beginPath(); x.moveTo(bx + 1, T); x.lineTo(bx + 4, 8); x.lineTo(bx + 4, T); x.fill();
      x.fillStyle = '#e9e2d4'; x.fillRect(bx + 3, 7, 2, 2);
    }
    x.fillStyle = '#3e3832'; x.fillRect(0, T - 4, T, 4);
    TileArt.spike = c;
  }
  { // tábua de madeira (plataforma atravessável)
    const c = makeCanvas(T, T), x = c.getContext('2d');
    x.fillStyle = '#4a2e1c'; x.fillRect(0, 0, T, 9);
    x.fillStyle = '#9c6a3e'; x.fillRect(0, 1, T, 6);
    x.fillStyle = '#c08a52'; x.fillRect(0, 1, T, 2);
    x.fillStyle = '#6e4428'; x.fillRect(11, 1, 1, 7); x.fillRect(4, 4, 3, 1); x.fillRect(16, 5, 4, 1);
    x.fillStyle = '#5a3a24'; x.fillRect(3, 9, 2, 4); x.fillRect(T - 5, 9, 2, 4);
    TileArt.plank = c;
  }
  { // ponte de corda
    const c = makeCanvas(T, T), x = c.getContext('2d');
    x.fillStyle = '#3e2818'; x.fillRect(1, 0, T - 2, 8);
    x.fillStyle = '#a7774a'; x.fillRect(2, 1, T - 4, 5);
    x.fillStyle = '#cf9e66'; x.fillRect(2, 1, T - 4, 1);
    x.fillStyle = '#6b4a2c'; x.fillRect(7, 2, 1, 4); x.fillRect(15, 2, 1, 4);
    x.fillStyle = '#d9c08a'; x.fillRect(0, 3, T, 1);
    TileArt.bridge = c;
  }
}

function tileAt(lv, tx, ty) {
  if (tx < 0 || tx >= lv.w) return ty < lv.h ? TILE.BRICK : 0;
  if (ty < 0) return 0;
  if (ty >= lv.h) return 0;
  return lv.tiles[ty * lv.w + tx];
}
const isSolidT = v => SOLID.has(v);
const isOneway = v => ONEWAY.has(v);

function drawQBlock(x, y, t, used) {
  if (used) { g.drawImage(TileArt.used0, x, y); g.strokeStyle = '#2a1c14'; g.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1); return; }
  g.fillStyle = '#3b2a1e'; g.fillRect(x, y, T, T);
  g.fillStyle = '#d6b47a'; g.fillRect(x + 1, y + 1, T - 2, T - 2);
  g.fillStyle = '#b48e58'; g.fillRect(x + 1, y + T - 4, T - 2, 3); g.fillRect(x + T - 4, y + 1, 3, T - 2);
  g.fillStyle = '#efd9a6'; g.fillRect(x + 1, y + 1, T - 2, 2); g.fillRect(x + 1, y + 1, 2, T - 2);
  // glifo espiral (como o da faixa do guerreiro)
  const glow = 0.5 + 0.5 * Math.sin(t * 5);
  g.fillStyle = `rgb(${200 + 55 * glow | 0},${150 + 60 * glow | 0},${40 + 30 * glow | 0})`;
  const gx = x + 6, gy = y + 6;
  g.fillRect(gx, gy, 12, 2); g.fillRect(gx + 10, gy, 2, 12); g.fillRect(gx, gy + 10, 12, 2); g.fillRect(gx, gy + 4, 2, 8);
  g.fillRect(gx + 4, gy + 4, 4, 2); g.fillRect(gx + 4, gy + 4, 2, 4);
  g.fillStyle = '#3b2a1e'; g.fillRect(x + 2, y + 2, 1, 1); g.fillRect(x + T - 3, y + 2, 1, 1); g.fillRect(x + 2, y + T - 3, 1, 1); g.fillRect(x + T - 3, y + T - 3, 1, 1);
}

function drawTiles(lv, cx, cy, time) {
  const x0 = Math.max(0, Math.floor(cx / T)), x1 = Math.min(lv.w - 1, Math.floor((cx + VIEW_W) / T));
  const y0 = Math.max(0, Math.floor(cy / T)), y1 = Math.min(lv.h - 1, Math.floor((cy + VIEW_H) / T));
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const v = lv.tiles[ty * lv.w + tx];
    if (!v || v === TILE.WATER || v === TILE.WATER_TOP) continue;
    let x = tx * T - cx, y = ty * T - cy;
    const bump = lv.bumps[ty * lv.w + tx];
    if (bump) y -= Math.sin(bump * Math.PI) * 8;
    const vr = (tx * 7 + ty * 3) % 3;
    switch (v) {
      case TILE.GROUND: {
        const up = tileAt(lv, tx, ty - 1), l = tileAt(lv, tx - 1, ty), r = tileAt(lv, tx + 1, ty);
        const mask = (isSolidT(up) && up !== TILE.SPIKE ? 0 : 1) | (l === TILE.GROUND || isSolidT(l) ? 0 : 2) | (r === TILE.GROUND || isSolidT(r) ? 0 : 4);
        g.drawImage(TileArt['g' + vr + '_' + mask], x, y); break;
      }
      case TILE.BRICK: {
        g.drawImage(TileArt['b' + vr], x, y);
        if (!isSolidT(tileAt(lv, tx, ty - 1))) { g.fillStyle = 'rgba(255,245,220,0.35)'; g.fillRect(x, y, T, 2); }
        if (lv.theme !== 'temple' && !isSolidT(tileAt(lv, tx, ty - 1)) && (tx * 5 + ty) % 4 === 0) { g.fillStyle = '#5f9a4e'; g.fillRect(x + 3, y - 1, 7, 2); g.fillRect(x + 5, y + 1, 2, 3); }
        break;
      }
      case TILE.SLAB: g.drawImage(TileArt.slab, x, y); break;
      case TILE.QBLOCK: case TILE.QHEART: drawQBlock(x, y, time + tx * 0.1, false); break;
      case TILE.USED: drawQBlock(x, y, 0, true); break;
      case TILE.CRACK: g.drawImage(TileArt.crack, x, y); break;
      case TILE.SPIKE: g.drawImage(TileArt.spike, x, y); break;
      case TILE.PLANK: g.drawImage(TileArt.plank, x, y); break;
      case TILE.BRIDGE: {
        const sag = Math.sin(((tx - lv.bridgeStart(tx, ty)) / Math.max(1, lv.bridgeLen(tx, ty) - 1)) * Math.PI) * 3;
        g.drawImage(TileArt.bridge, x, y + Math.round(sag));
        // cordas e postes
        g.fillStyle = '#8a6a44'; g.fillRect(x, y - 14 + Math.round(sag * 0.6), T, 1);
        g.fillStyle = '#5f4530'; g.fillRect(x + 11, y - 13 + Math.round(sag * 0.6), 1, 14 + Math.round(sag * 0.4));
        if (tileAt(lv, tx - 1, ty) !== TILE.BRIDGE) { g.fillStyle = '#4a2e1c'; g.fillRect(x - 3, y - 20, 5, 30); g.fillStyle = '#8a5a34'; g.fillRect(x - 2, y - 19, 3, 28); }
        if (tileAt(lv, tx + 1, ty) !== TILE.BRIDGE) { g.fillStyle = '#4a2e1c'; g.fillRect(x + T - 2, y - 20, 5, 30); g.fillStyle = '#8a5a34'; g.fillRect(x + T - 1, y - 19, 3, 28); }
        break;
      }
    }
  }
}

function drawWater(lv, cx, cy, time) {
  const x0 = Math.max(0, Math.floor(cx / T)), x1 = Math.min(lv.w - 1, Math.floor((cx + VIEW_W) / T));
  for (let ty = 0; ty < lv.h; ty++) for (let tx = x0; tx <= x1; tx++) {
    const v = lv.tiles[ty * lv.w + tx];
    if (v !== TILE.WATER && v !== TILE.WATER_TOP) continue;
    const x = tx * T - cx, y = ty * T - cy;
    if (v === TILE.WATER_TOP) {
      const off = Math.floor((time * 20 + tx * T) % 54);
      g.globalAlpha = 0.85;
      g.drawImage(IMG.tex_water, off, 14, T, 36, x, y + 4, T, T - 4 + 0.5);
      g.globalAlpha = 1;
      const wy = y + 4 + Math.sin(time * 3 + tx) * 1.5;
      g.fillStyle = '#d8f6ff'; g.fillRect(x, Math.round(wy), T, 1);
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x + ((tx * 9 + Math.floor(time * 4)) % 20), Math.round(wy) + 3, 4, 1);
    } else {
      g.fillStyle = 'rgba(52,120,150,0.88)'; g.fillRect(x, y, T, T);
      g.fillStyle = 'rgba(120,200,220,0.25)'; g.fillRect(x + ((tx * 5) % 16), y + 6 + Math.sin(time * 2 + tx) * 2, 6, 1);
    }
  }
}

const THEMES = {
  day: { sky: ['#7cc3df', '#d9efe6'], haze: null, bgTint: null },
  river: { sky: ['#86cbe6', '#e4f5ee'], haze: null, bgTint: null },
  ruins: { sky: ['#a9cbc3', '#efe5cc'], haze: 'rgba(240,225,190,0.18)', bgTint: 'rgba(230,210,170,0.18)' },
  sunset: { sky: ['#e8794a', '#ffd394'], haze: 'rgba(255,120,50,0.12)', bgTint: 'rgba(255,110,40,0.32)' },
  temple: { sky: ['#1d1512', '#3a2a20'], haze: null, bgTint: null },
};

function drawBackground(lv, cx, cy, time) {
  const th = THEMES[lv.theme];
  const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, th.sky[0]); grad.addColorStop(1, th.sky[1]);
  g.fillStyle = grad; g.fillRect(0, 0, VIEW_W, VIEW_H);
  if (lv.theme === 'temple') { drawTempleBg(lv, cx, cy, time); return; }
  if (lv.theme === 'sunset') {
    g.fillStyle = 'rgba(255,236,170,0.9)'; g.beginPath(); g.arc(VIEW_W * 0.7 - cx * 0.02, 120, 26, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,220,150,0.25)'; g.beginPath(); g.arc(VIEW_W * 0.7 - cx * 0.02, 120, 40, 0, 7); g.fill();
  }
  // imagem de fundo em loop com parallax
  const bg = IMG.background;
  const s = (VIEW_H + 20) / bg.height, bw = Math.round(bg.width * s), bh = Math.round(bg.height * s);
  const by = VIEW_H - bh + 18 - (cy * 0.15);
  let bx = -Math.floor((cx * 0.25) % bw);
  const src = th.bgTint ? tinted(bg, th.bgTint) : bg;
  for (; bx < VIEW_W; bx += bw) g.drawImage(src, bx, by, bw, bh);
  // camada intermediária (palmeiras e ruínas com névoa)
  const mid = lv.mid;
  for (const d of mid) {
    const x = d.x - cx * 0.55, img = d.img;
    if (x > VIEW_W + 10 || x + img.width < -10) continue;
    g.drawImage(img, Math.round(x), Math.round(VIEW_H - 26 - img.height - cy * 0.4 + d.dy));
  }
  if (th.haze) { g.fillStyle = th.haze; g.fillRect(0, 0, VIEW_W, VIEW_H); }
}

function drawTempleBg(lv, cx, cy, time) {
  // parede de tijolos escura ao fundo
  const brick = variant(IMG.tex_brick, 'dark', (x, c) => { x.drawImage(IMG.tex_brick, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(25,15,10,0.72)'; x.fillRect(0, 0, c.width, c.height); });
  const px = -Math.floor((cx * 0.5) % 46), py = -Math.floor((cy * 0.5) % 46);
  for (let x = px; x < VIEW_W; x += 46) for (let y = py; y < VIEW_H; y += 46) g.drawImage(brick, 3, 3, 46, 46, x, y, 46, 46);
  // colunas e estátuas no fundo
  for (const d of lv.mid) {
    const x = d.x - cx * 0.5;
    if (x > VIEW_W + 10 || x < -100) continue;
    g.drawImage(d.img, Math.round(x), Math.round(VIEW_H - 40 - d.img.height - cy * 0.5));
  }
  // tochas na parede
  for (let i = Math.floor(cx * 0.5 / 220) - 1; i < Math.floor((cx * 0.5 + VIEW_W) / 220) + 1; i++) {
    const x = i * 220 + 90 - cx * 0.5, y = 110 - cy * 0.5;
    drawTorch(x, y, time + i, 0.7);
  }
  g.fillStyle = 'rgba(10,5,0,0.35)'; g.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawTorch(x, y, t, a = 1) {
  const fl = Math.sin(t * 18) * 0.5 + Math.sin(t * 11) * 0.5;
  const grd = g.createRadialGradient(x, y - 6, 2, x, y - 6, 46 + fl * 4);
  grd.addColorStop(0, `rgba(255,190,90,${0.45 * a})`); grd.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = grd; g.fillRect(x - 60, y - 66, 120, 120);
  g.fillStyle = '#3a2a1e'; g.fillRect(x - 3, y, 6, 10); g.fillStyle = '#6b4a30'; g.fillRect(x - 4, y - 2, 8, 3);
  g.fillStyle = '#ff7a2a'; g.beginPath(); g.ellipse(x, y - 7 - fl, 4, 7 + fl, 0, 0, 7); g.fill();
  g.fillStyle = '#ffe36a'; g.beginPath(); g.ellipse(x, y - 5 - fl * 0.5, 2, 4, 0, 0, 7); g.fill();
}

// Gera decoração automática sobre o terreno
function buildDecor(lv, seed) {
  const r = seeded(seed);
  const back = [], front = [], mid = [];
  const temple = lv.theme === 'temple';
  const pick = arr => arr[Math.floor(r() * arr.length)];
  for (let tx = 1; tx < lv.w - 1; tx++) {
    let sy = -1;
    for (let ty = 2; ty < lv.h; ty++) {
      const v = lv.tiles[ty * lv.w + tx];
      if (v === TILE.GROUND || (v === TILE.BRICK && (temple || lv.theme === 'ruins'))) {
        if (!lv.tiles[(ty - 1) * lv.w + tx]) { sy = ty; break; }
        else break;
      }
      if (v) break;
    }
    if (sy < 0) continue;
    const gx = tx * T + T / 2, gy = sy * T;
    const roll = r();
    if (temple) {
      if (roll < 0.06) back.push({ img: scaled(IMG[pick(['totem1', 'totem2', 'totem4'])], 0.5), x: gx, y: gy });
      else if (roll < 0.1) back.push({ img: scaled(IMG.statue, 0.55), x: gx, y: gy });
      else if (roll < 0.16) back.push({ img: scaled(IMG[pick(['rock3', 'rock4', 'pebble'])], 0.45), x: gx, y: gy });
      continue;
    }
    if (roll < 0.05) back.push({ img: scaled(IMG[pick(['palm2', 'palm3', 'palm4'])], rand(0.75, 0.95)), x: gx, y: gy + 2 });
    else if (roll < 0.09) back.push({ img: scaled(IMG[pick(['totem1', 'totem2', 'totem3', 'totem4'])], 0.55), x: gx, y: gy + 1 });
    else if (roll < 0.11) back.push({ img: scaled(IMG.statue, 0.6), x: gx, y: gy + 1 });
    else if (roll < 0.2) back.push({ img: scaled(IMG[pick(['rock1', 'rock2', 'rock3', 'rock4', 'pebble'])], 0.45), x: gx, y: gy + 2 });
    else if (roll < 0.42) back.push({ img: scaled(IMG[pick(['plant1', 'plant2', 'plant3', 'plant4', 'flower', 'flower2'])], rand(0.42, 0.6)), x: gx, y: gy + 3 });
    else if (roll < 0.47) front.push({ img: scaled(IMG[pick(['plant1', 'plant2', 'flower2'])], 0.42), x: gx, y: gy + 5 });
  }
  // camada do meio
  const hazeCol = lv.theme === 'sunset' ? 'rgba(255,150,90,0.35)' : 'rgba(200,228,222,0.55)';
  const haze = im => tinted(im, hazeCol);
  if (temple) {
    for (let x = 60; x < lv.w * T * 0.5 + VIEW_W; x += 160 + r() * 120) mid.push({ img: tinted(scaled(IMG[pick(['statue', 'totem2', 'totem1'])], 0.9), 'rgba(30,20,15,0.6)'), x, dy: 0 });
  } else {
    for (let x = 40; x < lv.w * T * 0.55 + VIEW_W; x += 120 + r() * 140) {
      const k = r();
      const name = k < 0.2 ? 'arch' : pick(['palm2', 'palm4', 'palm3']);
      mid.push({ img: haze(scaled(IMG[name], name === 'arch' ? 0.6 : 0.75)), x, dy: 6 });
    }
  }
  lv.decorBack = back; lv.decorFront = front; lv.mid = mid;
}

function drawDecor(list, cx, cy) {
  for (const d of list) {
    const x = d.x - d.img.width / 2 - cx;
    if (x > VIEW_W || x + d.img.width < 0) continue;
    g.drawImage(d.img, Math.round(x), Math.round(d.y - d.img.height - cy));
  }
}
