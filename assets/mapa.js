/* Mapa de lotes: estado compartido + vista integrada (propuesta) + vista completa (vendedor).
   Flujo: el vendedor pre-separa por unas horas; el pago (comprobante o QR Wompi) queda por verificar;
   solo la inmobiliaria confirma y separa de verdad. React embebido sin compilar (htm) + MapLibre GL. */
(function(){
if(!(window.React&&window.ReactDOM&&window.htm&&window.maplibregl&&window.PROYECTO)){
 document.querySelectorAll('.loading').forEach(e=>e.textContent='No se pudieron cargar las librerías del mapa. Revisa la conexión.');return;}
const {useState,useEffect,useRef,useMemo,useSyncExternalStore}=React;
const html=htm.bind(React.createElement);
const P=window.PROYECTO;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

const ST={disponible:['Disponible','#22a06b'],presep:['Pre-separado','#e9c46a'],verificando:['Pago por verificar','#9b7fd4'],separado:['Separado','#f08c2a'],negociacion:['En negociación','#e0563b'],vendido:['Vendido','#9e2a45'],bloqueado:['Reservado','#8c8577']};
const TIPO={urbano:'Lote urbano',campestre:'Lote campestre',finca:'Finca'};
const AG={alt:{n:'Altavista Inmobiliaria',pct:7,wompi:true},hor:{n:'Horizonte Propiedad Raíz',pct:6},and:{n:'Casa Andina Bienes Raíces',pct:8,wompi:true},ind:{n:'Independientes del promotor',pct:4}};
const SELL={alt:[['Laura Gómez','300 555 0142'],['Andrés Ruiz','310 555 0187'],['Camila Ortiz','315 555 0120']],hor:[['Diego Marín','301 555 0118'],['Paula Restrepo','320 555 0163']],and:[['Sergio Vélez','312 555 0175']],ind:[['Natalia Cano','304 555 0139']]};
const ME={ag:'alt',n:'Laura Gómez',tel:'300 555 0142'};
const REGLAS={horas:48};           // las fija el dueño del proyecto
const COM=1.5, H=3600e3;
const BY={};P.lotes.forEach(l=>BY[l.code]=l);

const r50=v=>Math.round(v/50000)*50000;
const fM=v=>'$ '+(v/1e6).toLocaleString('es-CO',{minimumFractionDigits:v<1e7?2:1,maximumFractionDigits:v<1e7?2:1})+' M';
const fP=v=>'$ '+Math.round(v).toLocaleString('es-CO');
const hhmm=t=>new Date(t).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit',hour12:false});
const dia=t=>new Date(t).toLocaleDateString('es-CO',{day:'numeric',month:'short'})+' '+hhmm(t);
const precio2=(l,ag)=>r50(l.dueno*(1+AG[ag||'alt'].pct/100));
const minimo=l=>Math.max(5e5,r50(precio2(l)*.05));
const nombre=l=>l.tipo==='urbano'?'Manzana '+l.mz+' · lote '+l.n:TIPO[l.tipo]+' '+l.n;
const pagado=l=>(l.pagos||[]).filter(p=>p.estado==='verificado').reduce((a,p)=>a+p.valor,0);
const porVerif=l=>(l.pagos||[]).filter(p=>p.estado==='pendiente').reduce((a,p)=>a+p.valor,0);
const comision=(b,l)=>{const p2=precio2(b,l.sep.ag);return p2*COM/100+((l.precio||p2)-p2);};
const wa=(tel,txt)=>'https://wa.me/57'+String(tel||'').replace(/\D/g,'')+'?text='+encodeURIComponent(txt);
const ruta=c=>'https://www.google.com/maps/dir/?api=1&destination='+c[1].toFixed(6)+','+c[0].toFixed(6);
const wompiUrl=(valor,ref)=>'https://checkout.wompi.co/p/?public-key=pub_test_ALTAVISTA&currency=COP&amount-in-cents='+Math.round(valor*100)+'&reference='+ref+'&signature:integrity=FIRMA_DEL_SERVIDOR';

/* ---------- estado inicial ---------- */
const now0=Date.now();
const INIT={};
P.lotes.forEach(l=>{const s=P.ini[l.code];let sep=null,est=s?s[0]:'disponible';
 if(s){const [,ag,i,h]=s,w=SELL[ag][ag==='alt'&&!i?1+(l.area%2):(i||0)];sep={ag,v:w[0],tel:w[1],hasta:now0+(h||0)*H,desde:now0-(48-(h||0))*H};
  if(est==='separado'&&ag!=='alt'&&(h||0)%2)est='presep';}
 INIT[l.code]={estado:est,sep,pend:false,espera:0,pagos:[],precio:null};});
const mine=(code,estado,cli,tel,pagos,h)=>{const b=BY[code],p3=r50(precio2(b)*1.03);
 INIT[code]={estado,pend:false,espera:0,precio:p3,sep:{ag:'alt',v:ME.n,tel:ME.tel,cli,telCli:tel,desde:now0-30*H,hasta:now0+(h||30)*H},
  pagos:pagos.map(([valor,metodo,est,dias,via],i)=>({id:code+'-'+i,valor,metodo,estado:est,t:now0-dias*24*H,via:via||'inmobiliaria'}))};};
mine('M11-05','presep','Familia Duque','311 555 0101',[],31);
mine('M11-06','verificando','Marta Ríos','313 555 0102',[[5e5,'Transferencia','pendiente',0]]);
mine('M04-18','negociacion','Jorge Arango','300 555 0190',[[5e5,'Transferencia','verificado',20],[15e5,'Efectivo','verificado',6,'vendedor']]);
mine('M02-10','vendido','Luisa Páez','314 555 0103',[[5e5,'Wompi','verificado',40],[0,'Transferencia','verificado',12]]);
INIT['M02-10'].pagos[1].valor=INIT['M02-10'].precio-5e5;
[['L-03',1],['M03-07',2]].forEach(([c,i])=>{const b=BY[c],w=SELL.alt[i],pr=r50(precio2(b)*1.02);INIT[c]={estado:'vendido',pend:false,espera:0,precio:pr,
 sep:{ag:'alt',v:w[0],tel:w[1],cli:'Cliente de '+w[0].split(' ')[0],desde:now0-60*24*H,hasta:now0},pagos:[{id:c+'-0',valor:pr,metodo:'Transferencia',estado:'verificado',t:now0-20*24*H,via:'inmobiliaria'}]};});

/* ---------- estado compartido ---------- */
const ev=(txt,k)=>({t:Date.now(),txt,k:k||'',id:Math.random()});
const put=(lots,id,patch)=>Object.assign({},lots,{[id]:Object.assign({},lots[id],patch)});
const both=(s,id,patch,e)=>({...s,server:put(s.server,id,patch),local:put(s.local,id,patch),feed:e?[e,...s.feed].slice(0,16):s.feed});
function trasPago(l,pagos){const pag=pagos.filter(p=>p.estado==='verificado').reduce((a,p)=>a+p.valor,0);
 if(pag>=(l.precio||Infinity))return 'vendido';
 return (l.estado==='separado'||l.estado==='negociacion')?'negociacion':'separado';}
function reducer(s,a){
 const l=s.local[a.id];
 switch(a.type){
  case 'remote':{const server=put(s.server,a.id,a.patch);
   if(s.online)return {...s,server,local:put(s.local,a.id,a.patch),feed:[a.ev,...s.feed].slice(0,16)};
   return {...s,server,missed:[a.ev,...s.missed]};}
  case 'presep':{
   const p={estado:'presep',sep:a.sep,precio:a.precio,pagos:[],pend:!s.online};
   if(!s.online)return {...s,local:put(s.local,a.id,p),outbox:[...s.outbox,{id:a.id,patch:p}],
    feed:[ev(a.id+' pre-separado en tu teléfono. Pendiente de confirmar cuando vuelva la señal.','pend'),...s.feed]};
   if(s.server[a.id].estado!=='disponible')return {...s,feed:[ev(a.id+' ya no está disponible.','ko'),...s.feed]};
   return both(s,a.id,p,ev('Pre-separaste '+a.id+' para '+(a.sep.cli||'tu cliente')+' por '+REGLAS.horas+' h. Lleva el abono a la inmobiliaria o cobra con QR.','ok'));}
  case 'reportar':{const pagos=[...(l.pagos||[]),a.pago];
   return both(s,a.id,{pagos,estado:l.estado==='presep'?'verificando':l.estado},ev('Reportaste un pago de '+fP(a.pago.valor)+' en '+a.id+'. La inmobiliaria lo revisa; mientras tanto el lote se respeta.','pend'));}
  case 'wompi':{const base=l.estado==='disponible'?{...l,estado:'presep',sep:a.sep,precio:a.precio,pagos:[]}:l;
   const pagos=[...(base.pagos||[]),a.pago];
   return both(s,a.id,{...base,pagos,estado:trasPago(base,pagos)},ev('Wompi aprobó '+fP(a.pago.valor)+' para '+a.id+'. Quedó separado a nombre del cliente.','ok'));}
  case 'confirmar':{const pagos=l.pagos.map(p=>p.estado==='pendiente'?{...p,estado:'verificado',por:'Caja Altavista'}:p);
   return both(s,a.id,{pagos,estado:trasPago(l,pagos)},ev('Altavista verificó el pago de '+a.id+' y lo separó.','ok'));}
  case 'rechazar':{const pagos=l.pagos.map(p=>p.estado==='pendiente'?{...p,estado:'rechazado'}:p);
   return both(s,a.id,{pagos,estado:l.estado==='verificando'?'presep':l.estado,sep:{...l.sep,hasta:Date.now()+12*H}},ev('Altavista no encontró el pago de '+a.id+'. Vuelve a pre-separado por 12 h.','ko'));}
  case 'release':return both(s,a.id,{estado:'disponible',sep:null,pend:false,pagos:[],precio:null},ev('Liberaste '+a.id+'.'));
  case 'wait':{const n=(s.server[a.id].espera||0)+1;return both(s,a.id,{espera:n},ev('Quedaste de '+n+'.º en la lista de espera de '+a.id+'.','ok'));}
  case 'pagarCom':return {...s,comPagadas:[a.reg,...s.comPagadas],feed:[ev('Altavista pagó '+fP(a.reg.valor)+' de comisión a '+a.reg.v+' ('+a.reg.metodo.toLowerCase()+').','ok'),...s.feed]};
  case 'offline':return {...s,online:false,saved:Date.now(),missed:[],feed:[ev('Sin conexión. Trabajas con el plano guardado a las '+hhmm(Date.now())+'.','pend'),...s.feed]};
  case 'online':{let server=s.server;const res=[];
   for(const op of s.outbox){const cur=server[op.id];
    if(cur.estado==='disponible'){server=put(server,op.id,{...op.patch,pend:false});res.push(ev(op.id+' confirmado: llegaste primero. Pre-separado hasta las '+hhmm(op.patch.sep.hasta)+'.','ok'));}
    else{const n=(cur.espera||0)+1;server=put(server,op.id,{espera:n});
     res.push(ev(op.id+' lo pre-separó '+(cur.sep?cur.sep.v+' ('+AG[cur.sep.ag].n+') a las '+hhmm(cur.sep.desde):'otra persona')+', antes de que tu teléfono se conectara. Quedaste 1.º en la lista de espera.','ko'));}}
   const info=s.missed.length?[ev('Al reconectar llegaron '+s.missed.length+' cambio'+(s.missed.length>1?'s':'')+' de otros vendedores.')]:[];
   return {...s,online:true,server,local:server,outbox:[],missed:[],feed:[...res,...info,...s.missed.slice(0,4),...s.feed].slice(0,16)};}
  case 'save':return {...s,saved:Date.now(),feed:[ev('Plano guardado en el teléfono: '+P.lotes.length+' lotes, precios y foto del proyecto.','ok'),...s.feed]};
  default:return s;
 }
}
const Store=(()=>{let s={server:INIT,local:INIT,online:true,outbox:[],missed:[],saved:null,comPagadas:[],
 feed:[ev('Marta Ríos reportó transferencia por M11-06. Pendiente de revisión.','pend'),ev('Diego Marín (Horizonte) pre-separó L-01 y L-02.')]};const subs=new Set();
 return {get:()=>s,dispatch(a){s=reducer(s,a);subs.forEach(f=>f());},sub(f){subs.add(f);return ()=>subs.delete(f);}};})();
const useStore=()=>useSyncExternalStore(Store.sub,Store.get);

let raced=false;
function act(a){Store.dispatch(a);
 if(a.type==='presep'&&!Store.get().online&&!raced){raced=true;const id=a.id;
  setTimeout(()=>{const t=Date.now()-60e3;Store.dispatch({type:'remote',id,patch:{estado:'presep',sep:{ag:'hor',v:'Paula Restrepo',tel:'320 555 0163',desde:t,hasta:t+REGLAS.horas*H}},ev:ev('Paula Restrepo (Horizonte) pre-separó '+id+'.')});},1500);}}

const codes=P.lotes.map(l=>l.code);
let selNow=null;
setInterval(()=>{if(document.hidden)return;     // otros vendedores trabajando al mismo tiempo
 const s=Store.get(),sv=s.server,out=s.outbox.map(o=>o.id);
 const free=codes.filter(c=>sv[c].estado==='disponible'&&c!==selNow&&!out.includes(c));
 const pre=codes.filter(c=>sv[c].estado==='presep'&&sv[c].sep&&sv[c].sep.ag!=='alt'&&c!==selNow);
 const ag=['hor','and','ind'][Math.floor(Math.random()*3)],who=SELL[ag][Math.floor(Math.random()*SELL[ag].length)],r=Math.random();
 if(r<.4&&pre.length){const id=pre[Math.floor(Math.random()*pre.length)];
  if(r<.18)Store.dispatch({type:'remote',id,patch:{estado:'separado'},ev:ev(AG[sv[id].sep.ag].n.split(' ')[0]+' confirmó el abono de '+id+' y lo separó.')});
  else Store.dispatch({type:'remote',id,patch:{estado:'disponible',sep:null,espera:0},ev:ev('Venció la pre-separación de '+id+'. Vuelve a estar disponible.','ok')});}
 else if(free.length){const id=free[Math.floor(Math.random()*free.length)],t=Date.now();
  Store.dispatch({type:'remote',id,patch:{estado:'presep',sep:{ag,v:who[0],tel:who[1],desde:t,hasta:t+REGLAS.horas*H}},ev:ev(who[0]+' ('+AG[ag].n.split(' ')[0]+') pre-separó '+id+'.')});}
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
   m.addSource('mz',{type:'geojson',data:{type:'FeatureCollection',features:P.manzanas.map(z=>({type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[z.ring]}}))}});
   m.addSource('zonas',{type:'geojson',data:{type:'FeatureCollection',features:P.zonas.map(z=>({type:'Feature',geometry:{type:'Polygon',coordinates:[z.ring]}}))}});
   m.addSource('lotes',{type:'geojson',data:dataRef.current});
   m.addLayer({id:'limite-f',type:'fill',source:'limite',paint:{'fill-color':'#f6e9d2','fill-opacity':.28}});
   m.addLayer({id:'limite',type:'line',source:'limite',paint:{'line-color':'#fff4e2','line-width':2,'line-dasharray':[3,2]}});
   m.addLayer({id:'retiro',type:'line',source:'retiro',paint:{'line-color':'#7fd3c4','line-width':3,'line-dasharray':[1,1.5],'line-opacity':.9}});
   m.addLayer({id:'zonas',type:'fill',source:'zonas',paint:{'fill-color':'#5fbf4a','fill-opacity':.75}});
   m.addLayer({id:'glow',type:'line',source:'lotes',paint:{'line-color':col,'line-width':['interpolate',['linear'],['zoom'],15,2,18,8],'line-blur':5,'line-opacity':['case',['get','dim'],0,.5]}});
   m.addLayer({id:'fill',type:'fill',source:'lotes',paint:{'fill-color':col,'fill-opacity':['case',['get','dim'],.05,['get','sel'],.88,['boolean',['feature-state','hover'],false],.74,.52]}});
   m.addLayer({id:'line',type:'line',source:'lotes',paint:{'line-color':'#ffffff','line-width':['interpolate',['linear'],['zoom'],15,['case',['get','sel'],3,.4],18,['case',['get','sel'],3.4,1.2]],'line-opacity':['case',['get','dim'],.3,.9]}});
   m.addLayer({id:'mz',type:'line',source:'mz',paint:{'line-color':'#fff8ec','line-width':['interpolate',['linear'],['zoom'],15,1,18,2.4]}});
   m.addLayer({id:'pend',type:'line',source:'lotes',filter:['==',['get','pend'],true],paint:{'line-color':'#2b2017','line-width':2.6,'line-dasharray':[1.5,1.2]}});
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

/* ---------- piezas del modal ---------- */
function Prices({b,role,mk,setMk,l}){
 const fijo=l&&l.precio&&l.sep&&l.sep.v===ME.n;
 const p2=precio2(b),p3=fijo?l.precio:r50(p2*(1+mk/100)),com=p2*COM/100,sobre=p3-p2,gana=com+sobre;
 if(role==='cliente')return html`<div class="prices"><div class="prow big"><span>Precio</span><b>${fM(p3)}</b></div>
   <div class="prow"><span>Precio por m²</span><b>${fP(p3/b.area)}</b></div><div class="prow"><span>Separa con</span><b>${fP(minimo(b))}</b></div></div>`;
 if(role==='promotor')return html`<div class="prices"><div class="prow big"><span>Precio 1 · lo que recibes</span><b>${fM(b.dueno)}</b></div>
   ${Object.entries(AG).map(([k,a])=>html`<div class="prow" key=${k}><span>${a.n} (+${a.pct} %)</span><b>${fM(precio2(b,k))}</b></div>`)}</div>`;
 if(role==='inmobiliaria'){const net=p2-b.dueno-com;return html`<div class="prices">
   <div class="prow"><span>Precio 1 · dueño</span><b>${fM(b.dueno)}</b></div>
   <div class="prow big"><span>Precio 2 · Altavista (+${AG.alt.pct} %)</span><b>${fM(p2)}</b></div>
   <div class="prow"><span>Comisión al vendedor (${COM} %)</span><b>− ${fM(com)}</b></div>
   <div class="prow gain"><span>Margen neto</span><b>${fM(net)}</b></div></div>`;}
 return html`<div class="prices"><div class="prow"><span>Precio 2 · te lo da Altavista</span><b>${fM(p2)}</b></div>
   <div class="prow big"><span>${fijo?'Precio pactado con el cliente':'Tu precio al cliente'}</span><b>${fM(p3)}</b></div></div>
  ${fijo?null:html`<div class="slider"><label><span>${mk<0?'Descuento':'Sobreprecio'}</span><span>${mk>0?'+':''}${mk.toLocaleString('es-CO')} %</span></label>
   <input type="range" aria-label="Ajuste de tu precio" min=${-COM} max="10" step="0.5" value=${mk} onInput=${e=>setMk(+e.target.value)}/></div>`}
  <div class="prices"><div class="prow"><span>Comisión ${COM} % sobre precio 2</span><b>${fM(com)}</b></div>
   <div class=${'prow '+(sobre<0?'loss':'gain')}><span>${sobre<0?'Descuento que asumes':'Sobreprecio'}</span><b>${fM(sobre)}</b></div>
   <div class=${'prow '+(gana>0?'gain':'loss')}><span>Tu ganancia</span><b>${fM(gana)}</b></div></div>`;
}

const PASOS=[['disponible','Disponible'],['presep','Pre-separado por un vendedor'],['verificando','Pago reportado'],['separado','Separado por la inmobiliaria'],['negociacion','Promesa y abonos'],['vendido','Vendido']];
function Tramite({l}){
 const idx=PASOS.findIndex(p=>p[0]===l.estado);
 if(l.estado==='bloqueado')return html`<p class="mute">El dueño reservó este lote. No está a la venta por ahora.</p>`;
 const det={presep:l.sep?'Hasta '+dia(l.sep.hasta):'',verificando:porVerif(l)?fP(porVerif(l))+' por verificar':'',separado:pagado(l)?fP(pagado(l))+' abonados':'',negociacion:pagado(l)&&l.precio?fP(pagado(l))+' de '+fP(l.precio):'',vendido:''};
 return html`<ol class="tram">${PASOS.map(([k,n],i)=>html`<li key=${k} class=${i<idx?'ok':i===idx?'now':''}><b>${n}</b>${i===idx&&det[k]?html`<span>${det[k]}</span>`:null}</li>`)}</ol>`;
}

function QR({text}){
 const svg=useMemo(()=>{if(!window.qrcode)return '';const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:4,margin:2,scalable:true});},[text]);
 return svg?html`<div class="qr" dangerouslySetInnerHTML=${{__html:svg}}></div>`:html`<p class="mute">No se pudo generar el QR.</p>`;
}

function Cobro({b,l,valor,tipo,onPaid,onBack}){
 const ref=useMemo(()=>'PV-'+b.code+'-'+Date.now().toString(36).toUpperCase(),[]);
 const url=wompiUrl(valor,ref);
 const [copiado,setCopiado]=useState(false);
 const copiar=async()=>{try{await navigator.clipboard.writeText(url);setCopiado(true);}catch(e){}};
 return html`<div class="cobro">
  <p class="mute small">${tipo==='total'?'Pago total del lote':'Valor mínimo para separar'} · referencia ${ref}</p>
  <div class="cobro-v">${fP(valor)}</div>
  <${QR} text=${url}/>
  <p class="small">El cliente lo escanea con la cámara o la app de su banco y paga con tarjeta, PSE, Nequi o botón Bancolombia. El dinero llega a la cuenta de Altavista en Wompi y el lote se separa solo cuando Wompi confirma el pago.</p>
  <div class="btns">
   <button class="btn ghost" onClick=${copiar}>${copiado?'Enlace copiado':'Copiar enlace de pago'}</button>
   ${l.sep&&l.sep.telCli?html`<a class="btn ghost" href=${wa(l.sep.telCli,'Hola, este es el enlace para pagar el lote '+b.code+' ('+fP(valor)+'): '+url)} target="_blank" rel="noopener">Enviar por WhatsApp</a>`:null}
   <button class="btn acc" onClick=${()=>onPaid(valor,ref)}>Simular pago aprobado (prueba)</button>
   <button class="btn ghost" onClick=${onBack}>Volver</button>
  </div>
  <p class="note">Enlace de prueba: no cobra. En producción la firma de integridad la calcula el servidor con la llave secreta de la inmobiliaria.</p>
 </div>`;
}

function Compartir({b,mk,onBack}){
 const [modo,setModo]=useState('lote'),[ok,setOk]=useState(false);
 const tok=btoa(unescape(encodeURIComponent(JSON.stringify({m:modo,c:b.code,v:ME.n,t:ME.tel,k:mk,a:ME.ag})))).replace(/=+$/,'');
 const url=new URL('cliente.html#'+tok,location.href).href;
 const copiar=async()=>{try{await navigator.clipboard.writeText(url);setOk(true);}catch(e){}};
 const txt={lote:'Te comparto el lote '+b.code+' con su precio y cómo llegar: ',plano:'Te comparto el proyecto con los lotes disponibles y mis precios: ',ruta:'Así llegas al lote '+b.code+': '}[modo];
 return html`<div class="cobro">
  <p>¿Qué ve tu cliente?</p>
  <div class="chips">${[['lote','Solo este lote'],['plano','Todo el plano con mis precios'],['ruta','Solo cómo llegar']].map(([k,n])=>html`<button key=${k} aria-pressed=${modo===k} onClick=${()=>{setModo(k);setOk(false);}}>${n}</button>`)}</div>
  <p class="small mute">El enlace abre una vista aparte: sin menú, sin otros proyectos, sin precios de la inmobiliaria ni del dueño. Solo tus precios y la ruta al lote.</p>
  <div class="btns">
   <button class="btn acc" onClick=${copiar}>${ok?'Enlace copiado':'Copiar enlace'}</button>
   <a class="btn ghost" href=${'https://wa.me/?text='+encodeURIComponent(txt+url)} target="_blank" rel="noopener">Enviar por WhatsApp</a>
   <a class="btn ghost" href=${url} target="_blank" rel="noopener">Ver como el cliente</a>
   <button class="btn ghost" onClick=${onBack}>Volver</button>
  </div></div>`;
}

function Pagos({l}){
 if(!l.pagos||!l.pagos.length)return null;
 return html`<div class="pagos"><h4>Pagos</h4>${l.pagos.map(p=>html`<div class=${'pago '+p.estado} key=${p.id}>
  <div><b>${fP(p.valor)}</b><span>${p.metodo} · ${dia(p.t)} · ${p.via==='vendedor'?'recibió el vendedor':'recibió la inmobiliaria'}</span></div>
  ${p.foto?html`<img src=${p.foto} alt="Comprobante"/>`:null}<em>${p.estado==='verificado'?'Verificado':p.estado==='pendiente'?'Por verificar':'Rechazado'}</em></div>`)}
  ${l.precio?html`<div class="saldo"><span>Saldo</span><b>${fP(Math.max(0,l.precio-pagado(l)))}</b></div>`:null}</div>`;
}

function Reportar({b,l,onDone}){
 const [valor,setValor]=useState(String(Math.max(minimo(b)-pagado(l),0)||minimo(b)));
 const [metodo,setMetodo]=useState('Transferencia'),[via,setVia]=useState('inmobiliaria'),[foto,setFoto]=useState(null);
 const leer=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>setFoto(r.result);r.readAsDataURL(f);};
 const enviar=()=>{const v=+String(valor).replace(/\D/g,'');if(!v)return;
  act({type:'reportar',id:b.code,pago:{id:b.code+'-'+Date.now(),valor:v,metodo,via,foto,estado:'pendiente',t:Date.now()}});onDone();};
 return html`<div class="cobro">
  <div class="field"><label for="rp-v">Valor recibido</label><input id="rp-v" inputmode="numeric" value=${valor} onInput=${e=>setValor(e.target.value)}/></div>
  <div class="field"><label for="rp-m">Medio</label><select id="rp-m" value=${metodo} onChange=${e=>setMetodo(e.target.value)}>${['Transferencia','Consignación','Efectivo','Nequi','Daviplata'].map(x=>html`<option key=${x}>${x}</option>`)}</select></div>
  <div class="chips">${[['inmobiliaria','Se le pagó a la inmobiliaria'],['vendedor','Me lo pagó a mí']].map(([k,n])=>html`<button key=${k} aria-pressed=${via===k} onClick=${()=>setVia(k)}>${n}</button>`)}</div>
  <div class="field"><label for="rp-f">Foto del comprobante</label><input id="rp-f" type="file" accept="image/*" capture="environment" onChange=${leer}/></div>
  ${foto?html`<img class="thumb" src=${foto} alt="Comprobante cargado"/>`:null}
  <button class="btn acc" onClick=${enviar}>Enviar a revisión</button>
  <p class="note">Desde que lo envías, el lote queda en «Pago por verificar» y no vence: se respeta tu venta aunque la inmobiliaria tarde en revisar.</p>
 </div>`;
}

function LoteModal({s,code,role,mk,setMk,onClose,onPresent,vt,ini}){
 const [vista,setVista]=useState(ini||'info'),[cli,setCli]=useState(''),[tel,setTel]=useState('');
 const b=BY[code],l=s.local[code],st=ST[l.estado],tRef=useRef(null);
 useEffect(()=>{const k=e=>{if(e.key==='Escape')onClose();};addEventListener('keydown',k);return ()=>removeEventListener('keydown',k);},[]);
 const esMio=l.sep&&l.sep.v===ME.n, deMiInmo=l.sep&&l.sep.ag===ME.ag;
 const left=l.sep&&l.sep.hasta>Date.now()?Math.ceil((l.sep.hasta-Date.now())/H):0;
 const vende=role==='vendedor'||role==='inmobiliaria';
 const p3=r50(precio2(b)*(1+mk/100));
 const nuevaSep=()=>{const t=Date.now();return {ag:ME.ag,v:ME.n,tel:ME.tel,desde:t,hasta:t+REGLAS.horas*H,cli:cli.trim()||null,telCli:tel.trim()||null};};
 const preseparar=()=>act({type:'presep',id:code,sep:nuevaSep(),precio:p3});
 const onPaid=(valor,ref)=>{act({type:'wompi',id:code,sep:nuevaSep(),precio:l.precio||p3,pago:{id:ref,valor,metodo:'Wompi',estado:'verificado',t:Date.now(),via:'inmobiliaria'}});setVista('info');};
 let who=null;
 if(l.sep&&role!=='cliente'&&l.estado!=='disponible'){
  who=html`<div class="who"><div class="mute">${l.estado==='presep'?'Pre-separado por':l.estado==='vendido'?'Vendido por':'Lo lleva'}</div><b>${l.sep.v}</b> · ${AG[l.sep.ag].n}<br/>
   ${l.estado!=='vendido'?html`<span>Tel. ${l.sep.tel}</span>`:null}
   ${l.estado==='presep'?html`<div class="mt6">${l.pend?'Pendiente de sincronizar':left?'Vence en '+left+' h':'Vencida, por liberar'}</div>`:null}
   ${l.estado==='verificando'?html`<div class="mt6">No vence mientras la inmobiliaria revisa el pago.</div>`:null}
   ${(deMiInmo||role==='promotor')&&l.sep.cli?html`<div class="mute mt6">Cliente: ${l.sep.cli}${l.sep.telCli&&deMiInmo?' · '+l.sep.telCli:''}</div>`:null}
   ${l.espera?html`<div class="mute mt6">${l.espera} en lista de espera</div>`:null}</div>`;}
 const head=html`<div class="lhead"><h3 ref=${tRef} id="lm-t" style=${vt?{viewTransitionName:'lote-titulo'}:null}>Lote ${b.code}</h3><span class="tag" style=${{background:st[1]}}>${l.pend?st[0]+' (pendiente)':st[0]}</span></div>
  <div class="facts"><span>${nombre(b)}</span><span>Etapa ${b.etapa}</span><span>${b.area.toLocaleString('es-CO')} m²</span></div>`;
 let body;
 if(vista==='min'||vista==='total')body=html`<${Cobro} b=${b} l=${l} valor=${vista==='total'?(l.precio||p3)-pagado(l):Math.max(minimo(b)-pagado(l),minimo(b))} tipo=${vista} onPaid=${onPaid} onBack=${()=>setVista('info')}/>`;
 else if(vista==='compartir')body=html`<${Compartir} b=${b} mk=${mk} onBack=${()=>setVista('info')}/>`;
 else if(vista==='reportar')body=html`<${Reportar} b=${b} l=${l} onDone=${()=>setVista('info')}/>`;
 else body=html`
  <${Tramite} l=${l}/>
  <${Prices} b=${b} role=${role} mk=${mk} setMk=${setMk} l=${l}/>
  ${who}
  ${(esMio||role==='inmobiliaria'&&deMiInmo||role==='promotor')?html`<${Pagos} l=${l}/>`:null}
  ${role==='cliente'&&l.estado!=='disponible'?html`<p class="mute">Este lote ya no está disponible. Pregúntale a tu asesor por lotes parecidos.</p>`:null}
  <div class="btns">
  ${l.estado==='disponible'&&vende?html`
   <div class="row2"><div class="field"><label for="lm-cli">Cliente</label><input id="lm-cli" value=${cli} onInput=${e=>setCli(e.target.value)} placeholder="Nombre" autocomplete="off"/></div>
   <div class="field"><label for="lm-tel">WhatsApp del cliente</label><input id="lm-tel" inputmode="tel" value=${tel} onInput=${e=>setTel(e.target.value)} placeholder="300 555 0000" autocomplete="off"/></div></div>
   <button class="btn" onClick=${preseparar}>Pre-separar ${REGLAS.horas} h y llevar el abono a la inmobiliaria</button>
   ${AG[ME.ag].wompi?html`<div class="row2"><button class="btn acc" onClick=${()=>setVista('min')} disabled=${!s.online}>QR para separar · ${fP(minimo(b))}</button><button class="btn ghost" onClick=${()=>setVista('total')} disabled=${!s.online}>QR del total</button></div>`:html`<p class="note">Esta inmobiliaria aún no configura Wompi.</p>`}
   ${!s.online?html`<p class="note">Sin conexión: la pre-separación quedará pendiente y el QR no está disponible. Si otro vendedor lo separa antes de que vuelva tu señal, el lote será suyo.</p>`:null}`:null}
  ${esMio&&(l.estado==='presep'||l.estado==='separado'||l.estado==='negociacion')&&role==='vendedor'?html`
   <button class="btn acc" onClick=${()=>setVista('reportar')}>Ya me pagaron: subir comprobante</button>
   <button class="btn ghost" onClick=${()=>setVista(l.estado==='presep'?'min':'total')} disabled=${!s.online}>Cobrar con QR</button>`:null}
  ${role==='inmobiliaria'&&deMiInmo&&porVerif(l)?html`<div class="row2">
   <button class="btn acc" onClick=${()=>act({type:'confirmar',id:code})}>Confirmar pago y separar</button>
   <button class="btn ghost" onClick=${()=>act({type:'rechazar',id:code})}>No llegó el pago</button></div>`:null}
  ${l.estado==='presep'&&esMio&&!l.pend&&s.online&&role!=='cliente'?html`<button class="btn ghost" onClick=${()=>act({type:'release',id:code})}>Liberar lote</button>`:null}
  ${l.estado!=='disponible'&&l.estado!=='vendido'&&!deMiInmo&&vende?html`<button class="btn ghost" disabled=${!s.online} onClick=${()=>act({type:'wait',id:code})}>Unirme a la lista de espera</button>`:null}
  ${vende&&l.estado!=='vendido'?html`<button class="btn ghost" onClick=${()=>setVista('compartir')}>Compartir con el cliente</button>`:null}
  ${onPresent&&l.estado==='disponible'?html`<button class="btn ghost" onClick=${()=>onPresent(tRef.current)}>Mostrar precio al cliente</button>`:null}
  <a class="btn ghost" href=${ruta(b.c)} target="_blank" rel="noopener">Cómo llegar al lote</a>
  </div>`;
 return html`<div class="lmodal" onClick=${e=>{if(e.target===e.currentTarget)onClose();}}>
  <div class="lmbox" role="dialog" aria-modal="true" aria-labelledby="lm-t"><button class="x lmx" onClick=${onClose} aria-label="Cerrar">×</button>${head}${body}</div></div>`;
}

/* ---------- paneles por rol ---------- */
function PanelVendedor({s,abrir}){
 const [dest,setDest]=useState('inmobiliaria');
 const mias=codes.filter(c=>{const l=s.local[c];return l.sep&&l.sep.v===ME.n&&l.estado!=='disponible';}).map(c=>[BY[c],s.local[c]]);
 const cobrar=mias.reduce((a,[,l])=>a+(l.precio?Math.max(0,l.precio-pagado(l)):0),0);
 const cobrado=mias.reduce((a,[,l])=>a+pagado(l),0), gana=mias.reduce((a,[b,l])=>a+comision(b,l),0);
 const msg=(b,l)=>{const saldo=Math.max(0,(l.precio||0)-pagado(l)),pre=l.estado==='presep';
  return 'Hola '+(l.sep.cli||'')+', te escribe '+ME.n+' de '+AG[ME.ag].n+'. '+(pre?'Tu lote '+b.code+' está apartado hasta '+dia(l.sep.hasta)+'. Para separarlo necesitas abonar '+fP(minimo(b))+'. ':'Del lote '+b.code+' tienes un saldo de '+fP(saldo)+'. ')+
   (dest==='inmobiliaria'?'Puedes pagar en la oficina de '+AG[ME.ag].n+', por transferencia a su cuenta o con el enlace de pago seguro que te envío.':'Puedes pagarme directamente; envíame la foto del comprobante por este chat.');};
 return html`<div class="pscroll"><h3>Mis ventas</h3>
  <div class="kpis k3"><div class="kpi"><span>Por cobrar</span><b>${fM(cobrar)}</b></div><div class="kpi"><span>Cobrado</span><b>${fM(cobrado)}</b></div><div class="kpi"><span>Mi ganancia</span><b>${fM(gana)}</b></div></div>
  <div class="chips"><span class="small mute">Al escribirle al cliente, que pague:</span>${[['inmobiliaria','a la inmobiliaria'],['vendedor','a mí']].map(([k,n])=>html`<button key=${k} aria-pressed=${dest===k} onClick=${()=>setDest(k)}>${n}</button>`)}</div>
  <div class="ventas">${mias.map(([b,l])=>{const pg=pagado(l),tot=l.precio||precio2(b),pv=porVerif(l);return html`<div class="venta" key=${b.code}>
   <div class="vh"><button class="lnk" onClick=${()=>abrir(b.code)}>Lote ${b.code}</button><span class="tag" style=${{background:ST[l.estado][1]}}>${ST[l.estado][0]}</span></div>
   <div class="small">${l.sep.cli||'Sin cliente'}${l.sep.telCli?' · '+l.sep.telCli:''}</div>
   <div class="bar2"><div style=${{width:Math.min(100,pg/tot*100)+'%'}}></div>${pv?html`<i style=${{width:Math.min(100,pv/tot*100)+'%'}}></i>`:null}</div>
   <div class="small mute">${fP(pg)} de ${fP(tot)}${pv?' · '+fP(pv)+' por verificar':''}${l.estado==='presep'?' · vence '+dia(l.sep.hasta):''}</div>
   <div class="row2">${l.sep.telCli&&l.estado!=='vendido'?html`<a class="btn ghost sm" href=${wa(l.sep.telCli,msg(b,l))} target="_blank" rel="noopener">WhatsApp</a>`:null}
    ${l.estado!=='vendido'?html`<button class="btn ghost sm" onClick=${()=>abrir(b.code,'reportar')}>Registrar pago</button>`:null}</div></div>`;})}
  ${mias.length?null:html`<p class="mute">Aún no tienes lotes. Toca uno disponible en el mapa.</p>`}</div></div>`;
}

function Firma({onChange}){
 const ref=useRef(null),dib=useRef(false);
 useEffect(()=>{const c=ref.current,x=c.getContext('2d');c.width=c.clientWidth*2;c.height=c.clientHeight*2;x.scale(2,2);x.lineWidth=2.2;x.lineCap='round';x.strokeStyle='#2b2017';},[]);
 const pos=e=>{const r=ref.current.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
 const down=e=>{dib.current=true;ref.current.setPointerCapture(e.pointerId);const x=ref.current.getContext('2d'),[a,b]=pos(e);x.beginPath();x.moveTo(a,b);};
 const move=e=>{if(!dib.current)return;const x=ref.current.getContext('2d'),[a,b]=pos(e);x.lineTo(a,b);x.stroke();};
 const up=()=>{if(!dib.current)return;dib.current=false;onChange(ref.current.toDataURL());};
 const limpiar=()=>{const c=ref.current;c.getContext('2d').clearRect(0,0,c.width,c.height);onChange(null);};
 return html`<div class="firma"><canvas ref=${ref} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} aria-label="Firma de quien recibe"></canvas><button class="lnk" onClick=${limpiar}>Borrar firma</button></div>`;
}

function cuentaCobro(v,items,total){
 const w=window.open('','_blank');if(!w)return;
 const n=Math.floor(Date.now()/1e5)%10000, esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 w.document.write('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Cuenta de cobro '+n+'</title><style>body{font:15px/1.6 Georgia,serif;max-width:680px;margin:40px auto;padding:0 20px;color:#222}h1{font-size:22px;text-align:center}table{width:100%;border-collapse:collapse;margin:16px 0}td,th{border-bottom:1px solid #ccc;padding:6px;text-align:left}.r{text-align:right}.f{margin-top:60px;border-top:1px solid #333;width:260px;padding-top:4px}.m{color:#888;font-size:12px}</style></head><body>'+
  '<p class="r">'+new Date().toLocaleDateString('es-CO',{day:'numeric',month:'long',year:'numeric'})+'</p><h1>CUENTA DE COBRO N.º '+n+'</h1>'+
  '<p><b>'+esc(AG[ME.ag].n.toUpperCase())+'</b><br>NIT: ________________</p><p>DEBE A:</p><p><b>'+esc(v.toUpperCase())+'</b><br>C.C. ________________</p>'+
  '<p>La suma de <b>'+fP(total)+'</b> por concepto de comisiones por la venta de los siguientes lotes del proyecto '+esc(P.nombre)+' ('+esc(P.lugar)+'):</p>'+
  '<table><tr><th>Lote</th><th>Cliente</th><th class="r">Comisión</th></tr>'+items.map(([b,l])=>'<tr><td>'+b.code+'</td><td>'+esc(l.sep.cli||'')+'</td><td class="r">'+fP(comision(b,l))+'</td></tr>').join('')+'</table>'+
  '<p>Declaro que no soy responsable de IVA y que no he contratado ni vinculado a dos o más trabajadores asociados a esta actividad.</p>'+
  '<div class="f">'+esc(v)+'<br>C.C. ________________</div><p class="m">Generado por Plano Vivo. Documento de ejemplo.</p><script>print()<\/script></body></html>');
 w.document.close();
}

function PagoComision({p,onClose}){
 const [valor,setValor]=useState(String(Math.round(p.deb))),[metodo,setMetodo]=useState('Efectivo'),[firma,setFirma]=useState(null),[foto,setFoto]=useState(null);
 const leer=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>setFoto(r.result);r.readAsDataURL(f);};
 const ok=()=>{act({type:'pagarCom',reg:{v:p.v,valor:+String(valor).replace(/\D/g,''),metodo,firma,foto,t:Date.now()}});onClose();};
 return html`<div class="lmodal" onClick=${e=>{if(e.target===e.currentTarget)onClose();}}><div class="lmbox" role="dialog" aria-modal="true" aria-label="Pagar comisión">
  <button class="x lmx" onClick=${onClose} aria-label="Cerrar">×</button><h3>Pagar comisión a ${p.v}</h3>
  <div class="field"><label for="pc-v">Valor</label><input id="pc-v" inputmode="numeric" value=${valor} onInput=${e=>setValor(e.target.value)}/></div>
  <div class="field"><label for="pc-m">Medio</label><select id="pc-m" value=${metodo} onChange=${e=>setMetodo(e.target.value)}>${['Efectivo','Transferencia','Cheque'].map(x=>html`<option key=${x}>${x}</option>`)}</select></div>
  <label class="small">Firma de quien recibe</label><${Firma} onChange=${setFirma}/>
  <div class="field"><label for="pc-f">Foto de la entrega (opcional)</label><input id="pc-f" type="file" accept="image/*" capture="environment" onChange=${leer}/></div>
  ${foto?html`<img class="thumb" src=${foto} alt="Evidencia de la entrega"/>`:null}
  <button class="btn acc" onClick=${ok}>Registrar pago</button></div></div>`;
}

function PanelInmo({s,abrir}){
 const [pago,setPago]=useState(null);
 const verif=codes.filter(c=>{const l=s.local[c];return l.sep&&l.sep.ag===ME.ag&&porVerif(l);}).map(c=>[BY[c],s.local[c]]);
 const porVend={};codes.forEach(c=>{const l=s.local[c];if(l.sep&&l.sep.ag===ME.ag&&l.estado==='vendido'){(porVend[l.sep.v]=porVend[l.sep.v]||[]).push([BY[c],l]);}});
 const pagadoA=v=>s.comPagadas.filter(r=>r.v===v).reduce((a,r)=>a+r.valor,0);
 const recaudo=codes.reduce((a,c)=>{const l=s.local[c];return l.sep&&l.sep.ag===ME.ag?a+pagado(l):a;},0);
 const deuda=Object.entries(porVend).reduce((a,[v,it])=>a+Math.max(0,it.reduce((x,[b,l])=>x+comision(b,l),0)-pagadoA(v)),0);
 return html`<div class="pscroll"><h3>Caja de Altavista</h3>
  <div class="kpis k3"><div class="kpi"><span>Recaudado</span><b>${fM(recaudo)}</b></div><div class="kpi"><span>Por verificar</span><b>${verif.length}</b></div><div class="kpi"><span>Comisiones por pagar</span><b>${fM(deuda)}</b></div></div>
  <h4>Pagos por verificar</h4>
  ${verif.length?verif.map(([b,l])=>html`<div class="venta" key=${b.code}>
   <div class="vh"><button class="lnk" onClick=${()=>abrir(b.code)}>Lote ${b.code}</button><b>${fP(porVerif(l))}</b></div>
   <div class="small mute">${l.sep.v} · ${l.sep.cli||''} · ${l.pagos.filter(p=>p.estado==='pendiente').map(p=>p.metodo+(p.via==='vendedor'?' al vendedor':'')).join(', ')}</div>
   <div class="row2"><button class="btn acc sm" onClick=${()=>act({type:'confirmar',id:b.code})}>Confirmar y separar</button><button class="btn ghost sm" onClick=${()=>act({type:'rechazar',id:b.code})}>No llegó</button></div></div>`):html`<p class="mute small">Nada pendiente. Solo la inmobiliaria separa un lote, después de ver el dinero.</p>`}
  <h4>Comisiones de vendedores</h4>
  ${Object.entries(porVend).map(([v,items])=>{const tot=items.reduce((a,[b,l])=>a+comision(b,l),0),deb=Math.max(0,tot-pagadoA(v));return html`<div class="venta" key=${v}>
   <div class="vh"><b>${v}</b><span class="small">${items.length} venta${items.length>1?'s':''}</span></div>
   <div class="small mute">Causado ${fP(tot)} · pagado ${fP(pagadoA(v))} · <b>debe ${fP(deb)}</b></div>
   <div class="row2"><button class="btn ghost sm" onClick=${()=>cuentaCobro(v,items,tot)}>Cuenta de cobro</button><button class="btn acc sm" disabled=${!deb} onClick=${()=>setPago({v,deb})}>Pagar comisión</button></div>
   ${s.comPagadas.filter(r=>r.v===v).map(r=>html`<div class="small mute" key=${r.t}>Pagado ${fP(r.valor)} · ${r.metodo} · ${dia(r.t)}${r.firma?' · firmado':''}${r.foto?' · con foto':''}</div>`)}</div>`;})}
  <p class="note">La facturación electrónica con la DIAN se conecta después a través de un proveedor tecnológico autorizado.</p>
  ${pago?html`<${PagoComision} p=${pago} onClose=${()=>setPago(null)}/>`:null}</div>`;
}

function PanelPromotor({s}){
 const c={};let rec=0;codes.forEach(k=>{const l=s.local[k];c[l.estado]=(c[l.estado]||0)+1;rec+=pagado(l);});
 const tot=P.lotes.length;
 return html`<div class="pscroll"><h3>Proyecto</h3><p class="mute small">${P.nombre} · ${P.lugar}</p>
  <div class="kpis k3"><div class="kpi"><span>Vendidos</span><b>${c.vendido||0}</b></div><div class="kpi"><span>Separados</span><b>${(c.separado||0)+(c.negociacion||0)}</b></div><div class="kpi"><span>Recaudo en la app</span><b>${fM(rec)}</b></div></div>
  <div class="stack-bar">${Object.entries(ST).map(([k,[n,col]])=>c[k]?html`<div key=${k} style=${{flex:c[k],background:col}} title=${n}></div>`:null)}</div>
  <ul class="small">${Object.entries(ST).filter(([k])=>c[k]).map(([k,[n]])=>html`<li key=${k}>${n}: ${c[k]} (${Math.round(c[k]/tot*100)} %)</li>`)}</ul>
  <p class="note">Las pre-separaciones duran ${REGLAS.horas} horas. Ese plazo lo define el dueño del proyecto y se puede cambiar.</p></div>`;
}

/* ---------- vista completa ---------- */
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
   <div class="pfacts"><div><span>Área</span><b>${b.area.toLocaleString('es-CO')} m²</b></div><div><span>Precio por m²</span><b>${fP(p3/b.area)}</b></div><div><span>Separa con</span><b>${fP(minimo(b))}</b></div></div>
   <button class="btn" onClick=${onClose}>Volver al mapa</button></div></div>`;
}

function App({full}){
 const s=useStore();
 const [sel,setSel]=useState(()=>(P.lotes.find(l=>l.mz===11&&INIT[l.code].estado==='disponible')||P.lotes[0]).code);
 const [modal,setModal]=useState(null),[mVista,setMVista]=useState(null);
 const [role,setRole]=useState('vendedor'),[filter,setFilter]=useState(null),[mk,setMk]=useState(3),[,tick]=useState(0);
 const [plano,setPlano]=useState(false),[lista,setLista]=useState(false),[pres,setPres]=useState(false),[vt,setVt]=useState(false),[q,setQ]=useState(''),[qErr,setQErr]=useState('');
 const fly=useRef(null);
 useEffect(()=>{selNow=sel;},[sel]);
 useEffect(()=>{const t=setInterval(()=>tick(x=>x+1),30000);return ()=>clearInterval(t);},[]);
 const counts=useMemo(()=>{const c={};Object.values(s.local).forEach(l=>c[l.estado]=(c[l.estado]||0)+1);return c;},[s.local]);
 const toggleNet=()=>{if(s.online){if(!s.saved)act({type:'save'});act({type:'offline'});}else act({type:'online'});};
 const go=code=>{const l=BY[code];if(fly.current)fly.current(l.c,l.tipo==='urbano'?18.6:17.4);};
 const abrir=(code,v)=>{setSel(code);setMVista(v||null);setModal(code);};
 const pick=(code,fromEl)=>{if(fromEl){morph(fromEl,()=>{setSel(code);setMVista(null);setModal(code);setLista(false);setVt(true);});setTimeout(()=>setVt(false),800);go(code);}else abrir(code);};
 const present=el=>morph(el,()=>{setModal(null);setPres(true);});
 const buscar=e=>{e.preventDefault();const t=q.toUpperCase().replace(/\s|LOTE|MZ/g,'');let c=null,m;
  if((m=t.match(/^M?(\d{1,2})-(\d{1,2})$/)))c='M'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0');
  else if((m=t.match(/^([LB])-?(\d{1,2})$/)))c=m[1]+'-'+m[2].padStart(2,'0');
  if(c&&BY[c]){setQErr('');abrir(c);go(c);}else setQErr('No encontré ese lote. Prueba 11-05, L-12 o B-03.');};
 const pend=s.outbox.length;
 const roles=html`<div class="roles" role="group" aria-label="Ver como">${[['vendedor','Vendedor'],['inmobiliaria','Inmobiliaria'],['promotor','Promotor'],['cliente','Cliente']].map(([k,n])=>html`<button key=${k} aria-pressed=${role===k} onClick=${()=>setRole(k)}>${n}</button>`)}</div>`;
 const net=html`<button class=${'pill'+(s.online?'':' off')} onClick=${toggleNet} aria-pressed=${!s.online}><span class="dot" style=${{background:s.online?'#22a06b':'#ff9b57'}}></span>${s.online?'En línea':'Sin conexión'+(pend?' · '+pend+' pendiente'+(pend>1?'s':''):'')}</button>`;
 const warn=!s.online?html`<div class="warn"><b>Plano guardado a las ${hhmm(s.saved||Date.now())}.</b> Otros vendedores pueden estar separando lotes ahora mismo. Lo que pre-separes queda pendiente: <b>gana quien llegue primero al servidor.</b></div>`:null;
 const legend=html`<div class="legend">${Object.entries(ST).filter(([k])=>k!=='bloqueado'||counts[k]).map(([k,[n,c]])=>html`<button key=${k} class="pill" aria-pressed=${filter===k} onClick=${()=>setFilter(filter===k?null:k)}><span class="dot" style=${{background:c}}></span>${n} <b>${counts[k]||0}</b></button>`)}</div>`;
 const feed=html`<div class="feed"><h4>Movimientos del proyecto</h4><ul>${s.feed.map(f=>html`<li key=${f.id} class=${f.k+' flash'}><time>${hhmm(f.t)}</time><span>${f.txt}</span></li>`)}</ul></div>`;
 const side=role==='vendedor'?html`<${PanelVendedor} s=${s} abrir=${abrir}/>`:role==='inmobiliaria'?html`<${PanelInmo} s=${s} abrir=${abrir}/>`:role==='promotor'?html`<${PanelPromotor} s=${s}/>`:
  html`<div class="pscroll"><h3>Vista del cliente</h3><p class="mute">Toca un lote para ver su precio y cómo llegar. El cliente nunca ve márgenes, otros clientes ni quién tiene cada lote.</p></div>`;
 const panel=html`<aside class="panel">${side}${feed}</aside>`;
 const mapv=html`<${MapView} lots=${s.local} sel=${sel} filter=${filter} onPick=${c=>abrir(c)} plano=${plano} flyRef=${fly}/>`;
 const lm=modal?html`<${LoteModal} key=${modal+(mVista||'')} s=${s} code=${modal} role=${role} mk=${mk} setMk=${setMk} vt=${vt} ini=${mVista} onClose=${()=>setModal(null)} onPresent=${present}/>`:null;
 const pr=pres?html`<${Presentar} sel=${sel} role=${role} mk=${mk} onClose=${()=>setPres(false)}/>`:null;

 if(!full)return html`<div class="mapw">${mapv}<div class="loading">Cargando el plano…</div>
   <div class="bar">${net}<a class="pill acc" href="#vendedor">Abrir vista de vendedor</a>${roles}${warn}</div>${legend}</div>${panel}${lm}${pr}`;

 const dock=[
  {k:'todos',t:'Todos',d:I.todos,on:!filter,fn:()=>setFilter(null)},
  {k:'disp',t:'Disponibles',d:I.disp,on:filter==='disponible',fn:()=>setFilter(filter==='disponible'?null:'disponible')},
  {k:'mias',t:'Mis lotes',d:I.mias,on:filter==='mias',fn:()=>setFilter(filter==='mias'?null:'mias')},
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
  </div>${panel}${lm}${pr}
 </div>`;
}

window.MAPA={
 mountEmbed(el){ReactDOM.createRoot(el).render(html`<${App}/>`);},
 mountFull(el){const r=ReactDOM.createRoot(el);ReactDOM.flushSync(()=>r.render(html`<${App} full=${true}/>`));}
};
})();
