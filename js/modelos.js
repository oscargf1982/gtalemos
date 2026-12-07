'use strict';
/* ==========================================================
   GTA LEMOS 27400 · Modelos 3D de coches (GLB)
   Un tipo de vehículo pode levar un modelo GLB en vez da
   carrocería xerada por código. As rodas veñen no GLB como
   nodos «roda_XX_*» (FL, FR, RL, RR) co centro como posición:
   o xogo xíraas (rotación en X) e vira as dianteiras.
   Mentres o GLB carga, o coche usa a carrocería de sempre.
   ========================================================== */
const CAR_MODELS = {
  // o S-124 granate co que comeza o xogo: un SEAT 124 (modelo de Oscar, v4: cotas do plano oficial e superficies curvas)
  clasico: { url: 'models/seat124.gltf.json?v=5', paint: 'Carroceria', color: '#a01c30', glass: 'Cristales', head: 'Faros', tail: 'Pilotos' },
};
const _carTpl = {};

function loadCarModels() {
  if (typeof THREE === 'undefined' || !THREE.GLTFLoader) return;
  const loader = new THREE.GLTFLoader();
  for (const [type, M] of Object.entries(CAR_MODELS)) {
    loader.load(M.url, gltf => {
      const root = gltf.scene;
      root.traverse(o => {
        if (!o.isMesh) return;
        // sen mapa de contorno os metais puros quedan negros: rebaixámolos
        const m = o.material; if (m && m.metalness > 0.45) { m.metalness = 0.45; m.roughness = Math.max(m.roughness, 0.25); }
        if (o.geometry && !o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        o.castShadow = true; o.receiveShadow = true;
      });
      _carTpl[type] = root;
      if (typeof world !== 'undefined' && world.vehicles) for (const v of world.vehicles) applyCarModel(v);
    }, undefined, e => console.warn('Modelo de coche sen cargar:', M.url, e));
  }
}

/* substitúe a carrocería e as rodas dun vehículo polo modelo GLB do seu tipo */
function applyCarModel(v) {
  const M = CAR_MODELS[v.type], tpl = _carTpl[v.type];
  if (!M || !tpl || v._glb || v.t.moto) return;
  v._glb = true;
  // fóra a carrocería e as rodas xeradas por código
  while (v.body.children.length) v.body.remove(v.body.children[0]);
  for (const w of v.wheels || []) v.root.remove(w.piv);
  v.wheels = [];
  const obj = tpl.clone(true), wheelParts = {}, body = new THREE.Group();
  const meshes = []; obj.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    o.updateMatrixWorld(true);
    const k = /^roda_(FL|FR|RL|RR)_/.exec(o.name);
    if (k) { (wheelParts[k[1]] = wheelParts[k[1]] || []).push(o); continue; }
    o.matrix.copy(o.matrixWorld); o.matrix.decompose(o.position, o.quaternion, o.scale);
    if (o.name === M.paint) {
      // granate escuro (cor sRGB pasada a lineal) con verniz
      const k = 'glbPaint_' + v.type;
      o.material = _carTpl[k] || (_carTpl[k] = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(M.color || '#a01c30').convertSRGBToLinear(), metalness: 0.08, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.1 }));
    }
    if (o.name === M.glass && VMAT.glass) o.material = VMAT.glass;
    if (o.name === M.head && VMAT.head) { o.material = VMAT.head; v.headM = o; }
    if (o.name === M.tail && VMAT.tail) { o.material = VMAT.tail; v.tailM = o; }
    body.add(o);
  }
  v.body.add(body);
  for (const [key, parts] of Object.entries(wheelParts)) {
    const c = new THREE.Vector3().setFromMatrixPosition(parts[0].matrixWorld);
    const piv = new THREE.Group(); piv.position.copy(c);
    const wm = new THREE.Group();
    for (const p of parts) { p.position.set(0, 0, 0); p.quaternion.identity(); p.scale.set(1, 1, 1); wm.add(p); }
    piv.add(wm); v.root.add(piv);
    v.wheels.push({ piv, wm, front: key[0] === 'F', side: c.x > 0 ? 1 : -1 });
  }
}
loadCarModels();
