/* Vistas (propuesta, stack, vendedor, ubicar), transiciones y contenido repetido. */
(function(){
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const vt=f=>(document.startViewTransition&&!reduce)?document.startViewTransition(f):(f(),null);
const fill=(sel,rows,fn)=>{const el=$(sel);if(el)el.innerHTML=rows.map(fn).join('');};

/* ---------- contenido ---------- */
const p1=146*48000,p2=Math.round(p1*1.07/50000)*50000,p3=Math.round(p2*1.03/50000)*50000;
const M=v=>'$ '+(v/1e6).toLocaleString('es-CO',{minimumFractionDigits:2,maximumFractionDigits:2})+' M';
fill('#p3',[['Precio 1 · dueño',p1,'var(--olive)','Lo recibe el promotor'],['Precio 2 · inmobiliaria',p2,'var(--sep)','+ '+M(p2-p1)+' margen'],['Precio 3 · vendedor',p3,'var(--acc)','+ '+M(p3-p2)+' sobreprecio']],
 ([n,v,c,t])=>`<div class="p3" tabindex="0"><span>${n}</span><div class="b" style="width:${(v/p3*100).toFixed(1)}%;background:${c}">${t}</div><span class="v">${M(v)}</span></div>`);

const MODS=[
 ['Mapa y lotes','El plano vivo sobre el satélite, con filtros, buscador y la ficha de cada lote.',['Colores por estado, actualizados para todos','Buscar «11-05» y volar al lote','Vista limpia para mostrarle al cliente']],
 ['Proyectos','El promotor crea el proyecto, sube su plano y define las reglas de venta.',['Carga de polígonos o foto del plano','Horas de separación y cupos por vendedor','Documentos: licencia, reglamento, tradición']],
 ['Inmobiliarias','Cada inmobiliaria tiene su espacio, su marca y sus políticas.',['Margen por proyecto o por lote','Comisión y descuento máximo de sus vendedores','Decide si muestra el contacto de su equipo']],
 ['Centro de proyectos','Una vitrina de proyectos a los que las inmobiliarias se suscriben para vender.',['La inmobiliaria pide afiliarse','El promotor aprueba y fija condiciones','Al aprobar, ya ve el plano y puede separar']],
 ['Equipo de ventas','Los vendedores se registran solos y piden unirse a una o varias inmobiliarias.',['Asesores de planta e independientes','Metas mensuales','Comisión individual si se pacta distinta']],
 ['Separaciones','El corazón del sistema: quién tiene cada lote y hasta cuándo.',['48 horas por defecto, con aviso antes de vencer','Lista de espera para los demás','Gana quien llegue primero, también sin señal']],
 ['Ventas y pagos','Del abono a la escritura, con soportes.',['Promesa de compraventa','Abonos, cuotas y saldo','Desistimientos y devoluciones']],
 ['Comisiones','Cuánto gana cada quien, desde que separa hasta que cobra.',['Proyectada, causada y pagada','Margen de la inmobiliaria y ganancia del vendedor','Liquidación por periodo']],
 ['Tableros','La semana del vendedor, el equipo de la inmobiliaria y el proyecto del promotor.',['Ranking de vendedores','Ritmo de ventas por etapa','Recaudo y cartera']],
];
fill('#mods',MODS,([t,d],i)=>`<button class="mod" data-i="${i}"><h3><small>${i+1}</small><span>${t}</span></h3><p>${d}</p></button>`);

fill('#steps',[['Disponible','Cualquier vendedor afiliado lo puede ofrecer y separar.','var(--disp)'],['Separado','48 h a nombre de un cliente. Vence solo si no avanza.','var(--sep)'],
 ['En negociación','Abono de separación registrado; se prepara la promesa.','var(--neg)'],['Promesa y pagos','Cuota inicial y cuotas; comisiones causadas.','#c2552f'],['Vendido','Escriturado. Precios congelados en la venta.','var(--ven)']],
 ([t,d,c])=>`<div class="step" style="background:${c}"><b>${t}</b><p>${d}</p></div>`);

const RULES=[['1','Antes de salir a campo, el vendedor abre la app con señal y queda al día.'],['2','Sin señal, ve una franja fija: «Plano guardado a las 10:42. Otros pueden estar separando ahora».'],
 ['3','Lo que separa sin conexión queda pendiente, con borde punteado.'],['4','Cuando vuelve la señal, gana quien llegó primero al servidor, no quien tocó primero la pantalla.'],
 ['5','Si perdió, ve quién se le adelantó y queda primero en la lista de espera.']];
fill('#rules',RULES,([k,t])=>`<div class="rule"><span class="k">${k}</span><p>${t}</p></div>`);

const T=[
 ['Personas y organizaciones',[['usuarios','Cualquier persona que entra.','documento, nombres, email, telefono, password_hash, estado'],['organizaciones','Promotores e inmobiliarias.','tipo, nit, razon_social, margen_valor, comision_vendedor_pct, descuento_max_pct, muestra_contacto'],['organizacion_miembros','Quién trabaja con quién y con qué rol.','organizacion_id, usuario_id, rol, comision_pct, meta_mensual']]],
 ['Proyectos y lotes',[['proyectos','El loteo y sus reglas.','promotor_id, centro_lat/lng, limite_geojson, ortofoto_url, horas_separacion'],['lotes','Cada polígono con su precio 1.','codigo, area_m2, geometria (GeoJSON), precio_dueno, estado, version'],['proyecto_afiliaciones','Inmobiliaria suscrita a un proyecto.','proyecto_id, inmobiliaria_id, estado, margen_tipo, margen_valor'],['precios_inmobiliaria','Precio 2 cuando difiere del margen.','lote_id, inmobiliaria_id, precio'],['precios_vendedor','Precio 3 de cada vendedor.','lote_id, vendedor_id, precio, motivo, valido_hasta'],['lote_precio_dueno_historial','Cambios del precio 1.','lote_id, precio, usuario_id']]],
 ['Ventas',[['clientes','Privados de cada inmobiliaria.','inmobiliaria_id, nombre, documento, telefono, acepta_datos_en, uuid'],['separaciones','Quién tiene el lote y hasta cuándo.','uuid, lote_id, vendedor_id, vence_en, estado, origen'],['lista_espera','Interesados en un lote separado.','lote_id, inmobiliaria_id, vendedor_id, estado'],['ventas','Los tres precios congelados.','precio_dueno, precio_inmobiliaria, precio_final, forma_pago, estado'],['pagos','Abonos con soporte.','venta_id, concepto, valor, fecha, verificado_por'],['comisiones','Una fila por beneficiario.','beneficiario, concepto, base, porcentaje, valor, estado'],['documentos','Licencias, planos, promesas.','entidad, entidad_id, tipo, url, disponible_offline']]],
 ['Sincronización y trazabilidad',[['eventos','Bitácora y cursor de cambios.','seq, proyecto_id, entidad, accion, datos (JSON), visibilidad'],['dispositivos','Cada teléfono y su último cursor.','id (uuid), usuario_id, ultimo_seq'],['operaciones_sync','Lo que llegó de la cola offline.','uuid, tipo, payload, resultado, detalle'],['sesiones','Tokens por dispositivo.','token_hash, usuario_id, expira_en']]],
 ['Negocio de la plataforma',[['planes','Qué se cobra y a quién.','dirigido_a, cobro, valor, limites'],['suscripciones','Plan activo de cada cliente.','plan_id, organizacion_id, proyecto_id, estado']]],
];
fill('#tables',T,([g,ts])=>`<div class="grp">${g}</div><div class="tables">${ts.map(([n,d,c])=>`<div class="tb"><h3>${n}</h3><p>${d}</p><code>${c}</code></div>`).join('')}</div>`);
fill('#cap',[['Hosting compartido','1 GB, 20 a 30 procesos',600,'300 a 600'],['VPS 2 GB','2 vCPU, 20 procesos PHP',2000,'1.500 a 3.000'],['VPS 4 GB','4 vCPU, 40 procesos PHP',6000,'4.000 a 8.000'],['VPS 8 GB','4 a 8 vCPU',12000,'10.000 a 15.000']],
 ([t,s,v,l])=>`<div class="crow"><div class="t"><b>${t}</b><span>${s}</span></div><div class="cbar"><div style="width:${Math.max(34,v/12000*100)}%">${l}</div></div></div>`);
fill('#rank',[['Laura Gómez',41.2],['Andrés Ruiz',31.8],['Camila Ortiz',24.7],['Julián Mesa',16.5]],
 ([n,v])=>`<div class="rk"><span>${n}</span><div class="bb"><div style="width:${v/41.2*100}%"></div></div><b>$ ${v.toLocaleString('es-CO')} M</b></div>`);

/* cifras del caso real */
if(window.PROYECTO){const L=PROYECTO.lotes,c=t=>L.filter(l=>l.tipo===t).length;
 $$('[data-n]').forEach(e=>{const k=e.dataset.n;e.textContent=(k==='total'?L.length:c(k)).toLocaleString('es-CO');});}

/* ---------- módulos: elemento compartido + desenfoque ---------- */
const dlg=$('#modal');
function abrir(btn){
 const i=+btn.dataset.i,[t,d,li]=MODS[i],h=btn.querySelector('span'),dh=dlg.querySelector('h3');
 const put=()=>{dh.textContent=t;dlg.querySelector('p').textContent=d;
  dlg.querySelector('ul').innerHTML=li.map(x=>'<li>'+x+'</li>').join('');dlg.hidden=false;document.body.classList.add('locked');};
 dlg._from=btn;
 if(document.startViewTransition&&!reduce){h.style.viewTransitionName='modulo-titulo';
  document.startViewTransition(()=>{h.style.viewTransitionName='';put();dh.style.viewTransitionName='modulo-titulo';})
   .finished.finally(()=>{dh.style.viewTransitionName='';dlg.querySelector('button').focus();});}
 else{put();dlg.querySelector('button').focus();}
}
function cerrar(){if(dlg.hidden)return;const from=dlg._from,dh=dlg.querySelector('h3');
 const go=()=>{dlg.hidden=true;document.body.classList.remove('locked');};
 if(document.startViewTransition&&!reduce&&from){const t=from.querySelector('span');dh.style.viewTransitionName='modulo-titulo';
  document.startViewTransition(()=>{dh.style.viewTransitionName='';go();t.style.viewTransitionName='modulo-titulo';}).finished.finally(()=>{t.style.viewTransitionName='';from.focus();});}
 else{go();if(from)from.focus();}}
$('#mods').addEventListener('click',e=>{const b=e.target.closest('.mod');if(b)abrir(b);});
dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.closest('button'))cerrar();});
addEventListener('keydown',e=>{if(e.key==='Escape')cerrar();});

/* ---------- vistas con fundido cruzado ---------- */
const views=$$('[data-view]');let cur=null;const mounted={};
const viewOf=h=>{const el=h&&document.getElementById(h);const v=el&&el.closest('[data-view]');return v?v.dataset.view:'propuesta';};
function show(h,anim){
 const v=viewOf(h),changed=v!==cur;
 const apply=()=>{
  views.forEach(x=>x.hidden=x.dataset.view!==v);
  document.documentElement.dataset.vista=v;
  $$('[data-tab]').forEach(a=>a.setAttribute('aria-current',a.dataset.tab===v?'page':'false'));
  if(v==='vendedor'&&!mounted.v&&window.MAPA){mounted.v=1;MAPA.mountFull($('#vv-root'));}
  if(v==='ubicar'&&!mounted.u&&window.UBICAR){mounted.u=1;UBICAR.mount();}
  if(changed)window.dispatchEvent(new CustomEvent('vista',{detail:v}));
  cur=v;
  const el=h&&document.getElementById(h);
  if(el&&!el.hasAttribute('data-view'))el.scrollIntoView();else if(changed)scrollTo(0,0);
  if(v==='ubicar'&&window.UBICAR)setTimeout(UBICAR.resize,30);
 };
 if(anim&&cur&&changed)vt(apply);else apply();
}
addEventListener('hashchange',()=>show(location.hash.slice(1),true));
if(window.MAPA)MAPA.mountEmbed($('#demo .shell'));
show(location.hash.slice(1),false);
})();
