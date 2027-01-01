/* Himmelsweiser: Das Handy wird in den Himmel gehalten, die Karte folgt.
   Liefert eine Drehmatrix Gerät -> Welt (x Osten, y Norden, z oben, Norden magnetisch).
   Android-App: Lagesensor über die native Brücke. Browser: deviceorientation. */
window.Weiser=(()=>{
'use strict';
const D=Math.PI/180;
const euler=(a,b,g)=>{const cA=Math.cos(a*D),sA=Math.sin(a*D),cB=Math.cos(b*D),sB=Math.sin(b*D),cG=Math.cos(g*D),sG=Math.sin(g*D);
  return[cA*cG-sA*sB*sG,-cB*sA,cG*sA*sB+cA*sG,cG*sA+cA*sB*sG,cA*cB,sA*sG-cA*cG*sB,-cB*sG,sB,cB*cG]};
/* Missweisung aus dem 10-Grad-Raster */
function decl(lat,lon){const y=(Math.max(-90,Math.min(89.99,lat))+90)/10,x=((lon+540)%360)/10,i=Math.floor(y),j=Math.floor(x),u=y-i,v=x-j,G=window.MISS||[],g=(a,b)=>G[a*37+b]||0;
  const c=(f,w)=>[Math.sin(f*D)*w,Math.cos(f*D)*w];let s=0,k=0;for(const[a,b,w]of[[i,j,(1-u)*(1-v)],[i,j+1,(1-u)*v],[i+1,j,u*(1-v)],[i+1,j+1,u*v]]){const q=c(g(a,b),w);s+=q[0];k+=q[1]}return Math.atan2(s,k)/D}
/* Blickrichtung und Oben des Bildschirms in den Koordinaten der App (x Nord, y West, z oben) */
function axes(m,turn,screenDeg){
  const w=(x,y,z)=>[m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z],s=Math.sin(screenDeg*D),c=Math.cos(screenDeg*D),t=turn*D;
  const h=([e,n,u])=>{const E=e*Math.cos(t)+n*Math.sin(t),N=n*Math.cos(t)-e*Math.sin(t);return[N,-E,u]};
  return{f:h(w(0,0,-1)),u:h(w(s,c,0))};
}
let off=null;
const able=()=>!!window.Native||('DeviceOrientationEvent' in window&&matchMedia('(pointer:coarse)').matches);
async function start(cb,fail){
  stop();let got=false;
  const ang=()=>(screen.orientation&&screen.orientation.angle)??(window.orientation||0);
  const t=setTimeout(()=>{if(!got){stop();fail('Dieses Gerät meldet keine Lage. Der Himmelsweiser braucht Kompass und Lagesensor.')}},4000);
  const out=(m,rough)=>{got=true;cb(m,ang(),rough)};
  if(window.Native){window.__lage=(...m)=>out(m);window.Native.lage(true);off=()=>{clearTimeout(t);window.Native.lage(false);window.__lage=null};return}
  const DO=window.DeviceOrientationEvent;
  if(DO&&DO.requestPermission){let r;try{r=await DO.requestPermission()}catch(e){r='denied'}if(r!=='granted'){clearTimeout(t);fail(/iPhone|iPad/.test(navigator.userAgent)?'Ohne Zugriff auf „Bewegung und Ausrichtung“ geht es nicht. Schließe Sternstunden ganz, öffne es neu und erlaube den Zugriff.':'Der Browser gibt die Lagesensoren nicht frei. Erlaube sie in den Einstellungen dieser Website.');return}}
  /* iPhone: alpha beginnt irgendwo. Den Bezug zu Norden liefert der Kompass, solange das Handy lesbar vor einem liegt;
     beim Hochhalten bleibt dieser Bezug und nur die ruhigen Kreiselwerte bewegen das Bild. */
  let north=null,n=0;const c0=Date.now();
  const ios=e=>{if(e.alpha==null||e.webkitCompassHeading==null)return;const flat=e.beta>-20&&e.beta<62&&Math.abs(e.gamma)<45;
    if(e.webkitCompassAccuracy>=0&&(flat||north==null&&Date.now()-c0>1200)){const d=((e.webkitCompassHeading+e.alpha)%360+360)%360;if(north==null)north=d;else{const q=((d-north+540)%360)-180;north=(north+q*(++n<20?.3:.04)+360)%360}}
    if(north!=null)out(euler(e.alpha-north,e.beta,e.gamma),e.webkitCompassAccuracy>25)};
  const abs=e=>{if(e.alpha!=null&&e.absolute!==false)out(euler(e.alpha,e.beta,e.gamma))};
  const probe='ondeviceorientationabsolute' in window?['deviceorientationabsolute',abs]:['deviceorientation',ios];
  addEventListener(...probe);off=()=>{clearTimeout(t);removeEventListener(...probe)};
}
function stop(){if(off){const f=off;off=null;f()}}
return{able,start,stop,axes,decl,euler};
})();
