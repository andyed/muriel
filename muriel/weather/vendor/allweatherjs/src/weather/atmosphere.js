import {solarBeam} from './solar-air.js';

// Two static tables for an atmosphere with multiple scattering, after
// Hillaire, CGF 39 (2020). Own implementation. Kilometres, unit solar
// illuminance. The same spectral inputs as solar-air.js.
export const earth=Object.freeze({radius:6360,top:100,
  rayleigh:[.005802,.013558,.03310],ozone:[.000650,.001881,.000085],
  aerosol:.003996,extinction:.00444,albedo:.3});
export const airTables=Object.freeze({beam:[256,64],bounce:[32,32]});
const {radius,top,rayleigh,ozone,aerosol,extinction,albedo}=earth;
const reach=Math.sqrt(top*(2*radius+top));
const clamp=x=>Math.max(0,Math.min(1,x));

function medium(z,out){
  const m=Math.exp(-z/8),a=Math.exp(-z/1.2),o=Math.max(0,1-Math.abs(z-25)/15);
  for(let k=0;k<3;k++){
    out[k]=m*rayleigh[k]+a*aerosol;
    out[k+3]=m*rayleigh[k]+a*extinction+o*ozone[k];
  }
  return out;
}
const tangent=z=>-Math.sqrt(z*(2*radius+z))/(radius+z);
function toTop(z,mu){
  const r=radius+z,b=r*mu;
  return Math.sqrt(b*b+(top-z)*(2*radius+top+z))-b;
}
function toGround(z,mu){
  const r=radius+z,b=r*mu,k=b*b-z*(2*radius+z);
  return mu<0&&k>=0?z*(2*radius+z)/(-b+Math.sqrt(k)):-1;
}

// Sunlight from space to a height. Coordinates after Bruneton and Neyret
// give the horizon the resolution it needs.
function bakeBeam(){
  const [w,h]=airTables.beam,data=new Float32Array(4*w*h);
  for(let y=0,i=0;y<h;y++){
    const rho=y/(h-1)*reach,z=Math.sqrt(radius*radius+rho*rho)-radius;
    const near=top-z,far=rho+reach;
    for(let x=0;x<w;x++,i+=4){
      const d=near+x/(w-1)*(far-near);
      const mu=d<=1e-6?1:((top-z)*(2*radius+top+z)-d*d)/(2*(radius+z)*d);
      // Rounding must not push the tangent ray into the planet.
      const c=z>=top?[1,1,1]:solarBeam(z,Math.max(tangent(z)+1e-12,Math.min(1,mu)),48);
      data[i]=c[0];data[i+1]=c[1];data[i+2]=c[2];data[i+3]=1;
    }
  }
  return data;
}
function readBeam(data,z,mu,out){
  const [w,h]=airTables.beam,edge=tangent(z);
  const open=clamp((mu-edge+.0046)/.0092);
  if(open<=0){out[0]=out[1]=out[2]=0;return out}
  const rho=Math.sqrt(z*(2*radius+z)),near=top-z;
  const x=clamp((toTop(z,Math.max(mu,edge))-near)/(rho+reach-near))*(w-1),y=clamp(rho/reach)*(h-1);
  const i=Math.min(w-2,Math.floor(x)),j=Math.min(h-2,Math.floor(y)),u=x-i,v=y-j,at=4*(i+w*j);
  const soft=open*open*(3-2*open);
  for(let k=0;k<3;k++){
    const a=data[at+k]*(1-u)+data[at+4+k]*u,b=data[at+4*w+k]*(1-u)+data[at+4*w+4+k]*u;
    out[k]=soft*(a*(1-v)+b*v);
  }
  return out;
}

// Light of all higher orders arriving from everywhere at a point. Each
// order is assumed isotropic, so the orders form a geometric series.
function bakeBounce(beam){
  const [w,h]=airTables.bounce,data=new Float32Array(4*w*h);
  const rings=8,around=8,steps=24,air=new Float64Array(6),sun=new Float64Array(3);
  for(let y=0,i=0;y<h;y++){
    const z=.001+(top-.002)*(y/(h-1))**2;
    for(let x=0;x<w;x++,i+=4){
      const s=-1+2*x/(w-1),side=Math.sqrt(Math.max(0,1-s*s));
      const second=[0,0,0],again=[0,0,0];
      for(let a=0;a<rings;a++)for(let b=0;b<around;b++){
        const mu=-1+2*(a+.5)/rings,flat=Math.sqrt(1-mu*mu);
        const cosine=mu*s+flat*side*Math.cos(2*Math.PI*(b+.5)/around);
        const hit=toGround(z,mu),span=hit>0?hit:toTop(z,mu),through=[1,1,1];
        for(let n=0;n<steps;n++){
          const dt=span*(2*n+1)/(steps*steps),t=span*(n/steps)**2+dt*.5;
          const r=Math.sqrt((radius+z)**2+t*t+2*(radius+z)*t*mu),height=Math.max(0,r-radius);
          medium(height,air);readBeam(beam,height,((radius+z)*s+t*cosine)/r,sun);
          for(let k=0;k<3;k++){
            const gone=-Math.expm1(-air[k+3]*dt),part=through[k]*air[k]*gone/air[k+3];
            second[k]+=part*sun[k]/(4*Math.PI);again[k]+=part;
            through[k]*=1-gone;
          }
        }
        if(hit>0){
          const mus=((radius+z)*s+hit*cosine)/radius;
          readBeam(beam,0,mus,sun);
          for(let k=0;k<3;k++)second[k]+=through[k]*sun[k]*Math.max(0,mus)*albedo/Math.PI;
        }
      }
      for(let k=0;k<3;k++)data[i+k]=second[k]/(rings*around)/(1-again[k]/(rings*around));
      data[i+3]=1;
    }
  }
  return data;
}
function readBounce(data,z,s,out){
  const [w,h]=airTables.bounce,x=clamp(.5+.5*s)*(w-1),y=Math.sqrt(clamp(z/top))*(h-1);
  const i=Math.min(w-2,Math.floor(x)),j=Math.min(h-2,Math.floor(y)),u=x-i,v=y-j,at=4*(i+w*j);
  for(let k=0;k<3;k++){
    out[k]=(data[at+k]*(1-u)+data[at+4+k]*u)*(1-v)+(data[at+4*w+k]*(1-u)+data[at+4*w+4+k]*u)*v;
  }
  return out;
}

export function bakeAtmosphere(){
  const beam=bakeBeam();
  return {beam,bounce:bakeBounce(beam)};
}

/** Radiance of the clear sky on the CPU, for checks and for metering. view
 * and sun are sines of elevation, cosine is the angle between them. */
export function airRadiance(tables,height,view,sun,cosine,{steps=64,higher=true,distance=Infinity}={}){
  const z=Math.max(.0005,height),hit=toGround(z,view),end=hit>0?hit:toTop(z,view),span=Math.min(distance,end);
  const through=[1,1,1],out=[0,0,0],air=new Float64Array(6),beam=[0,0,0],bounce=[0,0,0],g=.8;
  const ray=3*(1+cosine*cosine)/(16*Math.PI);
  const mie=ray*2*(1-g*g)/((2+g*g)*(1+g*g-2*g*cosine)**1.5);
  for(let n=0;n<steps;n++){
    const dt=span*(2*n+1)/(steps*steps),t=span*(n/steps)**2+dt*.5;
    const r=Math.sqrt((radius+z)**2+t*t+2*(radius+z)*t*view),h=Math.max(0,r-radius),mu=((radius+z)*sun+t*cosine)/r;
    medium(h,air);readBeam(tables.beam,h,mu,beam);readBounce(tables.bounce,h,mu,bounce);
    const haze=Math.exp(-h/1.2)*aerosol;
    for(let k=0;k<3;k++){
      const gone=-Math.expm1(-air[k+3]*dt);
      const source=((air[k]-haze)*ray+haze*mie)*beam[k]+(higher?air[k]*bounce[k]:0);
      out[k]+=through[k]*source*gone/air[k+3];
      through[k]*=1-gone;
    }
  }
  if(hit>0&&span===hit){
    const mu=((radius+z)*sun+hit*cosine)/radius;
    readBeam(tables.beam,0,mu,beam);
    for(let k=0;k<3;k++)out[k]+=through[k]*beam[k]*Math.max(0,mu)*albedo/Math.PI;
  }
  return out;
}

/** One exposure for a sun elevation. Follows part of the enormous range from
 * noon to dusk, like an eye. It scales all colours equally. */
export function airExposure(tables,sun){
  return 7.5*Math.min(16,(meter(tables,.75)/meter(tables,sun))**.48);
}
// Scratch for the metering, which runs on every sky render.
const metered=[0,0,0],direct=[0,0,0];
function meter(tables,s){
  const c=readBounce(tables.bounce,0,s,metered),b=readBeam(tables.beam,0,s,direct);
  return .2126*c[0]+.7152*c[1]+.0722*c[2]+.02*(.2126*b[0]+.7152*b[1]+.0722*b[2])+1e-6;
}
