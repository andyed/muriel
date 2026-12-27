// SPDX-License-Identifier: MIT
// Lit pier for the storm shot. The comparison jetty stays unaltered.
export function dressPier(T, scene) {
  const wood = new T.MeshStandardMaterial({ color: 0x634733, roughness: .64 });
  const iron = new T.MeshStandardMaterial({ color: 0x232a32, metalness: .35 });
  const amber = new T.MeshBasicMaterial({ color: new T.Color(8,2.8,.45) });
  function put(geometry, material, x,y,z) {
    const part = new T.Mesh(geometry, material);
    part.position.set(x,y,z);
    scene.add(part);
    return part;
  }
  const halo = document.createElement('canvas');
  halo.width = halo.height = 128;
  const ctx = halo.getContext('2d');
  const glow = ctx.createRadialGradient(64,64,0,64,64,64);
  glow.addColorStop(0, '#ffbb66');
  glow.addColorStop(.3, '#ff92242a');
  glow.addColorStop(1, '#ff792000');
  ctx.fillStyle = glow;
  ctx.fillRect(0,0,128,128);
  const haloMaterial = new T.SpriteMaterial({ map: new T.CanvasTexture(halo), blending: T.AdditiveBlending,
    depthWrite: false, transparent: true });
  const board = new T.BoxGeometry(2.08,.065,.213);
  for (let i=0; i<45; i++) {
    const mat = wood.clone();
    mat.color.multiplyScalar(.68 + .27*Math.sin(i*12.77));
    mat.roughness = .28 + .13*Math.sin(i*82);
    put(board, mat, 0,2.20,4.89-i*10/45);
  }
  for (let i=0; i<10; i++) {
    put(new T.BoxGeometry(2,.19,.32), wood, 0,2.13-.184*i,5.155+i*.32);
  }
  for (const x of [-.94,.94]) {
    for (let i=0; i<=4; i++) {
      const z = 4.5-i*2.25;
      put(new T.CylinderGeometry(.085,.095,1.26,10), wood, x,2.72,z);
      put(new T.CylinderGeometry(.10,.10,.07,12), iron, x,3.35,z);
      if (i % 2 === 0) {
        put(new T.CylinderGeometry(.063,.063,.19,12), amber, x,3.48,z);
        put(new T.CylinderGeometry(.05,.105,.055,12), iron, x,3.6,z);
        const light = new T.PointLight(0xff9a45, 4, 4.6);
        light.position.set(x,3.48,z);
        const bloom = new T.Sprite(haloMaterial);
        bloom.position.copy(light.position);
        bloom.scale.setScalar(.93);
        scene.add(light, bloom);
      }
      if (i === 4) break;
      const points = Array.from({ length: 9 }, (_,j) =>
        new T.Vector3(x,3.1-.18*Math.sin(j*Math.PI/8),z-2.25*j/8));
      put(new T.TubeGeometry(new T.CatmullRomCurve3(points),16,.021,6), wood, 0,0,0);
    }
  }
  // A low headland leaves the discharge over open water.
  for (let layer=0; layer<3; layer++) {
    const cliff = new T.PlaneGeometry(260, 1, 240, 1);
    const p = cliff.attributes.position;
    for (let i=0; i<p.count; i++) {
      const x = p.getX(i), u = x*.13+layer*8;
      const y = 5+2*Math.sin(u)+.8*Math.sin(3*u)+.3*Math.sin(17*u)+layer*2;
      p.setY(i, p.getY(i) < 0 ? -3 : y * Math.min(1,(-x-1+layer*4)/24));
    }
    put(cliff, new T.MeshBasicMaterial({ color: [0x1b2b36,0x263746,0x344757][layer] }), 0,0,-48-layer*20);
  }
  scene.fog = new T.FogExp2(0x757f96, .012);
  const key = new T.DirectionalLight(0xc2d8ff, .8);
  key.position.set(4,4,-7);
  scene.add(key, new T.HemisphereLight(0xacbfda,0x597486,.64));
  return key;
}
