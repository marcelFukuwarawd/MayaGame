// Construção das 5 fases. Cada fase é montada por um "Builder" com comandos simples.
const T = 24; // tamanho do tile em pixels lógicos
const TILE = { EMPTY: 0, GROUND: 1, BRICK: 2, PLANK: 3, BRIDGE: 4, QBLOCK: 5, QHEART: 6, USED: 7, CRACK: 8, SPIKE: 9, WATER_TOP: 10, WATER: 11, SLAB: 12 };
const SOLID = new Set([1, 2, 5, 6, 7, 8, 9, 12]);
const ONEWAY = new Set([3, 4]);

class Builder {
  constructor(w, h, opts) {
    this.w = w; this.h = h; this.t = new Uint8Array(w * h);
    this.ents = []; this.opts = opts; this.startX = 3; this.decorSkip = new Set();
  }
  set(x, y, v) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.t[y * this.w + x] = v; }
  get(x, y) { return (x >= 0 && y >= 0 && x < this.w && y < this.h) ? this.t[y * this.w + x] : 0; }
  fill(x0, y0, x1, y1, v) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, v); return this; }
  ground(x0, x1, hgt = 2, v = TILE.GROUND) { for (let x = x0; x < x1; x++) for (let y = this.h - hgt; y < this.h; y++) this.set(x, y, v); return this; }
  gap(x0, x1) { for (let x = x0; x < x1; x++) for (let y = 0; y < this.h; y++) this.set(x, y, 0); return this; }
  surface(x) { for (let y = 2; y < this.h; y++) { const v = this.get(x, y); if (SOLID.has(v) || ONEWAY.has(v)) return y; } return this.h; }
  row(x, y, str) {
    const map = { '#': 1, '=': 2, '-': 3, '_': 4, '?': 5, '!': 6, 'x': 8, '^': 9, 'S': 12 };
    [...str].forEach((c, i) => {
      if (map[c] !== undefined) this.set(x + i, y, map[c]);
      else if (c === 'o') this.coin(x + i, y);
      else if (c === 'h') this.ents.push({ type: 'heart', x: x + i, y });
      else if ('KIJ'.includes(c)) this.ents.push({ type: c, x: x + i, y });
    });
    return this;
  }
  coin(x, y) { this.ents.push({ type: 'coin', x, y }); return this; }
  coins(x, y, n) { for (let i = 0; i < n; i++) this.coin(x + i, y); return this; }
  arc(x, y, n) { for (let i = 0; i < n; i++) { const d = Math.abs(i - (n - 1) / 2); this.coin(x + i, y + Math.round(d * d / ((n / 2) * (n / 2)) * 2)); } return this; }
  enemy(type, x, y) { if (y === undefined) y = this.surface(x) - 1; this.ents.push({ type, x, y }); return this; }
  water(x0, x1) {
    for (let x = x0; x < x1; x++) { for (let y = 0; y < this.h; y++) this.set(x, y, 0); this.set(x, this.h - 2, TILE.WATER_TOP); this.set(x, this.h - 1, TILE.WATER); }
    return this;
  }
  stairs(x, n, dir, v = TILE.BRICK) {
    for (let i = 0; i < n; i++) { const hgt = dir > 0 ? i + 1 : n - i; const col = x + i; const base = this.surface(col); for (let k = 1; k <= hgt; k++) this.set(col, base - k, v); }
    return this;
  }
  mplat(x, y, len, dx, dy, period) { this.ents.push({ type: 'mplat', x, y, len, dx, dy, period }); return this; }
  fplat(x, y, len) { this.ents.push({ type: 'fplat', x, y, len }); return this; }
  checkpoint(x) { this.ents.push({ type: 'checkpoint', x, y: this.surface(x) - 1 }); return this; }
  exit(x) { this.ents.push({ type: 'exit', x, y: this.surface(x) - 1 }); return this; }
  start(x) { this.startX = x; return this; }
  boss(x, arenaL, arenaR) { this.ents.push({ type: 'boss', x, y: this.surface(x) - 1, arenaL, arenaR }); return this; }
  done() { return { w: this.w, h: this.h, tiles: this.t, ents: this.ents, startX: this.startX, ...this.opts }; }
}

const LEVELS = [
  {
    name: 'Trilha da Selva', theme: 'day', music: 'jungle',
    build() {
      const L = new Builder(212, 14, {});
      L.ground(0, 40).start(3);
      L.row(9, 8, '?=?=?').row(11, 4, '?');
      L.arc(15, 6, 5);
      L.enemy('K', 18).enemy('K', 27);
      L.ground(36, 40, 3).ground(40, 56, 4);
      L.coins(42, 7, 4).enemy('K', 48).enemy('K', 52);
      L.gap(56, 59);
      L.ground(59, 92);
      L.row(64, 8, '-----').coins(64, 7, 5);
      L.enemy('I', 75);
      L.fill(82, 9, 83, 11, TILE.BRICK).fill(89, 8, 90, 11, TILE.BRICK);
      L.enemy('K', 86).coins(82, 7, 2).coins(89, 6, 2);
      L.gap(92, 96).row(92, 8, '----');
      L.ground(96, 141).checkpoint(100);
      L.row(105, 8, 'xx!xx').row(106, 4, 'ooo');
      L.enemy('K', 112).enemy('K', 116).enemy('I', 126);
      L.arc(128, 6, 7);
      L.ground(141, 146).stairs(141, 5, 1);
      L.gap(146, 149);
      L.ground(149, 212).stairs(149, 5, -1);
      L.row(147, 3, 'o');
      L.enemy('I', 162).enemy('K', 168).enemy('K', 172);
      L.row(176, 8, '?x?x?');
      L.enemy('J', 185);
      L.exit(200);
      return L.done();
    },
  },
  {
    name: 'Rio das Pontes', theme: 'river', music: 'river',
    build() {
      const L = new Builder(226, 14, {});
      L.ground(0, 30, 3).start(3);
      L.row(12, 7, '?=?').enemy('K', 22);
      L.water(30, 42).row(30, 11, '____________').coins(32, 9, 8);
      L.enemy('K', 37, 10);
      L.ground(42, 62, 3).ground(48, 56, 5);
      L.enemy('J', 53).coins(48, 6, 8);
      L.water(62, 70).mplat(63, 9, 3, 4, 0, 3.2).coins(64, 6, 4);
      L.ground(70, 96, 3).row(76, 7, 'x?x').row(78, 3, 'o');
      L.enemy('I', 82).enemy('K', 88).enemy('K', 91);
      L.water(96, 108).row(98, 10, '=').row(101, 9, '=').row(104, 10, '=');
      L.coins(98, 8, 1).coins(101, 7, 1).coins(104, 8, 1);
      L.ground(108, 146, 3).checkpoint(111);
      L.row(118, 8, '--').row(121, 6, '---').row(125, 4, '!');
      L.enemy('J', 124).enemy('K', 132).enemy('K', 135).enemy('I', 142);
      L.water(146, 158).row(146, 11, '_____').row(153, 11, '_____');
      L.row(150, 8, '-').coins(150, 7, 1);
      L.enemy('K', 148, 10);
      L.ground(158, 192, 3).ground(166, 172, 6);
      L.enemy('I', 168).enemy('J', 180).arc(175, 7, 5);
      L.water(192, 200).mplat(193, 9, 3, 0, 3, 2.6).coins(193, 4, 3);
      L.ground(200, 226, 3).enemy('K', 206);
      L.exit(216);
      return L.done();
    },
  },
  {
    name: 'Ruínas Antigas', theme: 'ruins', music: 'ruins',
    build() {
      const L = new Builder(230, 14, {});
      L.ground(0, 28).start(3);
      L.fill(10, 9, 13, 11, TILE.BRICK).enemy('K', 12).row(16, 7, '?x?');
      L.fill(20, 8, 24, 11, TILE.BRICK).enemy('I', 22).coins(20, 6, 5);
      L.gap(28, 32).mplat(28, 10, 3, 3, 0, 2.8);
      L.ground(32, 60).fill(36, 10, 37, 11, TILE.BRICK).fill(44, 8, 45, 11, TILE.BRICK).fill(52, 9, 53, 11, TILE.BRICK);
      L.enemy('K', 40).enemy('K', 48).enemy('J', 57);
      L.row(40, 5, 'ooo').row(47, 4, 'x!x');
      L.gap(60, 70).row(61, 10, '==').row(65, 8, '==').row(68, 10, '==').coins(65, 6, 2);
      L.ground(70, 100).checkpoint(73);
      L.row(78, 11, '^^^').row(77, 7, '---').coins(77, 6, 3);
      L.fill(84, 8, 88, 11, TILE.BRICK).enemy('I', 86).enemy('K', 92).enemy('K', 96);
      L.gap(100, 112).fplat(101, 10, 2).fplat(105, 9, 2).fplat(109, 10, 2).coins(105, 7, 2);
      L.ground(112, 150).row(116, 8, 'xxxxx').row(117, 5, 'oho');
      L.enemy('J', 122).enemy('J', 130).fill(136, 9, 140, 11, TILE.BRICK).enemy('I', 138).row(143, 11, '^^');
      L.checkpoint(146);
      L.gap(150, 164).mplat(151, 8, 3, 0, 3, 3).mplat(157, 8, 3, 0, -3, 3).coins(155, 5, 2);
      L.ground(164, 230).stairs(170, 6, 1);
      L.fill(176, 6, 180, 11, TILE.BRICK).enemy('I', 178).enemy('K', 186).enemy('J', 194).enemy('K', 200);
      L.row(188, 7, '?x?x?');
      L.exit(218);
      return L.done();
    },
  },
  {
    name: 'Selva ao Entardecer', theme: 'sunset', music: 'sunset',
    build() {
      const L = new Builder(236, 14, {});
      L.ground(0, 24).start(3);
      L.enemy('J', 16).row(9, 8, '?!?');
      L.gap(24, 30).fplat(25, 10, 2).fplat(28, 9, 2);
      L.ground(30, 56).ground(38, 46, 4).enemy('I', 42).enemy('K', 50).enemy('K', 53).arc(31, 7, 5);
      L.gap(56, 62).row(56, 9, '------');
      L.ground(62, 90).row(66, 11, '^^^^').row(65, 8, '------').enemy('J', 78).enemy('J', 86);
      L.coins(65, 7, 6).row(72, 7, 'x?x');
      L.gap(90, 104).mplat(91, 10, 3, 4, 0, 3).mplat(98, 8, 3, 0, 2, 2.5).coins(99, 5, 3);
      L.ground(104, 140).checkpoint(107);
      L.fill(114, 9, 115, 11, TILE.BRICK).fill(122, 8, 123, 11, TILE.BRICK).fill(130, 9, 131, 11, TILE.BRICK);
      L.enemy('I', 122).enemy('K', 118).enemy('K', 126).enemy('J', 136);
      L.gap(140, 156).fplat(141, 10, 2).fplat(144, 9, 2).fplat(147, 8, 2).fplat(150, 9, 2).fplat(153, 10, 2).coins(147, 6, 2);
      L.ground(156, 190).enemy('J', 166).enemy('J', 172).enemy('I', 182).row(160, 8, 'x!x').row(170, 6, '?');
      L.checkpoint(186);
      L.gap(190, 196).row(190, 10, '------');
      L.ground(196, 236).stairs(200, 4, 1).fill(204, 8, 207, 11, TILE.BRICK).enemy('I', 205);
      L.enemy('K', 212).enemy('K', 216).enemy('J', 220);
      L.exit(228);
      return L.done();
    },
  },
  {
    name: 'Templo do Jaguar Rei', theme: 'temple', music: 'temple',
    build() {
      const L = new Builder(206, 14, {});
      L.ground(0, 206, 2, TILE.BRICK).fill(0, 0, 205, 1, TILE.BRICK).start(3);
      L.fill(0, 2, 0, 11, TILE.BRICK);
      L.fill(12, 2, 14, 6, TILE.BRICK).enemy('K', 10).enemy('K', 18).row(18, 8, '?x?');
      L.row(24, 11, '^^^^').row(24, 8, '----');
      L.fill(30, 9, 34, 11, TILE.BRICK).enemy('I', 32);
      L.gap(36, 44).fill(36, 0, 43, 1, TILE.BRICK).fplat(37, 10, 2).fplat(40, 9, 2).coins(40, 7, 2);
      L.fill(44, 2, 46, 5, TILE.BRICK).enemy('J', 52).enemy('K', 58).row(55, 8, 'x!x');
      L.checkpoint(62);
      L.gap(66, 80).fill(66, 0, 79, 1, TILE.BRICK).mplat(67, 10, 3, 4, 0, 3).mplat(74, 8, 3, 0, 2, 2.4).coins(75, 5, 3);
      L.row(84, 11, '^^').fill(88, 8, 92, 11, TILE.BRICK).enemy('I', 90).enemy('J', 98).enemy('K', 102);
      L.row(96, 7, '?x?x?');
      L.gap(106, 116).fill(106, 0, 115, 1, TILE.BRICK).fplat(107, 10, 2).fplat(110, 9, 2).fplat(113, 10, 2);
      L.enemy('I', 122).enemy('I', 128).enemy('J', 134).row(125, 8, 'oooo');
      L.fill(138, 11, 140, 11, TILE.SPIKE);
      L.row(137, 8, '-----');
      L.checkpoint(146).row(150, 8, '!');
      // arena do chefe
      L.fill(205, 2, 205, 11, TILE.BRICK);
      L.boss(190, 158, 205);
      return L.done();
    },
  },
];
