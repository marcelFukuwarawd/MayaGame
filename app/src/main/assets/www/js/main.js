// Fluxo principal: telas, mapa, HUD, controles de toque, transições e loop.
const SAVE_KEY = 'jornadaMaya.v1';
const MAP_NODES = [[0.12, 0.74], [0.31, 0.55], [0.5, 0.7], [0.69, 0.47], [0.87, 0.36]];

const Game = {
  state: 'loading', st: 0, trans: null, save: { unlocked: 1, done: [false, false, false, false, false] },
  mapSel: 0, mapPos: 0, mapWalk: null, pauseSel: 0, clearT: 0, bossActive: false, ending: false, titleT: 0,

  init() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.done) this.save = s; } catch (e) { }
    this.mapSel = this.mapPos = Math.min(this.save.unlocked - 1, 4);
    buildTileArt();
    this.state = 'title';
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (this.state === 'play') this.pause(); Sound.suspend(); } else Sound.resume();
    });
    window.onAndroidBack = () => this.back();
    Input.onPad = () => { this.toastMsg = 'CONTROLE CONECTADO'; this.toastT = 2.5; Sound.sfx.select(); };
    requestAnimationFrame(loop);
  },
  persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { } },

  transition(cb, cx, cy) {
    if (this.trans) return;
    this.trans = { phase: 'close', t: 0, cb, cx: cx ?? VIEW_W / 2, cy: cy ?? VIEW_H / 2 };
  },
  setState(s) { this.state = s; this.st = 0; },

  // ---------- Fase ----------
  loadLevel(i, fromCheckpoint) {
    const def = LEVELS[i], d = def.build();
    const lv = Object.assign(d, { theme: def.theme, name: def.name, music: def.music, index: i, bumps: new Float32Array(d.w * d.h), bumpList: [] });
    lv.bridgeStart = (tx, ty) => { let x = tx; while (tileAt(lv, x - 1, ty) === TILE.BRIDGE) x--; return x; };
    lv.bridgeLen = (tx, ty) => { const s = lv.bridgeStart(tx, ty); let x = s; while (tileAt(lv, x, ty) === TILE.BRIDGE) x++; return x - s; };
    buildDecor(lv, i * 977 + 13);
    G.lv = lv; G.levelIndex = i;
    G.ents = d.ents.map(spawnEntity).filter(Boolean);
    if (!fromCheckpoint) G.checkpoint = null;
    let hx, hy;
    if (G.checkpoint) { hx = G.checkpoint.x; hy = G.checkpoint.y; for (const e of G.ents) if (e instanceof Checkpoint && Math.abs(e.x - hx) < 2) e.on = true; }
    else { hx = d.startX * T + T / 2; hy = surfaceY(lv, d.startX); }
    G.hero = new Hero(hx, hy);
    G.hp = G.maxHp; G.levelCoins = 0; G.combo = 0; G.boss = null; G.time = 0;
    G.cam.lockL = G.cam.lockR = null; G.cam.look = 0;
    G.cam.x = clamp(hx - VIEW_W / 2, 0, lv.w * T - VIEW_W); G.cam.y = clamp(hy - VIEW_H * 0.6, 0, lv.h * T - VIEW_H);
    FX.list = []; FX.shake = 0; FX.flash = 0;
    this.bossActive = false;
  },
  enterLevel(i) {
    Sound.sfx.select();
    this.transition(() => { this.loadLevel(i, false); this.setState('intro'); Sound.stopMusic(); });
  },
  levelClear() {
    if (this.state !== 'play') return;
    const h = G.hero; h.victory = true; h.ctrl = false; h.vx = 0; h.whip = -1;
    this.setState('clear'); Sound.stopMusic(); Sound.sfx.clear();
    const bonus = G.levelCoins * 50 + G.hp * 500;
    addScore(bonus);
    this.clearBonus = bonus;
    const i = G.levelIndex;
    this.save.done[i] = true; this.save.unlocked = Math.max(this.save.unlocked, Math.min(5, i + 2)); this.persist();
  },
  startBoss(b) {
    G.boss = b; this.bossActive = true;
    const lv = G.lv, col = Math.round(b.arenaL / T);
    for (let y = 2; y < lv.h - 2; y++) { lv.tiles[y * lv.w + col] = TILE.BRICK; FX.dust(col * T + 12, y * T + 12, 2); }
    G.cam.lockL = b.arenaL; G.cam.lockR = b.arenaR + T;
    FX.shake = 6; Sound.sfx.breakBlock(); Sound.music('boss');
  },
  bossDefeated(b) {
    this.bossActive = false;
    const ex = new Exit((b.arenaL + b.arenaR) / 2 + T, surfaceY(G.lv, Math.floor(((b.arenaL + b.arenaR) / 2 + T) / T)));
    G.ents.push(ex); FX.sparks(ex.x, ex.y - 40, 30, '#fff3b0', 200);
    G.ents.push(new Heart(ex.x - 60, ex.y - 10), new Heart(ex.x + 60, ex.y - 10));
    setTimeout(() => Sound.music('map'), 1500);
  },
  pause() { if (this.state !== 'play') return; this.setState('pause'); this.pauseSel = 0; Sound.sfx.pause(); },
  back() {
    if (this.trans) return true;
    if (this.state === 'play') { this.pause(); return true; }
    if (this.state === 'pause') { this.setState('play'); return true; }
    if (this.state === 'map') { this.transition(() => this.setState('title')); return true; }
    if (this.state === 'ending' || this.state === 'gameover') { this.transition(() => this.setState('map')); return true; }
    return false;
  },

  // ---------- Atualização ----------
  update(dt) {
    this.st += dt; G.time += dt;
    if (this.toastT > 0) this.toastT -= dt;
    if (this.trans) {
      const tr = this.trans; tr.t += dt;
      if (tr.phase === 'close' && tr.t >= 0.55) { tr.phase = 'hold'; tr.t = 0; tr.cb(); }
      else if (tr.phase === 'hold' && tr.t >= 0.15) { tr.phase = 'open'; tr.t = 0; }
      else if (tr.phase === 'open' && tr.t >= 0.55) this.trans = null;
      if (tr.phase !== 'open') { takeTaps(); return; }
    }
    const taps = takeTaps();
    switch (this.state) {
      case 'title': this.updateTitle(dt, taps); break;
      case 'map': this.updateMap(dt, taps); break;
      case 'intro':
        if (this.st > 2.0 || ((Input.aP || taps.length) && this.st > 0.5)) { this.setState('play'); Sound.music(G.lv.music); }
        break;
      case 'play': this.updatePlay(dt, taps); break;
      case 'pause': this.updatePause(dt, taps); break;
      case 'dying':
        this.updateWorld(dt, true);
        if (this.st > 2.8) {
          G.lives--;
          if (G.lives <= 0) this.transition(() => { this.setState('gameover'); Sound.music('title'); });
          else this.transition(() => { this.loadLevel(G.levelIndex, true); this.setState('intro'); });
          this.setState('dying_wait');
        }
        break;
      case 'clear': this.updateClear(dt); break;
      case 'gameover':
        if (this.st > 1.5 && (Input.aP || Input.startP || taps.length)) {
          G.lives = 5; G.score = 0; G.coins = 0; G.maxHp = 3;
          this.transition(() => { this.setState('map'); Sound.music('map'); });
        }
        break;
      case 'ending':
        if (this.st > 4 && (Input.aP || Input.startP || taps.length)) this.transition(() => { this.setState('title'); });
        if (Math.random() < dt * 3) this.firework();
        FX.update(dt);
        break;
    }
  },
  updateTitle(dt, taps) {
    this.titleT += dt;
    Sound.music('title');
    if (Math.random() < dt * 2) FX.add({ k: 'leaf', x: rand(0, VIEW_W), y: -5, vx: 0, bvx: rand(-15, 10), vy: rand(15, 30), life: 9, c: Math.random() < 0.5 ? '#6faa58' : '#c8a040', ph: rand(0, 6) });
    FX.update(dt);
    if ((Input.aP || Input.startP || taps.length) && this.st > 0.4) {
      Sound.init(); Sound.sfx.select();
      this.transition(() => { this.setState('map'); FX.list = []; Sound.music('map'); });
    }
  },
  updateMap(dt, taps) {
    Sound.music('map');
    const n = this.save.unlocked;
    if (this.mapWalk) {
      const w = this.mapWalk; w.t += dt / 0.45;
      if (w.t >= 1) { this.mapPos = w.to; this.mapWalk = null; if (w.enter) this.enterLevel(w.to); }
      return;
    }
    let target = null;
    if (Input.rightP || Input.upP) target = Math.min(n - 1, this.mapPos + 1);
    if (Input.leftP || Input.downP) target = Math.max(0, this.mapPos - 1);
    if (target !== null && target !== this.mapPos) { this.mapWalk = { from: this.mapPos, to: target, t: 0 }; Sound.sfx.step(); return; }
    for (const tp of taps) {
      const lx = tp.x * DPR / SCALE, ly = tp.y * DPR / SCALE;
      if (lx < 50 && ly < 40) { this.transition(() => this.setState('title')); return; }
      MAP_NODES.forEach(([nx, ny], i) => {
        if (Math.hypot(lx - nx * VIEW_W, ly - ny * VIEW_H) < 26 && i < n) {
          if (i === this.mapPos) this.enterLevel(i);
          else { this.mapWalk = { from: this.mapPos, to: i, t: 0, enter: true }; Sound.sfx.step(); }
        }
      });
      const sx = VIEW_W - 30, sy = 20;
      if (Math.hypot(lx - sx, ly - sy) < 18) { Sound.setEnabled(!Sound.isEnabled()); }
    }
    if (Input.aP || Input.startP) this.enterLevel(this.mapPos);
  },
  updatePlay(dt, taps) {
    for (const tp of taps) if (hitPauseButton(tp)) { this.pause(); return; }
    if (Input.startP) { this.pause(); return; }
    this.updateWorld(dt, false);
    if (G.hero.dead && this.state === 'play') this.setState('dying');
  },
  updatePause(dt, taps) {
    const opts = this.pauseOptions();
    if (Input.downP) this.pauseSel = (this.pauseSel + 1) % opts.length;
    if (Input.upP) this.pauseSel = (this.pauseSel + opts.length - 1) % opts.length;
    let chosen = null;
    if (Input.aP) chosen = this.pauseSel;
    if (Input.startP) chosen = 0;
    for (const tp of taps) {
      const lx = tp.x * DPR / SCALE, ly = tp.y * DPR / SCALE;
      opts.forEach((o, i) => { if (Math.abs(lx - VIEW_W / 2) < 80 && Math.abs(ly - (120 + i * 30)) < 13) chosen = i; });
    }
    if (chosen !== null) {
      Sound.sfx.select();
      const o = opts[chosen];
      if (o === 'CONTINUAR') this.setState('play');
      else if (o === 'REINICIAR FASE') this.transition(() => { this.loadLevel(G.levelIndex, false); this.setState('intro'); Sound.stopMusic(); });
      else if (o === 'VOLTAR AO MAPA') this.transition(() => { this.setState('map'); Sound.music('map'); });
      else if (o.startsWith('SOM')) Sound.setEnabled(!Sound.isEnabled());
    }
  },
  pauseOptions() { return ['CONTINUAR', 'REINICIAR FASE', 'VOLTAR AO MAPA', 'SOM: ' + (Sound.isEnabled() ? 'LIGADO' : 'DESLIGADO')]; },
  updateClear(dt) {
    const h = G.hero;
    this.updateWorld(dt, true);
    if (h.onGround && this.st > 0.4 && this.st < 2.6) { h.vy = -300; h.onGround = false; h.sx = 0.8; h.sy = 1.2; FX.dust(h.x, h.y, 4); }
    if (Math.random() < dt * 4) this.firework(true);
    if (this.st > 4.2 && !this.trans) {
      const last = G.levelIndex === LEVELS.length - 1;
      this.transition(() => {
        FX.list = [];
        if (last) { this.setState('ending'); Sound.music('title'); }
        else { this.setState('map'); Sound.music('map'); this.mapPos = this.mapSel = G.levelIndex; this.mapWalk = { from: G.levelIndex, to: G.levelIndex + 1, t: -0.6 }; }
      });
    }
  },
  firework(world) {
    const cx = world ? G.cam.x : 0, cy = world ? G.cam.y : 0;
    const x = cx + rand(40, VIEW_W - 40), y = cy + rand(30, 120);
    const cols = ['#ffd760', '#7fffd0', '#ff8a7a', '#b0a0ff', '#ffffff'];
    FX.sparks(x, y, 22, cols[Math.floor(Math.random() * cols.length)], 140);
    FX.ring(x, y, '#fff', 20, 0.35);
    Sound.sfx.whip && Math.random() < 0.5 && Sound.sfx.coin();
  },
  updateWorld(dt, frozenInput) {
    if (FX.hitstop > 0) { FX.hitstop -= dt; return; }
    const lv = G.lv, h = G.hero, cam = G.cam;
    // blocos batidos
    lv.bumpList = lv.bumpList.filter(i => (lv.bumps[i] = Math.max(0, lv.bumps[i] - dt * 5)) > 0);
    for (const e of G.ents) if (e.isPlatform) e.update(dt);
    h.update(dt);
    if (h.grace > 0) h.grace -= dt;
    const L = cam.x - 80, R = cam.x + VIEW_W + 80;
    for (const e of G.ents) {
      if (e.isPlatform || e.dead) continue;
      if (e.isEnemy && !e.active && !e.isBoss) { if (e.x > L - 40 && e.x < R + 40) e.active = true; else continue; }
      if (e.isEnemy && !e.isBoss && (e.x < cam.x - 400 || e.x > cam.x + VIEW_W + 400)) continue;
      e.update(dt);
      if (e.isEnemy && !e.dead && !h.dead && !h.victory && e.state !== 'dying' && e.state !== 'sleep' && overlap(h, e)) {
        const top = e.y - e.h;
        if (h.vy > 0 && h.prevBottom <= top + (e.isBoss ? 18 : 10)) {
          e.hurt(1, 'stomp', sign(e.x - h.x) || 1);
          h.vy = Input.a ? -460 : -300; h.onGround = false; h.grace = 0.2; h.sy = 1.2; h.sx = 0.85;
          Sound.sfx.stomp(); FX.ring(h.x, h.y, '#fff', 14, 0.2); FX.dust(h.x, h.y, 4);
        } else if (!(h.grace > 0)) h.hurt(e.x);
      }
    }
    G.ents = G.ents.filter(e => !e.dead);
    // partículas de ambiente
    const amb = { day: 1.2, river: 1, ruins: 0.8, sunset: 1.5, temple: 2 }[lv.theme];
    if (Math.random() < dt * amb) {
      if (lv.theme === 'temple') FX.add({ k: 'ember', x: cam.x + rand(0, VIEW_W), y: cam.y + VIEW_H, vx: rand(-8, 8), vy: rand(-30, -12), life: 6 });
      else if (lv.theme === 'sunset' && Math.random() < 0.6) FX.add({ k: 'firefly', x: cam.x + rand(0, VIEW_W), y: cam.y + rand(60, 240), vx: rand(-10, 10), vy: rand(-6, 6), life: 5, ph: rand(0, 6) });
      else FX.add({ k: 'leaf', x: cam.x + rand(0, VIEW_W + 60), y: cam.y - 5, vx: 0, bvx: rand(-25, 5), vy: rand(18, 34), life: 10, c: Math.random() < 0.6 ? '#5f9a4e' : '#b49440', ph: rand(0, 6) });
    }
    FX.update(dt);
    // câmera
    if (!h.dead) {
      cam.look = lerp(cam.look, h.face * 34 + h.vx * 0.12, 0.04);
      let minX = 0, maxX = lv.w * T - VIEW_W;
      if (cam.lockL !== null) { minX = cam.lockL; maxX = Math.max(minX, cam.lockR - VIEW_W); }
      const tx = clamp(h.x - VIEW_W / 2 + cam.look, minX, maxX);
      cam.x = lerp(cam.x, tx, cam.lockL !== null ? 0.08 : 0.18);
      const ty = clamp(h.y - VIEW_H * 0.62, 0, lv.h * T - VIEW_H);
      cam.y = lerp(cam.y, ty, h.onGround || h.vy > 300 ? 0.1 : 0.03);
    }
  },

  // ---------- Desenho ----------
  render() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    const s = this.state;
    if (s === 'title') this.drawTitle();
    else if (s === 'map') this.drawMap();
    else if (s === 'intro' || s === 'gameover' || s === 'ending') { g.fillStyle = '#0d0907'; g.fillRect(0, 0, VIEW_W, VIEW_H); if (s === 'ending') FX.draw(0, 0); if (s === 'intro') this.drawIntroBuf(); }
    else this.drawWorld();
    // amplia o buffer de baixa resolução para a tela
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    if (s === 'title') this.drawTitleUI();
    else if (s === 'map') this.drawMapUI();
    else if (s === 'intro') this.drawIntroUI();
    else if (s === 'gameover') this.drawGameOverUI();
    else if (s === 'ending') this.drawEndingUI();
    else {
      this.drawHUD();
      if (s === 'pause') this.drawPauseUI();
      if (s === 'clear') this.drawClearUI();
    }
    if (s === 'play' || s === 'pause' || s === 'map') this.drawTouchControls();
    this.drawTransition();
    if (this.toastT > 0) {
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.globalAlpha = Math.min(1, this.toastT * 2);
      ctx.fillStyle = 'rgba(20,12,6,0.8)'; ctx.fillRect(VIEW_W / 2 - 80, VIEW_H - 48, 160, 20);
      uiText('🎮 ' + this.toastMsg, VIEW_W / 2, VIEW_H - 38, 10, '#7fffd0');
      ctx.globalAlpha = 1;
    }
  },
  drawWorld() {
    const lv = G.lv;
    const shx = FX.shake ? rand(-FX.shake, FX.shake) : 0, shy = FX.shake ? rand(-FX.shake, FX.shake) : 0;
    const cx = Math.round(G.cam.x + shx), cy = Math.round(G.cam.y + shy);
    drawBackground(lv, cx, cy, G.time);
    drawDecor(lv.decorBack, cx, cy);
    for (const e of G.ents) if (e instanceof Exit || e instanceof Checkpoint) e.draw(cx, cy);
    drawTiles(lv, cx, cy, G.time);
    for (const e of G.ents) if (e.isPlatform) e.draw(cx, cy);
    for (const e of G.ents) if (!e.isPlatform && !e.isEnemy && !e.isProjectile && !(e instanceof Exit) && !(e instanceof Checkpoint)) e.draw(cx, cy);
    for (const e of G.ents) if (e.isEnemy && e.x > cx - 120 && e.x < cx + VIEW_W + 120) e.draw(cx, cy);
    G.hero.draw(cx, cy);
    for (const e of G.ents) if (e.isProjectile) e.draw(cx, cy);
    FX.draw(cx, cy);
    drawWater(lv, cx, cy, G.time);
    drawDecor(lv.decorFront, cx, cy);
    if (lv.theme === 'temple') {
      const hx = G.hero.x - cx, hy = G.hero.y - 20 - cy;
      const grd = g.createRadialGradient(hx, hy, 40, hx, hy, 260);
      grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(5,0,0,0.6)');
      g.fillStyle = grd; g.fillRect(0, 0, VIEW_W, VIEW_H);
    } else if (lv.theme === 'sunset') { g.fillStyle = 'rgba(255,120,60,0.08)'; g.fillRect(0, 0, VIEW_W, VIEW_H); }
    if (FX.flash > 0) { g.fillStyle = `rgba(255,255,255,${Math.min(1, FX.flash) * 0.7})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
  },
  drawHUD() {
    // corações
    for (let i = 0; i < G.maxHp; i++) {
      ctx.save(); ctx.translate(14 + i * 17, 16);
      const full = i < G.hp;
      const pulse = full && G.hp === 1 ? 1 + Math.sin(G.time * 10) * 0.12 : 1;
      ctx.scale(pulse, pulse);
      drawHeartUI(0, 0, full);
      ctx.restore();
    }
    // moedas e vidas
    ctxCoin(14, 36);
    uiText('× ' + G.coins, 24, 36, 11, '#ffe9a0', 'left');
    const face = IMG.hunter_front;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(face, 0, 0, face.width, 20, 66, 27, face.width * 0.6, 12);
    uiText('× ' + G.lives, 88, 36, 11, '#fff', 'left');
    uiText(String(G.score).padStart(7, '0'), VIEW_W / 2, 14, 13, '#fff');
    uiText((G.levelIndex + 1) + ' · ' + G.lv.name.toUpperCase(), VIEW_W / 2, 30, 8, '#d8f0c8');
    if (G.boss && this.bossActive) {
      const b = G.boss, w = 160, x = VIEW_W / 2 - w / 2, y = VIEW_H - 22;
      uiText('JAGUAR REI', VIEW_W / 2, y - 9, 9, '#ffcf6a');
      ctx.fillStyle = '#1a0f0a'; ctx.fillRect(x - 2, y - 2, w + 4, 10);
      ctx.fillStyle = '#5a1a12'; ctx.fillRect(x, y, w, 6);
      ctx.fillStyle = b.hp < 6 ? '#ff5a3a' : '#ffb040'; ctx.fillRect(x, y, w * Math.max(0, b.hp) / b.maxHp, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, y, w * Math.max(0, b.hp) / b.maxHp, 2);
    }
  },
  drawTouchControls() {
    if (Input.padActive || (!Input.touchActive && !('ontouchstart' in window))) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const B = touchButtons();
    const btn = (b, on, label, icon) => {
      ctx.globalAlpha = on ? 0.55 : 0.3;
      ctx.fillStyle = on ? '#ffe9a0' : '#1d140e'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
      ctx.globalAlpha = on ? 0.9 : 0.55; ctx.strokeStyle = '#f5e6c8'; ctx.lineWidth = 3; ctx.stroke();
      ctx.globalAlpha = 0.85; ctx.fillStyle = '#f5e6c8';
      if (icon) icon(b); else { ctx.font = `900 ${b.r * 0.42}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, b.x, b.y); }
      ctx.globalAlpha = 1;
    };
    const arrow = d => b => { ctx.beginPath(); ctx.moveTo(b.x + d * b.r * 0.45, b.y); ctx.lineTo(b.x - d * b.r * 0.25, b.y - b.r * 0.4); ctx.lineTo(b.x - d * b.r * 0.25, b.y + b.r * 0.4); ctx.fill(); };
    const t = Input.touch;
    if (this.state !== 'map') {
      btn(B.left, t.left, '', arrow(-1)); btn(B.right, t.right, '', arrow(1));
      btn(B.a, t.a, 'PULAR'); btn(B.b, t.b, 'CHICOTE');
      const P = B.pause;
      ctx.globalAlpha = 0.5; ctx.fillStyle = '#1d140e'; ctx.beginPath(); ctx.arc(P.x, P.y, P.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#f5e6c8'; ctx.fillRect(P.x - P.r * 0.35, P.y - P.r * 0.4, P.r * 0.22, P.r * 0.8); ctx.fillRect(P.x + P.r * 0.13, P.y - P.r * 0.4, P.r * 0.22, P.r * 0.8);
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  },
  drawTransition() {
    const tr = this.trans; if (!tr) return;
    const maxR = Math.hypot(VIEW_W, VIEW_H);
    let k = tr.phase === 'close' ? 1 - tr.t / 0.55 : tr.phase === 'hold' ? 0 : tr.t / 0.55;
    k = k * k * (3 - 2 * k);
    let cx = VIEW_W / 2, cy = VIEW_H / 2;
    if ((this.state === 'play' || this.state === 'clear' || this.state === 'dying_wait' || this.state === 'intro') && G.hero && tr.phase !== 'close') { }
    if (G.hero && tr.phase === 'close' && (this.state === 'clear' || this.state === 'dying_wait' || this.state === 'pause')) { cx = G.hero.x - G.cam.x; cy = G.hero.y - 20 - G.cam.y; }
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.rect(-10, -10, VIEW_W + 20, VIEW_H + 20); ctx.arc(cx, cy, Math.max(0.01, k * maxR), 0, Math.PI * 2, true); ctx.fill('evenodd');
  },

  // ---------- Título ----------
  drawTitle() {
    const bg = IMG.background, s = VIEW_H / bg.height, bw = bg.width * s;
    const off = (this.titleT * 12) % bw;
    for (let x = -off; x < VIEW_W; x += bw) g.drawImage(bg, Math.round(x), 0, Math.round(bw), VIEW_H);
    const grd = g.createLinearGradient(0, 0, 0, VIEW_H);
    grd.addColorStop(0, 'rgba(10,20,15,0.65)'); grd.addColorStop(0.5, 'rgba(10,20,15,0.1)'); grd.addColorStop(1, 'rgba(10,15,10,0.55)');
    g.fillStyle = grd; g.fillRect(0, 0, VIEW_W, VIEW_H);
    FX.draw(0, 0);
    const t = this.titleT, base = VIEW_H - 34;
    drawActor(IMG.skeleton_side, 'skeleton_side', VIEW_W / 2 - 120, base, { face: 1, leg: Math.sin(t * 6) * 0.3, legSplit: 0.27 });
    drawActor(IMG.warrior_side, 'warrior_side', VIEW_W / 2 - 75, base, { face: 1, sy: 1 + Math.sin(t * 3) * 0.02 });
    drawActor(IMG.hunter_front, 'hunter_front', VIEW_W / 2, base, { sy: 1 + Math.sin(t * 3.2) * 0.02, scale: 1.3 });
    drawActor(IMG.jaguar_side, 'jaguar_side', VIEW_W / 2 + 95, base, { face: -1, sx: 1 + Math.sin(t * 4) * 0.03 });
  },
  drawTitleUI() {
    const t = this.titleT;
    const y = 58 + Math.sin(t * 1.5) * 3;
    ctx.save(); ctx.translate(VIEW_W / 2, y); ctx.scale(1 + Math.sin(t * 2) * 0.01, 1);
    uiText('JORNADA MAYA', 2, 3, 40, '#3a1e0a', 'center', '#3a1e0a');
    const grd = ctx.createLinearGradient(0, -20, 0, 20); grd.addColorStop(0, '#fff3b0'); grd.addColorStop(0.5, '#f5c242'); grd.addColorStop(1, '#c87a1a');
    uiText('JORNADA MAYA', 0, 0, 40, grd, 'center', '#2a1206');
    ctx.restore();
    uiText('A LENDA DO JAGUAR REI', VIEW_W / 2, y + 30, 12, '#7fffd0', 'center', '#0e2a20');
    if (Math.floor(t * 2) % 2 === 0) uiText('TOQUE PARA COMEÇAR', VIEW_W / 2, VIEW_H - 14, 11, '#fff');
  },

  // ---------- Mapa ----------
  mapHeroPos() {
    const P = i => ({ x: MAP_NODES[i][0] * VIEW_W, y: MAP_NODES[i][1] * VIEW_H });
    if (!this.mapWalk) return P(this.mapPos);
    const w = this.mapWalk, k = clamp(w.t, 0, 1), a = P(w.from), b = P(w.to);
    return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) - Math.sin(k * Math.PI) * 10, walking: w.t > 0 };
  },
  drawMap() {
    const bg = IMG.background, s = Math.max(VIEW_W / bg.width, VIEW_H / bg.height) * 1.0;
    g.drawImage(bg, (VIEW_W - bg.width * s) / 2 - 40, VIEW_H - bg.height * s * 1.05, bg.width * s * 1.08, bg.height * s * 1.08);
    g.fillStyle = 'rgba(20,12,4,0.35)'; g.fillRect(0, 0, VIEW_W, VIEW_H);
    // caminho pontilhado
    const pts = MAP_NODES.map(([x, y]) => ({ x: x * VIEW_W, y: y * VIEW_H }));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], open = i + 1 < this.save.unlocked;
      for (let k = 0.12; k < 0.9; k += 0.09) {
        const x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k) - Math.sin(k * Math.PI) * 12;
        g.fillStyle = '#2a1a0e'; g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
        g.fillStyle = open ? '#f3d58a' : '#8a7a66'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      }
    }
    const pyr = scaled(IMG.pyramid, 0.3);
    g.drawImage(pyr, Math.round(pts[4].x - pyr.width / 2 + 2), Math.round(pts[4].y - pyr.height - 4));
    const icons = ['palm2', 'bridge', 'arch', 'totem1', null];
    pts.forEach((p, i) => {
      const unlocked = i < this.save.unlocked, done = this.save.done[i];
      if (icons[i]) { const im = scaled(IMG[icons[i]], i === 1 ? 0.12 : 0.3); g.drawImage(im, Math.round(p.x - im.width / 2 + 18), Math.round(p.y - im.height + 6)); }
      g.fillStyle = '#2a1a0e'; g.beginPath(); g.ellipse(p.x, p.y, 13, 8, 0, 0, 7); g.fill();
      g.fillStyle = done ? '#39c3a0' : unlocked ? '#e8b030' : '#6e6458'; g.beginPath(); g.ellipse(p.x, p.y - 1, 11, 6, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(p.x - 6, p.y - 5, 8, 1);
      if (i === this.mapSel && !this.mapWalk) { g.strokeStyle = `rgba(255,255,255,${0.5 + Math.sin(G.time * 6) * 0.4})`; g.lineWidth = 1; g.beginPath(); g.ellipse(p.x, p.y - 1, 15, 9, 0, 0, 7); g.stroke(); }
    });
    const hp = this.mapHeroPos();
    const bob = this.mapWalk ? 0 : Math.abs(Math.sin(G.time * 3)) * 1;
    const walking = this.mapWalk && this.mapWalk.t > 0;
    const dir = this.mapWalk ? sign(this.mapWalk.to - this.mapWalk.from) : 1;
    if (walking) drawActor(IMG.hunter_side, 'hunter_side', hp.x, hp.y - 3, { face: dir, leg: Math.sin(G.time * 18) * 0.4, legSplit: 0.3 });
    else drawActor(IMG.hunter_front, 'hunter_front', hp.x, hp.y - 3 - bob, {});
  },
  drawMapUI() {
    if (!this.mapWalk) this.mapSel = this.mapPos;
    const i = this.mapSel, lv = LEVELS[i];
    ctx.fillStyle = 'rgba(30,18,8,0.75)'; ctx.fillRect(VIEW_W / 2 - 130, 6, 260, 36);
    ctx.strokeStyle = '#e8b030'; ctx.lineWidth = 1.5; ctx.strokeRect(VIEW_W / 2 - 130, 6, 260, 36);
    uiText('FASE ' + (i + 1), VIEW_W / 2, 16, 9, '#ffcf6a');
    uiText(lv.name.toUpperCase(), VIEW_W / 2, 31, 14, '#fff');
    uiText('◀ VOLTAR', 8, 14, 8, '#e8dcc0', 'left');
    uiText(Sound.isEnabled() ? '♪ ON' : '♪ OFF', VIEW_W - 30, 20, 9, '#e8dcc0');
    uiText('★ ' + this.save.done.filter(Boolean).length + '/5', 8, 30, 9, '#7fffd0', 'left');
    if (Math.floor(G.time * 2) % 2 === 0 && !this.mapWalk) uiText('TOQUE NA FASE PARA JOGAR', VIEW_W / 2, VIEW_H - 10, 9, '#fff');
  },

  // ---------- Intro / game over / final ----------
  drawIntroBuf() {
    const k = Math.min(1, this.st / 0.4);
    drawActor(IMG.hunter_front, 'hunter_front', VIEW_W / 2 - 22, VIEW_H / 2 + 52, { sy: 1 + Math.sin(this.st * 4) * 0.02 });
    if (G.lv.theme === 'temple') drawTorch(VIEW_W / 2 - 120, VIEW_H / 2 + 20, this.st, 1), drawTorch(VIEW_W / 2 + 120, VIEW_H / 2 + 20, this.st + 2, 1);
    g.globalAlpha = 1 - k; g.fillStyle = '#000'; g.fillRect(0, 0, VIEW_W, VIEW_H); g.globalAlpha = 1;
  },
  drawIntroUI() {
    uiText('FASE ' + (G.levelIndex + 1), VIEW_W / 2, VIEW_H / 2 - 52, 14, '#ffcf6a');
    uiText(G.lv.name.toUpperCase(), VIEW_W / 2, VIEW_H / 2 - 30, 22, '#fff');
    uiText('× ' + G.lives, VIEW_W / 2 + 4, VIEW_H / 2 + 34, 14, '#fff', 'left');
  },
  drawGameOverUI() {
    uiText('FIM DE JOGO', VIEW_W / 2, VIEW_H / 2 - 20, 30, '#ff6a5a');
    uiText('Pontuação: ' + G.score, VIEW_W / 2, VIEW_H / 2 + 14, 12, '#fff');
    if (this.st > 1.5 && Math.floor(this.st * 2) % 2 === 0) uiText('TOQUE PARA CONTINUAR', VIEW_W / 2, VIEW_H - 30, 10, '#ffe9a0');
  },
  drawEndingUI() {
    const lines = ['O JAGUAR REI FOI DERROTADO!', '', 'A relíquia sagrada do templo', 'está protegida mais uma vez.', '', 'O caçador segue sua jornada', 'por novas trilhas da selva...', '', 'PONTUAÇÃO FINAL: ' + G.score, '', 'OBRIGADO POR JOGAR!'];
    const y0 = VIEW_H + 10 - Math.min(this.st * 28, VIEW_H - 30);
    lines.forEach((l, i) => uiText(l, VIEW_W / 2, y0 + i * 18, i === 0 ? 16 : 11, i === 0 ? '#ffcf6a' : '#fff'));
    if (this.st > 4 && Math.floor(this.st * 2) % 2 === 0) uiText('TOQUE PARA VOLTAR', VIEW_W / 2, VIEW_H - 12, 9, '#7fffd0');
  },
  drawPauseUI() {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    uiText('PAUSA', VIEW_W / 2, 80, 26, '#ffcf6a');
    this.pauseOptions().forEach((o, i) => {
      const y = 120 + i * 30, sel = i === this.pauseSel;
      ctx.fillStyle = sel ? 'rgba(232,176,48,0.35)' : 'rgba(40,25,12,0.75)'; ctx.fillRect(VIEW_W / 2 - 80, y - 12, 160, 24);
      ctx.strokeStyle = sel ? '#ffe9a0' : '#8a6a44'; ctx.lineWidth = 1; ctx.strokeRect(VIEW_W / 2 - 80, y - 12, 160, 24);
      uiText(o, VIEW_W / 2, y, 11, sel ? '#fff' : '#e8dcc0');
    });
  },
  drawClearUI() {
    const k = Math.min(1, this.st / 0.4);
    ctx.save(); ctx.translate(VIEW_W / 2, 90); ctx.scale(k * (1 + Math.sin(this.st * 5) * 0.03), k);
    uiText(G.levelIndex === LEVELS.length - 1 ? 'TEMPLO CONQUISTADO!' : 'FASE CONCLUÍDA!', 0, 0, 24, '#ffcf6a');
    ctx.restore();
    if (this.st > 0.8) uiText('Moedas: ' + G.levelCoins + '   Vida: ' + G.hp + '   Bônus: ' + this.clearBonus, VIEW_W / 2, 120, 11, '#fff');
  },
};

function surfaceY(lv, tx) {
  for (let y = 2; y < lv.h; y++) { const v = tileAt(lv, tx, y); if (isSolidT(v) || isOneway(v)) return y * T; }
  return (lv.h - 2) * T;
}
function drawHeartUI(x, y, full) {
  ctx.fillStyle = '#2a0a0a';
  ctx.beginPath(); ctx.moveTo(x, y + 7); ctx.bezierCurveTo(x - 10, y, x - 8, y - 8, x, y - 3); ctx.bezierCurveTo(x + 8, y - 8, x + 10, y, x, y + 7); ctx.fill();
  ctx.fillStyle = full ? '#e8403a' : '#5a3a36';
  ctx.beginPath(); ctx.moveTo(x, y + 5); ctx.bezierCurveTo(x - 8, y, x - 6, y - 6, x, y - 1.5); ctx.bezierCurveTo(x + 6, y - 6, x + 8, y, x, y + 5); ctx.fill();
  if (full) { ctx.fillStyle = '#ffb4a8'; ctx.fillRect(x - 5, y - 3, 2, 2); }
}
function ctxCoin(x, y) {
  ctx.fillStyle = '#7a4a10'; ctx.beginPath(); ctx.ellipse(x, y, 5, 6.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#f5c242'; ctx.beginPath(); ctx.ellipse(x, y, 4, 5.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#c98a1a'; ctx.fillRect(x - 1, y - 3, 2, 6);
}

// ---------- Loop ----------
let last = 0, acc = 0;
const STEP = 1 / 60;
function loop(ts) {
  const dt = Math.min(0.1, (ts - last) / 1000 || 0); last = ts;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 5) { pollInput(); Game.update(STEP); acc -= STEP; n++; }
  if (n === 5) acc = 0;
  Game.render();
  requestAnimationFrame(loop);
}

loadAssets(() => Game.init());
