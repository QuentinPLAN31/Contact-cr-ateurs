// Code du favori (s'exécute dans le Chrome de l'utilisateur, sur la page d'un hashtag TikTok)
const SRC = String.raw`(async()=>{
const cfg=prompt('Abonnés min, max, langues (séparées par /), nombre max de créateurs','5000,200000,fr/en,40');
if(!cfg)return;
const [mn,mx,lg,nb]=cfg.split(',').map(s=>s.trim());
const MIN=+mn||0,MAX=+mx||0,LANGS=(lg||'').toLowerCase().split('/').filter(Boolean),N=+nb||40;
const box=document.createElement('div');
box.style.cssText='position:fixed;z-index:999999;top:10px;right:10px;width:340px;background:#111;color:#fff;padding:12px;border-radius:10px;font:13px sans-serif';
document.body.appendChild(box);
const say=t=>{box.textContent=t};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const handles=new Set();
const grab=()=>document.querySelectorAll('a[href*="/video/"]').forEach(a=>{const m=(a.getAttribute('href')||'').match(/\/@([\w.]+)\/video\//);if(m)handles.add(m[1])});
const tag=decodeURIComponent((location.pathname.match(/\/tag\/([^\/]+)/)||[])[1]||'');
for(let i=0;i<15&&handles.size<N*3;i++){grab();say('Défilement… '+handles.size+' créateurs repérés');scrollTo(0,document.body.scrollHeight);await sleep(1800);}
grab();
const out=[];let i=0;
for(const h of handles){
if(out.length>=N)break;
i++;say('Analyse '+i+'/'+handles.size+' · gardés : '+out.length);
try{
const t=await(await fetch('/@'+h,{credentials:'include'})).text();
const m=t.match(/id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
const info=JSON.parse(m[1])['__DEFAULT_SCOPE__']['webapp.user-detail'].userInfo;
const u=info.user,s=info.stats||info.statsV2||{};
const f=Number(s.followerCount||0),lang=(u.language||'').toLowerCase().slice(0,2);
if(f>=MIN&&(!MAX||f<=MAX)&&(!LANGS.length||!lang||LANGS.includes(lang))){
const bio=u.signature||'';
const em=(bio.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)||[''])[0];
out.push({name:u.nickname||h,platform:'tiktok',url:'https://www.tiktok.com/@'+h,niche:tag,audience:f,website:(u.bioLink&&u.bioLink.link)||'',email:em,notes:bio.slice(0,300)});
}
}catch(e){}
await sleep(1500+Math.random()*1800);
}
say('Envoi de '+out.length+' créateurs vers CreatorFlow…');
try{
const r=await(await fetch('__ORIGIN__/api/collect',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({token:'__TOKEN__',list:out})})).json();
if(r.error)throw new Error(r.error);
say('✔ '+r.added+' créateurs ajoutés à CreatorFlow ('+r.skipped+' déjà présents).');
}catch(e){
const q=v=>'"'+String(v).replace(/"/g,'""')+'"';
const csv='name,platform,url,niche,audience,website,email\n'+out.map(o=>[o.name,o.platform,o.url,o.niche,o.audience,o.website,o.email].map(q).join(',')).join('\n');
box.innerHTML='';
const ttl=document.createElement('div');
ttl.textContent='Envoi automatique bloqué ('+e.message+'). '+out.length+' créateurs retenus : clique sur Copier puis colle dans Créateurs > Import CSV.';
const b=document.createElement('button');
b.textContent='Copier';
b.style.cssText='margin-top:8px;padding:6px 14px;background:#d4f23a;color:#111;border:0;border-radius:999px;font-weight:700;cursor:pointer';
b.onclick=()=>{const x=document.createElement('textarea');x.value=csv;document.body.appendChild(x);x.select();document.execCommand('copy');x.remove();b.textContent='Copié ✔';};
box.append(ttl,b);
}
})()`;

export function makeBookmarklet(origin, token) {
  const code = SRC.replace(/__ORIGIN__/g, origin).replace(/__TOKEN__/g, token)
    .split('\n').map(l => l.trim()).filter(Boolean).join(' ');
  return 'javascript:' + code;
}
