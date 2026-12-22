'use strict';
/* ==========================================================
   GTA LEMOS 27400 · A Xacia do Cabe: «A Cuncha do Pacto»
   Fío de sete capítulos. A lenda (a cuncha, o Secaño) é INVENTADA para o xogo;
   apóiase en datos de Monforte: os lemavos e o Castro Dactonio en San Vicente,
   a Ponte Vella, a chegada do tren e o Colexio do cardeal Rodrigo de Castro (1593).
   Cada capítulo é unha lista de pasos: rings · talk · items · chase · boss
   ========================================================== */
const XH = { marker: null, boss: null };
const XAH_V = 2;   // versión da historia (partidas antigas comezan de novo)

const xhNPC = id => {
  if (id === 'concha') { const K = G.kiosk; return K ? { x: K.cx, z: K.cz, y: groundH(K.cx, K.cz) } : { x: 730, z: -589, y: 0 }; }
  const n = NPCS.find(q => q.id === id); return n ? n.p : null;
};
const XH_NOME = { virginia: 'Virginia Bolsas', currito: 'Currito el Mago', spasic: 'El Spasic', damian: 'Damián Selfies', emre: 'Jusé', ivan: 'Iván Nogal', concha: 'Dona Concha', pacho: 'Pancho Camisolas' };

/* puntos sobre tellados arredor de (x,z): n edificios distintos, separados entre si */
function xhRoofs(x, z, n, r) {
  const L = [...xaNear(x, z, r)].filter(b => { const h = b._top - groundH(b.cx, b.cz); return h > 6 && h < 20 && inPoly(b.cx, b.cz, b.poly); })
    .sort((a, b) => Math.hypot(a.cx - x, a.cz - z) - Math.hypot(b.cx - x, b.cz - z));
  const out = [];
  for (const b of L) { if (out.length >= n) break; if (out.every(q => Math.hypot(q[0] - b.cx, q[2] - b.cz) > 25)) out.push([b.cx, b._top + xaRoofH(b, b.cx, b.cz) + 1, b.cz]); }
  while (out.length < n) { const a = out.length * 2.1; const px = x + Math.cos(a) * 20, pz = z + Math.sin(a) * 20; out.push([px, groundH(px, pz) + 1.2, pz]); }
  return out;
}
/* o tellado máis alto preto de (x,z) */
function xhTallest(x, z, r) {
  let best = null, bh = 0;
  for (const b of xaNear(x, z, r)) { if (!inPoly(b.cx, b.cz, b.poly)) continue; const h = b._top - groundH(b.cx, b.cz); if (h > bh && Math.hypot(b.cx - x, b.cz - z) < r) { bh = h; best = b; } }
  return best ? [[best.cx, best._top + xaRoofH(best, best.cx, best.cz) + 1, best.cz]] : [[x, groundH(x, z) + 8, z]];
}
/* lixo flotando no Cabe, no tramo do Malecón */
function xhRiverPts(n) {
  const pts = RIVER.filter(([x, z]) => z > -160 && z < 200 && x > -160 && x < 200), out = [];
  for (let k = 0; k < n; k++) { const [x, z] = pts[Math.floor((k + 0.5) / n * pts.length)] || [0, 0]; out.push([x + (k % 2 ? 2 : -2), -0.6, z]); }
  return out;
}
/* aros dende onde estea ata o destino */
function xhPath(to, n) {
  const p = G.player.ped, t = xhNPC(to), out = [];
  if (!t) return out;
  for (let k = 1; k <= n; k++) out.push([lerp(p.x, t.x, k / (n + 1)), lerp(p.z, t.z, k / (n + 1))]);
  return out;
}

function xaMissions() {
  const T = G.torre || { x: 164, z: 40 };
  const X = (t) => ['A Xacia', t];
  return [
    { name: 'A cuncha rachada', hour: 11,
      intro: [X('Douscentos anos durmindo na poza da Ponte Vella. Espertoume a sede: o Cabe leva cada día menos auga.'),
        ['Narrador', 'Contan que cando os lemavos vivían no Castro Dactonio, no alto de San Vicente, fixeron un pacto co río: eles coidaban a auga e a auga coidaba o val.'],
        ['Narrador', 'O selo do pacto é unha cuncha de ouro. A gardiá do Cabe lévaa ao pescozo.'],
        X('E a miña está rachada. Fáltanlle tres anacos. Teño que mirar o val dende o máis alto.')],
      steps: [{ t: 'rings', label: 'Sobe á Torre da Homenaxe', rings: [[-100, 120], [-40, 190], [40, 150], [110, 90], [T.x, T.z, 'torre']] }],
      outro: [X('Agora véxoo. Unha sombra seca repta río arriba: o Secaño, a sede que non ten fondo.'),
        X('Esperta cando unha vila esquece o seu río. Para pechalo preciso os tres anacos: o da Auga, o do Ferro e o da Pedra.')] },

    { name: 'O que viu Virginia', hour: 13,
      intro: [X('O anaco da Auga caeu preto da ponte. Alguén tivo que velo. Alí anda unha muller cargada de bolsas.')],
      steps: [
        { t: 'talk', npc: 'virginia', label: 'Fala con Virginia Bolsas', lines: [['Virginia Bolsas', '¡Ai, filla, que pintas levas! ¿Vas de Entroido?'], X('Busco unha cousa que brilla e que caeu ao río.'),
          ['Virginia Bolsas', 'No río o que brilla son latas. Había de todo: bolsas, botellas... Limpa iso primeiro e verás se queda algo que brille.']] },
        { t: 'items', label: 'Lixo no Cabe', n: 6, color: 0xe8e2d0, pts: () => xhRiverPts(6) },
        { t: 'talk', npc: 'virginia', label: 'Volve onde Virginia', lines: [['Virginia Bolsas', 'Mira que ben queda o río. Agora acórdome: un anaco dourado pescouno un rapaz e marchou en bicicleta cara ao parque.'],
          ['Virginia Bolsas', 'Ese non para quieto. No parque sempre está o mago do balón, pregúntalle a el.']] },
      ],
      outro: [X('Unha bicicleta contra unha xacia. Pobre bicicleta.')] },

    { name: 'O mago e o ciclista', hour: 17,
      intro: [X('Ao Parque dos Condes. Hai que atopar o mago do balón.')],
      steps: [
        { t: 'talk', npc: 'currito', label: 'Fala con Currito el Mago', lines: [['Currito el Mago', 'Para que vexa algo un mago ten que estar mirando... e eu mirei. O Spasic pasa por aquí dando voltas cunha medalla nova.'],
          ['Currito el Mago', 'Pero en canto te vexa vai apertar os pedais. Imaxino que sabes correr.'], X('Sei voar un pouco.')] },
        { t: 'chase', npc: 'spasic', label: 'Alcanza a El Spasic' },
        { t: 'talk', npc: 'spasic', label: 'Recupera o anaco', lines: [['El Spasic', '¡Vale, vale! ¡Que me afogas! Pensei que era unha chapa boa.'], X('É o anaco da Auga. Sen el o Cabe é unha cuneta.'),
          ['El Spasic', 'Toma. E se preguntan, eu non pescaba: facía limpeza.']] },
      ],
      outro: [X('Primeiro anaco: a Auga. A cuncha xa canta un pouco máis alto.')] },

    { name: 'A foto da sirena', hour: 19,
      intro: [X('Din que un tal Damián anda ensinando unha foto dunha «sirena» polos tellados. Sirena! Que falta de respecto.')],
      steps: [
        { t: 'rings', label: 'Cruza a vila ata Damián', rings: () => xhPath('damian', 6) },
        { t: 'talk', npc: 'damian', label: 'Fala con Damián Selfies', lines: [['Damián Selfies', '¡Es ti! ¡A sirena! Un selfie, un só, que isto peta.'], X('Xacia. Non sirena. Ensíname a foto.'),
          ['Damián Selfies', 'Saíches movida. Pero mira o fondo: hai algo dourado brillando na estación, onde os trens.'], X('O ferro... Cando chegou o tren, o anaco do Ferro marchou cos raís.')] },
      ],
      outro: [X('E borra esa foto. Ou mellor non: que se lembren de que no Cabe vive alguén.')] },

    { name: 'O ferro e o tren', hour: 20,
      intro: [X('Monforte medrou co ferrocarril. O anaco do Ferro ten que andar pola estación.')],
      steps: [
        { t: 'talk', npc: 'emre', label: 'Pregunta a Jusé na estación', lines: [['Jusé', 'Ouro na estación? Aquí o único que cae do ceo son pingas... e hoxe non chove.'], X('Non choveu. Entón esas pingas que brillan nos tellados son miñas.'),
          ['Jusé', 'Pois sobe ti, que eu teño vertixe.']] },
        { t: 'items', label: 'Pingas de lembranza nos tellados', n: 3, color: 0x6fdcff, pts: () => { const t = xhNPC('emre'); return xhRoofs(t.x - 30, t.z, 3, 130); } },
        { t: 'talk', npc: 'ivan', label: 'Ensínalle as pingas a Iván Nogal', lines: [['Iván Nogal', 'Cada pinga é unha lembranza do tren: maletas, adeuses, o asubío das locomotoras.'], ['Iván Nogal', 'O anaco que buscas levouno Concha para o quiosco. Dixo que era unha cuncha bonita.'], X('Claro. Unha cuncha para Concha.')] },
        { t: 'talk', npc: 'concha', label: 'Visita o quiosco de Dona Concha', lines: [['Dona Concha', 'Esta cunchiña? Téñoa de pisapapeis. Pesa o seu, eh.'], X('Pesa porque leva dentro todos os trens que pasaron.'),
          ['Dona Concha', 'Pois leva, leva. Pero á vila cóntalle ti de onde vén, que logo se esquece todo.']] },
      ],
      outro: [X('Dous de tres. Falta o da Pedra, o máis vello e o máis teimudo.')] },

    { name: 'A pedra da Compañía', hour: 21,
      intro: [X('A pedra garda o que a xente esquece. O Colexio do Cardeal leva en pé séculos. Alguén da praza saberá algo.')],
      steps: [
        { t: 'talk', npc: 'pacho', label: 'Fala con Pancho Camisolas na Compañía', lines: [['Pancho Camisolas', 'O Colexio empezouno o cardeal Rodrigo de Castro en 1593. Iso sábeo aquí calquera.'],
          ['Pancho Camisolas', 'O que non sabe calquera é que de noite brilla unha cousa no máis alto. Eu pensei que era unha camiseta amarela.'], X('Non é unha camiseta. Gárdame o sitio.')] },
        { t: 'items', label: 'Rube ao máis alto', n: 1, color: 0xffd54a, pts: () => { const t = xhNPC('pacho'); return xhTallest(t.x, t.z, 90); } },
      ],
      outro: [X('Os tres anacos. A cuncha está enteira outra vez.'), ['Narrador', 'Río abaixo, o Cabe deixa de correr. O Secaño sabe que xa vén por el.']] },

    { name: 'O Secaño', hour: 22.5,
      intro: [['O Secaño', 'Xacia... Mírame. Son cada bolsa tirada, cada verquido calado, cada lenda que ninguén conta.'],
        X('Es o que queda cando unha vila vira as costas ao río. Pero hoxe lembráronse.'),
        X('Ten cinco ollos de sombra. Balancéate ata cada un e tócao coa cuncha.')],
      steps: [{ t: 'boss', label: 'Apaga os ollos do Secaño' }],
      outro: [['O Secaño', 'Se volven esquecer... volverei...'], X('Entón haberá que contalo moitas veces.'),
        ['Narrador', 'O Cabe volveu baixar cheo. Din que de noite, na Ponte Vella, aínda se ve unha cola turquesa entre os arcos.'],
        X('Din ben. Debaixo da ponte, como sempre.')] },
  ];
}

/* ---------- marcadores ---------- */
function xhMarker() {
  if (XH.marker) return XH.marker;
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0xffd54a }));
  m.frustumCulled = false; G.scene.add(m); XH.marker = m; return m;
}
function xhItem(pt, color) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshBasicMaterial({ color })));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false })));
  g.position.set(...pt); g.userData.y = pt[1]; G.scene.add(g); return g;
}
function xhBoss() {
  // no medio do río, augas arriba da Ponte Vella
  const q = RIVER.reduce((a, m) => Math.hypot(m[0] + 120, m[1] - 110) < Math.hypot(a[0] + 120, a[1] - 110) ? m : a), c = [q[0], q[1]], g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x14100c, emissive: 0x4a0f08, roughness: 1, transparent: true, opacity: 0.9, flatShading: true });
  const body = new THREE.Group();
  for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2 - i * 0.28, 1), dark); s.position.set(Math.sin(i * 1.3) * 2.2, 1.5 + i * 1.7, Math.cos(i * 1.7) * 2.2); body.add(s); }
  body.position.set(c[0], -1, c[1]); g.add(body);
  const eyes = [4, 6, 8, 7, 9].map((h, i) => { const a = i / 5 * Math.PI * 2; return xhItem([c[0] + Math.cos(a) * 11, h, c[1] + Math.sin(a) * 11], 0xff3b30); });
  G.scene.add(g);
  return { g, body, eyes, c };
}

/* ---------- motor de capítulos ---------- */
function xhClear(X) {
  for (const m of X.items) G.scene.remove(m);
  X.items = [];
  if (XH.boss) { G.scene.remove(XH.boss.g); for (const e of XH.boss.eyes) G.scene.remove(e); XH.boss = null; }
  if (XH.marker) XH.marker.visible = false;
  if (XA.ringMesh) XA.ringMesh.visible = false;
  G.curTarget = null; xaHud(null);
}
if (typeof PORTRAITS !== 'undefined' && typeof pixelFace === 'function') PORTRAITS['O Secaño'] = pixelFace({ skin: '#3a2f28', skinD: '#1d1612', hair: '#0c0a08', shirt: '#14100c', collar: '#ff3b30', angry: true, bg: '#1a0f0c', bg2: '#5a2014' });
function xaStartMission(i) {
  const L = xaMissions(), M = L[i];
  if (!M) { xaEnd(); return; }
  if (XA.mission) xhClear(XA.mission);
  save.xacia.step = i; save.xacia.v = XAH_V; persist();
  G.hour = M.hour; envTimer = 0; lastEnvHour = -99;
  const X = XA.mission = { i, def: M, s: 0, t: 0, ring: 0, items: [], done: false, started: false, ready: false };
  bigMsg(`CAPÍTULO ${i + 1} · de ${L.length}`, M.name);
  setTimeout(() => { if (XA.mission === X) xaSay(M.intro, () => { X.started = true; }); }, 1400);
}
function xhNextStep() {
  const X = XA.mission; xhClear(X); X.s++; X.ready = false; X.ring = 0; X.t = 0;
  if (G.sfx && G.sfx.ding) G.sfx.ding();
  if (X.s >= X.def.steps.length) xaFinishMission();
}
function xaFinishMission() {
  const X = XA.mission; if (!X || X.done) return; X.done = true; xhClear(X);
  if (G.sfx && G.sfx.cash) G.sfx.cash();
  bigMsg('CAPÍTULO SUPERADO', X.def.name);
  setTimeout(() => xaSay(X.def.outro, () => { XA.mission = null; save.xacia.step = X.i + 1; persist(); setTimeout(() => xaStartMission(X.i + 1), 1500); }), 1600);
}
function xaEnd() {
  save.xacia.step = 99; save.xacia.v = XAH_V; persist(); xaHud(null);
  bigMsg('A XACIA DO CABE', 'Fin · o río segue a correr');
  setTimeout(() => toast('Podes seguir balanceándote por Monforte canto queiras.', 6), 3500);
}
const xhNear = (p, t, d, dy) => Math.hypot(p.x - t.x, p.z - t.z) < d && Math.abs(p.y - (t.y || 0)) < dy;
function updateXaciaMission(dt) {
  const X = XA.mission;
  if (!X || !X.started || X.done || G.dialog) { if (XH.marker) XH.marker.visible = false; return; }
  const p = G.player.ped, S = X.def.steps[X.s]; if (!S) { xaFinishMission(); return; }
  X.t += dt;
  const hud = extra => xaHud(`${X.def.name} · ${S.label}${extra || ''}`);
  if (!X.ready) {   // preparar o paso
    X.ready = true;
    if (S.t === 'rings') X.rings = typeof S.rings === 'function' ? S.rings() : S.rings;
    if (S.t === 'items') X.items = S.pts().map(pt => xhItem(pt, S.color));
    if (S.t === 'boss') { XH.boss = xhBoss(); X.hits = 0; }
    toast(S.label, 3);
  }
  const mk = xhMarker(); mk.visible = false;
  const target = (x, y, z) => { G.curTarget = { x, z }; mk.visible = true; mk.position.set(x, y + Math.sin(XA.t * 3) * 0.25, z); mk.rotation.y = XA.t * 2; };

  if (S.t === 'rings') {
    if (X.ring >= X.rings.length) { xhNextStep(); return; }
    const [rx, rz, tag] = X.rings[X.ring], ry = xaRingY(rx, rz, tag), ring = xaRingMesh();
    ring.visible = true; ring.position.set(rx, ry, rz); ring.rotation.y = XA.t * 1.2; ring.material.opacity = 0.65 + Math.sin(XA.t * 5) * 0.2;
    G.curTarget = { x: rx, z: rz }; hud(` · aro ${X.ring + 1}/${X.rings.length}`);
    if (Math.hypot(p.x - rx, p.y + 1 - ry, p.z - rz) < 4.6 || (tag === 'torre' && Math.hypot(p.x - rx, p.z - rz) < 8 && p.y > ry - 6)) {
      X.ring++; if (G.sfx && G.sfx.ding) G.sfx.ding();
      for (let i = 0; i < 18; i++) world.smoke.emit(rx, ry, rz, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 0.3, 0.8, 0x9be8ff, 0.8);
    }
  } else if (S.t === 'talk') {
    const t = xhNPC(S.npc); if (!t) { xhNextStep(); return; }
    target(t.x, (t.y || 0) + 3, t.z); hud();
    if (xhNear(p, t, S.npc === 'spasic' ? 6 : 3.4, 3) && XA.st === 'ground') {
      XA.vx = XA.vz = 0; p.yaw = Math.atan2(t.x - p.x, t.z - p.z);
      X.started = false; xaHud(null); mk.visible = false;
      xaSay(S.lines, () => { X.started = true; xhNextStep(); });
    }
  } else if (S.t === 'chase') {
    const t = xhNPC(S.npc); if (!t) { xhNextStep(); return; }
    target(t.x, (t.y || 0) + 3, t.z); hud(` · ${Math.round(Math.hypot(p.x - t.x, p.z - t.z))} m`);
    if (xhNear(p, t, 3, 4)) xhNextStep();
  } else if (S.t === 'items') {
    const rest = X.items.filter(m => m.parent);
    if (!rest.length) { xhNextStep(); return; }
    for (const m of rest) {
      m.position.y = m.userData.y + Math.sin(XA.t * 2 + m.position.x) * 0.12;
      if (Math.hypot(p.x - m.position.x, p.z - m.position.z) < 2.4 && Math.abs(p.y + 0.8 - m.userData.y) < 2.6) { G.scene.remove(m); if (G.sfx && G.sfx.ding) G.sfx.ding(); xaSplash({ x: m.position.x, z: m.position.z }, 0); }
    }
    const n = rest.reduce((a, m) => Math.hypot(m.position.x - p.x, m.position.z - p.z) < Math.hypot(a.position.x - p.x, a.position.z - p.z) ? m : a);
    target(n.position.x, n.userData.y + 2.2, n.position.z);
    if (S.n > 1) hud(` · ${S.n - rest.length}/${S.n}`); else hud();
  } else if (S.t === 'boss') {
    const B = XH.boss; B.body.rotation.y += dt * 0.4;
    const k = 1 - X.hits * 0.14; B.body.scale.set(k, k + Math.sin(XA.t * 2) * 0.04, k);
    if (Math.random() < 0.6) world.smoke.emit(B.c[0] + (Math.random() - 0.5) * 10, Math.random() * 14, B.c[1] + (Math.random() - 0.5) * 10, 0, 1, 0, 0.8, 2.5, 0x111111, 0.6);
    const rest = B.eyes.filter(m => m.parent);
    for (const m of rest) {
      m.scale.setScalar(1.3 + Math.sin(XA.t * 6 + m.position.x) * 0.2);
      if (Math.hypot(p.x - m.position.x, p.y + 0.9 - m.position.y, p.z - m.position.z) < 4.5) {
        G.scene.remove(m); X.hits++; if (typeof xamAttack === 'function') xamAttack(); if (G.sfx && G.sfx.cash) G.sfx.cash(); G.shake = 0.6;
        for (let i = 0; i < 40; i++) world.smoke.emit(m.position.x, m.position.y, m.position.z, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, 0.4, 1.2, 0x9be8ff, 0.9);
      }
    }
    const left = B.eyes.filter(m => m.parent);
    if (!left.length) { xhNextStep(); return; }
    const n = left.reduce((a, m) => Math.hypot(m.position.x - p.x, m.position.z - p.z) < Math.hypot(a.position.x - p.x, a.position.z - p.z) ? m : a);
    target(n.position.x, n.position.y + 2.4, n.position.z); hud(` · ${X.hits}/5`);
  }
}
