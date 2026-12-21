/* Ubicar un plano en foto sobre el satélite y trazar manzanas.
   Alineación con dos pines (transformación de similitud: mover, girar, escalar).
   Trazado: cuatro esquinas de una manzana + filas × lotes = polígonos. */
(function(){
const P=window.PROYECTO;
const $=s=>document.getElementById(s);
const KX=111320*Math.cos(P.T.lat*Math.PI/180),KY=110574,O=[P.T.lng,P.T.lat];
const ll2m=p=>[(p[0]-O[0])*KX,(p[1]-O[1])*KY], m2ll=p=>[O[0]+p[0]/KX,O[1]+p[1]/KY];
let map,img=null,pa,pb,A,B,mA,mB,corners=[],trazos=[],modo=false,n=0;

function colocar(){
 if(!img)return;
 const a=ll2m(A),b=ll2m(B),dp=[pb[0]-pa[0],-(pb[1]-pa[1])],dm=[b[0]-a[0],b[1]-a[1]];
 const s=Math.hypot(...dm)/Math.hypot(...dp),r=Math.atan2(dm[1],dm[0])-Math.atan2(dp[1],dp[0]);
 const f=(x,y)=>{const vx=(x-pa[0])*s,vy=-(y-pa[1])*s;return m2ll([a[0]+vx*Math.cos(r)-vy*Math.sin(r),a[1]+vx*Math.sin(r)+vy*Math.cos(r)]);};
 const c=[f(0,0),f(img.w,0),f(img.w,img.h),f(0,img.h)];
 const src=map.getSource('img');
 if(src)src.setCoordinates(c);else{map.addSource('img',{type:'image',url:img.url,coordinates:c});map.addLayer({id:'img',type:'raster',source:'img',paint:{'raster-opacity':+$('u-op').value}},'traz-f');}
 $('u-escala').textContent=(s*100).toFixed(1)+' cm por píxel · giro '+(-r*180/Math.PI).toFixed(1)+'°';
}
function pin(t,ll,cb){const el=document.createElement('div');el.className='upin';el.textContent=t;
 const m=new maplibregl.Marker({element:el,draggable:true}).setLngLat(ll).addTo(map);m.on('drag',()=>{const p=m.getLngLat();cb([p.lng,p.lat]);colocar();});return m;}
function cargar(url,w,h,ppa,ppb,AA,BB){
 if(map.getLayer('img')){map.removeLayer('img');map.removeSource('img');}
 img={url,w,h};pa=ppa;pb=ppb;A=AA;B=BB;
 if(mA){mA.remove();mB.remove();}
 mA=pin('A',A,v=>A=v);mB=pin('B',B,v=>B=v);colocar();
}
function ejemplo(){
 cargar(P.plano,P.W,P.H,[140,322],[1185,428],P.px2ll(140,322),P.px2ll(1185,428));
 $('u-msg').textContent='Plano de ejemplo ubicado. A marca la esquina de la vía occidental y B la curva de la vía oriental.';
 map.fitBounds(P.esquinas.reduce((b,p)=>b.extend(p),new maplibregl.LngLatBounds()),{padding:40,bearing:7.5,duration:0});
}
function subir(file){
 if(!file||!/^image\//.test(file.type)){$('u-msg').textContent='Sube una imagen JPG, PNG o WebP. Un PDF se exporta antes como imagen.';return;}
 const url=URL.createObjectURL(file),im=new Image();
 im.onload=()=>{const c=map.getCenter(),k=ll2m([c.lng,c.lat]);
  cargar(url,im.naturalWidth,im.naturalHeight,[im.naturalWidth*.2,im.naturalHeight*.5],[im.naturalWidth*.8,im.naturalHeight*.5],m2ll([k[0]-200,k[1]]),m2ll([k[0]+200,k[1]]));
  $('u-msg').textContent='Arrastra A y B hasta dos puntos que reconozcas en el satélite: el plano se mueve, gira y cambia de tamaño solo.';};
 im.src=url;
}
function dibujar(){
 map.getSource('traz').setData({type:'FeatureCollection',features:trazos});
 map.getSource('esq').setData({type:'FeatureCollection',features:corners.map(c=>({type:'Feature',geometry:{type:'Point',coordinates:c}}))});
 $('u-copiar').disabled=!trazos.length;
}
function manzana(){
 const F=Math.max(1,Math.min(6,+$('u-filas').value||2)),N=Math.max(1,Math.min(40,+$('u-lotes').value||12));
 const q=corners.map(ll2m),lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 const at=(u,v)=>lerp(lerp(q[0],q[1],u),lerp(q[3],q[2],u),v);
 n++;let tot=0;
 for(let f=0;f<F;f++)for(let i=0;i<N;i++){
  const pts=[at(i/N,f/F),at((i+1)/N,f/F),at((i+1)/N,(f+1)/F),at(i/N,(f+1)/F)];
  let ar=0;for(let k=0;k<4;k++){const p=pts[k],o=pts[(k+1)%4];ar+=p[0]*o[1]-o[0]*p[1];}ar=Math.abs(ar/2);tot+=ar;
  trazos.push({type:'Feature',properties:{codigo:'T'+n+'-'+String(f*N+i+1).padStart(2,'0'),area_m2:Math.round(ar)},geometry:{type:'Polygon',coordinates:[[...pts,pts[0]].map(m2ll)]}});}
 corners=[];modo=false;$('u-mz').setAttribute('aria-pressed','false');map.getCanvas().style.cursor='';
 $('u-res').textContent='Manzana '+n+': '+(F*N)+' lotes de unos '+Math.round(tot/(F*N)).toLocaleString('es-CO')+' m². En total llevas '+trazos.length+' lotes trazados.';
 dibujar();
}
function mount(){
 if(map)return;
 map=new maplibregl.Map({container:'ubi-map',style:{version:8,sources:{sat:{type:'raster',tileSize:256,maxzoom:18,attribution:'Imágenes © Esri, Maxar, Earthstar Geographics',
  tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}']}},layers:[{id:'sat',type:'raster',source:'sat'}]},
  center:P.punto,zoom:16,maxZoom:20,attributionControl:{compact:true}});
 map.addControl(new maplibregl.NavigationControl(),'bottom-right');
 map.on('load',()=>{
  map.addSource('traz',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addSource('esq',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'traz-f',type:'fill',source:'traz',paint:{'fill-color':'#22a06b','fill-opacity':.45}});
  map.addLayer({id:'traz-l',type:'line',source:'traz',paint:{'line-color':'#fff','line-width':1.2}});
  map.addLayer({id:'esq',type:'circle',source:'esq',paint:{'circle-radius':7,'circle-color':'#f07a2a','circle-stroke-color':'#fff','circle-stroke-width':2}});
  ejemplo();
 });
 map.on('click',e=>{if(!modo)return;corners.push([e.lngLat.lng,e.lngLat.lat]);dibujar();
  $('u-res').textContent=corners.length<4?'Esquina '+corners.length+' de 4. Sigue en el mismo sentido.':'';if(corners.length===4)manzana();});
 $('u-file').addEventListener('change',e=>subir(e.target.files[0]));
 $('u-ejemplo').addEventListener('click',ejemplo);
 $('u-op').addEventListener('input',e=>{if(map.getLayer('img'))map.setPaintProperty('img','raster-opacity',+e.target.value);});
 $('u-mz').addEventListener('click',()=>{modo=!modo;corners=[];dibujar();$('u-mz').setAttribute('aria-pressed',String(modo));
  map.getCanvas().style.cursor=modo?'crosshair':'';$('u-res').textContent=modo?'Toca las 4 esquinas de una manzana sobre el plano, en orden.':'';});
 $('u-borrar').addEventListener('click',()=>{trazos=[];corners=[];n=0;dibujar();$('u-res').textContent='';});
 $('u-copiar').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(JSON.stringify({type:'FeatureCollection',features:trazos}));$('u-res').textContent='GeoJSON copiado: '+trazos.length+' lotes listos para cargar al proyecto.';}catch(e){$('u-res').textContent='El navegador no dejó copiar.';}});
}
window.UBICAR={mount,resize:()=>map&&map.resize()};
})();
