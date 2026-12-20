// The same low bank, cellular updrafts and gap are sampled by the view,
// the light march and the shadow map. All coordinates here are in metres.
// strata = development, alignment, shelf strength, relative spatial frequency
// aloft  = across.xz, cirrus, altocumulus
export const layers=/*glsl*/`
uniform vec4 strata,aloft,drySlot,showerCell;
uniform float midCover;
vec2 layerAxes(vec2 p){
  return vec2(dot(p,aloft.xy),p.x*aloft.y-p.y*aloft.x);
}
vec2 cellPoint(vec2 p,vec4 cell){
  return layerAxes(p-cell.xy)*cell.zw;
}
float showerSource(vec2 p){
  vec2 q=cellPoint(p,showerCell);
  return 1.-smoothstep(.16,1.,dot(q,q));
}
float cloudVolume(vec3 p,float h,float level,bool fine,float swell){
  if(h<0.||h>1.||cloud<.001)return 0.;
  float growth=strata.x,rows=strata.y,bank=strata.z;
  vec3 adv=p+flow+fieldBias;
  vec2 lane=layerAxes(adv.xz)*strata.w;
  // A slow horizontal modulation breaks the cloud streets into families.
  vec2 air=cloudGrain(vec3(lane.x*.00029,lane.y*.00017,adv.y*.00014),0.);
  float shear=(air.g-.5)*113.+h*(updraft.x+54.);
  float across=lane.x+shear;
  float along=lane.y+74.*(air.r-.5)+h*updraft.z;
  float height=h*layerDepth;
  vec3 q=vec3(across,along,height+flow.y);
  vec2 bend=cloudGrain(q*vec3(.00089,.00052,.00063)+.17,0.);
  float belt=rows*(bend.g-.5);
  q+=vec3(bend.r-.49,bend.g-.5,0.)*51.;
  // The footprint persists up the column. Its condensation level has
  // little relief. Above it, distinct turrets expand at unequal rates.
  vec2 roots=cloudGrain(vec3(q.xy*vec2(.00061,.00067-.00017*rows),.267+flow.y*.0008),level*.55);
  float moisture=.57*(roots.g-.49)+.44*(roots.r-.47)+.25*(air.g-.49)+.31*belt;
  float supply=moisture+.69*(cloud-.43);
  float base=.127+.043*(bend.g-.49)+.029*(air.r-.48);
  float tower=.051+growth*.177+(.143+1.23*growth)*max(0.,moisture);
  float u=(h-base)/max(.08,tower);
  vec2 heads=cloudGrain(q*vec3(.00211,.00187,.00247)+vec3(.47,.13,.61),level*.83);
  float relief=.36*(heads.r-.48)+.22*(heads.g-.5);
  float mass=supply-.118+relief*(.54+.89*h)+.088*u-.251*u*u;
  float foot=h-base+.068*relief;
  float feed=0.;
  float reach=0.;
  if(showerCell.z>0.){
    vec2 uv=cellPoint(p.xz,showerCell);
    reach=dot(uv,uv);
    feed=1.-smoothstep(.25,2.54,reach);
    // Lifting a finite moisture source can produce a single tall
    // cumulus even before the first drops reach the ground.
    float rise=(h-base)/(.122+.76*growth);
    vec2 tilt=uv+vec2(.47*(bend.g-.5)+.26*rise,.42*(air.r-.48)-.19*rise);
    float plume=.379-.418*dot(tilt,tilt)-.46*rise*rise+.135*rise;
    float puff=.47*(bend.r-.5)+.4*(roots.g-.5)+relief*(.84+1.4*h);
    float apron=.12-.143*reach+.28*(roots.r-.47)+.4*(bend.g-.46)-.78*abs(h-.211);
    mass=max(mass,max(plume+puff,apron)-.74*bank);
  }
  if(bank>.0){
    // A broad stratiform layer with a curling leading lip and a deeper
    // convective mass above the supply of the local shower.
    float edge=0.,arc=0.;
    if(showerCell.z>0.){
      arc=sqrt(reach+.01)-1.08+.31*(bend.g-.5)+.086*sin(15.*h);
      edge=1.-smoothstep(.0,.56,abs(arc));
    }
    float curl=.48*(air.g-.5)+.32*(bend.g-.46)+.24*(bend.r-.5)+.39*relief;
    float under=.216-.104*feed-.095*edge+.41*curl+.18*(air.r-.52);
    float span=.167+.233*growth+.188*feed;
    float t=(h-under)/span;
    float cover=.151+.53*(cloud-.61)+curl+.19*feed+.071*edge-.67*(t-.42)*(t-.42);
    if(showerCell.z>0.)cover-=.43*smoothstep(1.3,4.9,sqrt(reach));
    cover-=.48*(1.-bank);
    mass-=.389*bank;
    float gather=smoothstep(-.08,.044,cover-mass);
    foot=mix(foot,h-under+.027*relief,gather);
    mass=max(mass,cover);
    if(showerCell.z>0.&&bank>.45&&abs(arc)<.73){
      // Cold air at the moving boundary lifts a broken roll below the
      // deck. Its leading face curls back into the parent cloud.
      float curlHeight=h-.136+.054*(air.g-.52)-.082*arc;
      float rim=arc-.16+.17*sin(12.*h+1.6*bend.g);
      float roll=.228-1.83*rim*rim-7.9*curlHeight*curlHeight;
      roll+=.71*relief+.29*(bend.r-.483)+.26*(bend.g-.48)-.66*(1.-bank);
      float fringe=smoothstep(-.07,.049,roll-mass);
      foot=mix(foot,h-.029+.12*relief+.04*(heads.r-.5),fringe);
      mass=max(mass,roll);
    }
  }
  if(drySlot.z>0.){
    // Sloping dry air cuts through the whole bank. Its broken rim
    // filters the actual sunlight rays, including those hitting terrain.
    vec2 gap=cellPoint(p.xz,drySlot);
    gap.y-=(h-.16)*layerDepth*2.35*drySlot.w;
    gap.x+=.52*(bend.g-.5)+.56*(air.r-.5);
    gap.y+=.84*(bend.r-.5)+.43*(air.g-.5)-.27*gap.x;
    float ragged=1.15*(bend.r-.47)+.78*(heads.g-.49)+.54*(air.g-.52);
    float opening=1.-smoothstep(.04,1.71,dot(gap,gap)+ragged);
    mass-=opening*(.379+.21*growth);
    if(opening>.0){
      // Narrow streamers crossing an opening split the sunlight below.
      vec2 scud=cloudGrain(q*vec3(.00317,.00123,.00536)+.41,.4+level*.38);
      float rift=.37*(scud.g-.48)+.19*(scud.r-.51)+.25*(bend.g-.5);
      float remnant=rift+.027-1.42*abs(h-.285-.089*(heads.r-.5))-.31*(1.-bank);
      mass=max(mass,remnant-.36*(1.-opening));
    }
  }
  mass+=swell-.51*(1.-smoothstep(.0,.21,cloud));
  if(mass<-.11||foot<-.032)return 0.;
  if(fine){
    // Erode lobes in a separate, advected coordinate frame. Thin
    // edges fray, while the undersides of small fair cells stay flat.
    vec3 fold=q+vec3(heads.g,heads.r,bend.g)*46.;
    vec2 grit=cloudGrain(fold/202.+.19,level*.64+.05);
    vec2 eddy=cloudGrain((fold.zxy+12.*grit.g+flow.zxy*.067)/69.,level+.16);
    float shred=.17*(grit.r-.47)+.098*(grit.g-.5)+.086*(eddy.r-.48)+.044*(eddy.g-.5);
    mass+=shred*(.84+.81*h-.26*bank);
    foot+=shred*(.11+.22*bank);
  }
  return smoothstep(-.019,.129,mass)*smoothstep(-.008,.022+.023*bank,foot)*(1.-smoothstep(.88,1.,h));
}
`;

// Two thin, independently drifting layers above the marched volume.
// The projected filter footprint widens on grazing rays and small targets.
export const upperLayers=/*glsl*/`
vec3 upperSky(vec3 background,vec3 ray,float h,float mu,float pixelAngle){
  if(h<=.0||heightASL>=1550.)return background;
  float elevation=dot(solarDir,skyAxis);
  float facing=max(.0,mu);
  float daylight=smoothstep(-.144,.057,elevation);
  float dusk=smoothstep(-.145,-.057,elevation)*(1.-smoothstep(.026,.191,elevation));
  float blueHour=1.-smoothstep(-.079,-.016,elevation);
  float inside=smoothstep(-.031,.066,elevation);
  float reach=pow(facing,4.);
  float low=exp(-max(.0,h)*5.4);
  float bright=pow(facing,38.);
  float gold=pow(facing,16.)*exp(-h*8.6);
  vec3 col=background;
  col+=vec3(.057,.129,.19)*daylight*(1.-dusk)*(.48+1.21*low);
  float veilLight=clamp(.24*aloft.z+.63*haze,.0,.55)*daylight;
  col=mix(col,vec3(.38,.47,.588)+vec3(.73,.65,.56)*bright,veilLight);
  // The upper layer sees the sun after it has left the lower bank.
  // The high blue band falls into the Earth's shadow before the horizon.
  vec3 zenith=mix(vec3(.061,.155,.38),vec3(.049,.024,.126),blueHour);
  vec3 horizon=mix(vec3(.438,.357,.293),vec3(.358,.053,.092),blueHour);
  vec3 twilight=mix(zenith,horizon,low);
  vec3 firelight=mix(vec3(1.53,.469,.074),vec3(.71,.117,.086),blueHour);
  twilight+=firelight*(gold*1.51+.39*reach*low);
  twilight+=vec3(1.,.382,.063)*bright*inside*(.39+low);
  twilight+=vec3(2.42,.97,.193)*pow(facing,487.)*inside;
  col=mix(col,twilight,dusk*.975);
  float highLight=pow(.5+.5*mu,3.);
  float warmth=dusk*(.28+.72*highLight);
  vec3 silver=vec3(.87,.916,1.)*daylight+vec3(.014,.02,.05)*night;
  vec3 rose=mix(vec3(.42,.131,.162),vec3(1.62,.501,.187),low);
  rose=mix(rose,vec3(.584,.069,.178)*(.54+1.8*low),blueHour);
  rose=mix(rose,vec3(1.17,.668,.394)+vec3(.429,.169,.034)*bright,inside*.76);
  float filterWidth=clamp(pixelAngle*128.,.13,1.6);
  if(aloft.z>.0){
    float distance=airRoots(heightASL,h,1550.).y;
    vec2 uv=layerAxes(origin.xz+ray.xz*distance+flow.xz*2.37);
    vec3 warp=vec3(uv*.000106,flow.y*.00024+.137);
    vec2 bend=cloudGrain(warp,0.);
    vec3 fibre=vec3(uv.x*.00061,uv.y*.000169,warp.z+.074*bend.g);
    fibre.x+=.26*bend.g+.16*bend.r;
    vec2 longWave=cloudGrain(fibre,.12);
    float blur=clamp(log2(1.+distance*filterWidth*.0011),.01,2.7);
    vec2 wisp=cloudGrain(fibre*vec3(4.1,1.82,2.33)+.04*longWave.g,blur*.69);
    float veil=.33*bend.g+.41*longWave.g+.18*wisp.g+.08*wisp.r;
    float ice=smoothstep(.57-.23*aloft.z,.81-.12*aloft.z,veil);
    vec3 lit=mix(silver+vec3(.43,.4,.32)*bright*daylight,rose,warmth);
    col=mix(col,lit,ice*aloft.z*(.33+.36*bend.g)*smoothstep(.016,.17,h));
  }
  if((aloft.w>.0||midCover>.0)&&heightASL<1050.){
    float distance=airRoots(heightASL,h,1050.).y;
    vec2 uv=layerAxes(origin.xz+ray.xz*distance+flow.xz*1.52);
    vec3 band=vec3(uv.x*.00036,uv.y*.000185,.61+flow.y*.00037);
    vec2 curl=cloudGrain(band,0.);
    vec2 warp=cloudGrain(band*2.7+.17*curl.r,0.);
    vec3 q=vec3(uv.x*.00254,uv.y*.00232,.23+curl.g*.13);
    q+=vec3(curl.g-.49,warp.g-.51,curl.r-.5)*.381;
    float blur=clamp(log2(1.+distance*filterWidth*.00142),.03,3.);
    vec2 flock=cloudGrain(q,blur*.32);
    vec2 grain=cloudGrain(q.zxy*vec3(1.73,3.8,2.64)+.11*flock.g,blur*.74);
    float width=.17*curl.g+.24*warp.g+.28*flock.r+.16*flock.g+.15*grain.r;
    float lay=smoothstep(.596-.23*aloft.w,.809-.193*aloft.w,width);
    float crown=smoothstep(.32,.68,.33*warp.r+.41*flock.r+.26*grain.r);
    float rim=(1.-lay)*(.51+.49*crown);
    float back=pow(facing,8.);
    vec3 lit=silver*(.533+.6*crown+rim*(.52+.5*back));
    lit+=daylight*strata.z*pow(facing,22.)*vec3(1.12,.69,.17)*(.41+rim);
    vec3 shade=mix(vec3(.054,.093,.222),vec3(.196,.115,.213),low);
    shade=mix(shade,vec3(.047,.021,.12),blueHour);
    vec3 ember=rose*(.45+.37*crown+.68*rim);
    float fire=smoothstep(.27,.96,low*.56+.53*highLight+.77*(warp.g-.58)-h*.61+.11*grain.g+.23*blueHour);
    lit=mix(lit,mix(shade,ember,fire),dusk);
    float cover=lay*aloft.w*.96*smoothstep(.009,.108,h);
    col=mix(col,lit,cover);
    if(midCover>.0){
      // When cells merge, a broader, flatter sheet obscures the blue
      // gaps. Its underside receives diffuse light from the whole vault.
      float weight=.48*curl.g+.27*warp.g+.16*curl.r+.09*grain.r;
      float layer=smoothstep(.67-.61*midCover,.93-.65*midCover,weight);
      float pearl=.36+.67*(1.-weight)+.21*flock.r;
      vec3 grey=mix(vec3(.176,.206,.268),vec3(.686,.694,.724),pearl*pearl);
      grey*=.46+.64*smoothstep(.069,.599,elevation);
      grey+=vec3(.68,.638,.53)*pow(facing,14.)*(.46+.87*rim);
      grey=mix(grey,grey*vec3(1.,.72,.69)+.089*rose,.73*dusk);
      vec3 sheet=grey*daylight+vec3(.012,.017,.041)*night;
      col=mix(col,sheet,layer*midCover);
    }
  }
  // At grazing sun angles the long path through the lower air filters
  // the bright, forward-facing part of the upper sky much more strongly.
  float pathLight=smoothstep(-.045,.017,elevation)*(1.-smoothstep(.064,.163,elevation));
  float glare=pathLight*reach*exp(-h*4.6);
  col*=exp(-vec3(.49,1.54,2.67)*glare);
  col+=pathLight*pow(facing,732.)*vec3(2.8,.672,.071);
  float moisture=strata.z*smoothstep(.37,.69,cloud);
  float path=moisture*(1.-smoothstep(.10,.39,h));
  vec3 hazeColour=mix(vec3(.17,.218,.268),vec3(.481,.238,.14),dusk*reach);
  col=mix(col,hazeColour*daylight+vec3(.013,.023,.042)*night,.79*path);
  return col;
}
`;
