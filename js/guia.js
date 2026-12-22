'use strict';
/* ==========================================================
   GTA LEMOS 27400 · Guía GPS
   1) Frechas amarelas pintadas no chan ao longo da ruta ata o
      destino (waypoint, obxectivo da misión ou da historia).
   2) Tarxeta de navegación xunto ao minimapa: destino, distancia
      pola ruta e a seguinte manobra («Xira á dereita en 80 m»).
   A ruta (G.route) calcúlaa updateRoute() en game.js.
   ========================================================== */
const GUIA = { mesh: null, max: 40, t: 0, cardT: 0, poly: null };
const GUIA_COL = 0xffd23a;

/* destino actual da guía: o que marcou o xogador, ou o da misión / historia */
function guideTarget() {
  if (G.waypoint) return G.waypoint;
  if (G.curTarget) return G.curTarget;
  return null;
}

/* frecha (chevron) plana de 1,7 × 1,1 m que apunta cara a -Z local */
function guiaGeometry() {
  const s = new THREE.Shape(), w = 0.85, l = 0.55, th = 0.42;
  s.moveTo(0, l); s.lineTo(w, -l + th); s.lineTo(w, -l); s.lineTo(0, l - th * 1.15); s.lineTo(-w, -l); s.lineTo(-w, -l + th); s.closePath();
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g;
}
function guiaInit() {
  if (GUIA.mesh || typeof THREE === 'undefined' || !G.scene) return;
  const m = new THREE.MeshBasicMaterial({ color: GUIA_COL, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true });
  const mesh = new THREE.InstancedMesh(guiaGeometry(), m, GUIA.max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.count = 0;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(GUIA.max * 3), 3);
  G.scene.add(mesh); GUIA.mesh = mesh;
}

/* polilínea da ruta comezando no punto máis próximo ao xogador */
function guiaPolyline(me, T) {
  const R = G.route; if (!R || R.length < 1) return null;
  const pts = R.map(n => [n.x, n.z]); pts.push([T.x, T.z]);
  // proxección sobre os primeiros tramos: non debuxar o que xa quedou atrás
  let best = 0, bd = 1e9, bp = pts[0];
  for (let i = 0; i < Math.min(pts.length - 1, 8); i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
    const t = clamp(((me.x - ax) * dx + (me.z - az) * dz) / L, 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(me.x - px, me.z - pz);
    if (d < bd) { bd = d; best = i; bp = [px, pz]; }
  }
  const out = [[me.x, me.z]];
  if (bd > 3) out.push(bp); else out[0] = bp;
  for (let i = best + 1; i < pts.length; i++) out.push(pts[i]);
  return { pts: out, nodeIdx: best };
}

const _gm = new THREE.Matrix4(), _gq = new THREE.Quaternion(), _gs = new THREE.Vector3(), _gp = new THREE.Vector3(), _gy = new THREE.Vector3(0, 1, 0), _gc = new THREE.Color();
function updateGuide(dt) {
  guiaInit(); if (!GUIA.mesh) return;
  GUIA.t += dt;
  const me = G.player.car || G.player.ped, T = guideTarget(), mesh = GUIA.mesh;
  const show = !!(T && G.route && G.route.length && G.started && !G.cine && !G.interior && !G.xacia && !(G.martin && G.martin.inTaller));
  if (!show) { mesh.count = 0; GUIA.poly = null; navCard(null); return; }
  const P = guiaPolyline(me, T); GUIA.poly = P;
  if (!P) { mesh.count = 0; navCard(null); return; }
  const car = !!G.player.car, gap = car ? 7 : 3.6, start = car ? 6 : 2.5, maxD = car ? 240 : 80, side = car ? 1.7 : 0;
  // frechas cada «gap» metros; a onda luminosa avanza cara ao destino
  const pts = P.pts, flow = (GUIA.t * (car ? 14 : 6)) % gap;
  let n = 0, acc = 0, next = start;
  const total = routeLen(pts), endCut = Math.max(0, total - (car ? 10 : 4));
  for (let i = 0; i < pts.length - 1 && n < GUIA.max; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    while (next <= acc + L && n < GUIA.max) {
      if (next > maxD || next > endCut) { i = pts.length; break; }
      const t = next - acc, x = ax + ux * t + (-uz) * side, z = az + uz * t + ux * side;
      const y = groundH(x, z) + 0.09;
      const k = 1 - next / maxD;                                   // máis tenues ao lonxe
      const wave = 0.5 + 0.5 * Math.cos(((next - flow) / gap) * Math.PI * 0.5);
      const sc = (car ? 1.25 : 0.7) * (0.9 + 0.15 * wave);
      _gq.setFromAxisAngle(_gy, Math.atan2(-ux, -uz)); _gp.set(x, y, z); _gs.set(sc, 1, sc);
      _gm.compose(_gp, _gq, _gs); mesh.setMatrixAt(n, _gm);
      _gc.setHex(GUIA_COL).multiplyScalar(0.55 + 0.45 * Math.max(0.25, k) * (0.75 + 0.25 * wave)); mesh.setColorAt(n, _gc);
      n++; next += gap;
    }
    acc += L;
  }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  GUIA.cardT -= dt; if (GUIA.cardT <= 0) { GUIA.cardT = 0.3; navCard(P, T, total); }
}
function routeLen(pts) { let s = 0; for (let i = 0; i < pts.length - 1; i++) s += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); return s; }

/* ---------- tarxeta de navegación ---------- */
function fmtDist(m) { return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`; }
function guiaRoadName(a, b) {
  // nome da rúa do tramo que vai do nodo a ao b
  for (const e of (a && a.edges) || []) if (e.to === b) return e.road && e.road.name;
  return null;
}
function nextManoeuvre(P) {
  const pts = P.pts; let acc = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], [cx, cz] = pts[i + 1];
    const L1 = Math.hypot(bx - ax, bz - az), L2 = Math.hypot(cx - bx, cz - bz); acc += L1;
    if (L1 < 0.5 || L2 < 0.5) continue;
    const u1x = (bx - ax) / L1, u1z = (bz - az) / L1, u2x = (cx - bx) / L2, u2z = (cz - bz) / L2;
    const ang = Math.atan2(u1x * u2z - u1z * u2x, u1x * u2x + u1z * u2z);   // >0: xiro á dereita (z cara ao sur)
    if (Math.abs(ang) > 0.55) {
      // rúa á que se entra: buscar o nodo da ruta neste punto
      let name = null; const R = G.route;
      for (let k = 0; k < R.length - 1; k++) if (Math.hypot(R[k].x - bx, R[k].z - bz) < 0.6) { name = guiaRoadName(R[k], R[k + 1]); break; }
      return { d: acc, dir: Math.abs(ang) > 2.3 ? 'u' : ang > 0 ? 'r' : 'l', name };
    }
  }
  return null;
}
function navCard(P, T, total) {
  const el = $('navCard'); if (!el) return;
  if (!P || !T) { el.hidden = true; return; }
  el.hidden = false;
  const car = !!G.player.car, me = G.player.car || G.player.ped;
  const title = (G.mission && G.mission.def && G.curTarget === T) ? (zoneName(T.x, T.z) || G.mission.def.name) : (zoneName(T.x, T.z) || 'Destino');
  let icon = '↑', txt;
  if (total < (car ? 40 : 18)) { icon = '◎'; txt = 'Chegando ao destino'; }
  else {
    // dar a volta? (en coche, se a ruta sae cara atrás)
    const p0 = P.pts[0], p1 = P.pts[Math.min(2, P.pts.length - 1)], fx = Math.sin(me.yaw), fz = Math.cos(me.yaw), dx = p1[0] - p0[0], dz = p1[1] - p0[1], dl = Math.hypot(dx, dz) || 1;
    if (car && me.speed > -1 && (dx * fx + dz * fz) / dl < -0.6) { icon = '⟲'; txt = 'Dá a volta cando poidas'; }
    else {
      const m = nextManoeuvre(P);
      if (m && m.d < total - 15) {
        icon = { r: '↱', l: '↰', u: '⟲' }[m.dir];
        const verb = { r: 'Xira á dereita', l: 'Xira á esquerda', u: 'Dá a volta' }[m.dir];
        txt = `${verb} en ${fmtDist(m.d)}` + (m.name ? ` · ${m.name}` : '');
      } else txt = `Segue recto ${fmtDist(total)}`;
    }
  }
  const k = title + '|' + total.toFixed(0) + '|' + txt;
  if (el._k === k) return; el._k = k;
  el.innerHTML = `<div class="nv-t"></div><div class="nv-d">${fmtDist(total)} ${car ? 'por estrada' : 'a pé'}</div><div class="nv-i"><span class="nv-ic">${icon}</span><span class="nv-x"></span></div>`;
  el.querySelector('.nv-t').textContent = title; el.querySelector('.nv-x').textContent = txt;
}
