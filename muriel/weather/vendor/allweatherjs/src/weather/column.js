// The cloud texture has four channels. R is the established cloud coverage,
// GB are its derivatives. The fourth holds broad, connected rain cells.
// All consumers use the same metre grid. No separate weather texture.
export const cellPeriod = 52428.8;
export const cloudBase = 307;
export const shift = Object.freeze([.247,.685]);
export const slope = Object.freeze([.48,-.41]);
export const fieldOffset = Object.freeze([-152,-271,44]);
// Weights sum to 32. The short and long axes have different support so
// a trough can rain over one village and leave the next one dry. The
// underlying R noise is already periodic. Read wraps on both axes.
export function fillColumns(data,size){
  if(!(data instanceof Uint8Array)||!Number.isInteger(size)||size<8||
     data.length!==size*size*4)throw RangeError('Expected an RGBA8 weather map');
  for(let z=0;z<size;z++){
    const row=z*size,up=(z+size-1)%size*size,down=(z+1)%size*size;
    const north=(z+size-2)%size*size,south=(z+2)%size*size;
    for(let x=0;x<size;x++){
      const l=(x+size-1)%size,r=(x+1)%size;
      const sum=6*data[4*(row+x)]+4*(data[4*(row+l)]+data[4*(row+r)])+
        4*(data[4*(up+x)]+data[4*(down+x)])+
        2*(data[4*(up+l)]+data[4*(down+r)]+data[4*(up+r)]+data[4*(down+l)])+
        data[4*(north+l)]+data[4*(south+r)];
      data[4*(row+x)+3]=(sum+16)>>5;
    }
  }
  return data;
}

// Match REPEAT/LINEAR textureLod at level 0, including negative positions.
// The first texel centre sits half a cell in from each edge.
export function columnAt(map,x,y,z){
  const n=map.width,bytes=map.data;
  const u=((x+slope[0]*y)/cellPeriod+shift[0])*n-.5;
  const v=((z+slope[1]*y)/cellPeriod+shift[1])*n-.5;
  const i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j;
  const left=i-n*Math.floor(i/n),upper=j-n*Math.floor(j/n);
  const a=4*left+3,b=left===n-1?3:a+4;
  const c=4*n*upper,d=upper===n-1?0:c+4*n;
  return ((bytes[c+a]*(1-fx)+bytes[c+b]*fx)*(1-fz)+
    (bytes[d+a]*(1-fx)+bytes[d+b]*fx)*fz)/255;
}

// Project the local rain footprint back to its supply at the cloud base.
// The horizontal drift over the fall is part of the footprint, independent
// of the camera. It vanishes at the condensation level.
export const fallTime = 23;
export function rainSource(map,x,z,flow,windX,windZ){
  return columnAt(map,x+flow.x+fieldOffset[0]-windX*fallTime,
    cloudBase+flow.y+fieldOffset[1],z+flow.z+fieldOffset[2]-windZ*fallTime);
}

export const rainEdge=.348, rainCore=.611;
export function columnRate(density){
  const x=Math.min(1,Math.max(0,(density-rainEdge)/(rainCore-rainEdge)));
  return x*x*(3-2*x);
}
