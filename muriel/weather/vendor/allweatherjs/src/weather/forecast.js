// The probability depends on the previous weather, solar hour and season.
// Pass a monotonically increasing forecast index. No global random source.
export function nextWeather({season,hour,day,weather},window){
  let x=Math.imul(window+1,0x45d9f3b)^Math.imul(day+23,0x27d4eb2d)^Math.imul(season+1,0x119de1f3);
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  const chance=((x^(x>>>16))>>>0)/4294967296;
  if(weather==='storm'||weather==='rain'||weather==='snow')return 'cloudy';
  if(weather==='fog')return hour>=7&&hour<=14?'clear':'cloudy';
  const lowSun=hour<8.5||hour>21;
  const mist=lowSun?[.19,.25,.49,.32][season]??.22:0;
  if(chance<mist)return 'fog';
  if(weather!=='cloudy')return 'cloudy';
  const shower=[.36,.51,.49,.46][season]??.4;
  const p=(chance-mist)/(1-mist);
  if(p<shower)return season===3?'snow':season===0&&p<.11?'storm':'rain';
  return p>.86?'clear':'fair';
}
