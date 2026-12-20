// One acoustic event, several returns on the same conducting path. Time
// zero is the first ground contact. The slower diffuse component keeps
// the cloud luminous between returns without flashing the entire view.
const sat=x=>Math.min(1,Math.max(0,x));
export const leaderTime=.116;
const decay=(t,tau)=>t<0?0:Math.exp(-t/tau);
export function strokeAt(age,strength,index,out){
  const live=age>=-leaderTime&&age<2.4&&strength>0;
  out.age=live?age:2.4;
  out.leader=out.returnStroke=out.impact=out.afterglow=out.bolt=out.charge=0;
  if(!live)return out;
  const late=(index&1)===1;
  const lead=sat((age+leaderTime)/leaderTime);
  out.leader=lead*(.91+.09*lead);
  if(age<0){
    out.bolt=strength*(.008+.041*lead)*lead;
    out.charge=strength*.066*lead*lead;
    return out;
  }
  const second=age-(late?.143:.154),last=age-(late?.379:.307);
  const flare=decay(age,.052)*1.41+decay(second,.042)*(late?1.06:.86)
    +decay(last,.064)*(late?.73:.32);
  const tail=decay(age,.269)+.42*decay(second,.19)+.53*decay(last,.31);
  out.returnStroke=sat(flare)*strength;
  out.bolt=strength*sat(flare+.117*tail)*sat((.96-age)*4);
  out.impact=strength*sat(1.38*decay(age,.081)+.84*decay(second,.068)
    +(late?.67:.29)*decay(last,.108));
  out.afterglow=strength*sat((1-Math.exp(-age*39))*.82*decay(age,.47)
    +.19*decay(second,.31)+.17*decay(last,.41))*sat((2.4-age)*1.8);
  out.charge=sat(.71*out.returnStroke+.66*out.afterglow+.12*out.impact);
  return out;
}

function unit(x){
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296;
}

export function lightning(seed,callback){
  let index=0,due=Infinity,active=false;
  const stroke={},next={};
  function schedule(t,first){
    const wait=unit(seed+11*index+7);
    due=t+(first?1.8+wait*2.7:7+wait*14);
    next.time=Infinity;
  }
  function locate(s,observer){
    if(next.time===due)return;
    const k=seed+11*index;
    const a=2*Math.PI*unit(k+1),radius=420+1590*unit(k+2);
    next.x=(observer?.x??0)+radius*Math.sin(a);
    next.z=(observer?.z??0)-radius*Math.cos(a);
    next.y=385+unit(k+3)*197;
    next.strength=s.storm*(.62+.38*unit(k+4));
    next.time=due;next.id=s.flash.id+1;
  }
  function update(s,observer){
    const p=s.flash;
    if(s.storm<.15){
      // A paused clear → storm transition may occur before the old pulse
      // has faded. Never illuminate the new storm from its predecessor.
      s.charge=0;p.strength=0;active=false;due=Infinity;s.strike=null;
      return;
    }
    if(!active){schedule(s.time,true);active=true}
    let fired=false;
    while(due<=s.time){
      locate(s,observer);
      Object.assign(p,next);index++;
      schedule(due,false);
      fired=true;
    }
    const preview=s.time>=due-leaderTime;
    if(preview)locate(s,observer);
    const source=preview?next:p,age=s.time-source.time;
    if(age<2.4&&source.strength>0){
      s.strike=strokeAt(age,source.strength,source.id-1,stroke);
      stroke.source=source;stroke.id=source.id;
      const bearing=2*Math.PI*unit(seed+11*source.id+5);
      stroke.cloudX=source.x+source.y*.36*Math.sin(bearing);
      stroke.cloudZ=source.z+source.y*.36*Math.cos(bearing);
      // Ordinary storms report their first light pulse at contact.
      s.charge=preview?0:stroke.charge;
    }else{s.charge=0;s.strike=null}
    if(fired&&s.time-p.time<1.8&&callback)callback({...p});
  }
  update.reset=()=>{active=false;due=Infinity};
  return update;
}
