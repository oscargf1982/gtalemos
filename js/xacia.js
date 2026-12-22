'use strict';
/* ==========================================================
   GTA LEMOS 27400 · «A Xacia do Cabe»
   Unha xacia (ser de auga doce do folclore da Ribeira Sacra) sae
   da poza da Ponte Vella para defender o río Cabe. Móvese pola
   vila balanceándose con cordas de auga enganchadas ás cornixas.
   Control dunha soa tecla (Espazo / botón AUGA):
     · premer = enganchar a corda de auga na cornixa, árbore, farola ou
       calquera obxecto alto máis axeitado
     · manter = balancearse e subir ata a altura do agarre
     · soltar = soltar a corda; se vai subindo, a inercia impúlsaa máis arriba
     · volver premer = enganchar outra cornixa
   (se non hai ningunha cornixa a tiro, premer fai un salto alto)
   ========================================================== */
const XA = {
  st: 'ground', vx: 0, vy: 0, vz: 0, anchor: null, L: 0, held: 0, prevJump: false,
  grid: null, rope: null, hud: null, ringMesh: null, mission: null, t: 0,
};
const XA_G = 15.5;              // gravidade un chisco máis forte ca a real: balanceo con máis ritmo
const XA_RUN = 9.5, XA_JUMP = 8.2, XA_MAX = 34;

/* ---------- grella de edificios para tellados e cornixas ---------- */
function xaGrid() {
  if (XA.grid) return XA.grid;
  const cell = 32, g = new Map();
  for (const b of G.buildingsList || []) {
    if (!b.poly || b.poly.length < 3 || !(b.H > 2)) continue;
    const bb = polyBox(b.poly); b._bb = bb; b._top = (b.y0 || 0) + b.H;
    for (let i = Math.floor(bb.x0 / cell); i <= Math.floor(bb.x1 / cell); i++)
      for (let j = Math.floor(bb.z0 / cell); j <= Math.floor(bb.z1 / cell); j++) { const k = i + ',' + j; if (!g.has(k)) g.set(k, []); g.get(k).push(b); }
  }
  XA.grid = { cell, g }; return XA.grid;
}
function xaNear(x, z, r) {
  const { cell, g } = xaGrid(), out = new Set();
  for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++)
    for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) { const l = g.get(i + ',' + j); if (l) for (const b of l) out.add(b); }
  return out;
}
/* puntos de enganche que non son cornixas: copas de árbores, farolas, postes, monumentos...
   Calcúlanse unha vez a partir das mallas instanciadas estáticas e dos colisores. */
function xaPoints() {
  if (XA.pts) return XA.pts;
  const cell = 32, g = new Map(), add = (x, y, z) => { if (!(y > groundH(x, z) + 3)) return; const k = Math.floor(x / cell) + ',' + Math.floor(z / cell); if (!g.has(k)) g.set(k, []); g.get(k).push({ x, y, z }); };
  const crowdMeshes = new Set(world.crowd && world.crowd.meshes ? Object.values(world.crowd.meshes) : []);
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  G.scene.traverse(o => {
    if (!o.isInstancedMesh || crowdMeshes.has(o) || o === (typeof GUIA !== 'undefined' && GUIA.mesh) || o.count > 30000) return;
    if (o.instanceMatrix.usage === THREE.DynamicDrawUsage) return;
    const geo = o.geometry; if (!geo.boundingBox) geo.computeBoundingBox(); const bb = geo.boundingBox;
    if (bb.max.y < 2.2 || bb.max.y - bb.min.y < 1.5) return;              // só obxectos que se levantan do chan
    o.updateMatrixWorld();
    const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); v.set(cx, bb.max.y * 0.92, cz).applyMatrix4(m4);
      if (Math.abs(v.x) < 1e5 && v.y > -50) add(v.x, v.y, v.z);
    }
  });
  // colisores altos que non son edificios do catastro (monumentos, piares, columnas...)
  for (const c of (typeof COLLIDERS !== 'undefined' ? COLLIDERS : [])) {
    const top = c.base + c.h; if (c.tag === 'edif' || !(top > 4)) continue;
    if (c.k === 'c') add(c.x, top, c.z);
    else { const x0 = c.x0, x1 = c.x1, z0 = c.z0, z1 = c.z1; for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]]) add(x, top, z); }
  }
  XA.pts = { cell, g }; return XA.pts;
}
function xaPointsNear(x, z, r) {
  const { cell, g } = xaPoints(), out = [];
  for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++)
    for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) { const l = g.get(i + ',' + j); if (l) out.push(...l); }
  return out;
}
/* chan baixo os pés: rúa ou tellado (se xa estamos por riba del) */
// ¿o movemento (x0,z0)→(x1,z1) á altura y atravesa a fachada dun edificio máis alto ca nós?
function xaWallHit(x0, z0, x1, z1, y) {
  const mx = Math.min(x0, x1) - 1, Mx = Math.max(x0, x1) + 1, mz = Math.min(z0, z1) - 1, Mz = Math.max(z0, z1) + 1;
  let best = null, bt = 2;
  for (const b of xaNear((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 2)) {
    const bb = b._bb; if (bb.x1 < mx || bb.x0 > Mx || bb.z1 < mz || bb.z0 > Mz) continue;
    if (!(y < b._top - 0.3) || y + 1.8 < (b.y0 || 0) - 2) continue;
    const P = b.poly;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], c = P[(i + 1) % P.length], ex = c[0] - a[0], ez = c[1] - a[1];
      const dx = x1 - x0, dz = z1 - z0, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((a[0] - x0) * ez - (a[1] - z0) * ex) / den, u = ((a[0] - x0) * dz - (a[1] - z0) * dx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1 || t >= bt) continue;
      const el = Math.hypot(ex, ez) || 1; let nx = ez / el, nz = -ex / el;
      if ((x0 - a[0]) * nx + (z0 - a[1]) * nz < 0) { nx = -nx; nz = -nz; }     // normal cara a fóra (onde estabamos)
      bt = t; best = { b, nx, nz, hx: x0 + dx * t, hz: z0 + dz * t };
    }
  }
  return best;
}
const XA_WALLD = 0.6;   // distancia á fachada mentres trepa
function xaEnterWall(p, w) {
  if (w.b._top - p.y < 1.4) { xaVault(p, w.b, w.hx - w.nx * 0.9, w.hz - w.nz * 0.9); return; }   // un muro baixo: súbese dun chimpo
  XA.st = 'wall'; XA.anchor = null; XA.wall = { b: w.b, nx: w.nx, nz: w.nz, px: w.hx, pz: w.hz };
  XA.vx = XA.vz = 0; XA.vy = Math.max(0, Math.min(XA.vy, 4));
  p.yaw = Math.atan2(-w.nx, -w.nz);
  if (G.sfx && G.sfx.whoosh) G.sfx.whoosh();
}
function xaVault(p, b, x, z) {
  p.x = x; p.z = z; p.y = b._top; XA.st = 'ground'; XA.wall = null; XA.vy = 0; XA.vx *= 0.3; XA.vz *= 0.3;
}
// tellado a catro augas (o mesmo cálculo que hipRoofPoly en city.js): altura sobre a cornixa no punto x,z
function xaHip(b) {
  if (b._hip !== undefined) return b._hip;
  b._hip = null; if (!b.roof) return null;
  const P = b.poly; let cx = 0, cz = 0; for (const [x, z] of P) { cx += x; cz += z; } cx /= P.length; cz /= P.length;
  let sxx = 0, szz = 0, sxz = 0; for (const [x, z] of P) { const dx = x - cx, dz = z - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const th = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(th), uz = Math.sin(th), vx = -uz, vz = ux;
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const [x, z] of P) { const u = (x - cx) * ux + (z - cz) * uz, v = (x - cx) * vx + (z - cz) * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  u0 -= 0.3; u1 += 0.3; v0 -= 0.3; v1 += 0.3;
  const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2; let a = (u1 - u0) / 2, bb = (v1 - v0) / 2;
  if (a < 1.5 || bb < 1.5) return null;
  let Ax = ux, Az = uz, Bx = vx, Bz = vz;
  if ((b.roof === 1) !== (a >= bb)) { [Ax, Az, Bx, Bz] = [vx, vz, ux, uz]; const t = a; a = bb; bb = t; }
  const r = Math.max(0, a - bb * 0.9), h = Math.min(b.rise, Math.max(1, bb * 0.75));
  b._hip = { ox: cx + uc * ux + vc * vx, oz: cz + uc * uz + vc * vz, Ax, Az, Bx, Bz, a, bb, r, h };
  return b._hip;
}
function xaRoofH(b, x, z) {
  const R = xaHip(b); if (!R || !(R.h > 0)) return 0;
  const dx = x - R.ox, dz = z - R.oz, sa = Math.abs(dx * R.Ax + dz * R.Az), sb = Math.abs(dx * R.Bx + dz * R.Bz);
  const k = Math.min(1 - sb / R.bb, R.a > R.r + 1e-3 ? (R.a - sa) / (R.a - R.r) : 1);
  return clamp(k, 0, 1) * R.h;
}
function xaFloor(x, z, y) {
  let f = groundH(x, z);
  if (inRiver(x, z)) f = Math.max(f, -1.05);       // a xacia vai pola superficie da auga
  for (const b of xaNear(x, z, 1)) {
    const bb = b._bb; if (x < bb.x0 || x > bb.x1 || z < bb.z0 || z > bb.z1) continue;
    if (b._top > f && y >= b._top - 0.9 && inPoly(x, z, b.poly)) f = Math.max(f, b._top + xaRoofH(b, x, z));
  }
  return f;
}
/* mellor punto de enganche: unha cornixa por riba e por diante */
function xaAnchor(p) {
  const sp = Math.hypot(XA.vx, XA.vz);
  // dirección de avance: a da velocidade se imos rápido; se non, cara a onde mira a cámara (e o stick a corrixe)
  let dx = sp > 3 ? XA.vx / sp : -Math.sin(camYaw), dz = sp > 3 ? XA.vz / sp : -Math.cos(camYaw);
  if (Math.hypot(IN.mx, IN.my) > 0.2) { const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), wx = fx * IN.my - fz * IN.mx, wz = fz * IN.my + fx * IN.mx, l = Math.hypot(wx, wz) || 1; dx = dx * 0.4 + wx / l * 0.6; dz = dz * 0.4 + wz / l * 0.6; const l2 = Math.hypot(dx, dz) || 1; dx /= l2; dz /= l2; }
  XA.fwd = { x: dx, z: dz };
  let best = null, bs = -1e9;
  // ideal: unha cornixa ALTA a un lado (4-14 m) e un pouco por diante (6-14 m); nada de enganchar de fronte
  const score = (x, y, z) => {
    const ox = x - p.x, oz = z - p.z, fa = ox * dx + oz * dz, fs = Math.abs(ox * dz - oz * dx);
    if (fa < 1.5 || fa > 30 || fs > 22) return;
    const up = y - p.y; if (up < 3 || y - groundH(x, z) < 5.5) return;
    const s = -Math.abs(fa - 10) * 0.15 - Math.max(0, 3.5 - fs) * 1.2 - Math.max(0, fs - 12) * 0.25 + Math.min(up, 22) * 0.14 + Math.min(fs, 8) * 0.05;
    if (s > bs) { bs = s; best = { x, y, z }; }
  };
  for (const q of xaPointsNear(p.x + dx * 10, p.z + dz * 10, 26)) score(q.x, q.y, q.z);
  for (const b of xaNear(p.x + dx * 10, p.z + dz * 10, 26)) {
    const top = b._top, P = b.poly;
    if (top < p.y + 3.5) continue;                         // ten que quedar por riba
    for (let i = 0; i < P.length; i++) {
      const a = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(L / 3));
      for (let k = 0; k <= n; k++) { const t = k / n; score(a[0] + (c[0] - a[0]) * t, top + 0.2, a[1] + (c[1] - a[1]) * t); }
    }
  }
  return best;
}

function xaAttach(p, fromGround) {
  const a = xaAnchor(p); if (!a) return false;
  // o balanceo faise cara adiante: o péndulo vive no plano vertical que pasa por nós na dirección de avance;
  // o punto de enganche real (de lado) proxéctase nese plano e a corda debúxase ata o punto real
  const ux = XA.fwd.x, uz = XA.fwd.z, nx = -uz, nz = ux;
  const lat = (a.x - p.x) * nx + (a.z - p.z) * nz, vx = a.x - nx * lat, vz = a.z - nz * lat;   // agarre virtual no plano
  const hd = (p.x - vx) * ux + (p.z - vz) * uz, dy = a.y - (p.y + 1.7);
  const d = Math.hypot(hd, dy), maxL = a.y - groundH(a.x, a.z) - 2.2;       // o punto máis baixo do arco non toca o chan
  const L = Math.max(4, Math.min(d, maxL));
  const th = Math.atan2(hd, Math.max(0.3, dy));
  const tx = Math.cos(th), ty = Math.sin(th);
  let om = ((XA.vx * ux + XA.vz * uz) * tx + XA.vy * ty) / L;
  if (fromGround) om = Math.max(om, 1.6 / Math.sqrt(L));                 // dende o chan: arrinque cara adiante
  om = Math.max(om, 0.4);
  const vA = { x: vx, y: a.y, z: vz };
  XA.anchor = a; XA.vanchor = vA;
  XA.sw = { th, om, L, ux, uz, ox: p.x - (vA.x + ux * L * Math.sin(th)), oy: p.y - (vA.y - L * Math.cos(th) - 1.7), oz: p.z - (vA.z + uz * L * Math.sin(th)) };
  XA.st = 'swing';
  if (G.sfx && G.sfx.whoosh) G.sfx.whoosh();
  return true;
}
function xaRelease() {
  // conservar o avance: aínda que se solte arriba de todo (subindo en vertical), segue cara adiante
  if (XA.sw) { const f = XA.sw, v = Math.hypot(XA.vx, XA.vy, XA.vz), hs = XA.vx * f.ux + XA.vz * f.uz, want = 0.75 * v + 3; if (hs < want) { XA.vx += f.ux * (want - hs); XA.vz += f.uz * (want - hs); } }
  XA.st = 'air'; XA.anchor = null; XA.vanchor = null;
  if (XA.vy > 0) XA.vy = XA.vy * 1.35 + 4;          // fase ascendente: a inercia lánzaa máis arriba
  else XA.vy += 1.5;
  XA.vx *= 1.1; XA.vz *= 1.1;
  const s3 = Math.hypot(XA.vx, XA.vy, XA.vz); if (s3 > XA_MAX) { const k = XA_MAX / s3; XA.vx *= k; XA.vy *= k; XA.vz *= k; }
}
/* ---------- corda de auga ---------- */
function xaRope() {
  if (XA.rope) return XA.rope;
  const g = new THREE.CylinderGeometry(0.045, 0.045, 1, 6, 1, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.85, depthWrite: false });
  XA.rope = new THREE.Mesh(g, m); XA.rope.visible = false; XA.rope.frustumCulled = false; G.scene.add(XA.rope); return XA.rope;
}
const _xa1 = new THREE.Vector3(), _xa2 = new THREE.Vector3();
function xaDrawRope(p) {
  const r = xaRope();
  if (XA.st !== 'swing' || !XA.anchor) { r.visible = false; return; }
  const hx = p.x + Math.cos(p.yaw) * 0.25, hz = p.z - Math.sin(p.yaw) * 0.25;
  if (typeof xamActive === 'function' && xamActive()) _xa1.copy(XAM.hand); else _xa1.set(hx, p.y + 1.75, hz); _xa2.set(XA.anchor.x, XA.anchor.y, XA.anchor.z);
  const L = _xa1.distanceTo(_xa2); r.position.copy(_xa1); r.lookAt(_xa2); r.scale.set(1 + Math.sin(XA.t * 30) * 0.25, 1, L); r.visible = true;
  r.material.opacity = 0.7 + Math.sin(XA.t * 18) * 0.15;
  if (Math.random() < 0.35) { const k = Math.random(); world.smoke.emit(_xa1.x + (_xa2.x - _xa1.x) * k, _xa1.y + (_xa2.y - _xa1.y) * k, _xa1.z + (_xa2.z - _xa1.z) * k, 0, -1.5, 0, 0.18, 0.5, 0x9be8ff, 0.5); }
}

/* ---------- movemento (substitúe a updatePlayerFoot no modo Xacia) ---------- */
function xaciaFoot(dt) {
  const p = G.player.ped; XA.t += dt;
  const press = IN.jump && !XA.prevJump, release = !IN.jump && XA.prevJump; XA.prevJump = IN.jump;
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = -fz, rz = fx;
  const mag = Math.min(1, Math.hypot(IN.mx, IN.my));
  const wx = fx * IN.my + rx * IN.mx, wz = fz * IN.my + rz * IN.mx, wl = Math.hypot(wx, wz) || 1;
  const water = inRiver(p.x, p.z);
  let floor = xaFloor(p.x, p.z, p.y);

  if (XA.st === 'ground') {
    // camiñar / correr (moi áxil) e salto alto
    const sp = (water ? 8 : IN.run || isTouch ? XA_RUN : 4.2) * mag;
    if (mag > 0.05) { const want = Math.atan2(wx / wl, wz / wl); p.yaw += angDiff(p.yaw, want) * Math.min(1, dt * 14); }
    const tv = mag > 0.05 ? sp : 0; const cur = Math.hypot(XA.vx, XA.vz);
    const ns = lerp(cur, tv, Math.min(1, dt * (tv > cur ? 6 : 9)));
    XA.vx = Math.sin(p.yaw) * ns; XA.vz = Math.cos(p.yaw) * ns; XA.vy = 0;
    // premer: enganchar a corda á cornixa (se non hai ningunha a tiro, salto alto)
    // primeira pulsación: salto (a corda lánzase coa seguinte, xa no aire)
    if (press) {
      XA.vy = XA_JUMP + (water ? 2 : 0); XA.st = 'air'; XA.glide = false;
      if (Math.hypot(XA.vx, XA.vz) < 3) { XA.vx += Math.sin(p.yaw) * 3; XA.vz += Math.cos(p.yaw) * 3; }
      if (water) xaSplash(p, 14);
    }
  } else if (XA.st === 'wall') {
    // trepar: adiante/atrás sobe e baixa, os lados móvense pola fachada; premer salta fóra da parede
    const W = XA.wall, tx = -W.nz, tz = W.nx;
    const rgt = (rx * tx + rz * tz) >= 0 ? 1 : -1, fast = IN.run || isTouch;
    XA.vy = IN.my * (fast ? 7 : 4.5);
    const lat = IN.mx * (fast ? 4.5 : 3) * rgt; XA.vx = tx * lat; XA.vz = tz * lat;
    p.yaw = Math.atan2(-W.nx, -W.nz);
    if (press) { XA.st = 'air'; XA.wall = null; XA.vx = W.nx * 7 + tx * lat; XA.vz = W.nz * 7 + tz * lat; XA.vy = 9.5; XA.wallCd = 0.35; }
  } else {
    // no aire: cada pulsación engancha a corda; se non hai onde, planea mentres se manteña premido
    if (XA.st === 'air' && press) { XA.glide = !xaAttach(p, false); XA.glideT = 0; }
    if (XA.glide && (!IN.jump || XA.st !== 'air')) XA.glide = false;
    if (XA.glide) {
      // planear: brazos abertos, caída lenta e sen perder o avance; segue buscando onde enganchar
      XA.vy = XA.vy > 0 ? XA.vy - XA_G * dt : lerp(XA.vy, -2.2, Math.min(1, dt * 3));
      let hs = Math.hypot(XA.vx, XA.vz), hx = hs > 0.5 ? XA.vx / hs : Math.sin(p.yaw), hz = hs > 0.5 ? XA.vz / hs : Math.cos(p.yaw);
      if (mag > 0.05) { const cur = Math.atan2(hx, hz), na = cur + clamp(angDiff(cur, Math.atan2(wx / wl, wz / wl)), -1, 1) * 1.8 * dt; hx = Math.sin(na); hz = Math.cos(na); }
      hs = lerp(hs, Math.max(hs, 11), Math.min(1, dt * 0.8)); XA.vx = hx * hs; XA.vz = hz * hs;
      XA.glideT = (XA.glideT || 0) + dt; if (XA.glideT > 0.25) { XA.glideT = 0; if (xaAttach(p, false)) XA.glide = false; }
    } else {
      XA.vy -= XA_G * dt;
      if (mag > 0.05) { XA.vx += wx / wl * 5.5 * mag * dt; XA.vz += wz / wl * 5.5 * mag * dt; }
    }
  }
  if (XA.st === 'swing' && !IN.jump) xaRelease();          // soltar a tecla: soltar a corda
  // integrar
  let nx, ny, nz;
  if (XA.st === 'swing' && XA.anchor) {
    // manter premido: o balanceo bombea enerxía ata chegar á altura do agarre (θ = 90°)
    const W = XA.sw, A = XA.vanchor || XA.anchor;
    W.om += -(XA_G / W.L) * Math.sin(W.th) * dt;
    // bombeo: a velocidade angular vai cara á xusta para chegar ata θ≈90° (altura do agarre)
    const req = Math.sqrt(Math.max(0, 2 * XA_G / W.L * (Math.cos(W.th) - Math.cos(1.52))));
    if (W.om > -0.2 && W.th < 1.5) W.om += (Math.max(req, 0.8) - W.om) * Math.min(1, dt * 3.5);
    // a dirección pódese ir curvando co stick
    if (mag > 0.05) { const want = Math.atan2(wx / wl, wz / wl), cur = Math.atan2(W.ux, W.uz), na = cur + clamp(angDiff(cur, want), -1, 1) * 0.9 * dt; W.ux = Math.sin(na); W.uz = Math.cos(na); const R = XA.anchor, nx = -W.uz, nz = W.ux, lat = (R.x - p.x) * nx + (R.z - p.z) * nz, vx = R.x - nx * lat, vz = R.z - nz * lat; A.x = lerp(A.x, vx, Math.min(1, dt * 3)); A.z = lerp(A.z, vz, Math.min(1, dt * 3)); }
    W.th += W.om * dt;
    const k = Math.min(1, dt * 6); W.ox -= W.ox * k; W.oy -= W.oy * k; W.oz -= W.oz * k;   // suavizar o enganche
    const sn = Math.sin(W.th), cs = Math.cos(W.th);
    nx = A.x + W.ux * W.L * sn + W.ox; ny = A.y - W.L * cs - 1.7 + W.oy; nz = A.z + W.uz * W.L * sn + W.oz;
    const v = W.L * W.om; XA.vx = W.ux * cs * v; XA.vz = W.uz * cs * v; XA.vy = sn * v;
    // chegou á altura do agarre: soltase soa e sae lanzada cara arriba
    if (W.th >= 1.5 || W.th <= -1.55) xaRelease();
  } else {
    const s3 = Math.hypot(XA.vx, XA.vy, XA.vz); if (s3 > XA_MAX) { const k = XA_MAX / s3; XA.vx *= k; XA.vy *= k; XA.vz *= k; }
    nx = p.x + XA.vx * dt; ny = p.y + XA.vy * dt; nz = p.z + XA.vz * dt;
  }
  XA.wallCd = Math.max(0, (XA.wallCd || 0) - dt);
  if (XA.st === 'wall') {
    const W = XA.wall;
    // pegada á fachada; ao chegar arriba, sobe ao tellado; se a parede se acaba de lado, cae
    const d = (nx - W.px) * W.nx + (nz - W.pz) * W.nz; nx += (XA_WALLD - d) * W.nx; nz += (XA_WALLD - d) * W.nz;
    const bx = nx - W.nx * (XA_WALLD + 0.4), bz = nz - W.nz * (XA_WALLD + 0.4);
    if (ny + 0.2 >= W.b._top) { xaVault(p, W.b, bx - W.nx * 0.5, bz - W.nz * 0.5); return xaPost(p, dt, water); }
    if (!inPoly(bx, bz, W.b.poly)) {
      // esquina: se hai outra fachada ao lado, xira con ela; se non, sóltase
      const w2 = xaWallHit(nx, nz, bx - W.nx * 0.2, bz - W.nz * 0.2, ny) || xaWallHit(nx, nz, nx + XA.vx * 0.3 - W.nx, nz + XA.vz * 0.3 - W.nz, ny);
      if (w2) { XA.wall = { b: w2.b, nx: w2.nx, nz: w2.nz, px: w2.hx, pz: w2.hz }; p.yaw = Math.atan2(-w2.nx, -w2.nz); }
      else { XA.st = 'air'; XA.wall = null; XA.vy = Math.max(XA.vy, 0); }
    }
    if (XA.st === 'wall' && ny <= xaFloor(nx, nz, ny) && XA.vy <= 0) { XA.st = 'ground'; XA.wall = null; }
    p.x = nx; p.z = nz; p.y = Math.max(ny, groundH(nx, nz));
    return xaPost(p, dt, water);
  }
  // fachadas: no canto de atravesalas, agárrase e trepa (vale a calquera velocidade)
  if (!XA.wallCd) {
    const mdx = nx - p.x, mdz = nz - p.z, ml = Math.hypot(mdx, mdz), la = ml > 1e-4 ? XA_WALLD + 0.05 : 0;   // mirar un pouco por diante (o colisor para antes de tocar a beira)
    const w = ml > 1e-4 && xaWallHit(p.x, p.z, nx + mdx / ml * la, nz + mdz / ml * la, Math.max(p.y, ny) + 0.3);
    if (w) {
      nx = w.hx + w.nx * XA_WALLD; nz = w.hz + w.nz * XA_WALLD; if (XA.st === 'ground') ny = p.y;
      p.x = nx; p.z = nz; p.y = ny; xaEnterWall(p, w);
      return xaPost(p, dt, water);
    }
  }
  // outros obstáculos: empurrar fóra
  const q = p._q || (p._q = { x: 0, z: 0 }), o = p._o || (p._o = {}); q.x = nx; q.z = nz;
  // por riba do chan (tellados, saltos): os muros finos das beiras dos edificios non frean; as fachadas máis altas xa se trepan
  const elev = ny > groundH(nx, nz) + 1.5 ? 2.2 : 0;
  if (collideCircle(q, 0.32, ny + 0.4 + elev, o)) {
    nx = q.x; nz = q.z;
    if (o.x || o.z) { const l = Math.hypot(o.x, o.z) || 1, ux = o.x / l, uz = o.z / l, vn = XA.vx * ux + XA.vz * uz; if (vn < 0) { XA.vx -= vn * ux; XA.vz -= vn * uz; } }
    if (XA.st === 'swing' && XA.sw) XA.sw.om *= 0.6;            // bater na parede: perde velocidade
  }
  p.x = nx; p.z = nz; p.y = ny;
  // aterrar
  floor = xaFloor(p.x, p.z, p.y + 0.6);
  if (XA.st === 'swing' && p.y < floor) { p.y = floor; }   // rozar o chan sen soltar a corda
  else if (XA.st !== 'ground' && p.y <= floor && XA.vy <= 0) {
    p.y = floor; const hit = -XA.vy; XA.vy = 0; XA.st = 'ground'; XA.anchor = null;
    XA.vx *= 0.75; XA.vz *= 0.75; if (hit > 9 && G.shake !== undefined) G.shake = Math.min(1, hit / 30);
    if (inRiver(p.x, p.z)) xaSplash(p, 20);
  } else if (XA.st === 'ground') {
    if (p.y > floor + 0.5) { XA.st = 'air'; XA.vy = 0; }       // saír por un bordo do tellado
    else p.y = lerp(p.y, floor, Math.min(1, dt * 20));
  }
  xaPost(p, dt, water);
}
function xaPost(p, dt, water) {
  // pose e orientación
  const hs = XA.st === 'wall' ? Math.abs(XA.vy) : Math.hypot(XA.vx, XA.vz);
  if (XA.st !== 'ground' && XA.st !== 'wall' && hs > 1) p.yaw += angDiff(p.yaw, Math.atan2(XA.vx, XA.vz)) * Math.min(1, dt * 8);
  p.speed = hs;
  p.walk = lerp(p.walk, XA.st === 'ground' && hs > 0.2 ? 1 : XA.st === 'air' ? 0.4 : 0, dt * 8);
  p.run = lerp(p.run, hs > 3 ? 1 : 0, dt * 6); p.phase += dt * (XA.st === 'ground' ? hs * 2.4 : 6);
  p.armUp = lerp(p.armUp || 0, XA.st === 'swing' ? 1 : 0, Math.min(1, dt * 14));
  xaDrawRope(p);
  if (water && XA.st === 'ground' && hs > 2 && Math.random() < 0.4) world.smoke.emit(p.x, -0.9, p.z, 0, 1, 0, 0.5, 0.6, 0xbfefff, 0.5);
}
function xaSplash(p, n) { for (let i = 0; i < n; i++) world.smoke.emit(p.x + (Math.random() - 0.5), -0.8, p.z + (Math.random() - 0.5), (Math.random() - 0.5) * 4, 3 + Math.random() * 3, (Math.random() - 0.5) * 4, 0.35, 0.9, 0xcff4ff, 0.7); }

/* cámara: máis lonxe e con máis campo de visión canto máis rápido */
function xaciaCamera(dt) {
  const sp = Math.hypot(XA.vx, XA.vy, XA.vz);
  if (XA.st === 'wall' && XA.wall) { camYaw += angDiff(camYaw, Math.atan2(XA.wall.nx, XA.wall.nz)) * Math.min(1, dt * 2); camPitch = lerp(camPitch, 0.12, Math.min(1, dt * 2)); return { dist: camDist * 1.35, fov: 66, lift: 0.4 }; }
  if (XA.st !== 'ground' && sp > 4) { const want = Math.atan2(XA.vx, XA.vz) + Math.PI; camYaw += angDiff(camYaw, want) * Math.min(1, dt * 2.4); camPitch = lerp(camPitch, 0.34, Math.min(1, dt * 1.5)); }
  return { dist: camDist * 1.25 + Math.min(5, sp * 0.16), fov: 64 + Math.min(18, sp * 0.55), lift: XA.st === 'swing' ? 0.6 : 0 };
}

/* ==========================================================
   HISTORIA E MISIÓNS
   ========================================================== */
const XA_START = { x: -128, z: 168 };      // beira do Cabe xunto á Ponte Vella
function xaMissions() {
  const T = G.torre || { x: 205, z: 66 };
  return [
    { id: 'voo', name: 'Primeiro voo', time: 0, hour: 11,
      intro: [['A Xacia', 'Douscentos anos na poza da Ponte Vella e hoxe saio a mirar. A vila medrou... e o río, minguou.'], ['A Xacia', 'Imos ver se as cordas de auga aínda me aguantan. Ata a Torre da Homenaxe, de cornixa en cornixa.']],
      tip: isTouch ? 'AUGA: a primeira pulsación salta; a segunda, xa no aire, engancha a corda e mantela premida para balancearte. Se non hai onde enganchar, planeas. Contra unha fachada, trepas por ela.' : 'Espazo: a primeira pulsación salta; a segunda, xa no aire, engancha a corda e mantela premida para balancearte. Se non hai onde enganchar, planeas. Se chocas cunha fachada, trepas (W sobe, S baixa, Espazo salta fóra).',
      rings: [[-100, 120], [-40, 210], [30, 262], [110, 170], [T.x, T.z, 'torre']],
      outro: [['A Xacia', 'Dende aquí vese todo: o Cabe, o mosteiro, as vías... e unha mancha escura augas arriba.']] },
    { id: 'lixo', name: 'Lixo no Cabe', time: 150, hour: 13, items: 6,
      intro: [['A Xacia', 'Bolsas, latas, unha cadeira de praia! Alguén confunde o meu río cun colector.'], ['A Xacia', 'Recolle o lixo que flota antes de que a corrente o leve ao Miño.']],
      tip: 'Achégate a cada bolsa que flota (salta á auga: alí es moi rápida).',
      outro: [['A Xacia', 'Seis menos. Pero isto non o tiraron os veciños: o lixo baixa todo do mesmo sitio.']] },
    { id: 'tellados', name: 'A carreira dos tellados', time: 80, hour: 18,
      intro: [['A Xacia', 'Na Rúa do Cardeal díxolle un rapaz a outro que unha «sirena» anda polos tellados. Que aprendan como corre unha xacia.'], ['A Xacia', 'Aros por riba do Cardeal ata a Praza de España, sen tocar o chan se podes.']],
      rings: [[-224, 580], [-200, 537], [-147, 442], [-92, 357], [-23, 281], [38, 266]],
      outro: [['A Xacia', 'Ninguén me viu. Ou case ninguén: un señor da Fraternal xura que viu pasar unha troita xigante.']] },
    { id: 'verteduro', name: 'O verteduro', time: 0, hour: 22.5,
      intro: [['A Xacia', 'De noite cheira a gasóleo. A mancha sobe río arriba, cara ao Club Fluvial.'], ['A Xacia', 'Segue o rastro escuro na auga e atopa de onde sae.']],
      rings: [[30, -150], [150, -200], [230, -330], [270, -440]], valve: [296, -505],
      outro: [['A Xacia', 'Unha tubaxe vella, aberta de noite para aforrar unha depuradora. Pechada queda.'], ['A Xacia', 'Mañá o Cabe baixará claro. E se volven, xa saben onde vivo: debaixo da ponte, como sempre.']] },
  ];
}
function xaRingY(x, z, tag) {
  if (tag === 'torre' && G.torre) return G.torre.top + 3;
  let top = groundH(x, z) + 6;
  for (const b of xaNear(x, z, 14)) { const c = polyCentroid(b.poly); if (Math.hypot(c[0] - x, c[1] - z) < 18) top = Math.max(top, b._top + 3); }
  return top;
}
function xaRingMesh() {
  if (XA.ringMesh) return XA.ringMesh;
  const m = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.32, 10, 36), new THREE.MeshBasicMaterial({ color: 0x5fe0ff, transparent: true, opacity: 0.85 }));
  m.frustumCulled = false; G.scene.add(m); XA.ringMesh = m; return m;
}
function xaHud(txt) {
  let h = XA.hud;
  if (!h) { h = XA.hud = document.createElement('div'); h.id = 'xaHud'; h.style.cssText = 'position:fixed;left:50%;top:max(14px,env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:6;background:#0b1e24e6;color:#dff8ff;border:1px solid #5fe0ff66;border-radius:8px;padding:6px 14px;font:700 15px Barlow,sans-serif;pointer-events:none;white-space:nowrap'; document.body.appendChild(h); }
  h.hidden = !txt; if (txt) h.textContent = txt;
}
function xaSay(lines, then) {
  openDialog(lines.map(([w, t]) => ({ who: w, text: t })).concat(then ? [() => then()] : []));
}
function xaStartMission(i) {
  const L = xaMissions(), M = L[i];
  if (!M) { xaEnd(); return; }
  save.xacia.step = i; persist();
  G.hour = M.hour; envTimer = 0; lastEnvHour = -99;
  XA.mission = { i, def: M, ring: 0, t: 0, got: 0, items: [], done: false, started: false };
  bigMsg(`CAPÍTULO ${i + 1}`, M.name);
  setTimeout(() => xaSay(M.intro, () => { XA.mission.started = true; if (M.tip) toast(M.tip, 6); if (M.items) xaSpawnItems(M.items); }), 1400);
}
function xaSpawnItems(n) {
  // bolsas e latas flotando no tramo do Malecón
  const pts = RIVER.filter(([x, z]) => z > -160 && z < 200 && x > -160 && x < 200);
  const mat = new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.7 });
  for (let k = 0; k < n; k++) {
    const [x, z] = pts[Math.floor((k + 0.5) / n * pts.length)] || [0, 0];
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), mat); m.scale.set(1.3, 0.6, 1); m.position.set(x + (k % 2 ? 2 : -2), -0.95, z);
    G.scene.add(m); XA.mission.items.push(m);
  }
}
function xaFinishMission() {
  const X = XA.mission; if (!X || X.done) return; X.done = true;
  for (const m of X.items) G.scene.remove(m);
  if (XA.ringMesh) XA.ringMesh.visible = false; G.curTarget = null; xaHud(null);
  if (G.sfx && G.sfx.cash) G.sfx.cash();
  bigMsg('CAPÍTULO SUPERADO', X.def.name);
  setTimeout(() => xaSay(X.def.outro, () => { XA.mission = null; save.xacia.step = X.i + 1; persist(); setTimeout(() => xaStartMission(X.i + 1), 1500); }), 1600);
}
function xaFail(why) {
  const X = XA.mission; if (!X) return;
  for (const m of X.items) G.scene.remove(m);
  toast(why + ' Volve tentalo.', 4); XA.mission = null; xaHud(null);
  setTimeout(() => xaStartMission(X.i), 2500);
}
function xaEnd() {
  save.xacia.step = 99; persist(); xaHud(null);
  bigMsg('A XACIA DO CABE', 'Fin · o río segue a correr');
  setTimeout(() => toast('Podes seguir balanceándote por Monforte canto queiras.', 6), 3500);
}
function updateXaciaMission(dt) {
  const X = XA.mission; if (!X || !X.started || X.done || G.dialog) { if (XA.ringMesh && (!X || X.done)) XA.ringMesh.visible = false; return; }
  const M = X.def, p = G.player.ped; X.t += dt;
  if (M.time && X.t > M.time) { xaFail('Acabouse o tempo.'); return; }
  const left = M.time ? ` · ${Math.max(0, Math.ceil(M.time - X.t))} s` : '';
  if (M.rings && X.ring < M.rings.length) {
    const [rx, rz, tag] = M.rings[X.ring], ry = xaRingY(rx, rz, tag), ring = xaRingMesh();
    ring.visible = true; ring.position.set(rx, ry, rz); ring.rotation.y = XA.t * 1.2; ring.material.opacity = 0.65 + Math.sin(XA.t * 5) * 0.2;
    G.curTarget = { x: rx, z: rz };
    xaHud(`${M.name} · aro ${X.ring + 1}/${M.rings.length}${left}`);
    if (Math.hypot(p.x - rx, p.y + 1 - ry, p.z - rz) < 4.6 || (tag === 'torre' && Math.hypot(p.x - rx, p.z - rz) < 8 && p.y > ry - 6)) {
      X.ring++; if (G.sfx && G.sfx.ding) G.sfx.ding(); xaSplash({ x: rx, z: rz }, 0);
      for (let i = 0; i < 18; i++) world.smoke.emit(rx, ry, rz, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 0.3, 0.8, 0x9be8ff, 0.8);
    }
    return;
  }
  if (M.items) {
    const left2 = X.items.filter(m => m.parent);
    for (const m of left2) { m.position.y = -0.95 + Math.sin(XA.t * 2 + m.position.x) * 0.08; if (Math.hypot(p.x - m.position.x, p.z - m.position.z) < 2.2 && p.y < 1.5) { G.scene.remove(m); X.got++; if (G.sfx && G.sfx.ding) G.sfx.ding(); } }
    const rest = X.items.filter(m => m.parent);
    if (rest.length) { const n = rest.reduce((a, m) => Math.hypot(m.position.x - p.x, m.position.z - p.z) < Math.hypot(a.position.x - p.x, a.position.z - p.z) ? m : a); G.curTarget = { x: n.position.x, z: n.position.z }; xaHud(`${M.name} · ${X.got}/${M.items}${left}`); return; }
  }
  if (M.valve && !X.valveDone) {
    const [vx, vz] = M.valve; G.curTarget = { x: vx, z: vz }; xaHud(`${M.name} · pecha a válvula`);
    if (!X.valveMesh) { const g = new THREE.Group(), pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 4, 12), new THREE.MeshStandardMaterial({ color: 0x5a5048, roughness: 0.8 })); pipe.rotation.z = Math.PI / 2; g.add(pipe); const w = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 6, 16), new THREE.MeshStandardMaterial({ color: 0xc0392b })); w.position.set(0, 0.9, 0); w.rotation.x = Math.PI / 2; g.add(w); g.position.set(vx, groundH(vx, vz) + 0.5, vz); G.scene.add(g); X.items.push(g); X.valveMesh = g; }
    if (Math.random() < 0.5) world.smoke.emit(vx + 2, groundH(vx, vz) + 0.3, vz, 0.5, 0.2, 0, 0.6, 2.5, 0x111111, 0.6);
    if (Math.hypot(p.x - vx, p.z - vz) < 3) { X.valveDone = true; xaFinishMission(); }
    return;
  }
  xaFinishMission();
}

/* ---------- menú e arranque ---------- */
function initXaciaMenu() {
  if ($('btnXacia')) return;
  const after = $('martinBox') || $('btnMartin') || $('btnPlay'); if (!after) return;
  const b = document.createElement('button'); b.className = 'btn'; b.id = 'btnXacia'; b.innerHTML = 'A Xacia do Cabe<br><small>balancéate pola vila</small>'; b.style.lineHeight = '0.95';
  after.after(b);
  b.onclick = () => startXacia(!(save.xacia && save.xacia.step > 0 && save.xacia.step < 99) ? true : false);
}
function startXacia(fresh) {
  if (!save.xacia || fresh) save.xacia = { step: 0 };
  G.xacia = true;
  ['btnMartin', 'martinBox', 'btnStory', 'storyPwd', 'btnXacia'].forEach(id => { if ($(id)) $(id).hidden = true; });
  // aspecto: pel clara con reflexos de auga, cabelo longo verde escuro, escamas turquesa
  const p = G.player.ped; Object.assign(p.col, { skin: '#cfe6df', hair: '#1d5a4c', shirt: '#2a9a96', pants: '#1c5f74', shoe: '#0f3a40', sleeve: false }); p.female = true; world.crowd.paint(p);
  if (typeof PORTRAITS !== 'undefined' && typeof pixelFace === 'function') PORTRAITS['A Xacia'] = pixelFace({ skin: '#cfe6df', skinD: '#9cc7bb', hair: '#1d5a4c', shirt: '#2a9a96', collar: '#7fe3ff', smile: true, bg: '#0b2a33', bg2: '#2f8aa0' });
  G.startPos = { x: XA_START.x, z: XA_START.z, yaw: Math.PI };
  startGame();
  skipIntro();
  const lab = document.querySelector('#tbHand span'); if (lab) lab.innerHTML = '<b>≈</b>auga';
}
function xaciaAfterIntro() {
  const p = G.player.ped; XA.st = 'ground'; XA.vx = XA.vy = XA.vz = 0;
  p.x = XA_START.x; p.z = XA_START.z; p.y = xaFloor(p.x, p.z, 0);
  const i = save.xacia.step || 0;
  if (i >= 99) { toast('A Xacia do Cabe · modo libre de balanceo', 4); return; }
  if (i === 0) bigMsg('A XACIA DO CABE', 'Unha lenda da Ribeira Sacra, en Monforte');
  setTimeout(() => xaStartMission(i), i === 0 ? 2600 : 600);
}
