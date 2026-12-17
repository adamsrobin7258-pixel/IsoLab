import { mountPart, MOUNT_HOSTS } from '../../src/isoModel.js';
import { FIXTURE_FILES, loadFixture, snapIso, rect, round, chain, addPart, typesFor, KANAL, layoutIso } from './scenes.mjs';

// Parameter-Varianten je Bauteil: bekannte Eingaben, deren Ergebnis als Referenz gesichert wird
export const VARIANTS = {
  eckig: {
    straight: [{ len: 1 }, { len: 500 }, { len: 12000 }],
    elbow: [{ angle: 10 }, { angle: 30, gore: 1 }, { angle: 45, gore: 3 }, { angle: 90, gore: 2, Ri: 0 }, { angle: 90, gore: 5, Ri: 150 }, { angle: 120, gore: 4, Ri: 100 }, { angle: 90, turn: '+y' }, { angle: 90, turn: '-z' }],
    tee: [{ len: 800, bpos: 300 }, { len: 800, bpos: 400, w2: 200, h2: 150, Lb: 400 }, { len: 500, bpos: 100, Lb: 1000 }],
    reducer: [{ len: 500, w2: 200, h2: 150 }, { len: 500, w2: 200, h2: 150, ox: 50, oy: -40 }, { len: 800, w2: 600, h2: 500 }, { len: 300, w2: 400, h2: 300 }],
    torund: [{ len: 500, D2: 250 }, { len: 300, D2: 100 }],
    hose: [{}, { aa: 45, ab: 20, la: 800, lb: 300 }],
    kantung: [{ b: 30, dir: 'out' }, { b: 50, dir: 'in', ang: 45 }],
    cap: [{ holes: [{ id: 'h1', k: 'r', w: 100, h: 80, x: 0, y: 0 }] }, { holes: [{ id: 'h1', k: 'o', w: 120, h: 120, x: 50, y: -30 }] }],
  },
  rund: {
    straight: [{ len: 1 }, { len: 500 }, { len: 12000 }],
    elbow: [{ angle: 10 }, { angle: 45 }, { angle: 90, R: 300 }, { angle: 135, R: 250 }, { angle: 90, turn: '+y' }],
    tee: [{ len: 600, bpos: 300, Db: 100, Lb: 300 }, { len: 500, bpos: 100, Db: 200, Lb: 600 }],
    reducer: [{ len: 400, D2: 100 }, { len: 400, D2: 100, ecc: true }, { len: 300, D2: 400 }],
    torect: [{ len: 400, w2: 300, h2: 200 }],
    flat: [{ len: 300, ft: 40, fang: 0 }, { len: 300, ft: 60, fang: 90 }],
  },
};

/** Alle Referenzszenen als Liste { set, name, iso, kn }: echte Projekte, jedes Bauteil einzeln, Paare, Varianten, Stutzen. */
export function allScenes() {
  const out = [];
  const add = (set, name, iso, kn = KANAL) => out.push({ set, name: set + ' | ' + name, key: name, iso, kn });
  for (const f of FIXTURE_FILES) {
    const d = loadFixture(f); const kn = d.site?.kanal || KANAL;
    d.isos.forEach((iso, i) => add('fixtures', f + '#' + i + ' ' + iso.name, iso, kn));
  }
  const mk = (kind) => (kind === 'eckig' ? rect() : round());
  for (const kind of ['eckig', 'rund']) for (const t of typesFor(kind)) {
    if (t === 'stutzen') continue; // braucht ein Wirtsteil, siehe „mounts“
    const iso = mk(kind); chain(iso, [[t, {}]]); add('parts', kind + ':' + t, iso);
  }
  for (const kind of ['eckig', 'rund']) for (const t1 of typesFor(kind)) {
    if (t1 === 'stutzen') continue;
    const iso = mk(kind);
    const a = addPart(iso, t1, 'start');
    const lay = layoutIso(iso);
    for (const k of [...lay.ports.keys()].filter((q) => q.startsWith(a.id + ':'))) {
      const childKind = lay.ports.get(k).size.D != null ? 'rund' : 'eckig'; // Übergänge wechseln die Querschnittsform
      for (const t2 of typesFor(childKind)) {
        if (t2 === 'stutzen') continue;
        const iso2 = JSON.parse(JSON.stringify(iso)); addPart(iso2, t2, k);
        add('pairs', kind + ':' + t1 + '>' + t2 + '@' + k.split(':')[1], iso2);
      }
    }
  }
  for (const kind of ['eckig', 'rund']) for (const [t, list] of Object.entries(VARIANTS[kind])) for (const over of list) {
    const iso = mk(kind); chain(iso, [[t, over]]); add('variants', kind + ':' + t + JSON.stringify(over), iso);
  }
  for (const kind of ['eckig', 'rund']) for (const host of typesFor(kind).filter((t) => MOUNT_HOSTS.includes(t))) for (const ang of [0, 90, 180, 270]) for (const bang of [90, 45]) {
    const iso = mk(kind); const h = addPart(iso, host, 'start');
    const st = mountPart(iso, layoutIso(iso), { id: h.id, x: 150, ang, t: 0, bang });
    if (!st) continue;
    st.id = 'pS'; st.from = h.id + ':mS'; iso.parts.push(st);
    add('mounts', kind + ':' + host + ' Stutzen ang' + ang + ' bang' + bang, iso);
  }
  return out;
}

/** Schnappschüsse je Gruppe (für die Referenzdateien) */
export function buildSets() {
  const sets = {};
  for (const s of allScenes()) { (sets[s.set] = sets[s.set] || {})[s.key] = snapIso(s.iso, s.kn); }
  return sets;
}
