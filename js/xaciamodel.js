'use strict';
/* ==========================================================
   GTA LEMOS 27400 · A Xacia do Cabe en 3D, versión 2 (modelos do autor)
   models/xacia_terra.gltf.json (Idle, Walk, Run, Jump, Attack) en terra e
   models/xacia_auga.gltf.json (Idle, SwimIdle, Swim, Attack) no río. Y arriba, +Z adiante.
   Balancearse, trepar e planear non teñen clip: eses movementos fanse por código.
   ========================================================== */
const XAM = { forms: {}, loading: false, ok: false, cur: null, root: null, shadow: null, tilt: 0, pitch: 0, hand: new THREE.Vector3(), atk: 0, wantAtk: false, ph: 0 };

function xamLoad() {
  if (XAM.loading || typeof THREE.GLTFLoader !== 'function') return;
  XAM.loading = true;
  const L = new THREE.GLTFLoader();
  const one = (k, url) => L.load(url, gl => { XAM.forms[k] = xamForm(gl); if (XAM.forms.terra && XAM.forms.auga) xamBuild(); }, undefined, e => { console.warn('xacia 3D', e); XAM.loading = false; });
  one('terra', 'models/xacia_terra.gltf.json?v=2'); one('auga', 'models/xacia_auga.gltf.json?v=2');
}
function xamForm(gl) {
  const sc = gl.scene, F = { sc, bones: {}, rest: {}, mixer: new THREE.AnimationMixer(sc), act: {}, now: null, proc: false };
  sc.traverse(o => {
    if (o.isBone) { F.bones[o.name] = o; F.rest[o.name] = o.quaternion.clone(); }
    if (o.isMesh) {
      o.frustumCulled = false;
      for (const m of (Array.isArray(o.material) ? o.material : [o.material])) { m.metalness = Math.min(m.metalness ?? 0, 0.4); m.needsUpdate = true; }
    }
  });
  for (const c of gl.animations) {
    // o salto vertical xa o fai o xogo: quítase o desprazamento do corpo do clip Jump
    if (c.name === 'Jump') c.tracks = c.tracks.filter(t => !/^(Root|Hips)\.position$/.test(t.name));
    const a = F.mixer.clipAction(c);
    if (c.name === 'Jump' || c.name === 'Attack') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    F.act[c.name] = a;
  }
  return F;
}
function xamBuild() {
  XAM.root = new THREE.Group();
  for (const k in XAM.forms) { XAM.root.add(XAM.forms[k].sc); XAM.forms[k].sc.visible = false; }
  const sg = new THREE.CircleGeometry(0.45, 16); sg.rotateX(-Math.PI / 2);
  XAM.shadow = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })); XAM.shadow.scale.set(1, 1, 0.7);
  XAM.root.visible = XAM.shadow.visible = false;
  G.scene.add(XAM.root, XAM.shadow); XAM.ok = true;
}
function xamActive() { return !!(G.xacia && XAM.ok && G.started && G.player && !G.player.car && G.player.ped); }
function xamAttack() { XAM.wantAtk = true; }

function xamPlay(F, name, speed) {
  const a = F.act[name]; if (!a) return;
  a.timeScale = speed || 1;
  if (F.now === name) return;
  const prev = F.now && F.act[F.now];
  a.reset().setEffectiveWeight(1).play();
  if (prev) a.crossFadeFrom(prev, 0.18, false);
  F.now = name; F.proc = false;
}
// pasar a mover os ósos por código sen que salte a pose
function xamProc(F) {
  if (F.proc) return;
  const keep = {}; for (const n in F.bones) keep[n] = F.bones[n].quaternion.clone();
  F.mixer.stopAllAction(); F.now = null; F.proc = true;
  for (const n in keep) F.bones[n].quaternion.copy(keep[n]);
}
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _qr = new THREE.Quaternion();
// apuntar un óso (cara ao seu fillo) nunha dirección en coordenadas do personaxe: x esquerda, y arriba, z adiante
function xamAim(F, n, child, x, y, z, k) {
  const b = F.bones[n], c = F.bones[child]; if (!b || !c) return;
  b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(_qb).invert();
  XAM.root.getWorldQuaternion(_qr);
  _va.set(x, y, z).normalize().applyQuaternion(_qr).applyQuaternion(_qb);
  _vb.copy(c.position).normalize().applyQuaternion(F.rest[n]);
  _qa.setFromUnitVectors(_vb, _va).multiply(F.rest[n]);
  b.quaternion.slerp(_qa, k);
}
function xamLimbs(F, P, k) {
  // P: [brazo E, antebrazo E, brazo D, antebrazo D, coxa E, perna E, coxa D, perna D]; E = esquerda (+X)
  const S = F.bones.UpperArmL && F.bones.UpperArmL.getWorldPosition(_va).clone(), T = F.bones.UpperArmR && F.bones.UpperArmR.getWorldPosition(_vb).clone();
  XAM.root.getWorldQuaternion(_qr);
  const lIsL = !S || !T || S.sub(T).dot(_va.set(1, 0, 0).applyQuaternion(_qr)) >= 0;   // que sufixo cae á esquerda
  const a = lIsL ? 'L' : 'R', b = lIsL ? 'R' : 'L';
  [['UpperArm' + a, 'Forearm' + a], ['Forearm' + a, 'Hand' + a], ['UpperArm' + b, 'Forearm' + b], ['Forearm' + b, 'Hand' + b],
   ['Thigh' + a, 'Shin' + a], ['Shin' + a, 'Foot' + a], ['Thigh' + b, 'Shin' + b], ['Shin' + b, 'Foot' + b]]
    .forEach(([n, c], i) => { if (P[i]) xamAim(F, n, c, P[i][0], P[i][1], P[i][2], k); });
  return b;   // sufixo da man dereita
}

function updateXaciaModel(dt) {
  if (!G.xacia) { if (XAM.root) XAM.root.visible = XAM.shadow.visible = false; return; }
  if (!XAM.ok) { xamLoad(); return; }
  const act = xamActive(); XAM.root.visible = XAM.shadow.visible = act; if (!act) return;
  dt = Math.min(0.05, dt || 0.016);
  const p = G.player.ped, st = XA.st, T = G.t || 0, sp = Math.hypot(XA.vx, XA.vz);
  const gy = xaFloor(p.x, p.z, p.y), water = inRiver(p.x, p.z) && p.y < -0.6 && st !== 'swing' && st !== 'wall';
  const F = XAM.forms[water ? 'auga' : 'terra'];
  if (XAM.cur !== F) { if (XAM.cur) { XAM.cur.sc.visible = false; XAM.cur.mixer.stopAllAction(); XAM.cur.now = null; XAM.cur.proc = false; } F.sc.visible = true; XAM.cur = F; }
  if (XAM.wantAtk) { XAM.wantAtk = false; XAM.atk = 1.05; F.now = null; }
  XAM.atk = Math.max(0, XAM.atk - dt);
  const glide = st === 'air' && XA.glide, proc = !water && !XAM.atk && (st === 'swing' || st === 'wall' || glide);

  // inclinación só para o que non ten clip (planear e balanceo); xírase arredor da cadeira
  const wantPitch = water ? 0 : glide ? 1.15 : st === 'swing' && XA.sw ? clamp(-XA.sw.th * 0.55, -0.6, 0.6) : 0;
  XAM.pitch = lerp(XAM.pitch, wantPitch, Math.min(1, dt * 9));
  _qa.setFromAxisAngle(_va.set(0, 1, 0), p.yaw); _qb.setFromAxisAngle(_va.set(1, 0, 0), XAM.pitch); XAM.root.quaternion.copy(_qa).multiply(_qb);
  const hip = 0.92; _va.set(0, hip, 0).applyQuaternion(XAM.root.quaternion);
  XAM.root.position.set(p.x - _va.x, p.y + hip - _va.y, p.z - _va.z);

  if (water) {
    // nadando: medio corpo baixo a superficie (o clip Swim xa deita o torso)
    const mov = sp > 0.5;
    XAM.root.position.y -= mov ? 0.78 : 0.92;
    if (XAM.atk) xamPlay(F, 'Attack'); else xamPlay(F, mov ? 'Swim' : 'SwimIdle', mov ? clamp(sp / 4, 0.8, 1.8) : 1);
  } else if (XAM.atk) xamPlay(F, 'Attack');
  else if (!proc) {
    if (st === 'air') xamPlay(F, 'Jump', 1.2);
    else if (sp < 0.3) xamPlay(F, 'Idle');
    else if (sp < 3) xamPlay(F, 'Walk', clamp(sp / 1.5, 0.7, 1.8));
    else xamPlay(F, 'Run', clamp(sp / 5, 0.8, 1.8));
  } else xamProc(F);
  if (!F.proc) F.mixer.update(dt);
  XAM.root.updateMatrixWorld(true);

  if (F.proc) {
    const K = Math.min(1, dt * 12), S = Math.sin;
    if (st === 'wall') {
      // trepar: mans arriba alternándose, pernas flexionadas
      XAM.ph += dt * Math.abs(XA.vy || 0) * 1.6 + dt * sp * 1.2; const s = S(XAM.ph);
      xamLimbs(F, [[0.55, 0.55 + s * 0.35, 0.45], [0.1, 1, 0.3], [-0.55, 0.55 - s * 0.35, 0.45], [-0.1, 1, 0.3],
        [0.25, -0.5 + s * 0.4, 0.75], [0, -1, -0.35], [-0.25, -0.5 - s * 0.4, 0.75], [0, -1, -0.35]], K);
    } else if (glide) {
      // planear: brazos en cruz que se moven un pouco, pernas estiradas
      const f = S(T * 5) * 0.12;
      xamLimbs(F, [[1, 0.08 + f, 0], [1, 0.08 + f, 0], [-1, 0.08 - f, 0], [-1, 0.08 - f, 0], [0.08, -1, -0.12], [0, -1, -0.15], [-0.08, -1, -0.12], [0, -1, -0.15]], K * 0.6);
    } else {
      // balanceo: brazo dereito ao agarre, esquerdo aberto, pernas que se deixan arrastrar
      const w = XA.sw ? clamp(XA.sw.om * 0.4, -0.7, 0.7) : 0;
      const side = xamLimbs(F, [[0.8, -0.45, -0.3], [0.6, -0.6, 0.2], null, null, [0.06, -1, -w + 0.2], [0, -1, -w - 0.3], [-0.06, -1, -w - 0.1], [0, -1, -w - 0.35]], K * 0.7);
      const A = XA.anchor, u = F.bones['UpperArm' + side];
      if (A && u) {
        u.getWorldPosition(_va); XAM.root.getWorldQuaternion(_qr).invert();
        const d = new THREE.Vector3(A.x - _va.x, A.y - _va.y, A.z - _va.z).normalize().applyQuaternion(_qr);
        xamAim(F, 'UpperArm' + side, 'Forearm' + side, d.x, d.y, d.z, K); xamAim(F, 'Forearm' + side, 'Hand' + side, d.x, d.y, d.z, K);
      }
    }
    XAM.root.updateMatrixWorld(true);
  }
  // man dereita (de onde sae a corda)
  const hl = F.bones.HandL, hr = F.bones.HandR;
  if (hl && hr) { hl.getWorldPosition(_va); hr.getWorldPosition(_vb); const rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw); XAM.hand.copy((_va.x - _vb.x) * rx + (_va.z - _vb.z) * rz > 0 ? _va : _vb); }
  XAM.shadow.visible = !water;
  XAM.shadow.position.set(p.x, gy + 0.03, p.z);
  const hgt = Math.max(0, p.y - gy); XAM.shadow.material.opacity = 0.32 * Math.max(0.15, 1 - hgt / 12); XAM.shadow.scale.set(1 + hgt * 0.03, 1, 0.7 + hgt * 0.02);
}
