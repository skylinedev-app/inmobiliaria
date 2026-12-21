/* Mapa de lotes: estado compartido + vista integrada (propuesta) + vista completa (vendedor).
   React embebido sin compilar (htm), MapLibre GL para el mapa. */
(function(){
if(!(window.React&&window.ReactDOM&&window.htm&&window.maplibregl&&window.PROYECTO)){
 document.querySelectorAll('.loading').forEach(e=>e.textContent='No se pudieron cargar las librerías del mapa. Revisa la conexión.');return;}
const {useState,useEffect,useRef,useMemo,useSyncExternalStore}=React;
const html=htm.bind(React.createElement);
const P=window.PROYECTO;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

const ST={disponible:['Disponible','#22a06b'],separado:['Separado','#f5a524'],negociacion:['En negociación','#ef6a45'],vendido:['Vendido','#b4304a'],bloqueado:['Reservado','#8c8577']};
const TIPO={urbano:'Lote urbano',campestre:'Lote campestre',finca:'Finca'};
const AG={alt:{n:'Altavista Inmobiliaria',pct:7},hor:{n:'Horizonte Propiedad Raíz',pct:6},and:{n:'Casa Andina Bienes Raíces',pct:8},ind:{n:'Independientes del promotor',pct:4}};
const SELL={alt:[['Laura Gómez','300 555 0142'],['Andrés Ruiz','310 555 0187'],['Camila Ortiz','315 555 0120']],hor:[['Diego Marín','301 555 0118'],['Paula Restrepo','320 555 0163']],and:[['Sergio Vélez','312 555 0175']],ind:[['Natalia Cano','304 555 0139']]};
const ME={ag:'alt',n:'Laura Gómez',tel:'300 555 0142'};
const COM=1.5, H=3600e3;
const BY={};P.lotes.forEach(l=>BY[l.code]=l);

const r50=v=>Math.round(v/50000)*50000;
const fM=v=>'$ '+(v/1e6).toLocaleString('es-CO',{minimumFractionDigits:v<1e7?2:1,maximumFractionDigits:v<1e7?2:1})+' M';
const fP=v=>'$ '+Math.round(v).toLocaleString('es-CO');
const hhmm=t=>new Date(t).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit',hour12:false});
const precio2=(l,ag)=>r50(l.dueno*(1+AG[ag||'alt'].pct/100));
const nombre=l=>l.tipo==='urbano'?'Manzana '+l.mz+' · lote '+l.n:TIPO[l.tipo]+' '+l.n;

/* ---------- estado compartido entre las dos vistas ---------- */
const now0=Date.now();
const INIT={};
P.lotes.forEach(l=>{const s=P.ini[l.code];let sep=null;
 if(s){const [est,ag,i,h]=s,w=SELL[ag][i||0];sep={ag,v:w[0],tel:w[1],hasta:now0+(h||0)*H,desde:now0-(48-(h||0))*H,cli:ag==='alt'&&est!=='vendido'?['Familia Duque','Jorge Arango','Marta Ríos'][(l.area|0)%3]:null};}
 INIT[l.code]={estado:s?s[0]:'disponible',sep,pend:false,espera:0};});

const ev=(txt,k)=>({t:Date.now(),txt,k:k||'',id:Math.random()});
const put=(lots,id,patch)=>Object.assign({},lots,{[id]:Object.assign({},lots[id],patch)});
function reducer(s,a){
 switch(a.type){
  case 'remote':{const server=put(s.server,a.id,a.patch);
   if(s.online)return {...s,server,local:put(s.local,a.id,a.patch),feed:[a.ev,...s.feed].slice(0,14)};
   return {...s,server,missed:[a.ev,...s.missed]};}
  case 'sep':{
   if(s.online){
    if(s.server[a.id].estado!=='disponible')return {...s,feed:[ev(a.id+' ya no está disponible.','ko'),...s.feed]};
    const p={estado:'separado',sep:a.sep,pend:false};
    return {...s,server:put(s.server,a.id,p),local:put(s.local,a.id,p),feed:[ev('Separaste '+a.id+' para '+(a.sep.cli||'tu cliente')+'. Vence en 48 h.','ok'),...s.feed]};}
   return {...s,local:put(s.local,a.id,{estado:'separado',sep:a.sep,pend:true}),outbox:[...s.outbox,{id:a.id,sep:a.sep}],
    feed:[ev(a.id+' separado en tu teléfono. Pendiente de confirmar cuando vuelva la señal.','pend'),...s.feed]};}
  case 'release':{const p={estado:'disponible',sep:null,pend:false};
   return {...s,server:put(s.server,a.id,p),local:put(s.local,a.id,p),feed:[ev('Liberaste '+a.id+'.'),...s.feed]};}
  case 'wait':{const n=(s.server[a.id].espera||0)+1;
   return {...s,server:put(s.server,a.id,{espera:n}),local:put(s.local,a.id,{espera:n}),feed:[ev('Quedaste de '+n+'.º en la lista de espera de '+a.id+'.','ok'),...s.feed]};}
  case 'offline':return {...s,online:false,saved:Date.now(),missed:[],feed:[ev('Sin conexión. Trabajas con el plano guardado a las '+hhmm(Date.now())+'.','pend'),...s.feed]};
  case 'online':{let server=s.server;const res=[];
   for(const op of s.outbox){const cur=server[op.id];
    if(cur.estado==='disponible'){server=put(server,op.id,{estado:'separado',sep:op.sep,pend:false});res.push(ev(op.id+' confirmado: llegaste primero. Es tuyo hasta las '+hhmm(op.sep.hasta)+'.','ok'));}
    else{const n=(cur.espera||0)+1;server=put(server,op.id,{espera:n});
     res.push(ev(op.id+' lo separó '+(cur.sep?cur.sep.v+' ('+AG[cur.sep.ag].n+') a las '+hhmm(cur.sep.desde):'otra persona')+', antes de que tu teléfono se conectara. Quedaste 1.º en la lista de espera.','ko'));}}
   const info=s.missed.length?[ev('Al reconectar llegaron '+s.missed.length+' cambio'+(s.missed.length>1?'s':'')+' de otros vendedores.')]:[];
   return {...s,online:true,server,local:server,outbox:[],missed:[],feed:[...res,...info,...s.missed.slice(0,4),...s.feed].slice(0,16)};}
  case 'save':return {...s,saved:Date.now(),feed:[ev('Plano guardado en el teléfono: '+P.lotes.length+' lotes, precios y foto del proyecto.','ok'),...s.feed]};
  default:return s;
 }
}
const Store=(()=>{let s={server:INIT,local:INIT,online:true,outbox:[],missed:[],saved:null,
 feed:[ev('Diego Marín (Horizonte) separó L-01 y L-02.'),ev('Andrés Ruiz vendió L-03.')]};const subs=new Set();
 return {get:()=>s,dispatch(a){s=reducer(s,a);subs.forEach(f=>f());},sub(f){subs.add(f);return ()=>subs.delete(f);}};})();
const useStore=()=>useSyncExternalStore(Store.sub,Store.get);

let raced=false;
function act(a){Store.dispatch(a);
 if(a.type==='sep'&&!Store.get().online&&!raced){raced=true;const id=a.id;   // muestra la regla: alguien conectado llega primero
  setTimeout(()=>{const t=Date.now()-60e3;Store.dispatch({type:'remote',id,patch:{estado:'separado',sep:{ag:'hor',v:'Paula Restrepo',tel:'320 555 0163',desde:t,hasta:t+48*H}},ev:ev('Paula Restrepo (Horizonte) separó '+id+'.')});},1500);}}

const codes=P.lotes.map(l=>l.code);
let selNow=null;
setInterval(()=>{if(document.hidden)return;     // otros vendedores trabajando al mismo tiempo
 const s=Store.get(),sv=s.server,out=s.outbox.map(o=>o.id);
 const free=codes.filter(c=>sv[c].estado==='disponible'&&c!==selNow&&!out.includes(c));
 const sepd=codes.filter(c=>sv[c].estado==='separado'&&sv[c].sep&&sv[c].sep.ag!=='alt'&&c!==selNow);
 const ag=['hor','and','ind'][Math.floor(Math.random()*3)],who=SELL[ag][Math.floor(Math.random()*SELL[ag].length)],r=Math.random();
 if(r<.35&&sepd.length){const id=sepd[Math.floor(Math.random()*sepd.length)];
  if(r<.12)Store.dispatch({type:'remote',id,patch:{estado:'negociacion'},ev:ev(sv[id].sep.v+' registró abono en '+id+'.')});
  else Store.dispatch({type:'remote',id,patch:{estado:'disponible',sep:null,espera:0},ev:ev('Venció la separación de '+id+'. Vuelve a estar disponible.','ok')});}
 else if(free.length){const id=free[Math.floor(Math.random()*free.length)],t=Date.now();
  Store.dispatch({type:'remote',id,patch:{estado:'separado',sep:{ag,v:who[0],tel:who[1],desde:t,hasta:t+48*H}},ev:ev(who[0]+' ('+AG[ag].n.split(' ')[0]+') separó '+id+'.')});}
},8000);

/* ---------- transiciones ---------- */
function morph(fromEl,update){
 if(!document.startViewTransition||reduce||!fromEl){update();return;}
 fromEl.style.viewTransitionName='lote-titulo';
 document.startViewTransition(()=>{fromEl.style.viewTransitionName='';ReactDOM.flushSync(update);});
}

/* ---------- mapa ---------- */
const SAT={version:8,sources:{sat:{type:'raster',tileSize:256,maxzoom:18,attribution:'Imágenes © Esri, Maxar, Earthstar Geographics',
 tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}']}},
 layers:[{id:'bg',type:'background',paint:{'background-color':'#a89b7d'}},{id:'sat',type:'raster',source:'sat',paint:{'raster-saturation':.05}}]};
const BOUNDS=(()=>{const b=new maplibregl.LngLatBounds();P.limite.forEach(p=>b.extend(p));return b;})();
const maps=new Set();
window.addEventListener('vista',()=>setTimeout(()=>maps.forEach(m=>m.resize()),30));

function MapView({lots,sel,filter,onPick,plano,flyRef}){
 const box=useRef(null),map=useRef(null),ready=useRef(false),pick=useRef(onPick);pick.current=onPick;
 const data=useMemo(()=>({type:'FeatureCollection',features:P.lotes.map((b,i)=>{const l=lots[b.code];
  const dim=!!filter&&(filter==='mias'?!(l.sep&&l.sep.v===ME.n&&l.estado!=='disponible'):l.estado!==filter);
  return {type:'Feature',id:i,properties:{code:b.code,estado:l.estado,pend:!!l.pend,sel:b.code===sel,dim},geometry:{type:'Polygon',coordinates:[b.ring]}};})}),[lots,sel,filter]);
 const dataRef=useRef(data);dataRef.current=data;

 useEffect(()=>{
  const m=new maplibregl.Map({container:box.current,style:SAT,bounds:BOUNDS,fitBoundsOptions:{padding:30},bearing:7.5,maxZoom:20,minZoom:12,attributionControl:{compact:true}});
  map.current=m;maps.add(m);if(flyRef)flyRef.current=(c,z)=>m.easeTo({center:c,zoom:Math.max(m.getZoom(),z||18.2),duration:reduce?0:800});
  m.addControl(new maplibregl.NavigationControl({visualizePitch:true}),'bottom-right');
  const col=['match',['get','estado'],...Object.entries(ST).flatMap(([k,v])=>[k,v[1]]),'#888'];
  m.on('load',()=>{
   m.addSource('plano',{type:'image',url:P.plano,coordinates:P.esquinas});
   m.addLayer({id:'plano',type:'raster',source:'plano',paint:{'raster-opacity':0,'raster-opacity-transition':{duration:400}}});
   m.addSource('limite',{type:'geojson',data:{type:'Feature',geometry:{type:'Polygon',coordinates:[P.limite]}}});
   m.addSource('retiro',{type:'geojson',data:{type:'Feature',geometry:{type:'LineString',coordinates:P.retiro}}});
   m.addSource('mz',{type:'geojson',data:{type:'FeatureCollection',features:P.manzanas.map(z=>({type:'Feature',properties:{etapa:z.etapa},geometry:{type:'Polygon',coordinates:[z.ring]}}))}});
   m.addSource('zonas',{type:'geojson',data:{type:'FeatureCollection',features:P.zonas.map(z=>({type:'Feature',geometry:{type:'Polygon',coordinates:[z.ring]}}))}});
   m.addSource('lotes',{type:'geojson',data:dataRef.current});
   m.addLayer({id:'limite-f',type:'fill',source:'limite',paint:{'fill-color':'#f6e9d2','fill-opacity':.28}});
   m.addLayer({id:'limite',type:'line',source:'limite',paint:{'line-color':'#fff4e2','line-width':2,'line-dasharray':[3,2]}});
   m.addLayer({id:'retiro',type:'line',source:'retiro',paint:{'line-color':'#7fd3c4','line-width':3,'line-dasharray':[1,1.5],'line-opacity':.9}});
   m.addLayer({id:'zonas',type:'fill',source:'zonas',paint:{'fill-color':'#5fbf4a','fill-opacity':.75}});
   m.addLayer({id:'glow',type:'line',source:'lotes',paint:{'line-color':col,'line-width':['interpolate',['linear'],['zoom'],15,2,18,8],'line-blur':5,'line-opacity':['case',['get','dim'],0,.5]}});
   m.addLayer({id:'fill',type:'fill',source:'lotes',paint:{'fill-color':col,'fill-opacity':['case',['get','dim'],.05,['get','sel'],.85,['boolean',['feature-state','hover'],false],.72,.5]}});
   m.addLayer({id:'line',type:'line',source:'lotes',paint:{'line-color':'#ffffff','line-width':['interpolate',['linear'],['zoom'],15,['case',['get','sel'],3,.4],18,['case',['get','sel'],3.4,1.2]],'line-opacity':['case',['get','dim'],.3,.9]}});
   m.addLayer({id:'mz',type:'line',source:'mz',paint:{'line-color':'#fff8ec','line-width':['interpolate',['linear'],['zoom'],15,1,18,2.4]}});
   m.addLayer({id:'pend',type:'line',source:'lotes',filter:['==',['get','pend'],true],paint:{'line-color':'#2b2017','line-width':2.6,'line-dasharray':[1.5,1.2]}});
   // etiquetas: manzanas y lotes grandes siempre; números de lotes urbanos solo de cerca
   const mk=(c,t,cls)=>{const el=document.createElement('div');el.className='lbl '+cls;el.textContent=t;new maplibregl.Marker({element:el}).setLngLat(c).addTo(m);};
   P.manzanas.forEach(z=>mk(z.c,'Mz '+z.mz,'l-mz'));P.zonas.forEach(z=>mk(z.c,z.nombre,'l-mz'));
   P.lotes.filter(l=>l.tipo!=='urbano').forEach(l=>mk(l.c,l.code,'l-big'));
   const small=new Map();
   const cls=()=>{const z=m.getZoom();box.current.classList.toggle('z-lo',z<15.6);box.current.classList.toggle('z-hi',z>=18.3);return z;};
   const near=()=>{if(cls()<18.3){small.forEach(x=>x.remove());small.clear();return;}
    const b=m.getBounds(),keep=new Set();
    for(const l of P.lotes){if(l.tipo!=='urbano'||!b.contains(l.c))continue;keep.add(l.code);if(keep.size>260)break;
     if(!small.has(l.code)){const el=document.createElement('div');el.className='lbl l-n';el.textContent=l.n;small.set(l.code,new maplibregl.Marker({element:el}).setLngLat(l.c).addTo(m));}}
    small.forEach((x,k)=>{if(!keep.has(k)){x.remove();small.delete(k);}});};
   m.on('moveend',near);m.on('zoom',cls);near();
   let hov=null;
   m.on('mousemove','fill',e=>{const f=e.features[0];if(hov!==null)m.setFeatureState({source:'lotes',id:hov},{hover:false});hov=f.id;m.setFeatureState({source:'lotes',id:hov},{hover:true});m.getCanvas().style.cursor='pointer';});
   m.on('mouseleave','fill',()=>{if(hov!==null)m.setFeatureState({source:'lotes',id:hov},{hover:false});hov=null;m.getCanvas().style.cursor='';});
   m.on('click','fill',e=>pick.current(e.features[0].properties.code));
   ready.current=true;
   const ld=box.current.parentElement.querySelector('.loading');if(ld)ld.remove();
  });
  return ()=>{maps.delete(m);m.remove();};
 },[]);
 useEffect(()=>{if(ready.current)map.current.getSource('lotes').setData(data);},[data]);
 useEffect(()=>{if(ready.current)map.current.setPaintProperty('plano','raster-opacity',plano?.6:0);},[plano]);
 return html`<div class="map" ref=${box}></div>`;
}

/* ---------- ficha del lote ---------- */
function Prices({b,role,mk,setMk}){
 const p2=precio2(b),p3=r50(p2*(1+mk/100)),com=p2*COM/100,sobre=p3-p2,gana=com+sobre;
 if(role==='cliente')return html`<div class="prices"><div class="prow big"><span>Precio</span><b>${fM(p3)}</b></div>
   <div class="prow"><span>Precio por m²</span><b>${fP(p3/b.area)}</b></div></div>`;
 if(role==='promotor')return html`<div class="prices"><div class="prow big"><span>Precio 1 · lo que recibes</span><b>${fM(b.dueno)}</b></div>
   ${Object.entries(AG).map(([k,a])=>html`<div class="prow" key=${k}><span>${a.n} (+${a.pct} %)</span><b>${fM(precio2(b,k))}</b></div>`)}</div>`;
 if(role==='inmobiliaria'){const net=p2-b.dueno-com;return html`<div class="prices">
   <div class="prow"><span>Precio 1 · dueño</span><b>${fM(b.dueno)}</b></div>
   <div class="prow big"><span>Precio 2 · Altavista (+${AG.alt.pct} %)</span><b>${fM(p2)}</b></div>
   <div class="prow"><span>Comisión al vendedor (${COM} %)</span><b>− ${fM(com)}</b></div>
   <div class="prow gain"><span>Margen neto</span><b>${fM(net)}</b></div></div>
   <div class="chain"><div style=${{flex:b.dueno,background:'var(--olive)'}}></div><div style=${{flex:net,background:'var(--sep)'}}></div><div style=${{flex:com,background:'var(--acc)'}}></div></div>`;}
 return html`<div class="prices"><div class="prow"><span>Precio 2 · te lo da Altavista</span><b>${fM(p2)}</b></div>
   <div class="prow big"><span>Tu precio al cliente</span><b>${fM(p3)}</b></div></div>
  <div class="slider"><label><span>${mk<0?'Descuento':'Sobreprecio'}</span><span>${mk>0?'+':''}${mk.toLocaleString('es-CO')} %</span></label>
   <input type="range" aria-label="Ajuste de tu precio" min=${-COM} max="10" step="0.5" value=${mk} onInput=${e=>setMk(+e.target.value)}/></div>
  <div class="prices"><div class="prow"><span>Comisión ${COM} % sobre precio 2</span><b>${fM(com)}</b></div>
   <div class=${'prow '+(sobre<0?'loss':'gain')}><span>${sobre<0?'Descuento que asumes':'Sobreprecio'}</span><b>${fM(sobre)}</b></div>
   <div class=${'prow '+(gana>0?'gain':'loss')}><span>Tu ganancia</span><b>${fM(gana)}</b></div></div>`;
}

function Panel({s,role,sel,mk,setMk,vt,onPresent}){
 const [cli,setCli]=useState('');const tRef=useRef(null);
 const b=BY[sel],l=s.local[sel];
 if(!b)return html`<div class="pscroll"><h3>Toca un lote en el mapa</h3><p class="mute">Verás su estado, precios y quién lo tiene.</p></div>`;
 const st=ST[l.estado],mine=l.sep&&l.sep.ag===ME.ag,mySep=l.sep&&l.sep.v===ME.n;
 const left=l.sep&&l.sep.hasta>Date.now()?Math.ceil((l.sep.hasta-Date.now())/H):0;
 const canSep=l.estado==='disponible'&&(role==='vendedor'||role==='inmobiliaria');
 const doSep=()=>{const t=Date.now();act({type:'sep',id:sel,sep:{ag:ME.ag,v:ME.n,tel:ME.tel,desde:t,hasta:t+48*H,cli:cli.trim()||null}});setCli('');};
 let who=null;
 if(l.sep&&role!=='cliente'&&l.estado!=='disponible'){
  const stage=l.estado==='vendido'?'Vendido por':l.estado==='negociacion'?'En negociación con':'Separado por';
  who=html`<div class="who"><div class="mute">${stage}</div><b>${l.sep.v}</b> · ${AG[l.sep.ag].n}<br/>
   ${l.estado!=='vendido'?html`<span>Tel. ${l.sep.tel}</span>`:null}
   ${l.estado==='separado'?html`<div class="mt6">${l.pend?'Pendiente de sincronizar':left?'Vence en '+left+' h ('+new Date(l.sep.hasta).toLocaleDateString('es-CO',{weekday:'short'})+' '+hhmm(l.sep.hasta)+')':'Vencida, por liberar'}</div>`:null}
   ${(mine||role==='promotor')&&l.sep.cli?html`<div class="mute mt6">Cliente: ${l.sep.cli}</div>`:null}
   ${l.espera?html`<div class="mute mt6">${l.espera} en lista de espera</div>`:null}</div>`;}
 const sepVal=Math.max(5e5,r50(precio2(b)*.05)), cid='cli-'+(onPresent?'f':'e');
 return html`<div class="pscroll">
  <div class="lhead"><h3 ref=${tRef} style=${vt?{viewTransitionName:'lote-titulo'}:null}>Lote ${b.code}</h3><span class="tag" style=${{background:st[1]}}>${l.pend?'Separado (pendiente)':st[0]}</span></div>
  <div class="facts"><span>${nombre(b)}</span><span>Etapa ${b.etapa}</span><span>${b.area.toLocaleString('es-CO')} m²</span></div>
  <${Prices} b=${b} role=${role} mk=${mk} setMk=${setMk}/>
  ${role==='cliente'?html`<div class="prices"><div class="prow"><span>Separa con</span><b>${fP(sepVal)}</b></div></div>`:null}
  ${who}
  ${role==='cliente'&&l.estado!=='disponible'?html`<p class="mute">Este lote ya no está disponible. Pregúntale a tu asesor por lotes parecidos.</p>`:null}
  ${onPresent&&l.estado==='disponible'?html`<button class="btn ghost mb8" onClick=${()=>onPresent(tRef.current)}>Mostrar precio al cliente</button>`:null}
  ${canSep?html`<div class="field"><label for=${cid}>Cliente (opcional)</label><input id=${cid} value=${cli} onInput=${e=>setCli(e.target.value)} placeholder="Nombre del cliente" autocomplete="off"/></div>
   <button class="btn acc" onClick=${doSep}>Separar por 48 horas</button>
   ${!s.online?html`<p class="note">Sin conexión: quedará pendiente. Si otro vendedor lo separa antes de que vuelva tu señal, el lote será suyo.</p>`:null}`:null}
  ${l.estado==='separado'&&mySep&&!l.pend&&s.online&&role!=='cliente'?html`<button class="btn ghost" onClick=${()=>act({type:'release',id:sel})}>Liberar lote</button>`:null}
  ${(l.estado==='separado'||l.estado==='negociacion')&&!mine&&(role==='vendedor'||role==='inmobiliaria')?html`<button class="btn ghost" disabled=${!s.online} onClick=${()=>act({type:'wait',id:sel})}>Unirme a la lista de espera</button>`:null}
 </div>
 <div class="feed"><h4>Movimientos del proyecto</h4><ul>${s.feed.map(f=>html`<li key=${f.id} class=${f.k+' flash'}><time>${hhmm(f.t)}</time><span>${f.txt}</span></li>`)}</ul></div>`;
}

/* ---------- piezas de la vista completa ---------- */
const I={
 todos:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
 disp:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1.2 12.6-3.6-3.6 1.4-1.4 2.2 2.2 5-5 1.4 1.4z',
 mias:'M6 3h12v18l-6-4-6 4z',
 lista:'M4 5h16v2H4zm0 6h16v2H4zm0 6h16v2H4z',
 plano:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM8 5.2v12.6l1 .5 1-.5V5.2l-1-.5zm6 1v12.6l1 .5 1-.5V6.2l-1-.5z',
 red:'M2 9a15 15 0 0 1 20 0l-2 2a12 12 0 0 0-16 0zm4 4a9 9 0 0 1 12 0l-2 2a6 6 0 0 0-8 0zm4 4a3 3 0 0 1 4 0l-2 2z',
 cliente:'M12 4c-5 0-9 4.5-10 8 1 3.5 5 8 10 8s9-4.5 10-8c-1-3.5-5-8-10-8zm0 13a5 5 0 1 1 0-10 5 5 0 0 1 0 10z'
};
const Ico=({d})=>html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${d} fill="currentColor" fill-rule="evenodd"/></svg>`;

function Dock({items}){
 const ref=useRef(null);
 const move=e=>{if(reduce||e.pointerType!=='mouse')return;for(const b of ref.current.children){const r=b.getBoundingClientRect(),d=Math.abs(e.clientX-(r.left+r.width/2));b.style.setProperty('--s',(1+.55*Math.max(0,1-d/120)).toFixed(3));}};
 const leave=()=>{for(const b of ref.current.children)b.style.setProperty('--s',1);};
 return html`<nav class="dock" ref=${ref} onPointerMove=${move} onPointerLeave=${leave} aria-label="Herramientas">
  ${items.map(it=>html`<button key=${it.k} class=${it.on?'on':''} aria-pressed=${!!it.on} onClick=${it.fn}><${Ico} d=${it.d}/><span>${it.t}</span></button>`)}</nav>`;
}

function Lista({s,role,mk,onPick,onClose}){
 const [tipo,setTipo]=useState('urbano');
 const items=useMemo(()=>P.lotes.filter(l=>l.tipo===tipo&&s.local[l.code].estado==='disponible').slice(0,90),[s.local,tipo]);
 const precio=l=>role==='promotor'?l.dueno:role==='inmobiliaria'?precio2(l):r50(precio2(l)*(1+mk/100));
 return html`<div class="drawer"><div class="dhead"><b>Lotes disponibles</b><button class="x" onClick=${onClose} aria-label="Cerrar lista">×</button></div>
  <div class="chips">${Object.entries(TIPO).map(([k,n])=>html`<button key=${k} aria-pressed=${tipo===k} onClick=${()=>setTipo(k)}>${n}</button>`)}</div>
  <div class="cards">${items.map(l=>html`<button key=${l.code} class="card" onClick=${e=>onPick(l.code,e.currentTarget.querySelector('h4'))}>
   <h4>Lote ${l.code}</h4><span>${nombre(l)} · ${l.area.toLocaleString('es-CO')} m²</span><b>${fM(precio(l))}</b></button>`)}
   ${items.length?null:html`<p class="mute">No quedan lotes de este tipo.</p>`}</div></div>`;
}

function Presentar({sel,role,mk,onClose}){
 const b=BY[sel],p3=r50(precio2(b)*(1+mk/100));
 useEffect(()=>{const k=e=>{if(e.key==='Escape')onClose();};addEventListener('keydown',k);return ()=>removeEventListener('keydown',k);},[]);
 return html`<div class="present" onClick=${e=>{if(e.target===e.currentTarget)onClose();}}>
  <div class="pcard" role="dialog" aria-label=${'Lote '+b.code}>
   <h3 style=${{viewTransitionName:'lote-titulo'}}>Lote ${b.code}</h3>
   <p class="mute">${nombre(b)} · Etapa ${b.etapa} · ${P.lugar}</p>
   <div class="pbig">${fM(role==='promotor'?b.dueno:role==='inmobiliaria'?precio2(b):p3)}</div>
   <div class="pfacts"><div><span>Área</span><b>${b.area.toLocaleString('es-CO')} m²</b></div><div><span>Precio por m²</span><b>${fP(p3/b.area)}</b></div><div><span>Separa con</span><b>${fP(Math.max(5e5,r50(precio2(b)*.05)))}</b></div></div>
   <button class="btn" onClick=${onClose}>Volver al mapa</button></div></div>`;
}

/* ---------- app ---------- */
function App({full}){
 const s=useStore();
 const [sel,setSel]=useState(()=>(P.lotes.find(l=>l.mz===11&&INIT[l.code].estado==='disponible')||P.lotes[0]).code);
 const [role,setRole]=useState('vendedor'),[filter,setFilter]=useState(null),[mk,setMk]=useState(3),[,tick]=useState(0);
 const [plano,setPlano]=useState(false),[lista,setLista]=useState(false),[pres,setPres]=useState(false),[vt,setVt]=useState(false),[q,setQ]=useState(''),[qErr,setQErr]=useState('');
 const fly=useRef(null);
 useEffect(()=>{selNow=sel;},[sel]);
 useEffect(()=>{const t=setInterval(()=>tick(x=>x+1),30000);return ()=>clearInterval(t);},[]);
 const counts=useMemo(()=>{const c={};Object.values(s.local).forEach(l=>c[l.estado]=(c[l.estado]||0)+1);return c;},[s.local]);
 const toggleNet=()=>{if(s.online){if(!s.saved)act({type:'save'});act({type:'offline'});}else act({type:'online'});};
 const go=code=>{const l=BY[code];if(fly.current)fly.current(l.c,l.tipo==='urbano'?18.6:17.4);};
 const pick=(code,fromEl)=>{if(fromEl){morph(fromEl,()=>{setSel(code);setLista(false);setVt(true);});setTimeout(()=>setVt(false),800);go(code);}else setSel(code);};
 const present=el=>morph(el,()=>setPres(true));
 const buscar=e=>{e.preventDefault();const t=q.toUpperCase().replace(/\s|LOTE|MZ/g,'');let c=null,m;
  if((m=t.match(/^M?(\d{1,2})-(\d{1,2})$/)))c='M'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0');
  else if((m=t.match(/^([LB])-?(\d{1,2})$/)))c=m[1]+'-'+m[2].padStart(2,'0');
  if(c&&BY[c]){setQErr('');setSel(c);go(c);}else setQErr('No encontré ese lote. Prueba 11-05, L-12 o B-03.');};
 const pend=s.outbox.length;
 const roles=html`<div class="roles" role="group" aria-label="Ver como">${[['vendedor','Vendedor'],['inmobiliaria','Inmobiliaria'],['promotor','Promotor'],['cliente','Cliente']].map(([k,n])=>html`<button key=${k} aria-pressed=${role===k} onClick=${()=>setRole(k)}>${n}</button>`)}</div>`;
 const net=html`<button class=${'pill'+(s.online?'':' off')} onClick=${toggleNet} aria-pressed=${!s.online}><span class="dot" style=${{background:s.online?'#22a06b':'#ff9b57'}}></span>${s.online?'En línea':'Sin conexión'+(pend?' · '+pend+' pendiente'+(pend>1?'s':''):'')}</button>`;
 const warn=!s.online?html`<div class="warn"><b>Plano guardado a las ${hhmm(s.saved||Date.now())}.</b> Otros vendedores pueden estar separando lotes ahora mismo. Lo que separes queda pendiente: <b>gana quien llegue primero al servidor.</b></div>`:null;
 const legend=html`<div class="legend">${Object.entries(ST).map(([k,[n,c]])=>html`<button key=${k} class="pill" aria-pressed=${filter===k} onClick=${()=>setFilter(filter===k?null:k)}><span class="dot" style=${{background:c}}></span>${n} <b>${counts[k]||0}</b></button>`)}</div>`;
 const panel=html`<aside class="panel"><${Panel} s=${s} role=${role} sel=${sel} mk=${mk} setMk=${setMk} vt=${vt} onPresent=${full?present:null}/></aside>`;
 const mapv=html`<${MapView} lots=${s.local} sel=${sel} filter=${filter} onPick=${setSel} plano=${plano} flyRef=${fly}/>`;

 if(!full)return html`<div class="mapw">${mapv}<div class="loading">Cargando el plano…</div>
   <div class="bar">${net}<a class="pill acc" href="#vendedor">Abrir vista de vendedor</a>${roles}${warn}</div>${legend}</div>${panel}`;

 const dock=[
  {k:'todos',t:'Todos',d:I.todos,on:!filter,fn:()=>setFilter(null)},
  {k:'disp',t:'Disponibles',d:I.disp,on:filter==='disponible',fn:()=>setFilter(filter==='disponible'?null:'disponible')},
  {k:'mias',t:'Mis separaciones',d:I.mias,on:filter==='mias',fn:()=>setFilter(filter==='mias'?null:'mias')},
  {k:'lista',t:'Lista de lotes',d:I.lista,on:lista,fn:()=>setLista(!lista)},
  {k:'plano',t:'Plano original',d:I.plano,on:plano,fn:()=>setPlano(!plano)},
  {k:'red',t:s.online?'Trabajar sin señal':'Volver a conectar',d:I.red,on:!s.online,fn:toggleNet},
  {k:'cli',t:'Vista del cliente',d:I.cliente,on:role==='cliente',fn:()=>setRole(role==='cliente'?'vendedor':'cliente')},
 ];
 return html`<div class="vv">
  <div class="mapw">${mapv}<div class="loading">Cargando el plano…</div>
   <div class="bar vtop">
    <a class="pill" href="#propuesta" aria-label="Volver a la propuesta">← Propuesta</a>
    <div class="ptitle"><b>${P.nombre}</b><span>${P.lugar} · ${P.lotes.length} lotes</span></div>
    <form class="search" onSubmit=${buscar} role="search"><input id="buscar" value=${q} onInput=${e=>setQ(e.target.value)} placeholder="Buscar lote: 11-05, L-12" autocomplete="off" aria-label="Buscar lote"/></form>
    ${net}${roles}
    ${qErr?html`<div class="warn">${qErr}</div>`:null}${warn}
   </div>
   ${legend}
   ${lista?html`<${Lista} s=${s} role=${role} mk=${mk} onPick=${pick} onClose=${()=>setLista(false)}/>`:null}
   <${Dock} items=${dock}/>
  </div>${panel}
  ${pres?html`<${Presentar} sel=${sel} role=${role} mk=${mk} onClose=${()=>setPres(false)}/>`:null}
 </div>`;
}

window.MAPA={
 mountEmbed(el){ReactDOM.createRoot(el).render(html`<${App}/>`);},
 mountFull(el){const r=ReactDOM.createRoot(el);ReactDOM.flushSync(()=>r.render(html`<${App} full=${true}/>`));},
 resumen(){const c={};Object.values(Store.get().server).forEach(l=>c[l.estado]=(c[l.estado]||0)+1);return c;}
};
})();
