// SPDX-License-Identifier: MIT
import { createPlantGeometry } from 'weedsjs/geometry';

export default function field({ THREE: T, scene, seed }) {
  // A low pass along a poppy margin, rising over the grain.
  T.MathUtils.seededRandom(seed);
  const rand = () => T.MathUtils.seededRandom();
  const light = new T.DirectionalLight(0xffd09a, 3.4);
  light.position.set(-6, 4, -11);
  scene.add(light, new T.HemisphereLight(0xffe2b2, 0xa58073, 2.15));
  scene.fog = new T.FogExp2(0xfac394, .035);
  const sky = new T.Mesh(new T.SphereGeometry(300,48,32), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    vertexShader: `varying vec3 ray;
      void main(){ray=position-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float r=distance(d,normalize(vec3(-.33,.17,-1.)));
        vec3 col=mix(vec3(1.5,.48,.19),vec3(.05,.18,.4),smoothstep(.045,.40,d.y));
        col+=vec3(1.,.7,.28)*(.078/(r+.045)+7.*(1.-smoothstep(.032,.034,r)));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(sky);
  for (let i=0; i<5; i++) {
    const geo = new T.PlaneGeometry(160,1,360,1);
    const p = geo.attributes.position;
    for (let j=0; j<p.count; j++) {
      const x = p.getX(j), u = x*.22 + i*13;
      const y = 1.55 + i*1.49 + 1.15*Math.sin(u) + .45*Math.cos(.55*u) + .26*rand();
      p.setY(j, p.getY(j)>0 ? y : -2);
    }
    const hill = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0x2a2c43 }));
    hill.position.z = -17 - 5*i;
    scene.add(hill);
  }
  // Narrow cypresses give the rise a fixed point of reference.
  const crown = new T.IcosahedronGeometry(1, 2);
  for (const [x, z, height] of [[4,-10,4.9], [4.95,-10.4,4.3], [3.1,-10,3.6], [-8,-13,3.9]]) {
    const trunk = new T.Mesh(new T.CylinderGeometry(.065,.12,height,8),
      new T.MeshStandardMaterial({ color: 0x332826 }));
    trunk.position.set(x,height/2,z);
    scene.add(trunk);
    for (let i=0; i<45; i++) {
      const u = i/45, radius = height * (.055 + .046*Math.sin(u*4.1));
      const mass = new T.Mesh(crown, new T.MeshStandardMaterial({
        color: new T.Color(0x495238).multiplyScalar(.3 + rand()*.5), flatShading: true }));
      mass.position.set(x+(rand()-.5)*radius*1.2,height*(.2+u*.75),z+(rand()-.5)*radius*1.2);
      mass.rotation.y = rand()*Math.PI;
      mass.scale.set(radius*.76,height*.09,radius*.76);
      scene.add(mass);
    }
  }
  const soil = new T.Mesh(new T.PlaneGeometry(100,100), new T.MeshStandardMaterial({ color: 0x484322 }));
  soil.rotation.x = -Math.PI/2;
  scene.add(soil);
  const clock = { value: 0 };
  function sow(species, count, lod, location, scale) {
    const geo = createPlantGeometry(species, { lod, growth: 1, maturity: species === 'wheat' ? .86 : .51 });
    const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .8 });
    // Bend each stalk about its own root. Phase follows position in the
    // field so a gust crosses the frame instead of tipping a whole row.
    mat.onBeforeCompile = shader => {
      shader.uniforms.filmTime = clock;
      shader.vertexShader = 'uniform float filmTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        vec3 transformed = position;
        vec2 at = instanceMatrix[3].xz;
        float gust = .085 + .065*sin(at.x*1.3+at.y*.72-filmTime*2.6) + .021*sin(at.y*4.-filmTime*5.);
        transformed += transpose(mat3(instanceMatrix))*vec3(gust,0.,.025)*position.y*position.y;
      `);
    };
    const plants = new T.InstancedMesh(geo, mat, count);
    const dummy = new T.Object3D();
    for (let i=0; i<count; i++) {
      const [x,z] = location();
      dummy.position.set(x,0,z);
      dummy.rotation.y = rand()*Math.PI*2;
      dummy.scale.setScalar(scale*(.8+.38*rand()));
      dummy.updateMatrix();
      plants.setMatrixAt(i, dummy.matrix);
      plants.setColorAt(i, new T.Color().setScalar(.55+.9*rand()));
    }
    scene.add(plants);
  }
  const edge = z => .55*Math.sin(z*.65);
  sow('wheat', 8400, 'mid', () => {
    const z = 7-rand()*16;
    return [edge(z)+(rand()<.5?-1:1)*(1+rand()*7),z];
  },1);
  sow('wheat', 12000, 'far', () => [(rand()-.5)*38,-9-12*rand()],1);
  const margin = () => {
    const z = 7-16*rand();
    return [edge(z)+(rand()-.5)*2.6,z];
  };
  sow('wheat', 1450, 'far', margin,.58);
  sow('poppy', 440, 'mid', margin,1.22);
  sow('cornflower', 250, 'mid', margin,1.22);
  sow('chamomile', 240, 'mid', margin,1.18);
  return { update({ time }) { clock.value = time; } };
}
