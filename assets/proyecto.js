/* Caso real: loteo Etapas 1 y 2 junto a la vía Carepa–Chigorodó (Urabá).
   Los polígonos se trazan en píxeles del plano (assets/plano-carepa.webp, 1280×575)
   y se llevan al mapa con una sola transformación: ancla, escala, rotación.
   Ajuste hecho a mano sobre el satélite: la vía oriental del plano sobre la vía
   destapada y la zona de retiro sobre el bosque del caño. Es aproximado. */
(function(){
const W=1280,H=575;
// píxel del plano (ax,ay) → punto del mapa (lng,lat); s = metros por píxel; rot en grados (antihorario)
const T={ax:1185,ay:428,lng:-76.71973,lat:7.727271,rot:-7.5,s:0.71};
const KX=111320*Math.cos(T.lat*Math.PI/180), KY=110574;
function px2ll(x,y,t){t=t||T;const r=t.rot*Math.PI/180,dx=(x-t.ax)*t.s,dy=-(y-t.ay)*t.s;
 return [t.lng+(dx*Math.cos(r)-dy*Math.sin(r))/KX, t.lat+(dx*Math.sin(r)+dy*Math.cos(r))/KY];}
const areaPx=p=>{let a=0;for(let i=0;i<p.length;i++){const q=p[(i+1)%p.length];a+=p[i][0]*q[1]-q[0]*p[i][1];}return Math.abs(a/2)*T.s*T.s;};
const ring=p=>[...p,p[0]].map(q=>px2ll(q[0],q[1]));
const cen=p=>{const n=p.length;return px2ll(p.reduce((a,q)=>a+q[0],0)/n,p.reduce((a,q)=>a+q[1],0)/n);};
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const r50=v=>Math.round(v/50000)*50000;

const lotes=[], manzanas=[], zonas=[];
function add(code,tipo,etapa,pts,extra){
 const area=Math.round(areaPx(pts));
 let p2;
 if(tipo==='urbano'){p2=(etapa===1?7.15e6:7.35e6)+(extra.esq?.45e6:0)+([11,17,19,25].includes(extra.mz)?.25e6:0)+rnd()*.2e6;p2=Math.min(8e6,p2);}
 else if(tipo==='campestre') p2=area*31000*(.97+rnd()*.06);
 else p2=area*21000*(.96+rnd()*.08);
 p2=r50(p2);
 lotes.push(Object.assign({code,tipo,etapa,area,p2,dueno:r50(p2/1.07),ring:ring(pts),c:cen(pts)},extra));
}

/* 28 manzanas en 4 filas × 7 columnas; la 18 es la cancha. 24 lotes cada una (2 hileras de 12). */
const COLS=[[140,282],[291,432],[440,581],[590,731],[740,879],[888,1029],[1037,1177]];
const ROWS=[[93,142],[151,198],[208,254],[263,310]];
let mz=0;
ROWS.forEach((ry,ri)=>COLS.forEach((cx,ci)=>{
 mz++;const etapa=ci<4?1:2, box=[[cx[0],ry[0]],[cx[1],ry[0]],[cx[1],ry[1]],[cx[0],ry[1]]];
 if(ri===2&&ci===3){zonas.push({nombre:'Cancha',ring:ring(box),c:cen(box)});return;}
 manzanas.push({mz,etapa,ring:ring(box),c:cen(box)});
 const w=(cx[1]-cx[0])/12, mid=(ry[0]+ry[1])/2;
 for(let r=0;r<2;r++)for(let i=0;i<12;i++){
  const x0=cx[0]+i*w,x1=x0+w,y0=r?mid:ry[0],y1=r?ry[1]:mid,n=r*12+i+1;
  add('M'+String(mz).padStart(2,'0')+'-'+String(n).padStart(2,'0'),'urbano',etapa,[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],{mz,n,esq:i===0||i===11});
 }
}));

/* Lotes campestres de 1.248 m² (39 × 32 m) */
const fila=(xs,y0,y1,ini)=>{for(let i=0;i<xs.length-1;i++){const n=ini+i;
 add('L-'+String(n).padStart(2,'0'),'campestre',xs[i]<585?1:2,[[xs[i],y0],[xs[i+1],y0],[xs[i+1],y1],[xs[i],y1]],{n});}};
fila([140,193,247,300,355,410,465,520,578],322,372,1);
fila([590,645,700,755,810,865,920,975,1030,1085,1140,1178],322,372,9);
fila([590,645,700,755,810,865,920,975,1030,1085,1140,1178],380,428,20);
[[93,145],[148,200],[205,312]].forEach((y,i)=>add('L-'+(31+i),'campestre',2,[[1178,y[0]],[1236,y[0]],[1236,y[1]],[1178,y[1]]],{n:31+i}));

/* Fincas hasta la zona de retiro del caño */
const fincas=(xs,top,bot,ini)=>{for(let i=0;i<xs.length-1;i++){const a=xs[i],b=xs[i+1],n=ini+i;
 add('B-'+String(n).padStart(2,'0'),'finca',a<585?1:2,[[a,top],[b,top],[b,bot[b]],[a,bot[a]]],{n});}};
fincas([140,200,248,310,370,410,460,520,578],380,{140:470,200:470,248:515,310:560,370:565,410:525,460:490,520:432,578:425},1);
fincas([590,705,765,815,860,920,975,1030,1090,1160],435,{590:478,705:482,765:525,815:550,860:556,920:536,975:516,1030:512,1090:515,1160:490},10);

const limite=ring([[132,86],[1240,86],[1240,318],[1182,430],[1160,495],[1060,548],[860,562],[705,486],[590,482],[578,428],[520,436],[370,570],[310,566],[248,518],[140,474],[132,320]]);
const retiro=[[140,474],[248,518],[310,566],[370,570],[520,436],[578,428],[590,482],[705,486],[860,562],[1060,548],[1160,495]].map(q=>px2ll(q[0],q[1]+14));

/* Estado inicial: las marcas de colores del plano de papel + ventas al azar (más avance en la etapa 1) */
const ini={'L-01':['separado','hor',0,20],'L-02':['separado','hor',1,9],'L-03':['vendido','alt',1],'B-01':['separado','and',0,30],
 'B-02':['vendido','alt',0],'B-03':['negociacion','alt',2,36],'L-30':['negociacion','ind',0,26],
 'M14-01':['separado','hor',0,14],'M14-13':['separado','hor',0,14],'M16-01':['separado','hor',1,40],'M16-13':['separado','hor',1,40],
 'M21-01':['separado','and',0,6],'M21-12':['separado','hor',0,22],'M21-24':['separado','hor',0,22],
 'M11-05':['separado','alt',0,31],'M11-06':['separado','alt',0,31],'M04-18':['negociacion','alt',2,44]};
const AGS=['alt','hor','and','ind'];
lotes.forEach(l=>{if(ini[l.code]||l.tipo!=='urbano')return;const r=rnd(),a=AGS[Math.floor(rnd()*4)],h=4+Math.floor(rnd()*44);
 const v=l.etapa===1?[.22,.30,.33]:[.08,.14,.16];
 if(r<v[0])ini[l.code]=['vendido',a,0];else if(r<v[1])ini[l.code]=['separado',a,0,h];else if(r<v[2])ini[l.code]=['negociacion',a,0,h];});

window.PROYECTO={
 nombre:'Loteo Etapas 1 y 2',lugar:'Vía Carepa–Chigorodó, Urabá',punto:[-76.7242435,7.7281295],
 plano:'assets/plano-carepa.webp',W,H,T,px2ll,lotes,manzanas,zonas,limite,retiro,ini,
 esquinas:[px2ll(0,0),px2ll(W,0),px2ll(W,H),px2ll(0,H)]
};
})();
