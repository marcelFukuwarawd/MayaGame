// Entidades: herói, inimigos, itens, plataformas e chefe.
const G = {
  lv: null, hero: null, ents: [], score: 0, coins: 0, lives: 5, hp: 3, maxHp: 3, time: 0,
  cam: { x: 0, y: 0, look: 0, lockL: null, lockR: null }, levelIndex: 0, checkpoint: null, combo: 0, levelCoins: 0,
  boss: null,
};

// Movimento com colisão contra tiles. e.x = centro, e.y = base (pés).
function moveBody(e, dt, opts = {}) {
  const lv = G.lv;
  e.hitWall = 0; e.headHit = null;
  // eixo X
  e.x += e.vx * dt;
  let top = e.y - e.h, bot = e.y - 0.5;
  const ty0 = Math.floor(top / T), ty1 = Math.floor(bot / T);
  if (e.vx > 0) {
    const tx = Math.floor((e.x + e.w / 2) / T);
    for (let ty = ty0; ty <= ty1; ty++) if (isSolidT(tileAt(lv, tx, ty))) { e.x = tx * T - e.w / 2 - 0.01; e.vx = 0; e.hitWall = 1; break; }
  } else if (e.vx < 0) {
    const tx = Math.floor((e.x - e.w / 2) / T);
    for (let ty = ty0; ty <= ty1; ty++) if (isSolidT(tileAt(lv, tx, ty))) { e.x = (tx + 1) * T + e.w / 2 + 0.01; e.vx = 0; e.hitWall = -1; break; }
  }
  // eixo Y
  const prevBottom = e.y;
  e.y += e.vy * dt;
  e.onGround = false;
  const tx0 = Math.floor((e.x - e.w / 2 + 0.5) / T), tx1 = Math.floor((e.x + e.w / 2 - 0.5) / T);
  if (e.vy >= 0) {
    const ty = Math.floor(e.y / T);
    for (let tx = tx0; tx <= tx1; tx++) {
      const v = tileAt(lv, tx, ty);
      if (isSolidT(v) || (isOneway(v) && prevBottom <= ty * T + 1 && !opts.dropThrough)) {
        e.y = ty * T; e.vy = 0; e.onGround = true; e.groundTile = v; break;
      }
    }
  } else {
    const ty = Math.floor((e.y - e.h) / T);
    let best = null, bd = 1e9;
    for (let tx = tx0; tx <= tx1; tx++) {
      if (isSolidT(tileAt(lv, tx, ty))) { const d = Math.abs((tx + 0.5) * T - e.x); if (d < bd) { bd = d; best = { tx, ty }; } }
    }
    if (best) { e.y = (ty + 1) * T + e.h; e.vy = 0; e.headHit = best; }
  }
  // plataformas móveis
  if (e.vy >= 0 && !e.onGround) {
    for (const p of G.ents) {
      if (!p.isPlatform || p.gone) continue;
      if (e.x + e.w / 2 > p.x && e.x - e.w / 2 < p.x + p.w && prevBottom <= p.y + 2 + Math.max(0, p.dyFrame) && e.y >= p.y) {
        e.y = p.y; e.vy = 0; e.onGround = true; e.plat = p; p.onStand && p.onStand(e); break;
      }
    }
  }
  if (!e.onGround) e.plat = null;
}

function overlap(a, b) {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.y - a.h < b.y && b.y - b.h < a.y;
}
function addScore(n, x, y) { G.score += n; if (x !== undefined) FX.text(x, y, String(n)); }
function addCoin(x, y) {
  G.coins++; G.levelCoins++; G.score += 10; Sound.sfx.coin();
  FX.sparks(x, y, 6, '#ffe680', 80);
  if (G.coins >= 100) { G.coins -= 100; G.lives++; Sound.sfx.oneUp(); FX.text(x, y - 10, '1UP', '#8cff8c'); }
}

// ---------------- Herói ----------------
class Hero {
  constructor(x, y) {
    this.x = x; this.y = y; this.w = 14; this.h = 38; this.vx = 0; this.vy = 0; this.face = 1;
    this.onGround = false; this.coyote = 0; this.jumpBuf = 0; this.whip = -1; this.whipHit = new Set();
    this.invuln = 0; this.sx = 1; this.sy = 1; this.phase = 0; this.dead = false; this.deadT = 0;
    this.flashT = 0; this.skid = false; this.plat = null; this.dustT = 0; this.lean = 0; this.ctrl = true; this.victory = false;
    this.wasGround = false; this.prevBottom = y; this.idleT = 0;
  }
  get hand() { return { x: this.x + this.face * 9, y: this.y - 25 }; }
  update(dt) {
    if (this.dead) { this.deadT += dt; if (this.deadT > 0.5) { this.vy += 1100 * dt; this.y += this.vy * dt; } return; }
    const inp = this.ctrl ? Input : {};
    const run = inp.b;
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    let maxV = run ? 225 : 125;
    const whipping = this.whip >= 0;
    if (whipping && this.onGround) maxV = 40;
    this.skid = false;
    if (dir) {
      if (sign(this.vx) === -dir && Math.abs(this.vx) > 70 && this.onGround) {
        this.vx += dir * 1300 * dt; this.skid = true;
        this.dustT -= dt; if (this.dustT <= 0) { FX.dust(this.x, this.y, 2, -dir); this.dustT = 0.05; }
      } else {
        const acc = this.onGround ? (run ? 620 : 520) : 430;
        this.vx += dir * acc * dt;
        if (Math.abs(this.vx) > maxV) this.vx = lerp(this.vx, sign(this.vx) * maxV, this.onGround ? 0.25 : 0.05);
      }
      if (!whipping) this.face = dir;
    } else if (this.onGround) {
      const dec = 700 * dt; this.vx = Math.abs(this.vx) <= dec ? 0 : this.vx - sign(this.vx) * dec;
    }
    // pulo com tolerância (coyote time) e buffer
    this.coyote = this.onGround ? 0.09 : this.coyote - dt;
    this.jumpBuf = inp.aP ? 0.12 : this.jumpBuf - dt;
    if (this.jumpBuf > 0 && this.coyote > 0) {
      const big = Math.abs(this.vx) > 180;
      this.vy = -(440 + Math.abs(this.vx) * 0.17); this.onGround = false; this.coyote = 0; this.jumpBuf = 0; this.plat = null;
      this.sx = 0.75; this.sy = 1.3;
      FX.dust(this.x, this.y, 5);
      big ? Sound.sfx.bigJump() : Sound.sfx.jump();
    }
    const grav = (this.vy < 0 && inp.a) ? 900 : 2000;
    this.vy = Math.min(this.vy + grav * dt, 540);
    // chicote
    if (inp.bP && this.whip < 0) { this.whip = 0; this.whipHit.clear(); Sound.sfx.whip(); }
    if (this.whip >= 0) {
      const before = this.whip;
      this.whip += dt;
      if (before < 0.16 && this.whip >= 0.16) {
        const tip = this.whipPoints().slice(-1)[0];
        FX.sparks(tip.x, tip.y, 5, '#fff', 90); FX.ring(tip.x, tip.y, '#fff', 10, 0.15);
      }
      if (this.whip >= 0.09 && this.whip <= 0.21) this.whipCheck();
      if (this.whip > 0.34) this.whip = -1;
    }
    // plataforma móvel carrega o herói
    if (this.plat && !this.plat.gone) { this.x += this.plat.dxFrame; this.y = this.plat.y; }
    this.prevBottom = this.y;
    this.wasGround = this.onGround;
    const fallV = this.vy;
    moveBody(this, dt, { dropThrough: false });
    if (this.headHit) bumpBlock(this.headHit.tx, this.headHit.ty, this);
    if (!this.wasGround && this.onGround) {
      this.sx = 1.25; this.sy = 0.78; G.combo = 0;
      if (fallV > 200) FX.dust(this.x, this.y, 6);
      if (fallV > 480) FX.shake = Math.max(FX.shake, 2);
    }
    // animações procedurais
    this.sx = lerp(this.sx, 1, 1 - Math.pow(0.0001, dt));
    this.sy = lerp(this.sy, 1, 1 - Math.pow(0.0001, dt));
    if (this.onGround) {
      const sp = Math.abs(this.vx);
      const before = Math.sin(this.phase);
      this.phase += sp * dt * 0.085;
      if (sp > 10 && sign(before) !== sign(Math.sin(this.phase))) { if (sp > 180) FX.dust(this.x - this.face * 6, this.y, 1, -this.face); }
      this.idleT = sp < 5 ? this.idleT + dt : 0;
    }
    const targetLean = this.skid ? -this.face * 0.14 : (this.onGround && Math.abs(this.vx) > 180 ? this.face * 0.09 : 0);
    this.lean = lerp(this.lean, targetLean, 0.25);
    if (this.invuln > 0) this.invuln -= dt;
    if (this.flashT > 0) this.flashT -= dt;
    // limites da fase
    this.x = clamp(this.x, 8, G.lv.w * T - 8);
    if (G.cam.lockL !== null) this.x = clamp(this.x, G.cam.lockL + 8, G.cam.lockR - 8);
    // perigos
    const lv = G.lv;
    const cTile = tileAt(lv, Math.floor(this.x / T), Math.floor((this.y - 6) / T));
    if (cTile === TILE.WATER || cTile === TILE.WATER_TOP) { FX.splash(this.x, Math.floor((this.y - 6) / T) * T + 4); Sound.sfx.splash(); this.die(true); return; }
    if (this.onGround && this.groundTile === TILE.SPIKE && !this.plat) { this.hurt(this.x - this.face); this.vy = -360; this.onGround = false; }
    if (this.y > lv.h * T + 40) this.die(true);
  }
  whipPoints() {
    const t = this.whip, h = this.hand, N = 12, L = 62;
    let base, ext, curl;
    if (t < 0.07) { const k = t / 0.07; base = lerp(-0.6, -2.5, k); ext = 0.4; curl = -1.2; }
    else if (t < 0.17) { const k = (t - 0.07) / 0.1; const e = 1 - Math.pow(1 - k, 3); base = lerp(-2.5, 0.06, e); ext = lerp(0.4, 1, e); curl = lerp(-2.4, 0, k); }
    else { const k = (t - 0.17) / 0.17; base = lerp(0.06, 1.1, k); ext = lerp(1, 0.3, k); curl = lerp(0, 1.4, k); }
    const pts = [{ x: h.x, y: h.y }];
    let x = h.x, y = h.y;
    for (let i = 1; i <= N; i++) {
      const s = i / N;
      const a = base + curl * s * s + Math.sin(G.time * 30 + s * 5) * 0.06 * (1 - ext);
      x += Math.cos(a) * this.face * (L * ext / N); y += Math.sin(a) * (L * ext / N);
      pts.push({ x, y });
    }
    return pts;
  }
  whipBox() { const h = this.hand; return { x: h.x + this.face * 32, y: h.y + 12, w: 64, h: 26 }; }
  whipCheck() {
    const box = this.whipBox();
    for (const e of G.ents) {
      if (e.isProjectile && !e.dead && overlap(box, e)) { e.destroy(); Sound.sfx.whipHit(); continue; }
      if (!e.isEnemy || e.dead || this.whipHit.has(e)) continue;
      if (overlap(box, e)) {
        this.whipHit.add(e);
        e.hurt(1, 'whip', this.face);
        FX.hitstop = 0.06; FX.shake = Math.max(FX.shake, 2.5);
        FX.sparks(e.x, e.y - e.h / 2, 8, '#fff6c0', 160); FX.ring(e.x, e.y - e.h / 2, '#fff', 16, 0.25);
        Sound.sfx.whipHit();
      }
    }
    // quebra blocos rachados
    const lv = G.lv;
    const tx0 = Math.floor((box.x - box.w / 2) / T), tx1 = Math.floor((box.x + box.w / 2) / T);
    const ty0 = Math.floor((box.y - box.h) / T), ty1 = Math.floor(box.y / T);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (tileAt(lv, tx, ty) === TILE.CRACK) breakBlock(tx, ty);
  }
  hurt(fromX) {
    if (this.invuln > 0 || this.dead || this.victory) return;
    G.hp--;
    if (G.hp <= 0) { this.die(false); return; }
    Sound.sfx.hurt();
    this.invuln = 1.6; this.flashT = 0.15;
    this.vx = sign(this.x - fromX || -this.face) * 170; this.vy = -260; this.onGround = false;
    FX.shake = 4; FX.sparks(this.x, this.y - 20, 10, '#ff6a5a', 120);
  }
  die(instant) {
    if (this.dead) return;
    this.dead = true; this.deadT = instant ? 0.3 : 0; this.vy = -420; this.whip = -1; G.hp = 0;
    Sound.stopMusic(); Sound.sfx.die(); FX.shake = 5;
  }
  draw(cx, cy) {
    const sx = this.x - cx, sy = this.y - cy;
    if (this.dead) { drawActor(IMG.hunter_front, 'hunter_front', sx, sy, { sx: 1, sy: 1, rot: this.deadT > 0.5 ? Math.sin(this.deadT * 20) * 0.1 : 0 }); return; }
    if (this.victory) { drawActor(IMG.hunter_front, 'hunter_front', sx, sy, { sx: this.sx, sy: this.sy }); return; }
    if (this.invuln > 0 && Math.floor(this.invuln * 14) % 2 === 0) return;
    if (this.onGround) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(sx, sy, 10, 2.5, 0, 0, 7); g.fill(); }
    let leg = 0, bob = 0, rot = this.lean;
    const sp = Math.abs(this.vx);
    if (!this.onGround) { leg = this.vy < 0 ? 0.35 : 0.2; rot += this.face * clamp(this.vy / 2000, -0.08, 0.12); }
    else if (sp > 8) { const k = Math.min(1, sp / 110); leg = Math.sin(this.phase) * 0.42 * k; bob = Math.abs(Math.cos(this.phase)) * 1.6 * k; }
    let sy2 = this.sy, sx2 = this.sx;
    if (this.onGround && sp < 8) sy2 *= 1 + Math.sin(G.time * 3.2) * 0.018;
    if (this.whip >= 0) rot += this.face * (this.whip < 0.07 ? -0.16 : this.whip < 0.2 ? 0.12 : 0.04);
    // chicote atrás do corpo na preparação
    if (this.whip >= 0 && this.whip < 0.1) this.drawWhip(cx, cy);
    drawActor(IMG.hunter_side, 'hunter_side', sx, sy, { face: this.face, sx: sx2, sy: sy2, rot, leg, bob, legSplit: 0.3, flash: this.flashT > 0 });
    if (this.whip >= 0.1) this.drawWhip(cx, cy);
  }
  drawWhip(cx, cy) {
    const pts = this.whipPoints();
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#2b170b'; g.lineWidth = 3; g.beginPath();
    pts.forEach((p, i) => i ? g.lineTo(p.x - cx, p.y - cy) : g.moveTo(p.x - cx, p.y - cy)); g.stroke();
    g.strokeStyle = '#8a5a30'; g.lineWidth = 1.2; g.beginPath();
    pts.forEach((p, i) => i ? g.lineTo(p.x - cx, p.y - cy - 0.5) : g.moveTo(p.x - cx, p.y - cy - 0.5)); g.stroke();
    const h = pts[0]; g.fillStyle = '#4a2a14'; g.fillRect(h.x - cx - 2, h.y - cy - 3, 4, 6);
    const tip = pts[pts.length - 1];
    if (this.whip > 0.12 && this.whip < 0.2) { g.fillStyle = '#fffbe0'; g.fillRect(tip.x - cx - 1, tip.y - cy - 1, 3, 3); }
  }
}

// ---------------- Blocos ----------------
function bumpBlock(tx, ty, by) {
  const lv = G.lv, v = tileAt(lv, tx, ty), idx = ty * lv.w + tx;
  if (v === TILE.QBLOCK || v === TILE.QHEART) {
    lv.tiles[idx] = TILE.USED; lv.bumps[idx] = 1; lv.bumpList.push(idx);
    Sound.sfx.bump();
    if (v === TILE.QBLOCK) { G.ents.push(new PopCoin(tx * T + T / 2, ty * T)); }
    else { G.ents.push(new Idol(tx * T + T / 2, ty * T)); Sound.sfx.powerup(); }
    FX.sparks(tx * T + T / 2, ty * T, 6, '#ffd760', 90);
  } else if (v === TILE.CRACK) { breakBlock(tx, ty); }
  else { Sound.sfx.bump(); if (v === TILE.BRICK || v === TILE.USED) { lv.bumps[idx] = 0.6; lv.bumpList.push(idx); } }
  // inimigos em cima do bloco levam dano
  for (const e of G.ents) if (e.isEnemy && !e.dead && Math.abs(e.x - (tx * T + T / 2)) < T && Math.abs(e.y - ty * T) < 3) e.hurt(99, 'bump', sign(e.x - (tx * T + T / 2)) || 1);
}
function breakBlock(tx, ty) {
  const lv = G.lv; lv.tiles[ty * lv.w + tx] = 0;
  FX.rocks(tx * T + T / 2, ty * T + T / 2, 8); FX.dust(tx * T + T / 2, ty * T + T, 4);
  Sound.sfx.breakBlock(); addScore(50); FX.shake = Math.max(FX.shake, 1.5);
}

// ---------------- Inimigos ----------------
class Enemy {
  constructor(x, y, img, name) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.face = -1; this.img = img; this.name = name;
    this.isEnemy = true; this.dead = false; this.flashT = 0; this.stun = 0; this.phase = Math.random() * 6; this.onGround = false;
    this.w = 16; this.h = 36; this.hp = 1; this.points = 100; this.active = false; this.sx = 1; this.sy = 1;
  }
  edgeAhead() {
    const tx = Math.floor((this.x + this.face * (this.w / 2 + 2)) / T), ty = Math.floor((this.y + 2) / T);
    const v = tileAt(G.lv, tx, ty);
    return !(isSolidT(v) || isOneway(v));
  }
  hurt(dmg, src, dir) {
    if (this.dead) return;
    this.hp -= dmg; this.flashT = 0.12;
    if (this.hp <= 0) { this.die(src, dir); return; }
    this.stun = 0.35; this.vx = dir * 140; this.vy = -150; this.face = -dir;
  }
  die(src, dir) {
    this.dead = true;
    const pts = src === 'stomp' ? 100 * Math.pow(2, Math.min(G.combo++, 4)) : this.points;
    addScore(pts, this.x, this.y - this.h - 6);
    FX.shatter(this.img, this.name, this.x, this.y, this.face, 3, src === 'stomp' ? 0.6 : 1);
    FX.dust(this.x, this.y - 10, 8);
    if (src !== 'stomp') Sound.sfx.stomp();
  }
  physics(dt) {
    this.vy = Math.min(this.vy + 1500 * dt, 520);
    moveBody(this, dt);
    if (this.y > G.lv.h * T + 60) this.dead = true;
    const lv = G.lv, c = tileAt(lv, Math.floor(this.x / T), Math.floor((this.y - 4) / T));
    if (c === TILE.WATER || c === TILE.WATER_TOP) { FX.splash(this.x, this.y - 4); this.dead = true; }
  }
  baseUpdate(dt) {
    this.phase += Math.abs(this.vx) * dt * 0.1;
    if (this.flashT > 0) this.flashT -= dt;
    this.sx = lerp(this.sx, 1, 0.15); this.sy = lerp(this.sy, 1, 0.15);
    if (this.stun > 0) { this.stun -= dt; this.vx *= 0.9; this.physics(dt); return true; }
    return false;
  }
  draw(cx, cy, o = {}) {
    const sx = this.x - cx, sy = this.y - cy;
    if (this.onGround) { g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.ellipse(sx, sy, this.w * 0.7, 2.5, 0, 0, 7); g.fill(); }
    const sp = Math.abs(this.vx);
    const leg = this.onGround ? Math.sin(this.phase) * (o.legAmp || 0.35) * Math.min(1, sp / 40) : 0.25;
    const bob = this.onGround ? Math.abs(Math.cos(this.phase)) * 1.2 * Math.min(1, sp / 40) : 0;
    drawActor(this.img, this.name, sx, sy, { face: this.face, leg, bob, legSplit: o.legSplit || 0.28, flash: this.flashT > 0, sx: this.sx, sy: this.sy, rot: o.rot || 0 });
  }
}

class Skeleton extends Enemy {
  constructor(x, y) { super(x, y, IMG.skeleton_side, 'skeleton_side'); this.hp = 1; this.points = 100; this.w = 16; this.h = 40; this.rattle = rand(1, 3); }
  update(dt) {
    if (this.baseUpdate(dt)) return;
    this.vx = this.face * 38;
    this.physics(dt);
    if (this.hitWall || (this.onGround && this.edgeAhead())) this.face *= -1;
    this.rattle -= dt; if (this.rattle < 0) { this.rattle = rand(1.5, 3.5); this.sy = 1.08; }
  }
  draw(cx, cy) { super.draw(cx, cy, { legSplit: 0.27, legAmp: 0.4, rot: Math.sin(G.time * 10 + this.phase) * 0.03 }); }
}

class Warrior extends Enemy {
  constructor(x, y) { super(x, y, IMG.warrior_side, 'warrior_side'); this.hp = 2; this.points = 200; this.w = 18; this.h = 42; this.home = x; this.cool = rand(0.5, 1.5); this.wind = -1; }
  update(dt) {
    if (this.baseUpdate(dt)) return;
    const h = G.hero, dx = h.x - this.x, dy = h.y - this.y;
    const sees = !h.dead && Math.abs(dx) < 210 && Math.abs(dy) < 80;
    this.cool -= dt;
    if (this.wind >= 0) {
      this.vx = 0; this.wind += dt;
      if (this.wind > 0.45) { this.throwSpear(); this.wind = -1; this.cool = rand(1.8, 2.6); }
    } else if (sees) {
      this.face = sign(dx) || this.face; this.vx = 0;
      if (this.cool <= 0 && this.onGround) { this.wind = 0; this.sy = 0.92; }
    } else {
      this.vx = this.face * 32;
      if (Math.abs(this.x - this.home) > 3 * T && sign(this.x - this.home) === this.face) this.face *= -1;
    }
    this.physics(dt);
    if (this.hitWall || (this.onGround && this.edgeAhead())) this.face *= -1;
  }
  throwSpear() {
    G.ents.push(new Spear(this.x + this.face * 10, this.y - 30, this.face * 230, -110));
    Sound.sfx.spear(); this.sx = 1.15;
  }
  draw(cx, cy) {
    const rot = this.wind >= 0 ? -this.face * Math.min(0.25, this.wind * 0.6) : 0;
    super.draw(cx, cy, { legSplit: 0.26, legAmp: 0.35, rot });
  }
}

class Jaguar extends Enemy {
  constructor(x, y) { super(x, y, IMG.jaguar_side, 'jaguar_side'); this.hp = 2; this.points = 300; this.w = 40; this.h = 30; this.state = 'prowl'; this.st = 0; this.cool = 1; }
  update(dt) {
    if (this.baseUpdate(dt)) { this.state = 'prowl'; return; }
    const h = G.hero, dx = h.x - this.x, dy = h.y - this.y;
    this.cool -= dt; this.st += dt;
    switch (this.state) {
      case 'prowl':
        this.vx = this.face * 48;
        if (!h.dead && this.cool <= 0 && Math.abs(dx) < 170 && Math.abs(dy) < 60 && this.onGround) {
          this.face = sign(dx) || this.face; this.state = 'crouch'; this.st = 0; Sound.sfx.growl();
        }
        break;
      case 'crouch':
        this.vx = 0; this.sx = 1.15; this.sy = 0.82;
        if (this.st > 0.38) { this.state = 'pounce'; this.st = 0; this.vx = this.face * 270; this.vy = -330; this.onGround = false; this.sx = 0.85; this.sy = 1.15; FX.dust(this.x, this.y, 5); }
        break;
      case 'pounce':
        if (this.onGround && this.st > 0.05) { this.state = 'skid'; this.st = 0; FX.dust(this.x, this.y, 6, this.face); this.sx = 1.2; this.sy = 0.85; }
        break;
      case 'skid':
        this.vx *= 0.9;
        if (this.st > 0.35) { this.state = 'prowl'; this.cool = rand(1.2, 2); }
        break;
    }
    const wasG = this.onGround;
    this.physics(dt);
    if (this.state === 'prowl' && (this.hitWall || (this.onGround && this.edgeAhead()))) this.face *= -1;
    if (this.state === 'pounce' && this.hitWall) this.vx = 0;
  }
  draw(cx, cy) {
    const rot = this.state === 'pounce' ? -this.face * clamp(this.vy / 900, -0.3, 0.3) : 0;
    super.draw(cx, cy, { legSplit: 0.36, legAmp: 0.45, rot });
  }
}

class Spear {
  constructor(x, y, vx, vy) { this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.w = 14; this.h = 6; this.isProjectile = true; this.dead = false; this.t = 0; }
  update(dt) {
    this.t += dt; this.vy += 260 * dt; this.x += this.vx * dt; this.y += this.vy * dt;
    if (isSolidT(tileAt(G.lv, Math.floor(this.x / T), Math.floor((this.y - 3) / T)))) { this.dead = true; FX.dust(this.x, this.y, 3); FX.rocks(this.x, this.y, 2, '#8a6a44'); }
    if (this.t > 4) this.dead = true;
    const h = G.hero;
    if (!h.dead && overlap(this, h)) { h.hurt(this.x - this.vx); this.dead = true; }
  }
  destroy() { this.dead = true; FX.sparks(this.x, this.y, 8, '#fff', 120); FX.rocks(this.x, this.y, 3, '#8a6a44'); addScore(50, this.x, this.y - 8); }
  draw(cx, cy) {
    const a = Math.atan2(this.vy, this.vx);
    g.save(); g.translate(this.x - cx, this.y - 3 - cy); g.rotate(a);
    g.fillStyle = '#2a1a10'; g.fillRect(-14, -1.5, 22, 3);
    g.fillStyle = '#9a6a3a'; g.fillRect(-13, -0.5, 20, 1);
    g.fillStyle = '#2a1a10'; g.beginPath(); g.moveTo(14, 0); g.lineTo(7, -4); g.lineTo(7, 4); g.fill();
    g.fillStyle = '#d8cdb8'; g.beginPath(); g.moveTo(12, 0); g.lineTo(8, -2.5); g.lineTo(8, 2.5); g.fill();
    g.fillStyle = '#5f9a4e'; g.fillRect(-15, -3, 3, 6);
    g.restore();
  }
}

// ---------------- Itens ----------------
function drawCoin(x, y, t) {
  const w = Math.max(1, Math.abs(Math.cos(t * 5)) * 7);
  g.fillStyle = '#7a4a10'; g.beginPath(); g.ellipse(x, y, w + 1, 9, 0, 0, 7); g.fill();
  g.fillStyle = '#f5c242'; g.beginPath(); g.ellipse(x, y, w, 8, 0, 0, 7); g.fill();
  if (w > 3) { g.fillStyle = '#c98a1a'; g.fillRect(x - w * 0.4, y - 4, Math.max(1, w * 0.8), 8); g.fillStyle = '#ffe9a0'; g.fillRect(x - w * 0.5, y - 6, 1.5, 4); }
}
class Coin {
  constructor(x, y) { this.x = x; this.y = y; this.w = 14; this.h = 18; this.dead = false; this.ph = Math.random(); }
  update() { if (overlap(this, G.hero) && !G.hero.dead) { this.dead = true; addCoin(this.x, this.y - 9); } }
  draw(cx, cy) { drawCoin(this.x - cx, this.y - 9 - cy, G.time + this.ph); }
}
class PopCoin {
  constructor(x, y) { this.x = x; this.y = y; this.vy = -330; this.t = 0; this.dead = false; addCoin(x, y - 20); }
  update(dt) { this.t += dt; this.vy += 1000 * dt; this.y += this.vy * dt; if (this.t > 0.5) { this.dead = true; FX.sparks(this.x, this.y, 6, '#ffe680', 60); FX.text(this.x, this.y - 8, '10'); } }
  draw(cx, cy) { drawCoin(this.x - cx, this.y - 9 - cy, this.t * 3); }
}
function drawHeart(x, y, s = 1, c = '#e23b3b') {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = '#3a0e0e'; g.fillRect(-6, -4, 5, 4); g.fillRect(1, -4, 5, 4); g.fillRect(-7, -3, 14, 5); g.fillRect(-5, 2, 10, 2); g.fillRect(-3, 4, 6, 2); g.fillRect(-1, 6, 2, 1);
  g.fillStyle = c; g.fillRect(-5, -3, 3, 3); g.fillRect(2, -3, 3, 3); g.fillRect(-6, -2, 12, 4); g.fillRect(-4, 2, 8, 1); g.fillRect(-2, 3, 4, 2);
  g.fillStyle = '#ffb0a0'; g.fillRect(-5, -2, 2, 1);
  g.restore();
}
class Heart {
  constructor(x, y) { this.x = x; this.y = y; this.w = 14; this.h = 14; this.dead = false; this.t = Math.random() * 6; }
  update(dt) {
    this.t += dt;
    if (overlap(this, G.hero) && !G.hero.dead) {
      this.dead = true;
      if (G.hp < G.maxHp) { G.hp++; Sound.sfx.heart(); FX.text(this.x, this.y - 14, '+1', '#ff9a9a'); } else addScore(500, this.x, this.y - 14);
      FX.sparks(this.x, this.y - 7, 10, '#ff8080', 90);
    }
  }
  draw(cx, cy) { drawHeart(this.x - cx, this.y - 8 - cy + Math.sin(this.t * 4) * 2, 1); }
}
function drawIdol(x, y, t) {
  g.save(); g.translate(Math.round(x), Math.round(y));
  g.fillStyle = '#5a3a08'; g.fillRect(-7, -18, 14, 18);
  g.fillStyle = '#e8b030'; g.fillRect(-6, -17, 12, 16);
  g.fillStyle = '#ffe07a'; g.fillRect(-6, -17, 12, 3); g.fillRect(-6, -17, 2, 16);
  g.fillStyle = '#a87010'; g.fillRect(-4, -12, 3, 2); g.fillRect(1, -12, 3, 2); g.fillRect(-3, -7, 6, 1); g.fillRect(-6, -4, 12, 1);
  g.fillStyle = '#39c3a0'; g.fillRect(-2, -15, 4, 2);
  const s = (Math.sin(t * 6) + 1) / 2;
  g.globalAlpha = s; g.fillStyle = '#fff'; g.fillRect(3, -16, 1, 3); g.fillRect(2, -15, 3, 1); g.globalAlpha = 1;
  g.restore();
}
class Idol {
  constructor(x, y) { this.x = x; this.y = y; this.baseY = y; this.w = 14; this.h = 18; this.vx = 0; this.vy = 0; this.t = 0; this.emerging = true; this.dead = false; this.face = G.hero.x < x ? 1 : -1; }
  update(dt) {
    this.t += dt;
    if (this.emerging) { this.y = this.baseY - Math.min(1, this.t / 0.6) * T; if (this.t > 0.6) { this.emerging = false; this.vx = this.face * 60; } }
    else {
      this.vy = Math.min(this.vy + 1200 * dt, 500); moveBody(this, dt);
      if (this.hitWall) { this.face *= -1; this.vx = this.face * 60; }
      if (this.y > G.lv.h * T + 40) this.dead = true;
    }
    if (!this.emerging && overlap(this, G.hero) && !G.hero.dead) {
      this.dead = true; G.maxHp = Math.min(5, G.maxHp + 1); G.hp = G.maxHp;
      Sound.sfx.powerup(); addScore(1000, this.x, this.y - 22); FX.sparks(this.x, this.y - 9, 16, '#ffe680', 150); FX.ring(this.x, this.y - 9, '#ffe680', 26, 0.4); FX.flash = 0.4;
    }
  }
  draw(cx, cy) {
    if (this.emerging) { g.save(); g.beginPath(); g.rect(this.x - cx - 10, this.baseY - cy - 40, 20, 40); g.clip(); drawIdol(this.x - cx, this.y - cy, this.t); g.restore(); }
    else drawIdol(this.x - cx, this.y - cy, this.t);
  }
}

// ---------------- Plataformas ----------------
class MovingPlat {
  constructor(d) {
    this.isPlatform = true; this.ox = d.x * T; this.oy = d.y * T; this.w = d.len * T; this.h = 10;
    this.dx = d.dx * T; this.dy = d.dy * T; this.period = d.period; this.t = 0; this.x = this.ox; this.y = this.oy; this.dxFrame = 0; this.dyFrame = 0; this.dead = false;
  }
  update(dt) {
    this.t += dt;
    const k = (1 - Math.cos(this.t * Math.PI * 2 / this.period)) / 2;
    const nx = this.ox + k * this.dx, ny = this.oy + k * this.dy;
    this.dxFrame = nx - this.x; this.dyFrame = ny - this.y; this.x = nx; this.y = ny;
  }
  draw(cx, cy) {
    const temple = G.lv.theme === 'temple';
    for (let i = 0; i < this.w / T; i++) g.drawImage(temple ? TileArt.slab : TileArt.plank, 0, 0, T, temple ? 12 : 9, Math.round(this.x - cx + i * T), Math.round(this.y - cy), T, temple ? 12 : 9);
    g.fillStyle = '#ffe680'; g.fillRect(Math.round(this.x - cx + this.w / 2 - 2), Math.round(this.y - cy + 3), 4, 3);
  }
}
class FallingPlat {
  constructor(d) {
    this.isPlatform = true; this.ox = d.x * T; this.oy = d.y * T; this.w = d.len * T; this.h = 12; this.x = this.ox; this.y = this.oy;
    this.state = 'idle'; this.st = 0; this.vy = 0; this.dxFrame = 0; this.dyFrame = 0; this.dead = false; this.gone = false;
  }
  onStand() { if (this.state === 'idle') { this.state = 'shake'; this.st = 0; Sound.sfx.crumble(); } }
  update(dt) {
    this.st += dt; this.dxFrame = 0; this.dyFrame = 0;
    if (this.state === 'shake' && this.st > 0.45) { this.state = 'fall'; this.st = 0; FX.rocks(this.x + this.w / 2, this.y + 6, 4); }
    else if (this.state === 'fall') { this.vy += 900 * dt; this.dyFrame = this.vy * dt; this.y += this.dyFrame; if (this.st > 1.5) { this.state = 'gone'; this.gone = true; this.st = 0; } }
    else if (this.state === 'gone' && this.st > 2.5) { this.state = 'idle'; this.gone = false; this.y = this.oy; this.vy = 0; this.st = 0; this.appear = 0.4; }
    if (this.appear > 0) this.appear -= dt;
  }
  draw(cx, cy) {
    if (this.gone) return;
    const sh = this.state === 'shake' ? Math.round(Math.sin(this.st * 70) * 1.5) : 0;
    if (this.appear > 0) g.globalAlpha = 1 - this.appear / 0.4;
    for (let i = 0; i < this.w / T; i++) {
      const x = Math.round(this.x - cx + i * T + sh), y = Math.round(this.y - cy);
      g.drawImage(TileArt.crack, 0, 0, T, 12, x, y, T, 12);
      g.fillStyle = '#3e2f26'; g.fillRect(x, y + 12, T, 2);
    }
    g.globalAlpha = 1;
  }
}

// ---------------- Checkpoint e saída ----------------
class Checkpoint {
  constructor(x, y) { this.x = x; this.y = y; this.w = 20; this.h = 60; this.on = false; this.dead = false; this.t = 0; }
  update(dt) {
    this.t += dt;
    if (!this.on && overlap(this, G.hero) && !G.hero.dead) {
      this.on = true; G.checkpoint = { x: this.x, y: this.y }; Sound.sfx.checkpoint();
      FX.sparks(this.x, this.y - 50, 16, '#7fffd0', 130); FX.ring(this.x, this.y - 40, '#7fffd0', 30, 0.5); FX.text(this.x, this.y - 70, 'CHECKPOINT', '#aaffdd');
      if (G.hp < G.maxHp) G.hp = G.maxHp;
    }
    if (this.on && Math.random() < dt * 8) FX.add({ k: 'ember', x: this.x + rand(-4, 4), y: this.y - 56, vx: rand(-10, 10), vy: rand(-40, -20), life: 0.7 });
  }
  draw(cx, cy) {
    const img = scaled(IMG.totem3, 0.52);
    const src = this.on ? img : tinted(img, 'rgba(90,90,100,0.55)');
    g.drawImage(src, Math.round(this.x - cx - img.width / 2), Math.round(this.y - cy - img.height));
    if (this.on) {
      const a = 0.25 + Math.sin(this.t * 4) * 0.1;
      g.fillStyle = `rgba(120,255,210,${a})`; g.beginPath(); g.arc(this.x - cx, this.y - cy - img.height + 14, 12, 0, 7); g.fill();
    }
  }
}
class Exit {
  constructor(x, y) { this.x = x; this.y = y; this.w = 30; this.h = 80; this.dead = false; this.t = 0; }
  update(dt) {
    this.t += dt;
    if (Math.random() < dt * 10) FX.add({ k: 'spark', x: this.x + rand(-20, 20), y: this.y - rand(10, 80), vx: 0, vy: -20, life: 0.8, c: '#fff3b0' });
    if (!G.hero.dead && !G.hero.victory && Math.abs(G.hero.x - this.x) < 10 && G.hero.y > this.y - 80) Game.levelClear();
  }
  draw(cx, cy) {
    const img = scaled(IMG.arch, 0.78);
    const x = Math.round(this.x - cx - img.width / 2), y = Math.round(this.y - cy - img.height + 2);
    const grd = g.createLinearGradient(0, y + 20, 0, y + img.height);
    const p = 0.45 + Math.sin(this.t * 3) * 0.15;
    grd.addColorStop(0, `rgba(255,240,170,${p})`); grd.addColorStop(1, 'rgba(255,220,120,0.05)');
    g.fillStyle = grd; g.fillRect(x + img.width * 0.27, y + img.height * 0.3, img.width * 0.46, img.height * 0.7);
    g.drawImage(img, x, y);
  }
}

// ---------------- Chefe: Jaguar Rei ----------------
class Rock {
  constructor(x) { this.x = x; this.y = 2 * T; this.vy = 0; this.w = 18; this.h = 18; this.dead = false; this.warn = 0.7; this.isProjectile = true; }
  update(dt) {
    if (this.warn > 0) { this.warn -= dt; return; }
    this.vy += 900 * dt; this.y += this.vy * dt;
    if (isSolidT(tileAt(G.lv, Math.floor(this.x / T), Math.floor(this.y / T)))) { this.dead = true; FX.rocks(this.x, this.y - 6, 7); FX.dust(this.x, this.y, 4); Sound.sfx.crumble(); FX.shake = Math.max(FX.shake, 1.5); }
    if (!G.hero.dead && overlap(this, G.hero)) { G.hero.hurt(this.x); this.dead = true; FX.rocks(this.x, this.y - 6, 7); }
  }
  destroy() { this.dead = true; FX.rocks(this.x, this.y - 9, 6); addScore(50, this.x, this.y - 18); }
  draw(cx, cy) {
    if (this.warn > 0) {
      const gy = (G.lv.h - 2) * T;
      g.fillStyle = `rgba(0,0,0,${0.25 + Math.sin(this.warn * 30) * 0.1})`; g.beginPath(); g.ellipse(this.x - cx, gy - cy, 10, 3, 0, 0, 7); g.fill();
      return;
    }
    const img = scaled(IMG.rock3, 0.34);
    g.drawImage(img, Math.round(this.x - cx - img.width / 2), Math.round(this.y - cy - img.height));
  }
}

class JaguarKing extends Enemy {
  constructor(d) {
    super(d.x * T + T / 2, (d.y + 1) * T, IMG.jaguar_side, 'jaguar_side');
    this.hp = this.maxHp = 12; this.w = 80; this.h = 64; this.scale = 2.2; this.points = 5000;
    this.arenaL = d.arenaL * T; this.arenaR = d.arenaR * T; this.state = 'sleep'; this.st = 0; this.invuln = 0; this.isBoss = true; this.cycle = 0;
  }
  hurt(dmg, src, dir) {
    if (this.dead || this.invuln > 0 || this.state === 'sleep' || this.state === 'intro') return;
    this.hp -= Math.min(dmg, 1); this.flashT = 0.15; this.invuln = 0.55;
    Sound.sfx.bossHit(); FX.shake = 4; FX.hitstop = 0.08;
    if (this.hp <= 0) { this.state = 'dying'; this.st = 0; this.dead = false; this.vx = 0; Sound.stopMusic(); Sound.sfx.roar(); return; }
    if (this.state === 'stunned' && this.hp % 3 === 0) { this.state = 'roar'; this.st = 0; }
  }
  update(dt) {
    this.st += dt; if (this.invuln > 0) this.invuln -= dt; if (this.flashT > 0) this.flashT -= dt;
    this.phase += Math.abs(this.vx) * dt * 0.05;
    this.sx = lerp(this.sx, 1, 0.12); this.sy = lerp(this.sy, 1, 0.12);
    const h = G.hero, dx = h.x - this.x;
    switch (this.state) {
      case 'sleep':
        this.sy = 1 + Math.sin(this.st * 2) * 0.03;
        if (h.x > this.arenaL + 3 * T) { this.state = 'intro'; this.st = 0; Game.startBoss(this); }
        break;
      case 'intro':
        this.face = sign(dx) || -1;
        if (this.st > 0.6 && this.st - dt <= 0.6) { Sound.sfx.roar(); FX.shake = 8; this.sy = 1.15; }
        if (this.st > 2) { this.state = 'stalk'; this.st = 0; }
        break;
      case 'stalk':
        this.face = sign(dx) || this.face; this.vx = this.face * 75;
        if (this.st > 1.3) { this.state = 'crouch'; this.st = 0; Sound.sfx.growl(); }
        break;
      case 'crouch':
        this.vx = 0; this.sx = 1.12; this.sy = 0.85;
        if (this.st > 0.5) { this.state = 'pounce'; this.st = 0; this.vx = clamp(dx * 1.25, -340, 340); this.vy = -520; FX.dust(this.x, this.y, 10); }
        break;
      case 'pounce':
        if (this.onGround && this.st > 0.1) {
          FX.shake = 6; FX.dust(this.x - 30, this.y, 6, -1); FX.dust(this.x + 30, this.y, 6, 1); Sound.sfx.crumble();
          this.cycle++;
          if (this.cycle % 2 === 0) { this.state = 'roar'; } else { this.state = 'prep'; }
          this.st = 0; this.vx = 0;
        }
        break;
      case 'roar':
        this.vx = 0;
        if (this.st > 0.3 && this.st - dt <= 0.3) {
          Sound.sfx.roar(); FX.shake = 7;
          for (let i = 0; i < 4 + (this.hp < 6 ? 2 : 0); i++) G.ents.push(new Rock(rand(this.arenaL + 2 * T, this.arenaR - 2 * T)));
        }
        if (this.st > 1.4) { this.state = 'stalk'; this.st = 0; }
        break;
      case 'prep':
        this.face = sign(dx) || this.face; this.vx = 0; this.sx = 1.1;
        if (Math.random() < 0.4) FX.dust(this.x - this.face * 30, this.y, 1, -this.face);
        if (this.st > 0.6) { this.state = 'charge'; this.st = 0; }
        break;
      case 'charge':
        this.vx = this.face * (this.hp < 6 ? 330 : 280);
        if (Math.random() < 0.5) FX.dust(this.x - this.face * 30, this.y, 1, -this.face);
        break;
      case 'stunned':
        if (this.onGround) this.vx *= 0.85;
        if (Math.random() < dt * 6) FX.add({ k: 'star', x: this.x + rand(-20, 20), y: this.y - this.h - 10, vx: rand(-20, 20), vy: -10, life: 0.6 });
        if (this.st > 2.2) { this.state = 'stalk'; this.st = 0; }
        break;
      case 'dying':
        this.vx = 0; this.flashT = Math.sin(this.st * 30) > 0 ? 0.05 : 0;
        if (Math.random() < dt * 14) { const ex = this.x + rand(-40, 40), ey = this.y - rand(10, 60); FX.sparks(ex, ey, 8, '#ffcc66', 150); FX.ring(ex, ey, '#ffe9a0', 16, 0.3); Sound.sfx.explode(); FX.shake = 3; }
        if (this.st > 2.4) {
          this.dead = true; FX.shatter(this.img, this.name, this.x, this.y, this.face, 5, 1.4); FX.shake = 12; FX.flash = 1;
          addScore(this.points, this.x, this.y - 80); Sound.sfx.explode(); Game.bossDefeated(this);
        }
        break;
    }
    if (this.state !== 'sleep') {
      this.vy = Math.min(this.vy + 1500 * dt, 600);
      moveBody(this, dt);
      if (this.x < this.arenaL + T + this.w / 2) { this.x = this.arenaL + T + this.w / 2; if (this.state === 'charge') this.hitWall = 1; }
      if (this.x > this.arenaR - this.w / 2) { this.x = this.arenaR - this.w / 2; if (this.state === 'charge') this.hitWall = 1; }
      if (this.hitWall && this.state === 'charge') {
        this.state = 'stunned'; this.st = 0; this.vx = -this.face * 120; this.vy = -200; FX.shake = 9;
        Sound.sfx.bump(); Sound.sfx.crumble(); FX.rocks(this.x + this.face * 40, this.y - 40, 8);
      }
    }
  }
  draw(cx, cy) {
    const sx = this.x - cx, sy = this.y - cy;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(sx, sy, 50, 5, 0, 0, 7); g.fill();
    const sp = Math.abs(this.vx);
    const leg = this.onGround ? Math.sin(this.phase) * 0.45 * Math.min(1, sp / 60) : 0.3;
    let rot = 0;
    if (this.state === 'pounce') rot = -this.face * clamp(this.vy / 1200, -0.3, 0.3);
    if (this.state === 'stunned') rot = Math.sin(this.st * 12) * 0.05;
    const tint = this.state === 'sleep' ? 'rgba(40,30,60,0.35)' : (this.hp < 6 && Math.sin(G.time * 10) > 0.6 ? 'rgba(255,60,30,0.25)' : null);
    drawActor(this.img, this.name, sx, sy, { face: this.face, scale: this.scale, sx: this.sx, sy: this.sy, leg, bob: 0, legSplit: 0.36, rot, flash: this.flashT > 0, tint });
    if (this.state === 'sleep') drawSmallText('z', sx + 30 + Math.sin(G.time * 2) * 4, sy - 90 - (G.time * 10 % 14), '#cfd8ff');
  }
}

function spawnEntity(d) {
  const px = d.x * T + T / 2, py = (d.y + 1) * T;
  switch (d.type) {
    case 'coin': return new Coin(px, py - 3);
    case 'heart': return new Heart(px, py - 2);
    case 'K': return new Skeleton(px, py);
    case 'I': return new Warrior(px, py);
    case 'J': return new Jaguar(px, py);
    case 'mplat': return new MovingPlat(d);
    case 'fplat': return new FallingPlat(d);
    case 'checkpoint': return new Checkpoint(px, py);
    case 'exit': return new Exit(px, py);
    case 'boss': return new JaguarKing(d);
  }
}
