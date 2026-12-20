// A tile of scalar fields, not a baked sky. The first channel gives the
// lobes their rounded shape. The second keeps adjacent updrafts together.
// Sample it at different frequencies for erosion and for stretched cirrus.
export const volumeWidth = 96;
function lattice(n, seed) {
  // Pad both ends for the nearest-cell search. This also makes sampling
  // a neighbouring cell at the texture boundary bit-identical.
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const pitch=n+2, slice=pitch*pitch, count=pitch*slice;
  const x=new Float32Array(count),y=new Float32Array(count),z=new Float32Array(count);
  const a=new Float32Array(count),b=new Float32Array(count),c=new Float32Array(count);
  for(let k=1;k<=n;k++)for(let j=1;j<=n;j++)for(let i=1;i<=n;i++){
    const u=i+j*pitch+k*slice;
    x[u]=.08+.84*random();y[u]=.08+.84*random();z[u]=.08+.84*random();
    const p=random()*Math.PI*2,t=random()*2-1,r=Math.sqrt(1-t*t);
    a[u]=Math.cos(p)*r;b[u]=Math.sin(p)*r;c[u]=t;
  }
  const wrap=i=>i===0?n:i>n?1:i;
  for(let k=0;k<pitch;k++)for(let j=0;j<pitch;j++)for(let i=0;i<pitch;i++){
    const u=i+j*pitch+k*slice,v=wrap(i)+wrap(j)*pitch+wrap(k)*slice;
    x[u]=x[v];y[u]=y[v];z[u]=z[v];a[u]=a[v];b[u]=b[v];c[u]=c[v];
  }
  function cells(u,v,w) {
    u*=n;v*=n;w*=n;
    const i=Math.floor(u),j=Math.floor(v),k=Math.floor(w);
    u-=i;v-=j;w-=k;
    const base=i+1+(j+1)*pitch+(k+1)*slice;
    let d=2;
    for(let dz=-1;dz<=1;dz++)for(let dy=-1;dy<=1;dy++){
      const row=base+dz*slice+dy*pitch;
      for(let dx=-1;dx<=1;dx++){
        const id=row+dx;
        const ex=dx+x[id]-u,ey=dy+y[id]-v,ez=dz+z[id]-w;
        d=Math.min(d,ex*ex+ey*ey+ez*ez);
      }
    }
    return 1-Math.sqrt(d);
  }
  const smooth=t=>t*t*t*(t*(t*6-15)+10);
  function waves(u,v,w) {
    u*=n;v*=n;w*=n;
    const i=Math.floor(u),j=Math.floor(v),k=Math.floor(w);
    u-=i;v-=j;w-=k;
    const base=i+1+(j+1)*pitch+(k+1)*slice;
    const s=smooth(u),t=smooth(v),r=smooth(w);
    let sum=0;
    for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++){
      const row=base+dz*slice+dy*pitch;
      const weight=(dy?t:1-t)*(dz?r:1-r);
      const p=u*a[row]+(v-dy)*b[row]+(w-dz)*c[row];
      const q=(u-1)*a[row+1]+(v-dy)*b[row+1]+(w-dz)*c[row+1];
      sum+=weight*(p+(q-p)*s);
    }
    return sum;
  }
  return {cells,waves};
}

export function makeCloudNoise(width=volumeWidth) {
  const fine=lattice(21,621),mid=lattice(11,1701),broad=lattice(5,1982);
  const bytes=new Uint8Array(width**3*2);
  const pack=a=>Math.max(0,Math.min(255,Math.round(a*255)));
  let i=0;
  for(let z=0;z<width;z++)for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const u=(x+.5)/width,v=(y+.5)/width,w=(z+.5)/width;
    const low=broad.waves(u,v,w),medium=mid.waves(u,v,w);
    const lobes=.59*broad.cells(u,v,w)+.29*mid.cells(u,v,w)+.12*fine.cells(u,v,w);
    bytes[i++]=pack(.48+1.30*(lobes-.5)+.19*medium);
    bytes[i++]=pack(.50+.83*low+.30*medium+.15*fine.waves(u,v,w));
  }
  return bytes;
}
