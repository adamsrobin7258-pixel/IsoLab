// Ungültige und extreme Eingaben je Bauteil: [Bauteil, Überschreibung, erwartet Fehlermeldung der Prüfung (true/false/undefined=egal)]
export const BAD = {
  eckig: {
    straight: [[{ len: 0 }, true], [{ len: -500 }, true], [{ len: NaN }, true], [{ len: '' }, true], [{ len: undefined }, true], [{ len: 1e7 }, undefined], [{ len: 0.001 }, undefined]],
    elbow: [[{ angle: 0 }, true], [{ angle: -45 }, true], [{ angle: 181 }, true], [{ angle: 360 }, true], [{ angle: NaN }, true], [{ angle: 90, Ri: -10 }, undefined], [{ angle: 90, gore: 0 }, undefined], [{ angle: 90, gore: 500 }, undefined], [{ angle: 90, Ri: 1e6 }, undefined]],
    tee: [[{ len: 0 }, true], [{ len: 800, bpos: -50 }, true], [{ len: 800, bpos: 5000 }, true], [{ len: 800, Lb: 0 }, true], [{ len: 800, w2: 0 }, true], [{ len: 800, w2: 5000, h2: 5000 }, undefined]],
    reducer: [[{ len: 0 }, true], [{ len: 500, w2: 0 }, true], [{ len: 500, h2: -5 }, true], [{ len: 500, w2: 400, h2: 300 }, undefined], [{ len: 500, ox: 1e5 }, undefined], [{ len: 500, w2: 1e6, h2: 1e6 }, undefined]],
    torund: [[{ len: 0 }, true], [{ len: 500, D2: 0 }, true], [{ len: 500, D2: -3 }, true]],
    hose: [[{ len: 0 }, true], [{ aa: 0 }, undefined], [{ aa: 89 }, true], [{ aa: 120 }, true], [{ la: 0 }, true], [{ wa: 5000, ha: 5000 }, true]],
    kantung: [[{ b: 0 }, 'warn'], [{ b: -5 }, 'warn'], [{ b: 1e5 }, undefined], [{ ang: 0 }, undefined], [{ ang: 180 }, undefined]],
    cap: [[{ holes: [{ id: 'h1', k: 'r', w: 0, h: 0, x: 0, y: 0 }] }, true], [{ holes: [{ id: 'h1', k: 'r', w: 5000, h: 5000, x: 0, y: 0 }] }, 'warn'], [{ holes: [{ id: 'h1', k: 'o', w: 100, h: 100, x: 1e5, y: 0 }] }, 'warn']],
  },
  rund: {
    straight: [[{ len: 0 }, true], [{ len: -1 }, true], [{ len: NaN }, true], [{ len: 1e7 }, undefined]],
    elbow: [[{ angle: 0 }, true], [{ angle: 200 }, true], [{ angle: 90, R: 0 }, true], [{ angle: 90, R: 50 }, true], [{ angle: 90, R: -300 }, true], [{ angle: 90, R: 1e6 }, undefined]],
    tee: [[{ len: 0 }, true], [{ len: 600, bpos: -10 }, true], [{ len: 600, bpos: 9000 }, true], [{ len: 600, Db: 0 }, true], [{ len: 600, Lb: 0 }, true]],
    reducer: [[{ len: 0 }, true], [{ len: 400, D2: 0 }, true], [{ len: 400, D2: -5 }, true], [{ len: 400, D2: 200 }, undefined], [{ len: 400, D2: 1e6 }, undefined]],
    torect: [[{ len: 0 }, true], [{ len: 400, w2: 0 }, true], [{ len: 400, h2: 0 }, true]],
    flat: [[{ len: 0 }, true], [{ len: 300, ft: 0 }, true], [{ len: 300, ft: 1e5 }, 'warn'], [{ len: 300, fang: 720 }, undefined]],
  },
};
