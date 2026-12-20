// Single scattering at ground level through an Earth-sized atmosphere.
// Kilometres. Spectral inputs from Hillaire, CGF 39 (2020). See docs/research.md.
const radius=6360,top=100,outer=radius+top;
const rayleigh=[.005802,.013558,.03310],ozone=[.000650,.001881,.000085];
const aerosol=.003996,extinction=.00444;
const sq=x=>x*x;
const fit=x=>Math.max(0,Math.min(1,x));
function profile(z){
  return [Math.exp(-z/8),Math.exp(-z/1.2),Math.max(0,1-Math.abs(z-25)/15)];
}
function path(r,mu){
  const k=outer*outer-r*r;
  const b=r*mu;
  return Math.sqrt(b*b+k)-b;
}
function altitude(r,s,t){
  return Math.sqrt(r*r+t*(t+2*r*s))-radius;
}
function tangent(r){return Math.sqrt(1-sq(radius/r))}

// Transmission of a parallel solar beam from space down to the sample.
// A ray below the local tangent is in the planet's shadow.
export function solarBeam(height,mu,steps=64){
  const r=radius+height;
  if(mu < -tangent(r))return [0,0,0];
  const distance=path(r,mu),minimum=Math.max(0,-mu*r);
  let ray=0,haze=0,oz=0;
  // Spend samples where the density scale height is short. For a setting
  // sun the densest point can be in the middle rather than at an endpoint.
  function part(span,sign){
    if(span<=0)return;
    const count=Math.ceil(steps*span/distance);
    for(let i=0;i<count;i++){
      const dt=span*(2*i+1)/(count*count);
      const t=minimum+sign*(span*sq(i/count)+dt*.5);
      const [m,a,o]=profile(altitude(r,mu,t));
      ray+=m*dt;haze+=a*dt;oz+=o*dt;
    }
  }
  part(minimum,-1);part(distance-minimum,1);
  return rayleigh.map((v,k)=>Math.exp(-ray*v-haze*extinction-oz*ozone[k]));
}

// The directional light and cloud rims use the same low-sun chromaticity.
// Interpolate in sqrt(sine) to give grazing angles most of the resolution.
// The caller supplies its own exposure and weather-dependent direct energy.
let direct;
export function directTint(out,elevation){
  if(!direct){
    direct=new Float32Array(2*41);
    for(let i=0;i<41;i++){
      const [r,g,b]=solarBeam(.42,sq(i/40),96);
      direct[i*2]=g/r;direct[i*2+1]=b/r;
    }
  }
  const u=Math.sqrt(fit(elevation))*40;
  const i=Math.min(39,Math.floor(u)),j=i*2,t=u-i;
  out.r=1;
  out.g=direct[j]*(1-t)+direct[j+2]*t;
  out.b=direct[j+1]*(1-t)+direct[j+3]*t;
  return out;
}

// Hoist the curved paths for each view elevation out of the angular loops.
function sightline(s,steps){
  const rows=[],distance=path(radius,s),through=[1,1,1];
  for(let i=0;i<steps;i++){
    const dt=distance*(2*i+1)/(steps*steps);
    const t=distance*sq(i/steps)+dt*.5;
    const height=altitude(radius,s,t);
    const [m,a,o]=profile(height);
    const row={height,t,ratio:1/(height+radius),shadow:-tangent(height+radius),source:[]};
    for(let k=0;k<3;k++){
      const scatter=m*rayleigh[k],loss=scatter+a*extinction+o*ozone[k];
      const change=-Math.expm1(-dt*loss);
      const integral=through[k]*change/loss;
      row.source.push(scatter*integral,a*aerosol*integral);
      through[k]*=1-change;
    }
    rows.push(row);
  }
  return rows;
}

// Cache the illumination just along this ray. Solar angles are packed
// quadratically above the local tangent to resolve the last shaft of light.
function illuminate(rows){
  const n=96;
  for(const sample of rows){
    sample.grid=new Float64Array(3*(n+2));
    sample.scale=n*n/(1-sample.shadow);
    for(let i=0;i<=n;i++){
      const mu=i*i/sample.scale+sample.shadow;
      sample.grid.set(solarBeam(sample.height,mu,48),3*i);
    }
  }
}

function radiance(rows,sun,cosine){
  const r=3*(1+cosine*cosine)/(16*Math.PI),g=.78;
  const m=r*2*(1-g*g)/((2+g*g)*Math.pow(1+g*g-2*g*cosine,1.5));
  const result=[0,0,0];
  for(const p of rows){
    const mu=(radius*sun+p.t*cosine)*p.ratio;
    if(mu<p.shadow)continue;
    const s=p.source;
    if(p.grid){
      const x=Math.sqrt((mu-p.shadow)*p.scale);
      const i=Math.floor(x),b=x-i,a=1-b;
      for(let k=0;k<3;k++){
        const j=3*i+k;
        result[k]+=(a*p.grid[j]+b*p.grid[j+3])*(s[2*k]*r+s[2*k+1]*m);
      }
    }else{
      const beam=solarBeam(p.height,mu,128);
      for(let k=0;k<3;k++)result[k]+=beam[k]*(s[2*k]*r+s[2*k+1]*m);
    }
  }
  return result;
}

const cosine=(v,s,azimuth)=>v*s+Math.sqrt(Math.max(0,(1-v*v)*(1-s*s)))*azimuth;
// Slow independent quadrature for QA and camera metering. View and light
// are signed sines of elevation. Azimuth is the horizontal dot product.
export function skyRadiance(view,sun,azimuth){
  return radiance(sightline(view,144),sun,cosine(view,sun,azimuth));
}

// Layout: elevation, solar elevation, relative azimuth. Cube-root encoding
// preserves the extremely faint purplish afterglow in an eight-bit volume.
export const airSize=Object.freeze({view:40,sun:45,back:16,below:12,range:.5});
export function bakeDaylight(){
  const {view,sun,back,below,range}=airSize;
  const bytes=new Uint8Array(view*sun*back*4);
  for(let x=0;x<view;x++){
    const v=sq(x/(view-1)),rows=sightline(v,40);
    illuminate(rows);
    for(let y=0;y<sun;y++){
      const sy=(y-below)/(sun-below-1),s=sy*Math.abs(sy);
      for(let z=0;z<back;z++){
        const c=1-2*sq(z/(back-1)),at=4*(x+view*(y+sun*z));
        const col=radiance(rows,s,cosine(v,s,c));
        for(let k=0;k<3;k++)bytes[at+k]=Math.round(255*Math.cbrt(fit(col[k]/range)));
        bytes[at+3]=255;
      }
    }
  }
  return bytes;
}
