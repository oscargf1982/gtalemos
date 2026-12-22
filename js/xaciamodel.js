'use strict';
/* ==========================================================
   GTA LEMOS 27400 · A Xacia do Cabe en 3D (models/xacia.gltf.json, achegado polo autor)
   O modelo trae un esqueleto de 25 ósos (Z arriba, mirando a −Y) con pesos ríxidos.
   Non se usan os seus clips: os ósos móvense por código segundo o estado do xogo
   (parada, camiñar, correr, no aire, balanceo coa corda apuntando ao agarre, nado).
   ========================================================== */
const XAM = { tpl: null, loading: false, root: null, inner: null, bones: {}, rest: {}, shadow: null, ph: 0, tilt: new THREE.Quaternion(), hand: new THREE.Vector3(), ok: false, lastY: 0 };
const XAM_SCALE = 0.88;   // 2,08 m → ~1,83 m

function xamLoad() {
  if (XAM.tpl || XAM.loading || typeof THREE.GLTFLoader !== 'function') return;
  XAM.loading = true;
  new THREE.GLTFLoader().load('models/xacia.gltf.json?v=1', gl => { XAM.tpl = gl.scene; xamBuild(); }, undefined, e => { console.warn('xacia 3D', e); XAM.loading = false; });
}
function xamBuild() {
  const sc = XAM.tpl;
  XAM.root = new THREE.Group(); XAM.inner = new THREE.Group(); XAM.inner.rotation.x = -Math.PI / 2; XAM.inner.scale.setScalar(XAM_SCALE);
  XAM.root.add(XAM.inner); XAM.inner.add(sc);
  sc.traverse(o => {
    if (o.isBone) { XAM.bones[o.name] = o; XAM.rest[o.name] = o.quaternion.clone(); }
    if (o.isMesh) {
      o.frustumCulled = false; o.castShadow = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { m.metalness = Math.min(m.metalness ?? 0, 0.15); m.roughness = Math.max(m.roughness ?? 0.6, 0.55); m.needsUpdate = true; }
      if (o.geometry && !o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    }
  });
  // direccións de repouso de cada óso (cara ao fillo), no espazo do pai
  const B = XAM.bones, dir = (a, b) => B[b].position.clone().normalize();
  XAM.restDir = { UpperArm_L: dir('UpperArm_L', 'Forearm_L'), UpperArm_R: dir('UpperArm_R', 'Forearm_R'), Forearm_L: dir('Forearm_L', 'Hand_L'), Forearm_R: dir('Forearm_R', 'Hand_R'),
    Thigh_L: dir('Thigh_L', 'Shin_L'), Thigh_R: dir('Thigh_R', 'Shin_R'), Shin_L: dir('Shin_L', 'Foot_L'), Shin_R: dir('Shin_R', 'Foot_R') };
  const sg = new THREE.CircleGeometry(0.45, 16); sg.rotateX(-Math.PI / 2);
  XAM.shadow = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })); XAM.shadow.scale.set(1, 1, 0.7);
  XAM.root.visible = XAM.shadow.visible = false;
  G.scene.add(XAM.root, XAM.shadow); XAM.ok = true;
}
function xamActive() { return !!(G.xacia && XAM.ok && G.started && G.player && !G.player.car && G.player.ped); }

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _ea = new THREE.Euler();
// rotación local: Euler (X adiante/atrás das pernas, Y abrir os brazos, Z torcer) sobre a pose de repouso
function xamRot(n, x, y, z, k) {
  const b = XAM.bones[n]; if (!b) return;
  _ea.set(x, y || 0, z || 0); _qa.setFromEuler(_ea).premultiply(XAM.rest[n]);
  if (k == null || k >= 1) b.quaternion.copy(_qa); else b.quaternion.slerp(_qa, k);
}
// apuntar un óso a unha dirección dada en coordenadas do mundo
function xamAim(n, wx, wy, wz, k) {
  const b = XAM.bones[n]; if (!b) return;
  b.parent.updateMatrixWorld(true); b.parent.getWorldQuaternion(_qb).invert();
  _va.set(wx, wy, wz).normalize().applyQuaternion(_qb);
  _qa.setFromUnitVectors(XAM.restDir[n], _va).premultiply(XAM.rest[n]);
  b.quaternion.slerp(_qa, k == null ? 1 : k);
}

function updateXaciaModel(dt) {
  if (!G.xacia) { if (XAM.root) XAM.root.visible = XAM.shadow.visible = false; return; }
  if (!XAM.ok) { xamLoad(); return; }
  const act = xamActive(); XAM.root.visible = XAM.shadow.visible = act; if (!act) return;
  dt = Math.min(0.05, dt || 0.016);
  const p = G.player.ped, st = typeof XA !== 'undefined' ? XA.st : 'ground', T = G.t || 0;
  const sp = typeof XA !== 'undefined' ? Math.hypot(XA.vx, XA.vz) : 0, gy = typeof xaFloor === 'function' ? xaFloor(p.x, p.z, p.y) : groundH(p.x, p.z);
  const water = typeof inRiver === 'function' && inRiver(p.x, p.z) && p.y < -0.6;
  const K = Math.min(1, dt * 12);

  XAM.root.position.set(p.x, p.y, p.z);
  // orientación: de pé (yaw) e, colgada da corda, inclinada cara ao punto de enganche
  _qb.setFromAxisAngle(_vb.set(0, 1, 0), p.yaw);
  let tilt = 0;
  if (st === 'swing' && XA.anchor) {
    _va.set(XA.anchor.x - p.x, XA.anchor.y - (p.y + 1.6), XA.anchor.z - p.z).normalize();
    _qa.setFromUnitVectors(_vb.set(0, 1, 0), _va); _qa.slerp(new THREE.Quaternion(), 0.45);   // non totalmente aliñada coa corda
    _qb.premultiply(_qa); tilt = 1;
  } else if (st === 'air' && XA.glide) {
    _qa.setFromAxisAngle(_vb.set(1, 0, 0), 1.15); _qb.multiply(_qa); tilt = 1;
  } else if (st === 'air') {
    const vy = XA.vy; _qa.setFromAxisAngle(_vb.set(1, 0, 0), clamp(sp / 30, 0, 0.5) * (vy > 0 ? 0.6 : 1)); _qb.multiply(_qa);
  } else if (water && sp > 4) { _qa.setFromAxisAngle(_vb.set(1, 0, 0), 0.25); _qb.multiply(_qa); }
  XAM.tilt.slerp(_qb, Math.min(1, dt * (tilt ? 8 : 10)));
  XAM.root.quaternion.copy(XAM.tilt);
  XAM.root.updateMatrixWorld(true);

  const S = Math.sin, C = Math.cos;
  // o fondo do corpo: parada / camiñar / correr
  if (st === 'ground') {
    const run = clamp(sp / 9.5, 0, 1), walk = clamp(sp / 2, 0, 1);
    XAM.ph += dt * (sp > 0.3 ? 2.2 + sp * 0.85 : 0);
    const s = S(XAM.ph), c = C(XAM.ph), amp = (0.45 + run * 0.5) * walk;
    xamRot('Thigh_L', -s * amp, 0, 0, K); xamRot('Thigh_R', s * amp, 0, 0, K);
    xamRot('Shin_L', Math.max(0, -c) * amp * 1.5 + 0.05, 0, 0, K); xamRot('Shin_R', Math.max(0, c) * amp * 1.5 + 0.05, 0, 0, K);
    xamRot('UpperArm_L', s * amp * 0.9, 0, 0, K); xamRot('UpperArm_R', -s * amp * 0.9, 0, 0, K);
    xamRot('Forearm_L', -0.25 - run * 0.7, 0, 0, K); xamRot('Forearm_R', -0.25 - run * 0.7, 0, 0, K);
    xamRot('Spine', -run * 0.18, 0, 0, K); xamRot('Chest', S(T * 1.6) * 0.02 * (1 - walk), 0, -s * 0.12 * walk, K);
    xamRot('Head', run * 0.12, 0, 0, K); xamRot('Hips', 0, 0, s * 0.08 * walk, K);
    if (walk > 0.2) XAM.root.position.y += Math.abs(c) * 0.05 * walk;
  } else if (st === 'air' && XA.glide) {
    // planear: brazos en cruz que se moven un pouco, pernas estiradas cara atrás
    const rx = -C(p.yaw), rz = S(p.yaw), fl = S(T * 5) * 0.12;
    xamAim('UpperArm_L', rx, 0.08 + fl, rz, K * 0.6); xamAim('UpperArm_R', -rx, 0.08 - fl, -rz, K * 0.6);
    xamRot('Forearm_L', 0, 0, 0, K); xamRot('Forearm_R', 0, 0, 0, K);
    xamRot('Thigh_L', 0.15, 0, 0.05, K * 0.5); xamRot('Thigh_R', 0.15, 0, -0.05, K * 0.5);
    xamRot('Shin_L', 0.15, 0, 0, K * 0.5); xamRot('Shin_R', 0.15, 0, 0, K * 0.5);
    xamRot('Spine', -0.1, 0, 0, K); xamRot('Chest', 0, 0, 0, K); xamRot('Head', -0.7, 0, 0, K); xamRot('Hips', 0, 0, 0, K);
  } else if (st === 'air') {
    const up = XA.vy > 0;
    xamRot('Thigh_L', -0.9, 0, 0.1, K * 0.6); xamRot('Thigh_R', up ? -0.3 : -0.6, 0, -0.1, K * 0.6);
    xamRot('Shin_L', 1.4, 0, 0, K * 0.6); xamRot('Shin_R', up ? 0.6 : 1.0, 0, 0, K * 0.6);
    xamRot('UpperArm_L', 0, up ? -0.5 : 0.6, 0, K * 0.5); xamRot('UpperArm_R', 0, up ? 0.5 : -0.6, 0, K * 0.5);
    xamRot('Forearm_L', -0.3, 0, 0, K); xamRot('Forearm_R', -0.3, 0, 0, K);
    xamRot('Spine', 0.15, 0, 0, K * 0.5); xamRot('Chest', 0, 0, 0, K); xamRot('Head', -0.15, 0, 0, K); xamRot('Hips', 0, 0, 0, K);
  } else if (st === 'wall') {
    // trepar: mans arriba alternándose contra a fachada, pernas flexionadas
    XAM.ph += dt * Math.abs(XA.vy || 0) * 1.6 + dt * Math.hypot(XA.vx, XA.vz) * 1.2;
    const s = S(XAM.ph), fx = S(p.yaw), fz = C(p.yaw), rx = -C(p.yaw), rz = S(p.yaw);
    xamAim('UpperArm_L', fx * 0.35 + rx * 0.45, 0.75 + s * 0.35, fz * 0.35 + rz * 0.45, K);
    xamAim('UpperArm_R', fx * 0.35 - rx * 0.45, 0.75 - s * 0.35, fz * 0.35 - rz * 0.45, K);
    xamRot('Forearm_L', -0.6 + s * 0.4, 0, 0, K); xamRot('Forearm_R', -0.6 - s * 0.4, 0, 0, K);
    xamRot('Thigh_L', -0.9 - s * 0.45, 0, 0.15, K); xamRot('Thigh_R', -0.9 + s * 0.45, 0, -0.15, K);
    xamRot('Shin_L', 1.3 + s * 0.3, 0, 0, K); xamRot('Shin_R', 1.3 - s * 0.3, 0, 0, K);
    xamRot('Spine', 0.1, 0, 0, K); xamRot('Chest', 0, 0, s * 0.08, K); xamRot('Head', -0.35, 0, 0, K); xamRot('Hips', 0, 0, -s * 0.06, K);
  } else if (st === 'swing') {
    // brazo dereito estirado cara ao enganche; o esquerdo aberto; pernas xuntas que se deixan arrastrar
    const A = XA.anchor;
    if (A) { const h = XAM.bones.UpperArm_R; h.getWorldPosition(_vb); xamAim('UpperArm_R', A.x - _vb.x, A.y - _vb.y, A.z - _vb.z, K); xamRot('Forearm_R', 0, 0, 0, K); }
    xamRot('UpperArm_L', 0.3, -0.7, 0, K * 0.6); xamRot('Forearm_L', -0.5, 0, 0, K);
    const w = XA.sw ? XA.sw.om : 0;
    xamRot('Thigh_L', clamp(-w * 0.25, -0.6, 0.6) - 0.15, 0, 0, K * 0.5); xamRot('Thigh_R', clamp(-w * 0.25, -0.6, 0.6) + 0.1, 0, 0, K * 0.5);
    xamRot('Shin_L', 0.5, 0, 0, K * 0.5); xamRot('Shin_R', 0.25, 0, 0, K * 0.5);
    xamRot('Spine', 0, 0, 0, K); xamRot('Chest', 0, 0, 0, K); xamRot('Head', -0.2, 0, 0, K); xamRot('Hips', 0, 0, 0, K);
  }
  // cola con movemento secundario (máis rápida canto máis velocidade)
  const gl = st === 'air' && XA.glide, tw = T * (gl ? 7 : 3 + sp * 0.3), ta = gl ? 0.45 : 0.12 + clamp(sp / 20, 0, 0.25);
  xamRot('TailBase', 0.1, 0, 0, K);
  xamRot('Tail_01', 0.15 + (st !== 'ground' ? 0.25 : 0), S(tw) * ta, 0, K);
  xamRot('Tail_02', 0.1, S(tw - 0.8) * ta * 1.3, 0, K);
  xamRot('Tail_03', 0.1, S(tw - 1.6) * ta * 1.6, 0, K);
  xamRot('TailFin', 0, S(tw - 2.4) * ta * 1.8, 0, K);

  XAM.root.updateMatrixWorld(true);
  if (XAM.bones.Hand_R) XAM.bones.Hand_R.getWorldPosition(XAM.hand);
  XAM.shadow.position.set(p.x, gy + 0.03, p.z);
  const hgt = Math.max(0, p.y - gy); XAM.shadow.material.opacity = 0.32 * Math.max(0.15, 1 - hgt / 12); XAM.shadow.scale.set(1 + hgt * 0.03, 1, 0.7 + hgt * 0.02);
}
