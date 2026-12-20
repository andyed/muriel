import {
  DataTexture,DoubleSide,InstancedMesh,LinearFilter,Matrix4,MeshBasicMaterial,PlaneGeometry
} from 'three';

// A soft, seeded density profile shared by every bank. No network assets
// or canvas, and no new full-screen fog pass.
function profile(random){
  const w=160,h=64,rgba=new Uint8Array(4*w*h);
  const grain=Float32Array.from({length:64*64},random);
  function field(x,y){
    const ix=Math.floor(x),iy=Math.floor(y);
    let u=x-ix,v=y-iy;
    u=u*u*(3-2*u);v=v*v*(3-2*v);
    const a=grain[(ix&63)+64*(iy&63)],b=grain[((ix+1)&63)+64*(iy&63)];
    const c=grain[(ix&63)+64*((iy+1)&63)],d=grain[((ix+1)&63)+64*((iy+1)&63)];
    return (a+u*(b-a))*(1-v)+(c+u*(d-c))*v;
  }
  for(let i=0;i<w*h;i++){
    const u=(i%w+.5)/w,v=(Math.floor(i/w)+.5)/h;
    const a=field(u*7,v*3),b=field(u*17+a,v*8+a),c=field(u*44+b,v*16+b);
    const x=(u-.5)*2,y=(v-.5)*2+.48*(b-.5)+.42*(a-.5);
    const edge=Math.max(0,1-x*x-y*y);
    rgba[4*i]=rgba[4*i+1]=rgba[4*i+2]=255;
    rgba[4*i+3]=Math.min(255,255*edge*edge*(.23+.82*a+.34*b+.27*c));
  }
  const map=new DataTexture(rgba,w,h);
  map.minFilter=map.magFilter=LinearFilter;map.needsUpdate=true;
  return map;
}

/** World-anchored, depth-tested wisps above terrain. The caller chooses
 * where the patch lives and which surfaces can contribute. */
export function createMistBanks({scene,groundAt,origin={x:0,z:0},radius=880,count=192,seed=1}={}){
  if(!scene?.isObject3D||typeof groundAt!=='function')throw new TypeError('Expected a scene and groundAt(x,z)');
  if(!Number.isFinite(radius)||radius<=0||!Number.isInteger(count)||count<1||count>4096||
     !Number.isInteger(seed)||!Number.isFinite(origin?.x)||!Number.isFinite(origin?.z))throw new RangeError('Invalid mist patch');
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const cells=[];
  for(let i=0;i<count;i++){
    const angle=random()*2*Math.PI,d=radius*(.07+.93*random());
    const x=origin.x+d*Math.cos(angle),z=origin.z+d*Math.sin(angle);
    const y=groundAt(x,z);
    if(!Number.isFinite(y))continue;
    const w=radius*(.11+.18*random());
    cells.push({x,y,z,w,h:w*(.12+.19*random()),phase:random()*Math.PI*2});
  }
  const map=profile(random);
  const material=new MeshBasicMaterial({map,transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true,
    fog:false,opacity:0});
  const mesh=new InstancedMesh(new PlaneGeometry(1,1),material,Math.max(1,cells.length));
  mesh.count=cells.length;mesh.visible=mesh.frustumCulled=false;
  mesh.name='AllWeatherJS · mist';mesh.renderOrder=1;mesh.raycast=()=>{};
  const matrix=new Matrix4();
  scene.add(mesh);
  let disposed=false,time,yaw,wind;
  function update(camera,s,amount=0){
    if(disposed)return;
    const strength=Number.isFinite(amount)?Math.min(1,Math.max(0,amount)):0;
    mesh.visible=mesh.count>0&&strength>.001;
    if(!mesh.visible)return;
    const moon=s.night;
    material.color.setRGB(.79-.69*moon,.752-.525*moon,.71-.284*moon);
    material.opacity=strength*(.32+.045*moon);
    camera.updateWorldMatrix(true,false);
    const m=camera.matrixWorld.elements,turn=Math.atan2(-m[2],m[0]);
    if(time===s.time&&yaw===turn&&wind===s.speed)return;
    time=s.time;yaw=turn;wind=s.speed;
    const speed=1+Math.min(3,wind*.14);
    for(let i=0;i<cells.length;i++){
      const c=cells[i],p=c.phase+.084*time;
      const lift=.51+.29*Math.sin(p*1.72);
      const width=c.w*(1+.14*Math.sin(p));
      const height=c.h*(.92+.19*Math.sin(1.43*p));
      const drift=.031*c.w*speed;
      matrix.makeRotationY(turn);
      const a=matrix.elements;
      a[0]*=width;a[2]*=width;a[5]=height;
      matrix.setPosition(c.x+drift*Math.cos(p),c.y+height*lift,c.z+drift*Math.sin(p));
      mesh.setMatrixAt(i,matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
  function dispose(){
    if(disposed)return;
    disposed=true;mesh.visible=false;
    mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();material.dispose();map.dispose();
  }
  return {mesh,update,dispose};
}
