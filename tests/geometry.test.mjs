// Bauteilgeometrie gegen unabhängig berechnete Sollwerte (Formeln, nicht aus dem Programm abgeschrieben).
import test from 'node:test';
import assert from 'node:assert/strict';
import { rect, round, chain, addPart, layoutIso, setKanalCtx, KANAL, mountPart, vlen, vsub, vdot } from './lib/scenes.mjs';

setKanalCtx(KANAL);
const near = (a, b, tol = 0.01, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} erwartet ${b}, ist ${a}`);
const vnear = (a, b, tol = 0.01, msg = '') => a.forEach((x, i) => near(x, b[i], tol, `${msg}[${i}]`));
const exit = (iso, no = 1, key = 'a') => layoutIso(iso).entries.find((e) => e.no === no).ports[key];
const rad = (g) => (g * Math.PI) / 180;

test('gerader Kanal eckig: Austritt = Anfang + Länge · Richtung, Querschnitt unverändert', () => {
  for (const len of [1, 250, 3333, 12000]) {
    const a = exit(chain(rect(400, 300), [['straight', { len }]]));
    vnear(a.p, [len, 0, 0]); vnear(a.d, [1, 0, 0]); assert.deepEqual(a.size, { w: 400, h: 300 });
  }
});
test('gerades Rohr rund: Austritt und Durchmesser', () => {
  const a = exit(chain(round(250), [['straight', { len: 777 }]]));
  vnear(a.p, [777, 0, 0]); assert.deepEqual(a.size, { D: 250 });
});

test('Rohrbogen rund: Austritt auf dem Kreisbogen mit Mittellinienradius R', () => {
  for (const [angle, R] of [[10, 300], [45, 300], [90, 300], [90, 450], [135, 250], [180, 200]]) {
    const iso = chain(round(200), [['elbow', { angle, R, turn: '+z' }]]);
    const a = exit(iso);
    vnear(a.p, [R * Math.sin(rad(angle)), 0, R * (1 - Math.cos(rad(angle)))], 0.02, `Bogen ${angle}°/R${R} Lage`);
    vnear(a.d, [Math.cos(rad(angle)), 0, Math.sin(rad(angle))], 1e-6, `Bogen ${angle}°/R${R} Richtung`);
    // alle Zwischenpunkte haben Abstand R vom Mittelpunkt (0,0,R)
    for (const f of layoutIso(iso).entries[0].frames) near(Math.hypot(f.p[0], f.p[2] - R), R, 0.02, 'Zwischenpunkt auf Kreis');
  }
});
test('Rohrbogen: Abbiegerichtung +y, -z', () => {
  const a = exit(chain(round(200), [['elbow', { angle: 90, R: 300, turn: '+y' }]])); vnear(a.p, [300, 300, 0]); vnear(a.d, [0, 1, 0]);
  const b = exit(chain(round(200), [['elbow', { angle: 90, R: 300, turn: '-z' }]])); vnear(b.p, [300, 0, -300]); vnear(b.d, [0, 0, -1]);
});

test('Kanalbogen eckig (Gehrung): Mittellinienradius = Ri + halbe Kanalmaß in Biegeebene', () => {
  // Biegung zur Hochachse (+z): Maß in der Biegeebene = Höhe; Biegung zur Seite (+y): Breite
  for (const [angle, Ri, gore] of [[90, 150, 2], [90, 0, 2], [45, 100, 3], [120, 100, 4], [30, 50, 1]]) {
    const z = exit(chain(rect(400, 300), [['elbow', { angle, Ri, gore, turn: '+z' }]])), Rz = Ri + 150;
    vnear(z.p, [Rz * Math.sin(rad(angle)), 0, Rz * (1 - Math.cos(rad(angle)))], 0.02, `+z ${angle}° Ri${Ri} g${gore}`);
    vnear(z.d, [Math.cos(rad(angle)), 0, Math.sin(rad(angle))], 1e-6);
    const y = exit(chain(rect(400, 300), [['elbow', { angle, Ri, gore, turn: '+y' }]])), Ry = Ri + 200;
    vnear(y.p, [Ry * Math.sin(rad(angle)), Ry * (1 - Math.cos(rad(angle))), 0], 0.02, `+y ${angle}° Ri${Ri} g${gore}`);
  }
});
test('Kanalbogen eckig: Gehrungsstücke – Tangentenlängen und Knickwinkel', () => {
  const angle = 90, gore = 2, Ri = 150, R = Ri + 150;
  const fr = layoutIso(chain(rect(400, 300), [['elbow', { angle, Ri, gore, turn: '+z' }]])).entries[0].frames;
  assert.equal(fr.length, gore + 2, 'Anzahl Stützstellen = Gehrungen + 2');
  const t = R * Math.tan(rad(angle / (2 * gore)));
  near(vlen(vsub(fr[1].p, fr[0].p)), t, 0.02, 'Anfangsstück');
  near(vlen(vsub(fr[2].p, fr[1].p)), 2 * t, 0.02, 'Mittelstück');
  near(vlen(vsub(fr[3].p, fr[2].p)), t, 0.02, 'Endstück');
  // Richtung dreht je Gehrung um angle/gore
  near(Math.acos(Math.min(1, vdot(fr[0].d, fr[3].d))) * 180 / Math.PI, 90, 1e-6, 'Gesamtwinkel');
});

test('Übergang eckig→eckig: Länge, neues Maß, Versatz ox (entlang Seitenachse) / oy (entlang Hochachse)', () => {
  const a = exit(chain(rect(400, 300), [['reducer', { len: 500, w2: 200, h2: 150, ox: 0, oy: 0 }]]));
  vnear(a.p, [500, 0, 0]); assert.deepEqual(a.size, { w: 200, h: 150 });
  const b = exit(chain(rect(400, 300), [['reducer', { len: 500, w2: 200, h2: 150, ox: 50, oy: -40 }]]));
  vnear(b.p, [500, -50, -40], 0.01, 'Versatz'); // Seitenachse s = d × u = −y
});
test('Übergang rund→rund: konzentrisch und exzentrisch (obere Mantellinie bündig)', () => {
  const c = exit(chain(round(200), [['reducer', { len: 400, D2: 100, ecc: false }]])); vnear(c.p, [400, 0, 0]); assert.deepEqual(c.size, { D: 100 });
  const x = exit(chain(round(200), [['reducer', { len: 400, D2: 100, ecc: true }]])); near(Math.abs(x.p[2]), (200 - 100) / 2, 0.01, 'Achsversatz (D−D2)/2');
  // Mantellinie auf der Versatzseite bleibt gerade: Abstand der Mantellinie zur Eintrittsachse ist am Ein- und Austritt gleich
  near(x.p[2] + 100 / 2, 200 / 2, 0.01, 'bündige Mantellinie');
});
test('Übergang eckig→rund / rund→eckig: Austrittsform und -maß', () => {
  const r = exit(chain(rect(400, 300), [['torund', { len: 500, D2: 250 }]])); assert.deepEqual(r.size, { D: 250 }); vnear(r.p, [500, 0, 0]);
  const q = exit(chain(round(200), [['torect', { len: 400, w2: 300, h2: 200 }]])); assert.deepEqual(q.size, { w: 300, h: 200 }); vnear(q.p, [400, 0, 0]);
});

test('T-Stück eckig: Abzweig mittig bei bpos, Länge Lb gemessen ab Kanaloberfläche', () => {
  const iso = chain(rect(400, 300), [['tee', { len: 800, bpos: 300, w2: 200, h2: 150, Lb: 400, turn: '+z' }]]);
  const e = layoutIso(iso).entries[0];
  vnear(e.ports.a.p, [800, 0, 0]); vnear(e.ports.b.p, [300, 0, 150 + 400], 0.01, 'Abzweigende');
  vnear(e.ports.b.d, [0, 0, 1]); assert.deepEqual(e.ports.b.size, { w: 200, h: 150 });
});
test('T-Stück rund: Abzweiglänge Lb gemessen ab Hauptachse', () => {
  const e = layoutIso(chain(round(200), [['tee', { len: 600, bpos: 300, Db: 100, Lb: 300, turn: '+z' }]])).entries[0];
  vnear(e.ports.a.p, [600, 0, 0]); vnear(e.ports.b.p, [300, 0, 300]); assert.deepEqual(e.ports.b.size, { D: 100 });
});
test('T-Stück: Abzweig steht auch am gedrehten Kanal rechtwinklig (Regression Phase B)', () => {
  // Kanal wurde um 60° um die Längsachse gedreht, Abzweig zeigt in Weltrichtung +z: u des Abzweigs muss senkrecht zu d bleiben
  const iso = chain(rect(475, 1085), [['elbow', { angle: 60, gore: 5, Ri: 15, turn: '+z' }], ['tee', { len: 2500, bpos: 800, w2: 100, h2: 540, Lb: 800, turn: '+y' }]]);
  const t = layoutIso(iso).entries[1];
  const turn2 = chain(rect(400, 300), [['straight', { len: 300 }], ['tee', { len: 800, bpos: 300, w2: 100, h2: 100, Lb: 400, turn: '+y' }]]);
  assert.ok(Math.abs(vdot(t.ports.b.d, t.ports.b.u)) < 1e-6, 'd ⟂ u am Abzweig');
  assert.ok(turn2);
});

test('Hosenstück: spiegelsymmetrisch bei gleichen Ästen, Astlänge und Astwinkel stimmen', () => {
  const e = layoutIso(chain(rect(400, 300), [['hose', { len: 200, aa: 30, ab: 30, la: 500, lb: 500 }]])).entries[0];
  const a = e.ports.a, b = e.ports.b;
  near(a.p[0], b.p[0], 0.01); near(a.p[2], -b.p[2], 0.01, 'Spiegelung an der Achse'); near(a.d[2], -b.d[2], 1e-9);
  near(a.d[2], Math.sin(rad(30)), 1e-6, 'Astwinkel');
  for (const k of ['a', 'b']) near(vlen(vsub(e.hose[k].p1, e.hose[k].p0)), 500, 0.02, 'Astlänge ' + k);
});

test('Enddeckel: Ausschnitt ist ein Anschluss an der Endfläche, Lage ab Mitte', () => {
  const e = layoutIso(chain(rect(400, 300), [['cap', { holes: [{ id: 'h1', k: 'r', w: 100, h: 80, x: 0, y: 0 }] }]])).entries[0];
  vnear(e.ports.hh1.p, [0, 0, 0]); assert.deepEqual(e.ports.hh1.size, { w: 100, h: 80 }); vnear(e.ports.hh1.d, [1, 0, 0]);
});

test('Stutzen senkrecht auf der Kanaloberseite: Fußpunkt auf der Fläche, Länge l entlang der Flächennormalen', () => {
  const iso = chain(rect(400, 300), [['straight', { len: 1000 }]]);
  const st = mountPart(iso, layoutIso(iso), { id: iso.parts[0].id, x: 250, ang: 0, t: 0, bang: 90 });
  st.id = 'pS'; st.from = iso.parts[0].id + ':mS'; st.l = 150; iso.parts.push(st);
  const e = layoutIso(iso).entries.find((x) => x.part.id === 'pS');
  vnear(e.pin.p, [250, 0, 150], 0.01, 'Fußpunkt (Oberseite z = h/2)'); vnear(e.pin.d, [0, 0, 1]);
  vnear(e.frames[1].p, [250, 0, 300], 0.01, 'Stutzenende');
});
test('Stutzen am Rohr: Fußpunkt auf dem Mantel (Abstand R von der Achse)', () => {
  for (const ang of [0, 90, 180, 270]) {
    const iso = chain(round(300), [['straight', { len: 1000 }]]);
    const st = mountPart(iso, layoutIso(iso), { id: iso.parts[0].id, x: 400, ang, t: 0, bang: 90 }); st.id = 'pS'; st.from = iso.parts[0].id + ':mS'; iso.parts.push(st);
    const e = layoutIso(iso).entries.find((x) => x.part.id === 'pS');
    near(Math.hypot(e.pin.p[1], e.pin.p[2]), 150, 0.05, `Abstand zur Rohrachse (ang ${ang})`); near(e.pin.p[0], 400, 0.01);
    near(vdot(e.pin.d, [e.pin.p[0] - 400, e.pin.p[1], e.pin.p[2]]) / 150, 1, 0.001, 'Stutzen steht radial');
  }
});
