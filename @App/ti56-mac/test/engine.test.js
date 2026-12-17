// Tests des Rechenwerks: node test/engine.test.js
'use strict';
const path = require('path');
const { Engine, format } = require(path.join(__dirname, '..', 'Resources', 'engine.js'));

let failed = 0;
let count = 0;
function show(e) {
  const d = e.display();
  return d.mant + (d.exp ? ' ' + d.exp.trim() : '');
}
function check(name, got, want) {
  count++;
  if (got !== want) {
    failed++;
    console.log(`FAIL ${name}: erwartet ${JSON.stringify(want)}, erhalten ${JSON.stringify(got)}`);
  }
}
function calc(seq, want, setup) {
  const e = new Engine();
  if (setup) setup(e);
  e.keys(seq);
  check(seq, show(e), want);
  return e;
}

// Zahleneingabe und Anzeige
calc('1 2 3', '123.');
calc('1 . 5 +/−', '-1.5');
calc('1 2 EE 3', '12. 03');
calc('1 2 EE 3 +/−', '12. -03');
calc('1 2 EE 3 =', '1.2 04');
calc('1 2 EE 3 = INV EE', '12000.');
calc('2 ÷ 3 =', '0.666666667');
calc('1 ÷ 3 = 2nd Fix 2', '0.33');
calc('1 ÷ 3 = 2nd Fix 2 INV 2nd Fix', '0.333333333');
calc('9 9 9 9 9 9 9 9 9 9 × 1 0 =', '1. 11');
calc('9 9 9 9 9 9 9 9 9 9', '9999999999.');
calc('1 ÷ 7 = EE', '1.4285714 -01');
check('format 0', format(0, null, false).mant, '0.');
check('format 1e-12', JSON.stringify(format(1e-12, null, false)), JSON.stringify({ mant: '1.', exp: '-12' }));

// Algebra mit Vorrang (AOS)
calc('2 + 3 × 4 =', '14.');
calc('2 × 3 + 4 =', '10.');
calc('2 + 3 × 4 yˣ 2 =', '50.');
calc('( 2 + 3 ) × 4 =', '20.');
calc('2 × ( 3 + 4 ) =', '14.');
calc('2 × ( 3 + 4 × ( 1 + 1 ) ) =', '22.');
calc('2 + 3 × =', '11.');
calc('2 + × 3 =', '6.');
calc('5 − 8 =', '-3.');
calc('2 yˣ 1 0 =', '1024.');
calc('2 7 INV yˣ 3 =', '3.');
calc('0 . 1 + 0 . 2 =', '0.3');
calc('1 ÷ 0 =', '0.');
const div0 = new Engine().keys('1 ÷ 0 =');
check('1/0 Fehler', div0.err, true);
check('CE löscht Fehler', new Engine().keys('1 ÷ 0 = CE').err, false);
calc('9 EE 9 9 x²', '9.9999999 99');

// Funktionen
calc('2 √x', '1.414213562');
calc('4 1/x', '0.25');
calc('1 INV lnx', '2.718281828');
calc('1 0 0 2nd log', '2.');
calc('3 0 2nd sin', '0.5');
calc('1 8 0 2nd sin', '0.');
calc('9 0 2nd cos', '0.');
calc('4 5 2nd tan', '1.');
calc('1 INV 2nd tan', '45.');
calc('2nd Rad 2nd π 2nd sin', '0.');
calc('2nd Grd 1 0 0 2nd sin', '1.');
calc('2nd π', '3.141592654');
calc('5 2nd x!', '120.');
calc('7 . 7 5 INV 2nd Int', '0.75');
calc('7 . 7 5 +/− 2nd Int', '-7.');
calc('1 2 . 3 0 3 6 2nd D.MS', '12.51');
calc('1 2 . 5 1 INV 2nd D.MS', '12.3036');
// P→R: r = 2 in t, θ = 30° in x → y = 1, x in t = 1.732…
const pr = calc('2 x⇄t 3 0 2nd P→R', '1.');
check('P→R x', pr.keys('x⇄t') && show(pr), '1.732050808');
const rp = calc('3 x⇄t 4 INV 2nd P→R', '53.13010235');
check('R→P r', rp.keys('x⇄t') && show(rp), '5.');

// Speicher
calc('5 STO 3 CLR RCL 3', '5.');
calc('5 STO 3 2 SUM 3 RCL 3', '7.');
calc('5 STO 3 2 INV SUM 3 RCL 3', '3.');
calc('5 STO 3 2 2nd Prd 3 RCL 3', '10.');
calc('6 STO 3 2 INV 2nd Prd 3 RCL 3', '3.');
calc('5 STO 3 9 2nd Exc 3', '5.');
calc('5 STO 3 9 2nd Exc 3 RCL 3', '9.');
calc('5 STO 3 2nd CMs RCL 3', '0.');
calc('2 + 3 STO 1 × 4 =', '14.');

// Statistik
calc('2 2nd Σ+ 4 2nd Σ+ 4 2nd Σ+ 4 2nd Σ+ 5 2nd Σ+ 5 2nd Σ+ 7 2nd Σ+ 9 2nd Σ+ 2nd x̄', '5.');
calc('2 2nd Σ+ 4 2nd Σ+ 4 2nd Σ+ 4 2nd Σ+ 5 2nd Σ+ 5 2nd Σ+ 7 2nd Σ+ 9 2nd Σ+ 2nd σ', '2.138089935');
calc('2 2nd Σ+ 4 2nd Σ+ 9 2nd Σ+ 9 INV 2nd Σ+ 2nd x̄', '3.');

// Programmieren: Fakultät-Schleife 1·2·…·n mit Dsz
// 00 STO 0  02 1  03 STO 1  05 RCL 0  07 2nd Prd 1  09 2nd Dsz 0 5  12 RCL 1  14 R/S
function program(seq) {
  const e = new Engine();
  e.keys('LRN ' + seq + ' LRN RST');
  return e;
}
function run(e, before) {
  if (before) e.keys(before);
  e.keys('R/S');
  let guard = 0;
  while (e.running && guard++ < 100000) e.tick(1000);
  return e;
}
const fac = program('STO 0 1 STO 1 RCL 0 2nd Prd 1 2nd Dsz 0 5 RCL 1 R/S');
check('Programm Schritt 00', fac.prog[0], 32);
check('Programm Schritt 09 (Dsz)', fac.prog[9], 60);
run(fac, '6');
check('Programm 6!', show(fac), '720.');
run(fac.keys('RST'), '1 0');
check('Programm 10!', show(fac), '3628800.');

// Unterprogramm und Vergleich: Betrag über x≥t
// 00 SBR 1 0  03 R/S  04–09 Nop  10 STO 9 0 x⇄t RCL 9  16 x≥t 2 0  19 +/−  20 rtn
const sub = program('SBR 1 0 R/S 2nd Nop 2nd Nop 2nd Nop 2nd Nop 2nd Nop 2nd Nop STO 9 0 x⇄t RCL 9 2nd x≥t 2 0 +/− 2nd rtn');
check('Unterprogramm-Adresse', sub.prog[20], 66);
run(sub, '7 +/−');
check('SBR |−7|', show(sub), '7.');
run(sub.keys('RST'), '3');
check('SBR |3|', show(sub), '3.');

// Programm von Hand mit SBR starten
const hand = program('2nd Nop 2nd Nop 2nd Nop 2nd Nop 2nd Nop x² 2nd rtn');
hand.keys('4 SBR 0 5');
while (hand.running) hand.tick(100);
check('SBR von Hand', show(hand), '16.');

// LRN-Anzeige, Ins, Del, SST, BST
const ed = program('1 + 2 =');
ed.keys('LRN');
check('LRN-Anzeige', show(ed), '00 01');
ed.keys('SST');
check('LRN SST', show(ed), '01 75');
ed.keys('2nd Ins');
check('LRN Ins', show(ed), '01 46');
ed.keys('2nd Del');
check('LRN Del', show(ed), '01 75');
ed.keys('BST LRN');
check('Programm nach Bearbeitung', ed.prog.slice(0, 4).join(','), '1,75,2,85');
ed.keys('RST SST SST SST SST');
check('SST von Hand', show(ed), '3.');

// GTO von Hand, Schleife, Pause, Fehler hält an
const loop = program('1 SUM 5 RCL 5 x⇄t 5 x⇄t INV 2nd x≥t 0 0 R/S');
run(loop);
check('Schleife bis 5', show(loop), '5.');
const bad = program('1 ÷ 0 = 1 R/S');
run(bad);
check('Fehler hält Programm an', bad.running, false);
check('Fehler blinkt', bad.display().flash, true);

// Speichern und Laden
const s1 = new Engine().keys('4 2 STO 7 2nd Rad 2nd Fix 3');
s1.keys('LRN 1 + LRN');
const s2 = new Engine(JSON.parse(JSON.stringify(s1.save())));
check('geladen Speicher', s2.regs[7], 42);
check('geladen Programm', s2.prog.slice(0, 2).join(','), '1,75');
check('geladen Winkel', s2.angle, 'rad');
check('geladen Fix', s2.fix, 3);

console.log(failed ? `engine: ${failed} von ${count} Prüfungen FEHLGESCHLAGEN` : `engine: PASS (${count} Prüfungen)`);
process.exit(failed ? 1 : 0);
