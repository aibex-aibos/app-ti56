/*
 * TI-56 — Rechenwerk eines programmierbaren Rechners nach dem Vorbild des SR-56 (1976).
 * Algebraische Eingabe mit Vorrang (AOS), 9 Klammerebenen, 10 Speicher, t-Register,
 * 100 Programmschritte, absolute Sprungadressen, 2 Unterprogrammebenen.
 * Rein, ohne DOM: läuft im Browser (window.TI56Engine) und unter Node (module.exports).
 */
(function (root) {
  'use strict';

  // Tastenfeld [zeile][spalte] = [Haupttaste, Zweitfunktion]; Zeilen und Spalten ab 1 gezählt.
  const LAYOUT = [
    [['2nd', null], ['INV', null], ['lnx', 'log'], ['CE', 'π'], ['CLR', 'CMs']],
    [['LRN', 'Ins'], ['x⇄t', 'Del'], ['x²', 'sin'], ['√x', 'cos'], ['1/x', 'tan']],
    [['SST', 'Pause'], ['STO', 'Exc'], ['RCL', 'Prd'], ['SUM', 'Int'], ['yˣ', '|x|']],
    [['BST', 'Nop'], ['EE', 'Fix'], ['(', 'D.MS'], [')', 'P→R'], ['÷', 'x!']],
    [['GTO', 'x=t'], ['7', 'Deg'], ['8', 'Rad'], ['9', 'Grd'], ['×', 'x≥t']],
    [['SBR', 'rtn'], ['4', 'Σ+'], ['5', 'x̄'], ['6', 'σ'], ['−', 'Dsz']],
    [['RST', 'CSt'], ['1', 'CP'], ['2', null], ['3', null], ['+', null]],
    [['R/S', null], ['0', null], ['.', null], ['+/−', null], ['=', null]],
  ];

  // Tastencode wie bei TI üblich: Zeile·10 + Spalte; Zweitfunktion: Spalte + 5 (10 → 0); Ziffern 00–09.
  function codeOf(r, c, second) {
    const row = LAYOUT[r - 1];
    if (!row || !row[c - 1]) return null;
    const label = row[c - 1][second ? 1 : 0];
    if (label === null) return null;
    if (!second && /^\d$/.test(label)) return Number(label);
    return r * 10 + (second ? (c + 5) % 10 : c);
  }

  const NAME = {};   // code → Beschriftung
  const C = {};      // Beschriftung → code
  const POS = {};    // code → {r, c, second}
  for (let r = 1; r <= LAYOUT.length; r++) {
    for (let c = 1; c <= 5; c++) {
      for (const second of [false, true]) {
        const code = codeOf(r, c, second);
        if (code === null) continue;
        const label = LAYOUT[r - 1][c - 1][second ? 1 : 0];
        NAME[code] = label;
        C[label] = code;
        POS[code] = { r, c, second };
      }
    }
  }
  delete C['2nd'];
  delete NAME[11];

  const STEPS = 100;
  const REGS = 10;
  const MAX_PARENS = 9;
  const MAX_SUBS = 2;
  const MAX = 9.999999999e99;
  const NOP = C['Nop'];
  // Tasten, die nur das Programmieren steuern und nie in den Programmspeicher kommen
  const NOT_STORABLE = new Set([C['LRN'], C['SST'], C['BST'], C['Ins'], C['Del'], C['CP']]);

  const PREC = { '+': 1, '−': 1, '×': 2, '÷': 2, 'pow': 3, 'root': 3 };

  function round13(v) {
    return v === 0 ? 0 : Number(v.toPrecision(13));
  }
  function pad2(n) {
    return String(n).padStart(2, '0');
  }
  function clean(v) {
    return Math.abs(v) < 1e-12 ? 0 : v;
  }

  function apply(op, a, b) {
    switch (op) {
      case '+': return a + b;
      case '−': return a - b;
      case '×': return a * b;
      case '÷': return b === 0 ? NaN : a / b;
      case 'pow':
        if (a === 0 && b <= 0) return NaN;
        if (a < 0 && !Number.isInteger(b)) return NaN;
        return Math.pow(a, b);
      case 'root': {
        if (b === 0) return NaN;
        if (a < 0) {
          if (Number.isInteger(b) && Math.abs(b) % 2 === 1) return -Math.pow(-a, 1 / b);
          return NaN;
        }
        if (a === 0 && b < 0) return NaN;
        return Math.pow(a, 1 / b);
      }
    }
    return NaN;
  }

  // ---------- Anzeige ----------

  /** Zahl → {mant, exp}: mant mit Vorzeichen und Punkt, exp null oder 3 Zeichen (' 05', '-12'). */
  function format(x, fix, sci) {
    if (!isFinite(x)) x = x < 0 ? -MAX : MAX;
    const ax = Math.abs(x);
    const sign = x < 0 ? '-' : '';
    if (!sci && (ax === 0 || (ax >= 1e-9 && ax < 1e10))) {
      const s = fixed(ax, fix);
      if (s !== null) return { mant: sign + s, exp: null };
    }
    if (ax === 0) {
      const m = fix === null ? '0.' : '0.' + '0'.repeat(Math.min(fix, 7));
      return { mant: m, exp: ' 00' };
    }
    const nd = fix === null ? 7 : Math.min(fix, 7);
    let [m, e] = ax.toExponential(nd).split('e');
    let ex = Number(e);
    if (ex > 99) { m = '9.9999999'; ex = 99; }
    if (fix === null && m.includes('.')) m = m.replace(/0+$/, '');
    if (!m.includes('.')) m += '.';
    return { mant: sign + m, exp: (ex < 0 ? '-' : ' ') + pad2(Math.abs(ex)) };
  }

  function fixed(ax, fix) {
    if (ax === 0) return fix === null ? '0.' : '0.' + '0'.repeat(Math.min(fix, 9));
    const intDigits = ax < 1 ? 1 : Math.floor(Math.log10(ax)) + 1;
    const maxDec = 10 - intDigits;
    if (maxDec < 0) return null;
    const dec = fix === null ? maxDec : Math.min(fix, maxDec);
    let s = ax.toFixed(dec);
    if (s.replace('.', '').length > 10) return null;
    if (!s.includes('.')) s += '.';
    else if (fix === null) s = s.replace(/0+$/, '');
    if (fix === null && /^0\.0*$/.test(s) && ax !== 0) return null;
    return s;
  }

  // ---------- Rechner ----------

  class Engine {
    constructor(saved) {
      this.regs = new Array(REGS).fill(0);
      this.t = 0;
      this.prog = new Array(STEPS).fill(NOP);
      this.pc = 0;
      this.angle = 'deg';
      this.fix = null;
      this.stats = { n: 0, sx: 0, sxx: 0 };
      this.clearAll();
      this.lrn = false;
      this.running = false;
      this.inProg = false;
      this.subs = [];
      this.pauseUntil = 0;
      this.second = false;
      if (saved) this.load(saved);
    }

    clearAll() {
      this.x = 0;
      this.entry = null;
      this.pend = [];
      this.afterOp = false;
      this.inv = false;
      this.pendingOp = null;
      this.err = false;
      this.sci = false;
    }

    // ----- Zustand sichern -----

    save() {
      return {
        v: 1, regs: this.regs.slice(), t: this.t, prog: this.prog.slice(), pc: this.pc,
        angle: this.angle, fix: this.fix, stats: Object.assign({}, this.stats),
      };
    }

    load(s) {
      if (!s || s.v !== 1) return;
      const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
      if (Array.isArray(s.regs)) for (let i = 0; i < REGS; i++) this.regs[i] = num(s.regs[i]);
      this.t = num(s.t);
      if (Array.isArray(s.prog)) {
        for (let i = 0; i < STEPS; i++) {
          const c = s.prog[i];
          this.prog[i] = Number.isInteger(c) && (NAME[c] !== undefined) && !NOT_STORABLE.has(c) ? c : NOP;
        }
      }
      if (Number.isInteger(s.pc) && s.pc >= 0 && s.pc < STEPS) this.pc = s.pc;
      if (['deg', 'rad', 'grd'].includes(s.angle)) this.angle = s.angle;
      if (s.fix === null || (Number.isInteger(s.fix) && s.fix >= 0 && s.fix <= 9)) this.fix = s.fix;
      if (s.stats) this.stats = { n: num(s.stats.n), sx: num(s.stats.sx), sxx: num(s.stats.sxx) };
    }

    // ----- Zahleneingabe -----

    startEntry() {
      this.entry = { m: '', neg: false, e: null, eneg: false };
      this.afterOp = false;
    }

    entryValue() {
      const en = this.entry;
      let s = (en.neg ? '-' : '') + (en.m === '' || en.m === '.' ? '0' : en.m);
      if (en.e !== null) s += 'e' + (en.eneg ? '-' : '') + (en.e || '0');
      return Number(s);
    }

    fin() {
      if (!this.entry) return;
      const v = this.entryValue();
      this.entry = null;
      this.setX(v);
    }

    digit(d) {
      if (!this.entry) this.startEntry();
      const en = this.entry;
      if (en.e !== null) {
        en.e = (en.e + d).slice(-2);
        return;
      }
      if ((en.m.match(/\d/g) || []).length >= 10) return;
      if (en.m === '0') en.m = String(d);
      else en.m += String(d);
    }

    point() {
      if (!this.entry) this.startEntry();
      const en = this.entry;
      if (en.e !== null || en.m.includes('.')) return;
      en.m = (en.m || '0') + '.';
    }

    ee() {
      this.sci = true;
      if (!this.entry) {
        const x = this.x;
        this.startEntry();
        if (x !== 0) {
          let [m, e] = Math.abs(x).toExponential(7).split('e');
          m = m.replace(/0+$/, '').replace(/\.$/, '');
          this.entry.m = m;
          this.entry.neg = x < 0;
          this.entry.e = pad2(Math.abs(Number(e)));
          this.entry.eneg = Number(e) < 0;
          return;
        }
        this.entry.m = '0';
      }
      if (this.entry.e === null) this.entry.e = '00';
    }

    // ----- Ergebnisse -----

    error() {
      this.err = true;
    }

    setX(v) {
      if (Number.isNaN(v)) { this.error(); return; }
      if (!isFinite(v) || Math.abs(v) > MAX) {
        this.error();
        this.x = v < 0 ? -MAX : MAX;
        return;
      }
      v = round13(v);
      if (Math.abs(v) < 1e-99) v = 0;
      if (Math.abs(v) > MAX) { this.error(); v = v < 0 ? -MAX : MAX; }
      this.x = v;
    }

    unary(f) {
      this.fin();
      this.setX(f(this.x));
      this.afterOp = false;
    }

    toRad(v) {
      return this.angle === 'deg' ? (v * Math.PI) / 180 : this.angle === 'grd' ? (v * Math.PI) / 200 : v;
    }
    fromRad(v) {
      return this.angle === 'deg' ? (v * 180) / Math.PI : this.angle === 'grd' ? (v * 200) / Math.PI : v;
    }
    // Winkel vor dem Umrechnen auf eine Periode bringen, damit sin 180° genau 0 ergibt
    reduceAngle(v) {
      const full = this.angle === 'deg' ? 360 : this.angle === 'grd' ? 400 : 2 * Math.PI;
      if (this.angle === 'rad') return v;
      return v % full;
    }

    trig(fn, inv) {
      this.unary((x) => {
        if (!inv) {
          const a = this.toRad(this.reduceAngle(x));
          const s = clean(Math.sin(a));
          const c = clean(Math.cos(a));
          if (fn === 'sin') return s;
          if (fn === 'cos') return c;
          return c === 0 ? NaN : clean(s / c);
        }
        if (fn !== 'tan' && Math.abs(x) > 1) return NaN;
        const r = fn === 'sin' ? Math.asin(x) : fn === 'cos' ? Math.acos(x) : Math.atan(x);
        return this.fromRad(r);
      });
    }

    // ----- Algebra (AOS) -----

    binop(op) {
      this.fin();
      if (this.afterOp) {
        const top = this.pend[this.pend.length - 1];
        if (top && top !== '(') {
          this.pend.pop();
          this.x = top.v;
        }
      }
      this.reduce(PREC[op]);
      this.pend.push({ v: this.x, op });
      this.afterOp = true;
    }

    reduce(minPrec) {
      while (this.pend.length) {
        const top = this.pend[this.pend.length - 1];
        if (top === '(' || PREC[top.op] < minPrec) break;
        this.pend.pop();
        this.setX(apply(top.op, top.v, this.x));
      }
    }

    openParen() {
      this.fin();
      if (this.pend.filter((p) => p === '(').length >= MAX_PARENS) { this.error(); return; }
      this.pend.push('(');
      this.afterOp = false;
    }

    closeParen() {
      this.fin();
      this.reduce(0);
      if (this.pend[this.pend.length - 1] === '(') this.pend.pop();
      this.afterOp = false;
    }

    equals() {
      this.fin();
      // „2 + =“ rechnet 2 + 2 (offene Operation mit x als zweitem Operanden)
      for (;;) {
        this.reduce(0);
        if (this.pend.length && this.pend[this.pend.length - 1] === '(') { this.pend.pop(); continue; }
        break;
      }
      this.pend = [];
      this.afterOp = false;
    }

    parens() {
      return this.pend.filter((p) => p === '(').length;
    }

    // ----- Speicher und Statistik -----

    finishPending(p) {
      const n = Number(p.digits);
      switch (p.kind) {
        case 'STO': this.regs[n] = this.x; break;
        case 'RCL': this.x = this.regs[n]; break;
        case 'SUM': this.memOp(n, p.inv ? this.regs[n] - this.x : this.regs[n] + this.x); break;
        case 'Prd':
          if (p.inv && this.x === 0) { this.error(); break; }
          this.memOp(n, p.inv ? this.regs[n] / this.x : this.regs[n] * this.x);
          break;
        case 'Exc': { const r = this.regs[n]; this.regs[n] = this.x; this.x = r; break; }
        case 'Fix': this.fix = n; break;
        case 'GTO': this.pc = n; break;
        case 'SBR':
          if (this.inProg) {
            if (this.subs.length >= MAX_SUBS) { this.error(); break; }
            this.subs.push(this.pc);
            this.pc = n;
          } else {
            this.subs = [];
            this.pc = n;
            this.running = true;
          }
          break;
        case 'x=t': if (this.inProg && ((this.x === this.t) !== p.inv)) this.pc = n; break;
        case 'x≥t': if (this.inProg && ((this.x >= this.t) !== p.inv)) this.pc = n; break;
        case 'Dsz': {
          let r = this.regs[0];
          r = r >= 1 ? r - 1 : r <= -1 ? r + 1 : 0;
          this.regs[0] = round13(r);
          if (this.inProg && ((r !== 0) !== p.inv)) this.pc = n;
          break;
        }
      }
    }

    memOp(n, v) {
      if (!isFinite(v) || Math.abs(v) > MAX) { this.error(); v = v < 0 ? -MAX : MAX; }
      this.regs[n] = round13(v);
    }

    // ----- Ausführung eines Tastencodes (von Hand oder aus dem Programm) -----

    exec(code) {
      if (this.pendingOp) {
        if (code >= 0 && code <= 9) {
          const p = this.pendingOp;
          p.digits += String(code);
          if (p.digits.length >= p.need) {
            this.pendingOp = null;
            this.finishPending(p);
          }
          return;
        }
        this.pendingOp = null; // abgebrochen; die Taste wirkt normal
      }
      if (code === C['INV']) { this.inv = !this.inv; return; }
      const inv = this.inv;
      this.inv = false;

      if (code >= 0 && code <= 9) { this.digit(code); return; }

      const need = (kind, digits) => {
        this.fin();
        this.afterOp = false;
        this.pendingOp = { kind, need: digits, digits: '', inv };
      };

      switch (NAME[code]) {
        case '.': this.point(); break;
        case 'EE': if (inv) { this.fin(); this.sci = false; } else this.ee(); break;
        case '+/−':
          if (this.entry) {
            if (this.entry.e !== null) this.entry.eneg = !this.entry.eneg;
            else this.entry.neg = !this.entry.neg;
          } else this.x = this.x === 0 ? 0 : -this.x;
          break;
        case 'CE': this.entry = null; this.x = 0; this.err = false; break;
        case 'CLR': this.clearAll(); break;

        case '+': case '−': case '×': case '÷': this.binop(NAME[code]); break;
        case 'yˣ': this.binop(inv ? 'root' : 'pow'); break;
        case '(': this.openParen(); break;
        case ')': this.closeParen(); break;
        case '=': this.equals(); break;

        case 'lnx': this.unary((x) => (inv ? Math.exp(x) : x > 0 ? Math.log(x) : NaN)); break;
        case 'log': this.unary((x) => (inv ? Math.pow(10, x) : x > 0 ? Math.log10(x) : NaN)); break;
        case 'x²': this.unary((x) => x * x); break;
        case '√x': this.unary((x) => (x < 0 ? NaN : Math.sqrt(x))); break;
        case '1/x': this.unary((x) => (x === 0 ? NaN : 1 / x)); break;
        case 'sin': case 'cos': case 'tan': this.trig(NAME[code], inv); break;
        case 'π': this.fin(); this.x = round13(Math.PI); this.afterOp = false; break;
        case 'Int': this.unary((x) => (inv ? x - Math.trunc(x) : Math.trunc(x))); break;
        case '|x|': this.unary((x) => Math.abs(x)); break;
        case 'x!':
          this.unary((x) => {
            if (!Number.isInteger(x) || x < 0 || x > 69) return NaN;
            let f = 1;
            for (let i = 2; i <= x; i++) f *= i;
            return f;
          });
          break;
        case 'D.MS': this.unary((x) => (inv ? toDms(x) : fromDms(x))); break;
        case 'P→R': this.polar(inv); break;
        case 'x⇄t': { this.fin(); const t = this.t; this.t = this.x; this.x = t; this.afterOp = false; break; }

        case 'Deg': this.angle = 'deg'; break;
        case 'Rad': this.angle = 'rad'; break;
        case 'Grd': this.angle = 'grd'; break;
        case 'Fix': if (inv) this.fix = null; else need('Fix', 1); break;

        case 'STO': need('STO', 1); break;
        case 'RCL': need('RCL', 1); break;
        case 'SUM': need('SUM', 1); break;
        case 'Prd': need('Prd', 1); break;
        case 'Exc': need('Exc', 1); break;
        case 'CMs': this.regs.fill(0); this.stats = { n: 0, sx: 0, sxx: 0 }; break;

        case 'Σ+': {
          this.fin();
          const s = this.stats;
          const k = inv ? -1 : 1;
          s.n = round13(s.n + k);
          s.sx = round13(s.sx + k * this.x);
          s.sxx = round13(s.sxx + k * this.x * this.x);
          this.x = s.n;
          this.afterOp = false;
          break;
        }
        case 'x̄': this.fin(); this.setX(this.stats.n === 0 ? NaN : this.stats.sx / this.stats.n); break;
        case 'σ': {
          this.fin();
          const { n, sx, sxx } = this.stats;
          this.setX(n < 2 ? NaN : Math.sqrt(Math.max(0, (sxx - (sx * sx) / n) / (n - 1))));
          break;
        }
        case 'CSt': this.stats = { n: 0, sx: 0, sxx: 0 }; break;

        case 'GTO': need('GTO', 2); break;
        case 'SBR': need('SBR', 2); break;
        case 'x=t': need('x=t', 2); break;
        case 'x≥t': need('x≥t', 2); break;
        case 'Dsz': need('Dsz', 2); break;
        case 'rtn':
          if (this.inProg) {
            if (this.subs.length) this.pc = this.subs.pop();
            else this.stop();
          }
          break;
        case 'RST': this.pc = 0; this.subs = []; break;
        case 'R/S':
          if (this.inProg) this.stop();
          else { this.fin(); this.running = true; }
          break;
        case 'Pause': if (this.running) this.pauseUntil = Date.now() + 700; break;
        case 'Nop': break;
        default: break;
      }
    }

    polar(inv) {
      this.fin();
      if (!inv) {
        const r = this.t;
        const a = this.toRad(this.reduceAngle(this.x));
        const px = clean(Math.cos(a)) * r;
        const py = clean(Math.sin(a)) * r;
        this.setX(py);
        this.t = round13(px);
      } else {
        const px = this.t;
        const py = this.x;
        this.setX(this.fromRad(Math.atan2(py, px)));
        this.t = round13(Math.hypot(px, py));
      }
      this.afterOp = false;
    }

    // ----- Programm -----

    stop() {
      this.running = false;
      this.pauseUntil = 0;
      this.pendingOp = null;
      this.fin();
    }

    step() {
      if (this.pc >= STEPS) { this.pc = 0; this.stop(); return; }
      const code = this.prog[this.pc];
      this.pc++;
      this.inProg = true;
      try {
        this.exec(code);
      } finally {
        this.inProg = false;
      }
      if (this.err && this.running) this.stop();
    }

    /** Läuft höchstens `budget` Schritte; hält bei Pause an. */
    tick(budget) {
      let n = 0;
      while (this.running && n < budget) {
        if (this.pauseUntil) {
          if (Date.now() < this.pauseUntil) break;
          this.pauseUntil = 0;
        }
        this.step();
        n++;
      }
      return n;
    }

    learn(code) {
      switch (code) {
        case C['LRN']: this.lrn = false; return;
        case C['SST']: this.pc = (this.pc + 1) % STEPS; return;
        case C['BST']: this.pc = (this.pc + STEPS - 1) % STEPS; return;
        case C['Ins']:
          this.prog.splice(this.pc, 0, NOP);
          this.prog.length = STEPS;
          return;
        case C['Del']:
          this.prog.splice(this.pc, 1);
          this.prog.push(NOP);
          return;
      }
      if (NOT_STORABLE.has(code)) return;
      this.prog[this.pc] = code;
      this.pc = (this.pc + 1) % STEPS;
    }

    clearProgram() {
      this.prog.fill(NOP);
      this.pc = 0;
      this.subs = [];
    }

    /** Taste aus dem Tastenfeld (Zeile, Spalte ab 1). */
    press(r, c) {
      if (this.running) {
        if (codeOf(r, c, false) === C['R/S']) this.stop();
        return;
      }
      if (r === 1 && c === 1) { this.second = !this.second; return; }
      const code = codeOf(r, c, this.second);
      this.second = false;
      if (code === null) return;
      if (this.lrn) { this.learn(code); return; }
      switch (code) {
        case C['LRN']: this.fin(); this.pendingOp = null; this.inv = false; this.lrn = true; return;
        case C['SST']: this.step(); return;
        case C['BST']: this.pc = Math.max(0, this.pc - 1); return;
        case C['CP']: this.clearProgram(); return;
        case C['Ins']: case C['Del']: return;
      }
      this.exec(code);
    }

    /** Tastenfolge aus Beschriftungen, z. B. "2nd sin" oder "sin", "STO 1" (für Tests und Beispiele). */
    keys(seq) {
      for (const tok of seq.trim().split(/\s+/)) {
        if (tok === '2nd') continue; // die Zweitfunktion ergibt sich aus dem Namen
        let p = null;
        for (const code of Object.keys(POS)) {
          if (NAME[code] === tok) { p = POS[code]; break; }
        }
        if (!p) throw new Error('unbekannte Taste: ' + tok);
        if (p.second) this.press(1, 1);
        this.press(p.r, p.c);
      }
      return this;
    }

    // ----- Anzeige -----

    display() {
      if (this.lrn) {
        return { mant: pad2(this.pc), exp: ' ' + pad2(this.prog[this.pc]), flash: false };
      }
      if (this.entry) {
        const en = this.entry;
        let m = en.m === '' ? '0' : en.m;
        if (m.startsWith('.')) m = '0' + m;
        if (!m.includes('.')) m += '.';
        return {
          mant: (en.neg ? '-' : '') + m,
          exp: en.e !== null ? (en.eneg ? '-' : ' ') + en.e.padStart(2, '0') : null,
          flash: this.err,
        };
      }
      const f = format(this.x, this.fix, this.sci);
      f.flash = this.err;
      return f;
    }

    /** Anzeigewert als Text zum Kopieren. */
    valueText() {
      const v = this.entry ? this.entryValue() : this.x;
      return String(Number(v.toPrecision(10)));
    }

    status() {
      return {
        second: this.second, inv: this.inv, lrn: this.lrn, running: this.running,
        angle: this.angle, fix: this.fix, parens: this.parens(),
        pending: this.pendingOp ? this.pendingOp.kind : null,
        paused: this.pauseUntil > Date.now(),
      };
    }

    listing() {
      return this.prog.map((code, i) => ({ step: i, code, name: NAME[code] ?? '?' }));
    }
  }

  function fromDms(x) {
    const s = x < 0 ? -1 : 1;
    const a = Math.abs(x);
    const d = Math.trunc(a);
    const mmss = round13((a - d) * 100);
    const m = Math.trunc(mmss + 1e-9);
    const sec = round13((mmss - m) * 100);
    return s * (d + m / 60 + sec / 3600);
  }

  function toDms(x) {
    const s = x < 0 ? -1 : 1;
    const a = Math.abs(x);
    let d = Math.trunc(a);
    const mf = round13((a - d) * 60);
    let m = Math.trunc(mf + 1e-9);
    let sec = round13((mf - m) * 60);
    if (sec >= 59.9999999) { sec = 0; m += 1; }
    if (m >= 60) { m -= 60; d += 1; }
    return s * (d + m / 100 + sec / 10000);
  }

  const api = { Engine, LAYOUT, NAME, C, POS, codeOf, format, STEPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TI56Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
