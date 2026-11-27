// Áudio sintetizado com WebAudio: efeitos sonoros e músicas chiptune.
const Sound = (() => {
  let ctx = null, master, sfxGain, musicGain;
  let enabled = true;
  const NOTE = {};
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  for (let o = 0; o <= 8; o++) names.forEach((n, i) => { NOTE[n + o] = 440 * Math.pow(2, (o * 12 + i - 57) / 12); });

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.9; sfxGain.connect(master);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.32; musicGain.connect(master);
    setInterval(schedule, 40);
  }

  function tone(freq, dur, type = 'square', vol = 0.25, slide = 1, when = 0, dest) {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(dest || sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }

  let noiseBuf = null;
  function noise(dur, vol = 0.3, freq = 2000, q = 1, when = 0, type = 'bandpass', dest, slide = 1) {
    if (!ctx || !enabled) return;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide !== 1) f.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(gn); gn.connect(dest || sfxGain);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  const sfx = {
    jump() { tone(280, 0.16, 'square', 0.16, 2.4); },
    bigJump() { tone(220, 0.22, 'square', 0.16, 3); },
    whip() { noise(0.12, 0.25, 1200, 0.8, 0, 'bandpass', null, 4); noise(0.05, 0.6, 5000, 2, 0.1, 'highpass'); tone(1800, 0.04, 'square', 0.08, 0.5, 0.1); },
    whipHit() { noise(0.1, 0.5, 900, 1, 0, 'lowpass'); tone(160, 0.12, 'square', 0.25, 0.5); },
    coin() { tone(988, 0.07, 'square', 0.14); tone(1319, 0.3, 'square', 0.14, 1, 0.07); },
    stomp() { tone(420, 0.1, 'square', 0.22, 0.4); noise(0.08, 0.3, 600, 1, 0, 'lowpass'); },
    bump() { tone(140, 0.08, 'triangle', 0.35, 0.7); noise(0.05, 0.25, 400, 1, 0, 'lowpass'); },
    breakBlock() { noise(0.3, 0.5, 900, 0.7, 0, 'lowpass', null, 0.3); tone(110, 0.15, 'square', 0.15, 0.5); },
    hurt() { tone(600, 0.25, 'sawtooth', 0.18, 0.3); noise(0.15, 0.2, 1500, 1); },
    die() { [523, 494, 466, 440, 392, 330, 262].forEach((f, i) => tone(f, 0.14, 'square', 0.18, 1, i * 0.12)); },
    powerup() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.09, 'square', 0.14, 1, i * 0.06)); },
    heart() { [659, 880, 1175].forEach((f, i) => tone(f, 0.12, 'triangle', 0.3, 1, i * 0.07)); },
    oneUp() { [659, 784, 1319, 1047, 1175, 1568].forEach((f, i) => tone(f, 0.1, 'square', 0.14, 1, i * 0.08)); },
    checkpoint() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.18, 'triangle', 0.3, 1, i * 0.08)); },
    spear() { noise(0.25, 0.25, 2500, 3, 0, 'bandpass', null, 0.4); },
    roar() { noise(0.9, 0.6, 300, 2, 0, 'lowpass', null, 0.5); tone(90, 0.9, 'sawtooth', 0.25, 0.6); tone(95, 0.9, 'sawtooth', 0.2, 0.55); },
    growl() { tone(120, 0.35, 'sawtooth', 0.12, 0.7); noise(0.3, 0.2, 400, 2, 0, 'lowpass'); },
    bossHit() { tone(200, 0.3, 'square', 0.25, 0.3); noise(0.25, 0.5, 800, 1, 0, 'lowpass'); },
    explode() { noise(0.6, 0.7, 700, 0.6, 0, 'lowpass', null, 0.2); tone(80, 0.5, 'triangle', 0.4, 0.4); },
    splash() { noise(0.45, 0.4, 1500, 0.6, 0, 'bandpass', null, 0.3); },
    pause() { tone(988, 0.08, 'square', 0.12); tone(784, 0.08, 'square', 0.12, 1, 0.09); tone(988, 0.15, 'square', 0.12, 1, 0.18); },
    select() { tone(784, 0.06, 'square', 0.12); tone(1175, 0.1, 'square', 0.12, 1, 0.05); },
    step() { tone(1200, 0.03, 'square', 0.05, 0.5); },
    crumble() { noise(0.4, 0.3, 500, 1, 0, 'lowpass'); },
    clear() {
      const seq = [[523, 0], [659, .12], [784, .24], [1047, .36], [988, .6], [1047, .72], [1319, .96]];
      seq.forEach(([f, w]) => { tone(f, 0.3, 'square', 0.14, 1, w); tone(f / 2, 0.3, 'triangle', 0.25, 1, w); });
    },
  };

  // ---------------- Música ----------------
  // Cada passo é uma colcheia. '-' = pausa, '.' = sustentar.
  const TRACKS = {
    title: {
      bpm: 96,
      lead: 'E5 . . D5 B4 . A4 . G4 . A4 B4 D5 . . . E5 . G5 . E5 D5 B4 . A4 . . . - - - - ' +
            'E5 . . D5 B4 . A4 . G4 . E4 G4 A4 . . . B4 . D5 . B4 A4 G4 . E4 . . . - - - - ',
      bass: 'E2 - E3 - E2 - E3 - C2 - C3 - C2 - C3 - G2 - G3 - G2 - G3 - D2 - D3 - D2 - D3 - ' +
            'E2 - E3 - E2 - E3 - C2 - C3 - C2 - C3 - D2 - D3 - D2 - D3 - E2 - E3 - E2 - B2 - ',
      drum: 'k - h - s - h - k - h - s - h h ',
      leadType: 'triangle', leadVol: 0.35,
    },
    jungle: {
      bpm: 138,
      lead: 'A4 - C5 D5 E5 - D5 C5 A4 - G4 A4 C5 . . - D5 - E5 G5 A5 - G5 E5 D5 - C5 D5 E5 . . - ' +
            'A4 - C5 D5 E5 - G5 - A5 - G5 E5 D5 - C5 - D5 E5 D5 C5 A4 - G4 - A4 . . . - - - - ',
      bass: 'A2 - A3 - A2 - A3 - F2 - F3 - F2 - F3 - D2 - D3 - D2 - D3 - E2 - E3 - E2 - E3 - ' +
            'A2 - A3 - A2 - A3 - F2 - F3 - F2 - F3 - D2 - D3 - E2 - E3 - A2 - E2 - A2 - - - ',
      drum: 'k - h k s - h - k - h k s - h s ',
      leadType: 'square', leadVol: 0.16,
    },
    river: {
      bpm: 124,
      lead: 'G4 - B4 - D5 . B4 - C5 - E5 - D5 . . - B4 - D5 - G5 . F#5 - E5 - D5 - B4 . . - ' +
            'C5 - E5 - G5 . E5 - D5 - B4 - G4 . . - A4 - C5 - B4 - A4 - G4 . . . - - - - ',
      bass: 'G2 - D3 - G2 - D3 - C2 - G2 - C2 - G2 - G2 - D3 - G2 - D3 - D2 - A2 - D2 - A2 - ' +
            'C2 - G2 - C2 - G2 - G2 - D3 - G2 - D3 - D2 - A2 - D2 - A2 - G2 - D3 - G2 - - - ',
      drum: 'k - h - s - h h k - h - s - h - ',
      leadType: 'square', leadVol: 0.15,
    },
    ruins: {
      bpm: 112,
      lead: 'D5 - - A4 F4 - G4 A4 C5 - A4 - G4 - F4 - E4 - F4 G4 A4 . . - D5 - C5 - A4 . . - ' +
            'F5 - E5 - D5 - A4 - C5 - D5 - E5 . . - D5 - C5 A4 G4 - E4 - D4 . . . - - - - ',
      bass: 'D2 - A2 - D3 - A2 - A#1 - F2 - A#2 - F2 - C2 - G2 - C3 - G2 - D2 - A2 - D3 - A2 - ' +
            'A#1 - F2 - A#2 - F2 - C2 - G2 - C3 - G2 - A1 - E2 - A2 - E2 - D2 - A2 - D2 - - - ',
      drum: 'k - - h s - h - k - k h s - h - ',
      leadType: 'square', leadVol: 0.14,
    },
    sunset: {
      bpm: 128,
      lead: 'E5 - B4 - G4 - E4 - F#4 - G4 - A4 . B4 - C5 - B4 - A4 - G4 - F#4 - E4 . . - ' +
            'G5 - F#5 - E5 - B4 - C5 - D5 - E5 . . - D5 - C5 - B4 - A4 - B4 . . . - - - - ',
      bass: 'E2 - E3 - E2 - E3 - D2 - D3 - D2 - D3 - C2 - C3 - C2 - C3 - B1 - B2 - B1 - B2 - ' +
            'E2 - E3 - E2 - E3 - C2 - C3 - C2 - C3 - A1 - A2 - A1 - A2 - B1 - B2 - B1 - - - ',
      drum: 'k - h k s - h - k h - k s - h h ',
      leadType: 'square', leadVol: 0.14,
    },
    temple: {
      bpm: 120,
      lead: 'E4 F4 E4 - B4 - A4 G4 F4 - E4 - D4 - E4 - G4 A4 G4 - E5 - D5 C5 B4 - A4 - B4 . . - ' +
            'E5 - F5 - E5 - B4 - C5 - B4 - A4 - G4 - F4 - G4 - A4 - B4 - E4 . . . - - - - ',
      bass: 'E2 - E2 - E2 - F2 - E2 - E2 - E2 - D2 - E2 - E2 - E2 - F2 - G2 - F2 - E2 - D2 - ' +
            'C2 - C2 - C2 - D2 - C2 - C2 - C2 - B1 - A1 - A1 - B1 - B1 - E2 - E2 - E2 - - - ',
      drum: 'k - h - s - h - k k h - s - h - ',
      leadType: 'square', leadVol: 0.13,
    },
    boss: {
      bpm: 160,
      lead: 'E4 E4 G4 E4 A#4 - A4 G4 E4 E4 G4 E4 B4 - A4 G4 E5 - D5 - C5 - B4 - A#4 - A4 - G4 - F#4 - ' +
            'E4 E4 G4 E4 A#4 - A4 G4 E4 E4 G4 E4 B4 - A4 G4 G5 - F5 - E5 - D5 - E5 . . . - - - - ',
      bass: 'E2 E2 E3 E2 E2 E2 E3 E2 E2 E2 E3 E2 E2 E2 E3 E2 C2 C2 C3 C2 C2 C2 C3 C2 B1 B1 B2 B1 B1 B1 B2 B1 ' +
            'E2 E2 E3 E2 E2 E2 E3 E2 E2 E2 E3 E2 E2 E2 E3 E2 C2 C2 C3 C2 D2 D2 D3 D2 E2 E2 E3 E2 E2 - - - ',
      drum: 'k h s h k k s h k h s h k k s s ',
      leadType: 'sawtooth', leadVol: 0.09,
    },
    map: {
      bpm: 104,
      lead: 'C5 - E5 - G5 - E5 - F5 - A5 - G5 . . - E5 - G5 - C6 - B5 - A5 - G5 - E5 . . - ' +
            'F5 - E5 - D5 - C5 - D5 - E5 - G5 . . - A5 - G5 - E5 - D5 - C5 . . . - - - - ',
      bass: 'C3 - G3 - C3 - G3 - F2 - C3 - F2 - C3 - C3 - G3 - C3 - G3 - A2 - E3 - A2 - E3 - ' +
            'F2 - C3 - F2 - C3 - G2 - D3 - G2 - D3 - F2 - C3 - G2 - D3 - C3 - G2 - C3 - - - ',
      drum: 'k - h - s - h - k - h h s - h - ',
      leadType: 'triangle', leadVol: 0.32,
    },
  };
  const parse = s => s.trim().split(/\s+/);
  for (const k in TRACKS) { const t = TRACKS[k]; t.L = parse(t.lead); t.B = parse(t.bass); t.D = parse(t.drum); }

  let cur = null, curName = '', step = 0, nextTime = 0;
  function music(name) {
    if (curName === name) return;
    curName = name; cur = TRACKS[name] || null; step = 0;
    if (ctx) nextTime = ctx.currentTime + 0.08;
  }
  function stopMusic() { cur = null; curName = ''; }

  function playStep(t, when) {
    const sp = 60 / t.bpm / 2;
    const at = when - ctx.currentTime;
    const li = step % t.L.length, bi = step % t.B.length, di = step % t.D.length;
    const ln = t.L[li];
    if (ln !== '-' && ln !== '.') {
      let len = 1; while (t.L[(li + len) % t.L.length] === '.' && len < 8) len++;
      tone(NOTE[ln], sp * len * 0.92, t.leadType, t.leadVol, 1, at, musicGain);
      if (t.leadType === 'square') tone(NOTE[ln] * 1.005, sp * len * 0.9, 'square', t.leadVol * 0.35, 1, at + 0.012, musicGain);
    }
    const bn = t.B[bi];
    if (bn !== '-' && bn !== '.') tone(NOTE[bn], sp * 0.95, 'triangle', 0.55, 1, at, musicGain);
    const d = t.D[di];
    if (d === 'k') { tone(150, 0.12, 'sine', 0.7, 0.3, at, musicGain); }
    else if (d === 's') noise(0.12, 0.35, 1800, 0.7, at, 'bandpass', musicGain);
    else if (d === 'h') noise(0.04, 0.18, 8000, 1, at, 'highpass', musicGain);
  }
  function schedule() {
    if (!ctx || !cur || !enabled) return;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.2) {
      playStep(cur, nextTime);
      nextTime += 60 / cur.bpm / 2;
      step++;
    }
  }
  function setEnabled(v) {
    enabled = v;
    if (master) master.gain.value = v ? 0.55 : 0;
  }
  function suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); }
  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }
  return { init, sfx, music, stopMusic, setEnabled, isEnabled: () => enabled, suspend, resume };
})();
