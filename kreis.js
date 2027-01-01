/* Kreise: Momente über dasselbe Supabase-Projekt teilen wie Familio und die Einkaufsliste.
   Adresse und publishable-Schlüssel sind nicht geheim (sie stecken auch in den anderen Web-Apps);
   ohne Kreis-Code geben sie keinen Zugriff auf Daten. Schema: supabase/sternstunden.sql */
window.Kreis=(()=>{
'use strict';
const HOST='https://dcmwyzsamofvgqgrpvvq.supabase.co',API='sb_publishable_bvzCmcpWBeAJ5kP2F9EjsA_78LNTJgm',LS='sternstunden.kreis.v1',TAIL=' (Sternstunden)';
let st={s:null,uids:[],name:'',circles:[],recs:{},out:{},imgs:[],fresh:{}},cb=()=>{},err='',run=null,again=false;
try{const r=JSON.parse(localStorage.getItem(LS));if(r&&Array.isArray(r.circles))st=Object.assign(st,r)}catch{}
const keep=()=>{try{localStorage.setItem(LS,JSON.stringify(st))}catch{}};
class Fail extends Error{constructor(code,status,text){super(text||code);this.code=code;this.status=status}}
const german=e=>({SK_BAD_CODE:'Diesen Code gibt es nicht. Bitte prüfe die Einladung.',SK_REMOVED:'Dieses Gerät wurde aus dem Kreis entfernt. Mit einer neuen Einladung kannst du wieder beitreten.',SK_NO_MEMBER:'Dieses Gerät gehört nicht mehr zu diesem Kreis.',SK_TOO_MANY:'Das sind zu viele Daten auf einmal.',PGRST202:'Das Teilen ist auf dem Server noch nicht eingerichtet (supabase/sternstunden.sql).',offline:'Keine Verbindung. Deine Änderungen werden später gesendet.',other:'Diese Einladung gehört zu einem anderen Server.',over_request_rate_limit:'Zu viele Anfragen. Bitte warte kurz.'}[e&&e.code]||(e&&e.status===429?'Zu viele Anfragen. Bitte warte kurz.':'Der Server antwortet gerade nicht richtig. Bitte versuche es später noch einmal.'));
async function post(path,body,token){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),20000);let r,j=null;
  try{r=await fetch(HOST+path,{method:'POST',signal:c.signal,headers:Object.assign({apikey:API,'Content-Type':'application/json'},token?{Authorization:'Bearer '+token}:{}),body:JSON.stringify(body)});j=await r.json().catch(()=>null)}
  catch(e){throw new Fail('offline',0)}finally{clearTimeout(t)}
  if(r.ok)return j;
  const m=String(j&&(j.message||j.msg||j.error_description||j.error)||''),sk=/SK_[A-Z_]+/.exec(m);
  throw new Fail(sk?sk[0]:(j&&(j.error_code||j.code))||'http',r.status,m);
}
/* Anmeldung: anonymes Gerätekonto, wie in Familio */
function login(j){
  const uid=j&&j.user&&j.user.id;if(!uid||!j.access_token)throw new Fail('auth',500);
  st.s={at:j.access_token,rt:j.refresh_token,exp:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),uid};
  if(!st.uids.includes(uid))st.uids.push(uid);keep();
}
let ref=null;
const gone=e=>/refresh_token|invalid_grant|session_not_found|session_expired|user_not_found/.test(e.code||'')||/refresh token/i.test(e.message||'');
function refresh(){return ref=ref||(async()=>{
  const old=st.s&&st.s.uid;
  try{if(!st.s)login(await post('/auth/v1/signup',{data:{}}));else login(await post('/auth/v1/token?grant_type=refresh_token',{refresh_token:st.s.rt}))}
  catch(e){if(!st.s||!gone(e))throw e;st.s=null;login(await post('/auth/v1/signup',{data:{}}));await comeBack(old)}
})().finally(()=>{ref=null})}
/* Anmeldung verloren: mit den gemerkten Codes zurück in die Kreise, alten Geräteeintrag übernehmen */
async function comeBack(old){
  for(const c of st.circles)if(!c.lost)try{
    await post('/rest/v1/rpc/sk_join_family',{p_code:c.code,p_display_name:st.name+TAIL,p_manual:false},st.s.at);
    if(old)await post('/rest/v1/rpc/sk_take_over_member',{p_family:c.id,p_old:old},st.s.at).catch(()=>{});
    c.cur=null;
  }catch(e){if(e.code==='SK_REMOVED'||e.code==='SK_BAD_CODE')c.lost=true}
  keep();
}
async function rpc(fn,args){
  if(!st.s||Date.now()/1000>st.s.exp-60)await refresh();
  try{return await post('/rest/v1/rpc/'+fn,args,st.s.at)}
  catch(e){if(e.status!==401)throw e;await refresh();return post('/rest/v1/rpc/'+fn,args,st.s.at)}
}
const mine=r=>st.uids.includes(r.by);
const rid=(m,c)=>m+'_'+c.slice(0,8);
const code10=t=>{const c=String(t).toUpperCase().replace(/[^A-Z0-9]/g,'');return c.length===10?c:null};
const pretty=c=>c.slice(0,5)+'-'+c.slice(5);
/* Einladung aus Familio, Einkaufsliste oder Sternstunden, oder nur der Code */
function parse(t){
  const m=/\[(?:Familio|Einkaufsliste|SparKorb)-Einladung:\s*([A-Za-z0-9_\-=\s]+?)\s*\]/i.exec(t);
  if(m)try{const b=m[1].replace(/[\s=]/g,'').replace(/-/g,'+').replace(/_/g,'/'),j=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b),c=>c.charCodeAt(0))));
    if(j.u&&!String(j.u).startsWith(HOST))throw new Fail('other');return code10(j.c||'')}catch(e){if(e.code==='other')throw e;return null}
  const u=/[#?&]kreis=([A-Za-z0-9-]{10,11})/.exec(t);if(u)return code10(u[1]);
  const k=/code:?\s*([A-Z0-9]{5}-?[A-Z0-9]{5})\b/i.exec(t);if(k)return code10(k[1]);
  return code10(t);
}
function added(r){
  if(!r||!r.family_id)throw new Fail('data',500);
  let c=st.circles.find(x=>x.id===r.family_id);if(!c)st.circles.push(c={id:r.family_id});
  Object.assign(c,{name:r.name||'Kreis',code:r.join_code||'',cur:null,lost:false,members:c.members||[]});keep();cb();sync();return c;
}
const setName=n=>{st.name=String(n).trim().slice(0,24);keep()};
async function join(text,name){const c=parse(text);if(!c)throw new Fail('SK_BAD_CODE');setName(name);return added(await rpc('sk_join_family',{p_code:c,p_display_name:st.name+TAIL}))}
async function create(circle,name){setName(name);return added(await rpc('sk_create_family',{p_name:circle,p_display_name:st.name+TAIL}))}
async function rename(name){setName(name);for(const c of st.circles)if(!c.lost)await rpc('sk_rename_member',{p_family:c.id,p_display_name:st.name+TAIL});
  for(const r of Object.values(st.recs))if(mine(r)&&r.n!==st.name)queue({...r,n:st.name,upd:Date.now()});sync()}
async function leave(id){
  const c=st.circles.find(x=>x.id===id);if(!c)return;
  if(!c.lost){for(const r of Object.values(st.recs))if(r.g===id&&mine(r))tomb(r);await sync(true);await rpc('sk_leave_family',{p_family:id}).catch(e=>{if(e.code!=='SK_NO_MEMBER')throw e})}
  st.circles=st.circles.filter(x=>x!==c);for(const k in st.recs)if(st.recs[k].g===id){delete st.recs[k];delete st.fresh[k]}for(const k in st.out)if(st.out[k].g===id)delete st.out[k];keep();cb();
}
function queue(r){st.recs[r.id]=r;st.out[r.id]=r;keep()}
function tomb(r){delete st.recs[r.id];st.out[r.id]={id:r.id,k:r.k,g:r.g,upd:Date.now(),del:1};keep()}
/* Moment m mit genau den Kreisen ids teilen (leer = nirgends) */
function share(m,ids){
  for(const c of st.circles){if(c.lost)continue;const id=rid(m.id,c.id),old=st.recs[id];
    if(ids.includes(c.id)){const r={id,k:'moment',g:c.id,upd:Date.now(),by:st.s&&st.s.uid,n:st.name,text:m.text,theme:m.theme,star:m.star,day:m.day,at:m.at};
      if(m.img){r.img=m.img;if(!old||old.img!==m.img)st.imgs.push([id,m.id])}queue(r)}
    else if(old)tomb(old)}
  cb();sync();
}
/* Gelöschtes Teilen zurücknehmen */
function restore(rs){for(const r of rs){if(r.img)st.imgs.push([r.id,'k'+r.id+r.img]);queue({...r,upd:Date.now()})}cb();sync()}
const shares=id=>st.circles.filter(c=>{const r=st.recs[rid(id,c.id)];return r&&mine(r)}).map(c=>c.id);
function licht(id,on){const r=st.recs[id];if(!r)return;const old=Object.values(st.recs).find(x=>x.k==='licht'&&x.to===id&&mine(x));
  if(on&&!old)queue({id:'l_'+id+'_'+st.s.uid.slice(0,8),k:'licht',g:r.g,upd:Date.now(),by:st.s.uid,n:st.name,to:id});else if(!on&&old)tomb(old);cb();sync()}
const lights=ids=>Object.values(st.recs).filter(x=>x.k==='licht'&&ids.includes(x.to)).map(x=>({n:x.n||'Jemand',me:mine(x)}));
const moments=(g)=>Object.values(st.recs).filter(r=>r.k==='moment'&&(!g||r.g===g)).map(r=>({...r,mine:mine(r)}));
const people=c=>[...new Set((c.members||[]).map(m=>String(m.name).replace(TAIL,'').trim()))];
function sync(wait){
  if(!st.circles.some(c=>!c.lost))return Promise.resolve();
  if(run){again=true;return wait?run:Promise.resolve()}
  return run=(async()=>{
    let news=[];
    try{do{again=false;
      const cs=st.circles.filter(c=>!c.lost),sent=[];if(!cs.length)break;let room=300;
      const families=cs.map(c=>{const l=Object.values(st.out).filter(r=>r.g===c.id).slice(0,room);room-=l.length;sent.push(...l.map(r=>[r.id,r.upd]));
        return{id:c.id,since:c.cur||null,records:l.map(({g,by,...r})=>r)}});
      const a=await rpc('st_sync',{p_req:{families}});
      for(const[id,upd]of sent)if(st.out[id]&&st.out[id].upd===upd)delete st.out[id];
      if(Object.keys(st.out).length)again=true;
      for(const f of a.families||[]){
        const c=st.circles.find(x=>x.id===f.id);if(!c)continue;
        if(f.error){c.lost=true;continue}
        const first=!c.cur,has=new Set();c.name=f.name;c.code=f.join_code;c.members=f.members;
        for(const r of f.records){has.add(r.id);if(st.out[r.id]&&st.out[r.id].upd>=r.upd)continue;
          if(r.del){delete st.recs[r.id];delete st.fresh[r.id];continue}
          const x={...r,g:c.id},isNew=!st.recs[r.id];st.recs[r.id]=x;
          if(isNew&&!first&&!mine(x)&&(x.k==='moment'||x.k==='licht'&&st.recs[x.to]&&mine(st.recs[x.to]))){st.fresh[r.id]=1;news.push(x)}}
        if(first)for(const k in st.recs)if(st.recs[k].g===c.id&&!has.has(k)&&!st.out[k])delete st.recs[k];
        c.cur=new Date(Date.parse(a.now)-9e4).toISOString();
      }
      keep();
      for(const x of[...st.imgs]){const[id,m]=x,r=st.recs[id];if(r&&!st.out[id]){const d=await window.Foto.get(m);if(d)await rpc('st_image_put',{p_family:r.g,p_id:id,p_data:d})}else if(r)continue;st.imgs=st.imgs.filter(y=>y!==x);keep()}
    }while(again);err=''}
    catch(e){err=german(e)}
    run=null;cb(news);
  })();
}
async function image(r){
  const own=await window.Foto.get('k'+r.id+r.img);if(own)return own;
  const d=await rpc('st_image_get',{p_family:r.g,p_id:r.id}).catch(()=>null);if(d&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d)){window.Foto.put('k'+r.id+r.img,d);return d}return null;
}
const seen=()=>{if(Object.keys(st.fresh).length){st.fresh={};keep()}};
return{st,get err(){return err},get busy(){return!!run},get active(){return st.circles.some(c=>!c.lost)},on:f=>{cb=f},german,parse,pretty,join,create,rename,leave,share,restore,shares,licht,lights,moments,people,sync,image,seen,rid};
})();
/* Fotos liegen verkleinert in der Datenbank des Browsers, nicht im kleinen localStorage */
window.Foto=(()=>{
let db=null;const open=()=>db=db||new Promise((ok,no)=>{const r=indexedDB.open('sternstunden',1);r.onupgradeneeded=()=>r.result.createObjectStore('fotos');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=async(mode,f)=>{const d=await open();return new Promise((ok,no)=>{const t=d.transaction('fotos',mode),q=f(t.objectStore('fotos'));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)})};
return{
  get:k=>tx('readonly',s=>s.get(k)).catch(()=>null),
  put:(k,v)=>tx('readwrite',s=>s.put(v,k)),
  del:k=>tx('readwrite',s=>s.delete(k)).catch(()=>{}),
  async shrink(file){
    const u=URL.createObjectURL(file);try{
      const i=new Image();i.src=u;await i.decode();let k=Math.min(1,1200/Math.max(i.naturalWidth,i.naturalHeight));
      for(let q=.78,n=0;n<8;n++){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(i.naturalWidth*k));c.height=Math.max(1,Math.round(i.naturalHeight*k));c.getContext('2d').drawImage(i,0,0,c.width,c.height);
        const d=c.toDataURL('image/jpeg',q);if(d.length<290000)return d;k*=.84;q=Math.max(.6,q-.05)}
      return null}finally{URL.revokeObjectURL(u)}
  }};
})();
