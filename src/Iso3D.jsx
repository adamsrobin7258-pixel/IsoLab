import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { vadd, vmul, vcross, vnorm, vsub, seamLines, cutLines, faceMarks, stehPlates, trGeom, discContour, vdot } from './isoModel';

const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

function tubeGeo(pts) {
  const N = 28, pos = [], idx = [];
  for (const q of pts) {
    const right = vcross(q.d, q.u);
    for (let j = 0; j < N; j++) {
      const a = (j / N) * Math.PI * 2, dir = vadd(vmul(q.u, Math.cos(a)), vmul(right, Math.sin(a)));
      pos.push(...vadd(q.p, vmul(dir, q.r)));
    }
  }
  for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < N; j++) {
    const a = i * N + j, b = i * N + ((j + 1) % N), c = (i + 1) * N + j, d = (i + 1) * N + ((j + 1) % N);
    idx.push(a, c, b, b, c, d);
  }
  const addCap = (i, flip) => {
    const ci = pos.length / 3; pos.push(...pts[i].p);
    for (let j = 0; j < N; j++) { const a = i * N + j, b = i * N + ((j + 1) % N); idx.push(...(flip ? [ci, b, a] : [ci, a, b])); }
  };
  addCap(0, false); addCap(pts.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function rectGeo(rings) {
  const pos = [];
  const corner = (r) => { if (r.corners) return r.corners; const hw = r.w / 2, hh = r.h / 2; return [vadd(vadd(r.p, vmul(r.s, hw)), vmul(r.u, hh)), vadd(vadd(r.p, vmul(r.s, -hw)), vmul(r.u, hh)), vadd(vadd(r.p, vmul(r.s, -hw)), vmul(r.u, -hh)), vadd(vadd(r.p, vmul(r.s, hw)), vmul(r.u, -hh))]; };
  const cs = rings.map(corner);
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < cs.length; i++) for (let k = 0; k < 4; k++) quad(cs[i][k], cs[i][(k + 1) % 4], cs[i + 1][(k + 1) % 4], cs[i + 1][k]);
  quad(...cs[0]); quad(...cs[cs.length - 1].slice().reverse());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
function sadGeo(sh) {
  const N = sh.S.length, pos = [], idx = [];
  sh.S.forEach((q) => pos.push(q[0], q[1], q[2])); sh.F.forEach((q) => pos.push(q[0], q[1], q[2]));
  for (let k = 0; k < N; k++) { const k1 = (k + 1) % N; idx.push(k, k1, N + k1, k, N + k1, N + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function trMesh(sh) {
  const T = trGeom(sh), pos = [];
  for (const t of T.tris) for (const v of t) pos.push(v[0], v[1], v[2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return { g, T };
}
function rsGeo(rings) {
  // je Teilstück eigene Eckpunkte: glatt um den Umfang, scharfe Kante zwischen den Segmenten
  const N = rings[0].pts.length, pos = [], idx = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    const base = pos.length / 3;
    rings[i].pts.forEach((q) => pos.push(...q)); rings[i + 1].pts.forEach((q) => pos.push(...q));
    for (let k = 0; k < N; k++) {
      const a = base + k, b = base + ((k + 1) % N), c = base + N + k, d = base + N + ((k + 1) % N);
      idx.push(a, c, b, b, c, d);
    }
  }
  const cap = (ri, flip) => { const ci = pos.length / 3; pos.push(...rings[ri].c); const b0 = pos.length / 3; rings[ri].pts.forEach((q) => pos.push(...q)); for (let k = 0; k < N; k++) { const a = b0 + k, b = b0 + ((k + 1) % N); idx.push(...(flip ? [ci, b, a] : [ci, a, b])); } };
  cap(0, false); cap(rings.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function facesGeo(sh) {
  const pos = [];
  for (const f of sh.faces) for (let i = 1; i + 1 < f.pts.length; i++) pos.push(...f.pts[0], ...f.pts[i], ...f.pts[i + 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
function discGeo(sh) {
  const f = sh.f, shape = new THREE.Shape();
  if (sh.rect) shape.moveTo(-f.h / 2, -f.w / 2), shape.lineTo(f.h / 2, -f.w / 2), shape.lineTo(f.h / 2, f.w / 2), shape.lineTo(-f.h / 2, f.w / 2), shape.closePath();
  else if (sh.clip) {
    const right = vcross(f.d, f.u);
    discContour(f, sh.clip).forEach((q, i) => { const dq = vsub(q, f.p), x = vdot(dq, f.u), y = vdot(dq, right); if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y); });
    shape.closePath();
  } else shape.absarc(0, 0, f.r, 0, Math.PI * 2, false);
  for (const hh of sh.holes || []) {
    const h = new THREE.Path(), cu = hh.y || 0, cr = hh.x || 0;
    if (hh.k === 'o') h.absarc(cu, cr, hh.w / 2, 0, Math.PI * 2, true);
    else h.moveTo(cu - hh.h / 2, cr - hh.w / 2), h.lineTo(cu + hh.h / 2, cr - hh.w / 2), h.lineTo(cu + hh.h / 2, cr + hh.w / 2), h.lineTo(cu - hh.h / 2, cr + hh.w / 2), h.closePath();
    shape.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: false, curveSegments: 40 });
  // lokal: x = u, y = rechts (d × u), z = d
  const right = vcross(f.d, f.u);
  const m = new THREE.Matrix4().makeBasis(V3(f.u), V3(right), V3(f.d)).setPosition(V3(f.p));
  g.applyMatrix4(m);
  return g;
}
const label = (n, size) => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); x.fillStyle = '#fff7d6'; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); x.strokeStyle = '#8a6d00'; x.lineWidth = 3; x.stroke();
  x.fillStyle = '#3d3000'; x.font = 'bold 32px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 32, 34);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  sp.scale.set(size, size, 1); sp.renderOrder = 10;
  return sp;
};

const MARK3 = { 'ov-aussen': 0xc2570c, 'ov-innen': 0xe3a574, diag: 0x7d8fa2 };
// Dicke Linie als Röhrchen (Nähte, Teilungen)
function tubeLine(pts, color, rad) {
  const path = new THREE.CurvePath();
  for (let i = 0; i + 1 < pts.length; i++) { const a = V3(pts[i]), b = V3(pts[i + 1]); if (a.distanceTo(b) > 1e-6) path.add(new THREE.LineCurve3(a, b)); }
  if (!path.curves.length) return null;
  const g = new THREE.TubeGeometry(path, Math.min(400, path.curves.length * 2), rad, 6, false);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color }));
  m.userData.noPick = true;
  return m;
}
export const pick3D = { fn: null };
export default function Iso3D({ showNo = true, onToggleNo, iso, lay, kanal, sel, selPort, onSelect, onPort }) {
  const host = useRef(null), st = useRef({}), cb = useRef({});
  cb.current = { onSelect, onPort };

  useEffect(() => {
    const el = host.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0xffffff);
    const camera = new THREE.PerspectiveCamera(38, 1, 10, 200000); camera.up.set(0, 0, 1);
    scene.add(new THREE.AmbientLight(0xffffff, 1.15));
    const dl = new THREE.DirectionalLight(0xffffff, 1.0); dl.position.set(1, -2, 3); scene.add(dl);
    const dl2 = new THREE.DirectionalLight(0xffffff, 0.5); dl2.position.set(-2, 1, -1); scene.add(dl2);
    const root = new THREE.Group(); scene.add(root);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    // Linke Taste verschiebt, rechte Taste dreht, Rad zoomt
    controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    renderer.domElement.addEventListener('contextmenu', (ev) => ev.preventDefault());
    const render = () => renderer.render(scene, camera);
    controls.addEventListener('change', render);
    const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); render(); };
    const ro = new ResizeObserver(resize); ro.observe(el);
    const ray = new THREE.Raycaster(); let down = null;
    const pd = (e) => { down = [e.clientX, e.clientY]; };
    const pu = (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) { down = null; return; }
      down = null;
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObjects(root.children, true).find((h) => h.object.userData.part || h.object.userData.port);
      if (hit?.object.userData.port) cb.current.onPort(hit.object.userData.port);
      else if (hit) cb.current.onSelect(hit.object.userData.part);
      else cb.current.onSelect(null);
    };
    renderer.domElement.addEventListener('pointerdown', pd);
    renderer.domElement.addEventListener('pointerup', pu);
    st.current = { renderer, scene, camera, controls, root, render, ro, first: true };
    resize();
    return () => { pick3D.fn = null; ro.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); };
  }, []);

  // Szene neu aufbauen
  useEffect(() => {
    const { root, render } = st.current;
    if (!root) return;
    root.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    root.clear();
    const bb = new THREE.Box3();
    for (const e of lay.entries) for (const f of e.frames || []) bb.expandByPoint(V3(f.p));
    const rscale = Math.max(1, bb.getSize(new THREE.Vector3()).length() / 1500);
    for (const e of lay.entries) {
      const isel = e.part.id === sel;
      const mat = new THREE.MeshPhongMaterial({ color: isel ? 0x8db8f2 : (e.collide && e.collide.length ? 0xf0a29b : 0xe4eaf1), specular: 0x000000, shininess: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      const edgeMat = new THREE.LineBasicMaterial({ color: isel ? 0x2f6fed : 0x2b3644 });
      for (const sh of e.shapes) {
        if (sh.t === 'ln') {
          if (sh.col === 'red') { for (const sg of sh.segs) { const l = tubeLine([sg.a, sg.b], 0xd4261f, 1.3 * rscale); if (l) root.add(l); } continue; }
          const pp = [];
          for (const sg of sh.segs) pp.push(...sg.a, ...sg.b);
          const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
          const ls = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: sh.col === 'fold' ? 0x4a5a6c : 0x2b3644 })); ls.userData.noPick = true; root.add(ls);
          continue;
        }
        if (sh.t === 'tr') {
          const { g, T } = trMesh(sh);
          const m2 = new THREE.Mesh(g, mat); m2.userData.part = e.part.id; root.add(m2);
          const pp = [];
          for (const [a, b] of T.lines) pp.push(a[0], a[1], a[2], b[0], b[1], b[2]);
          const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
          const ls = new THREE.LineSegments(lg, edgeMat); ls.userData.noPick = true; root.add(ls);
          continue;
        }
        if (sh.t === 'sad' && sh.FL) {
          const N2 = sh.S.length, pos2 = [], idx2 = [];
          sh.S.forEach((q) => pos2.push(q[0], q[1], q[2])); sh.FL.forEach((q) => pos2.push(q[0], q[1], q[2]));
          for (let k = 0; k < N2; k++) { const k1 = (k + 1) % N2; idx2.push(k, k1, N2 + k1, k, N2 + k1, N2 + k); }
          const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3)); g2.setIndex(idx2); g2.computeVertexNormals();
          const m3 = new THREE.Mesh(g2, mat); m3.userData.part = e.part.id; root.add(m3);
          const lp = []; for (let k = 0; k < N2; k++) { const q = sh.FL[k], q2 = sh.FL[(k + 1) % N2]; lp.push(q[0], q[1], q[2], q2[0], q2[1], q2[2]); }
          const lg2 = new THREE.BufferGeometry(); lg2.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
          const ls2 = new THREE.LineSegments(lg2, edgeMat); ls2.userData.noPick = true; root.add(ls2);
        }
        const m = new THREE.Mesh(sh.t === 'tube' ? tubeGeo(sh.pts) : sh.t === 'rs' ? rsGeo(sh.rings) : sh.t === 'sad' ? sadGeo(sh) : sh.t === 'disc' ? discGeo(sh) : sh.t === 'faces' ? facesGeo(sh) : rectGeo(sh.rings), mat);
        m.userData.part = e.part.id; root.add(m);
        if (sh.t === 'rs') {
          const pp = [];
          for (const rg of sh.rings) for (let k = 0; k < rg.pts.length; k++) pp.push(...rg.pts[k], ...rg.pts[(k + 1) % rg.pts.length]);
          const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
          const ls = new THREE.LineSegments(lg, edgeMat); ls.userData.noPick = true; root.add(ls);
        } else {
          const ed = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), edgeMat); ed.userData.noPick = true; root.add(ed);
        }
        if (sh.t === 'rect' && kanal && !sh.ext) {
          for (const mk of faceMarks(sh.rings, kanal, e.part.type)) {
            const lift = vmul(mk.nrm, 0.6);
            if (mk.kind !== 'diag') continue;
            const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(vadd(mk.a, lift)), V3(vadd(mk.b, lift))]), new THREE.LineBasicMaterial({ color: MARK3[mk.kind] }));
            l.userData.noPick = true; root.add(l);
          }
        }
      }
      for (const f of e.frames || []) bb.expandByPoint(V3(f.p));
      for (const sl of seamLines(iso, e)) { const l = tubeLine(sl, 0xd4261f, 1.3 * rscale); if (l) root.add(l); }
      for (const c of cutLines(iso, e)) { const l = tubeLine(c.pts, 0x7a2fd0, 1.8 * rscale); if (l) root.add(l); }
    }
    for (const s of stehPlates(lay, kanal)) {
      const c0 = V3(s.c0), c1 = V3(s.c1), n = V3(s.nrm), w = c0.distanceTo(c1);
      const x = c1.clone().sub(c0).normalize(), z = new THREE.Vector3().crossVectors(x, n).normalize();
      const g = new THREE.BoxGeometry(w, s.H, s.t * 2);
      g.applyMatrix4(new THREE.Matrix4().makeBasis(x, n, z).setPosition(c0.clone().add(c1).multiplyScalar(0.5).addScaledVector(n, s.H / 2).addScaledVector(V3(s.d), s.off)));
      const bm = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: 0x9fb0c2, specular: 0xaab4c0, shininess: 55 })); bm.userData.noPick = true; root.add(bm);
      const ed = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x1d2733 })); ed.userData.noPick = true; root.add(ed);
    }
    bb.expandByPoint(V3([0, 0, 0]));
    const size = bb.getSize(new THREE.Vector3()), ctr = bb.getCenter(new THREE.Vector3());
    const rad = Math.max(size.length() / 2, 300);
    for (const e of lay.entries) { if (showNo && e.mid && !e.attach) { const s = label(e.no, rad * 0.09); s.position.copy(V3(e.mid)); s.position.z += rad * 0.1; root.add(s); } }
    for (const p of lay.free) {
      const sp = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.04, 16, 12), new THREE.MeshBasicMaterial({ color: p.key === selPort ? 0xff9f1c : 0x3b8eea }));
      sp.position.copy(V3(p.p)); sp.userData.port = p.key; root.add(sp);
    }
    const { renderer: renderer0, camera: camera0 } = st.current;
    pick3D.fn = (cx, cy) => {
      const r = renderer0.domElement.getBoundingClientRect();
      if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
      let best = null, bd = Infinity;
      for (const p of lay.free) {
        const v = V3(p.p).project(camera0);
        const dd = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - cx, r.top + ((1 - v.y) / 2) * r.height - cy);
        if (dd < bd) { bd = dd; best = p.key; }
      }
      return best;
    };
    const S = st.current;
    S.rad = rad; S.ctr = ctr;
    if (S.first || S.iso !== iso.id) { S.first = false; S.iso = iso.id; view(S, 'iso'); }
    render();
  }, [iso, lay, sel, selPort, kanal, showNo]);

  const view = (S, k) => {
    const { camera, controls, ctr, rad, render } = S;
    const d = k === 'top' ? [0.0001, -0.0001, 1] : k === 'front' ? [0, -1, 0.0001] : k === 'right' ? [1, 0, 0.0001] : [1, 1, 0.85];
    const dir = new THREE.Vector3(...d).normalize();
    const dist = (rad / Math.sin((camera.fov * Math.PI) / 360)) * 1.05;
    camera.position.copy(ctr).addScaledVector(dir, dist);
    camera.near = Math.max(1, dist / 500); camera.far = dist * 20; camera.updateProjectionMatrix();
    controls.target.copy(ctr); controls.update(); render();
  };
  return (
    <div className="iso3d" ref={host}>
      <div className="v3btns">
        {[['iso', 'Iso'], ['top', 'Oben'], ['front', 'Vorne'], ['right', 'Rechts']].map(([k, l]) => <button key={k} onClick={() => view(st.current, k)}>{l}</button>)}
        <button className={'ico' + (showNo ? ' on' : '')} onClick={onToggleNo} title={showNo ? 'Positionsnummern ausblenden' : 'Positionsnummern einblenden'}>Pos</button>
        <button className="ico" onClick={() => view(st.current, 'iso')} title="Einpassen">⤢</button>
      </div>
    </div>
  );
}
