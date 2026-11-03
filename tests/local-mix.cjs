const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
let temp,planLocalMix;
before(async()=>{
 temp=await fs.mkdtemp(path.join(os.tmpdir(),'cipher-local-mix-'));
 require('esbuild').buildSync({entryPoints:[path.join(__dirname,'../src/shared/local-mix.ts')],bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'mix.cjs')});
 ({planLocalMix}=require(path.join(temp,'mix.cjs')));
});
after(async()=>{await fs.rm(temp,{recursive:true,force:true})});
const scene=(frames=3000)=>[{id:'s1',startFrame:0,frames}];
const resolver=(capacities,calls=[])=>async(s,source)=>{
 calls.push(source);
 return [{id:source+'-asset',validated:true,compatible:true,capacityFrames:capacities[source]||0}];
};
test('reject totals below/above 100 and invalid numbers before querying',async()=>{
 for(const mix of [{original:0,stock:30,visuals:60},{original:10,stock:40,visuals:60},{original:-1,stock:1,visuals:100},{original:NaN,stock:0,visuals:100}]){
  const calls=[];
  await assert.rejects(planLocalMix(scene(),mix,resolver({},calls)));
  assert.deepEqual(calls,[]);
 }
});
test('required 100 seconds: 30 stock, 70 visuals, zero original; stock queried first',async()=>{
 const calls=[];
 const p=await planLocalMix(scene(),{original:0,stock:40,visuals:60},resolver({stock:900,visuals:3000,original:3000},calls));
 assert.deepEqual(calls,['stock','visuals']);
 const t=p.scenes[0].trace;
 assert.equal(t.stock.usedFrames,900);assert.equal(t.visuals.usedFrames,2100);
 assert.equal(t.visuals.initialFrames,1800);assert.equal(t.visuals.redistributedFrames,300);
 assert.equal(t.original.usedFrames,0);assert.equal(p.pendingFrames,0);
});
test('sufficient stock preserves all initial quotas',async()=>{
 const p=await planLocalMix(scene(),{original:20,stock:40,visuals:40},resolver({stock:3000,original:3000,visuals:3000}));
 assert.ok(Object.values(p.scenes[0].trace).every(t=>t.redistributedFrames===0),'no se redistribuye nada');
 assert.equal(p.scenes[0].trace.stock.usedFrames,1200);assert.equal(p.pendingFrames,0);
});
test('stock shortage distributes among positive compatible alternatives by weight',async()=>{
 const p=await planLocalMix(scene(),{original:20,stock:40,visuals:40},resolver({stock:300,original:3000,visuals:3000}));
 assert.equal(p.scenes[0].trace.original.usedFrames,900);
 assert.equal(p.scenes[0].trace.visuals.usedFrames,1800);
});
test('capacity exhaustion redistributes remaining shortage, without reducing original quotas',async()=>{
 const p=await planLocalMix(scene(),{original:20,stock:40,visuals:40},resolver({original:650,visuals:3000}));
 assert.equal(p.scenes[0].trace.original.usedFrames,650);
 assert.equal(p.scenes[0].trace.visuals.usedFrames,2350);assert.equal(p.pendingFrames,0);
});
test('insufficient compatible resources report exact pending duration',async()=>{
 const p=await planLocalMix(scene(),{original:0,stock:40,visuals:60},resolver({stock:900,visuals:1900}));
 assert.equal(p.pendingFrames,200);
 assert.equal(p.scenes[0].placements.reduce((n,x)=>n+x.frames,0),2800);
});
test('invalid, incompatible and duplicate candidates are not capacity',async()=>{
 const p=await planLocalMix(scene(450),{original:0,stock:0,visuals:100},async()=>[
 {id:'bad',validated:false,compatible:true,capacityFrames:450},
 {id:'wrong',validated:true,compatible:false,capacityFrames:450},
 {id:'good',validated:true,compatible:true,capacityFrames:100},
 {id:'good',validated:true,compatible:true,capacityFrames:100}]);
 assert.equal(p.pendingFrames,350);assert.deepEqual(p.scenes[0].trace.visuals.resourceIds,['good']);
});
test('15 seconds visuals only; never query excluded sources; save and read plan unchanged',async()=>{
 const calls=[];
 const p=await planLocalMix(scene(450),{original:0,stock:0,visuals:100},resolver({visuals:450},calls));
 assert.deepEqual(calls,['visuals']);assert.equal(p.pendingFrames,0);
 const file=path.join(temp,'project.json');
 await fs.writeFile(file,JSON.stringify({sourceMix:p.mix,localMixPlan:p}));
 assert.deepEqual(JSON.parse(await fs.readFile(file,'utf8')),{sourceMix:p.mix,localMixPlan:p});
});
test('small uneven scenes maintain global quotas and contiguous placements without rounding gaps',async()=>{
 const scenes=Array.from({length:101},(_,i)=>({id:'s'+i,startFrame:i*7,frames:7}));
 const p=await planLocalMix(scenes,{original:17,stock:33,visuals:50},resolver({original:707,stock:707,visuals:707}));
 assert.equal(p.pendingFrames,0);
 const totals={original:0,stock:0,visuals:0};
 let cursor=0;
 for(const s of p.scenes)for(const x of s.placements){assert.equal(x.startFrame,cursor);cursor+=x.frames;totals[x.source]+=x.frames}
 assert.equal(cursor,707);
 // LAS CUOTAS SE MANTIENEN, PERO YA NO AL CUADRO EXACTO, y es deliberado.
 //
 // El planificador asigna la escena ENTERA a una fuente cuando repartirla dejaria un trozo
 // por debajo de dos segundos. Con escenas de 7 cuadros -- 0,23s, que es este fixture -- eso
 // significa que cada escena va completa a una fuente, y 17/33/50 no se puede repartir exacto
 // en granos de 7. Antes salia {120,233,354} troceando; ahora sale {119,231,357}.
 //
 // Se exige que el desvio no pase del tamaño de una escena por fuente, que es el minimo
 // inevitable con asignacion entera, y lo que de verdad importa: contiguidad y total exacto.
 const esperado={original:120,stock:233,visuals:354};
 for(const k of Object.keys(esperado))
  assert.ok(Math.abs(totals[k]-esperado[k])<=7,
   `${k}: ${totals[k]} se aleja mas de una escena de ${esperado[k]}`);
 assert.equal(totals.original+totals.stock+totals.visuals,707);
 // Y NINGUN TROZO DIMINUTO salvo que la escena entera lo sea: es el motivo del cambio.
 for(const sc of p.scenes)for(const x of sc.placements)
  assert.ok(x.frames>=Math.min(60,sc.frames),
   `placement de ${x.frames} cuadros en una escena de ${sc.frames}`);
});
test('reject scene gaps, overlaps and duplicate IDs',async()=>{
 for(const scenes of [[{id:'s',startFrame:1,frames:30}],[{id:'s',startFrame:0,frames:30},{id:'s',startFrame:30,frames:30}],[{id:'s',startFrame:0,frames:30},{id:'b',startFrame:29,frames:30}]]){
 await assert.rejects(planLocalMix(scenes,{original:0,stock:0,visuals:100},resolver({visuals:450})));
 }
});

test('finite stock is not reused in later scenes; exhausted candidate does not hide the next one',async()=>{
 const scenes=[{id:'a',startFrame:0,frames:1500},{id:'b',startFrame:1500,frames:1500}];
 const p=await planLocalMix(scenes,{original:0,stock:40,visuals:60},async(s,source)=>source==='stock'
 ? [{id:'stock1',validated:true,compatible:true,capacityFrames:600},{id:'stock2',validated:true,compatible:true,capacityFrames:300}]
 : [{id:'visual',validated:true,compatible:true,capacityFrames:s.frames,reusable:true}]);
 assert.equal(p.scenes.reduce((n,s)=>n+s.trace.stock.usedFrames,0),900);
 assert.equal(p.scenes.reduce((n,s)=>n+s.trace.visuals.usedFrames,0),2100);
 assert.equal(p.pendingFrames,0);
});

// ── UNA FUENTE ESCASA TIENE QUE LLEGAR A SU CUOTA ─────────────────────────────────────────
//
// Medido en un video real de 49 escenas con stock solo en 18 de ellas (38,7 % del video) y una
// mezcla pedida de 27/31/42: salio 10,6 % de stock. El planificador descontaba la cuota por lo
// ASIGNADO -- el 65 % de la del stock se gasto en escenas donde no habia ni un clip --, y las
// primeras escenas con stock se las llevaba Visuales, que en ese momento tenia mas cuota.
// Con el arreglo, la misma disponibilidad da ~26 %.
test('una fuente escasa se queda con cada escena donde hay material y llega a su cuota', async () => {
  // Diez escenas de 150 cuadros. Stock solo en las CINCO ULTIMAS; visuales en todas.
  const escenas = Array.from({ length: 10 }, (_, i) => ({ id: 'e' + i, startFrame: i * 150, frames: 150 }));
  const resolve = async (s, source) => {
    const i = Number(s.id.slice(1));
    if (source === 'stock') return i >= 5 ? [{ id: 'stk' + i, validated: true, compatible: true, capacityFrames: 150 }] : [];
    return [{ id: source + i, validated: true, compatible: true, capacityFrames: 150 }];
  };
  const p = await planLocalMix(escenas, { original: 0, stock: 50, visuals: 50 }, resolve);
  const usado = { stock: 0, visuals: 0 };
  for (const sc of p.scenes) for (const x of sc.placements) usado[x.source] += x.frames;
  assert.equal(p.pendingFrames, 0);
  // La cuota de stock son 750 cuadros y hay material justo para eso: tiene que llegar al 100 %.
  // Con el planificador anterior las primeras escenas con stock se las llevaba Visuales.
  assert.equal(usado.stock, 750, 'el stock debe ocupar las cinco escenas donde existe');
  assert.equal(usado.visuals, 750);
  // Y entero: ninguna escena de stock se parte en dos trozos.
  for (const sc of p.scenes.slice(5)) assert.equal(sc.placements.length, 1);
});

test('la cuota que una fuente no pudo dar en una escena queda para la siguiente donde si tenga', async () => {
  // Stock solo en la ULTIMA escena; la cuota del 40 % no se pierde por no haberlo en las demas.
  const escenas = Array.from({ length: 5 }, (_, i) => ({ id: 'e' + i, startFrame: i * 100, frames: 100 }));
  const resolve = async (s, source) => {
    if (source === 'stock') return s.id === 'e4' ? [{ id: 'stk', validated: true, compatible: true, capacityFrames: 100 }] : [];
    return [{ id: source + s.id, validated: true, compatible: true, capacityFrames: 100 }];
  };
  const p = await planLocalMix(escenas, { original: 0, stock: 40, visuals: 60 }, resolve);
  const stock = p.scenes.reduce((n, sc) => n + sc.placements.filter(x => x.source === 'stock').reduce((m, x) => m + x.frames, 0), 0);
  assert.equal(p.pendingFrames, 0);
  assert.equal(stock, 100, 'su unica escena con material va entera a stock: es todo lo que puede dar');
});

// ── UNA ESCENA LARGA SE REPARTE EN PLANOS, NO SE DA ENTERA ───────────────────────────────────
//
// MEDIDO en un montaje real de John (35 escenas, mezcla 25/45/30): 17 de 35 trozos pasaban de
// 3,5 s -- había de 4, 5, 6 y 8 -- y `rachas del mismo recurso: 0` confirmó que no eran planos
// repetidos sino trozos LARGOS que `mix-project.ts` corta en la pista. En sus palabras: "muestra
// 6 u 8 segundos seguidos de un mismo vídeo y la regla no se respeta".

test('una escena de 8 s se reparte en planos que no pasan del techo', async () => {
  const p = await planLocalMix([{ id: 'larga', startFrame: 0, frames: 240 }],
    { original: 25, stock: 45, visuals: 30 }, resolver({ original: 240, stock: 240, visuals: 240 }));
  const tr = p.scenes[0].placements;
  assert.ok(tr.length >= 2, 'ocho segundos no pueden ser un solo plano: ' + JSON.stringify(tr.map(x => x.frames)));
  for (const x of tr) {
    assert.ok(x.frames <= 105, 'un plano de ' + (x.frames / 30).toFixed(1) + ' s pasa del techo de 3,5 s');
    assert.ok(x.frames >= 60, 'un plano de ' + (x.frames / 30).toFixed(1) + ' s no llega al mínimo de 2 s');
  }
  assert.equal(tr.reduce((n, x) => n + x.frames, 0), 240, 'la escena tiene que quedar cubierta entera');
});

test('los planos de una escena NO se agrupan por fuente: se intercalan', async () => {
  // Con una mezcla muy cargada, el stock se lleva DOS de los tres planos. Si fueran seguidos
  // volverían a ser el mismo vídeo corriendo cinco segundos, que es lo que esto viene a romper.
  const p = await planLocalMix([{ id: 'larga', startFrame: 0, frames: 270 }],
    { original: 5, stock: 90, visuals: 5 }, resolver({ original: 270, stock: 270, visuals: 270 }));
  const fuentes = p.scenes[0].placements.map(x => x.source);
  assert.ok(fuentes.length >= 3, 'nueve segundos dan para tres planos: ' + fuentes.join(' '));
  assert.ok(fuentes.filter(f => f === 'stock').length >= 2,
    'con 90 % de stock debería llevarse más de un plano: ' + fuentes.join(' '));
  assert.ok(new Set(fuentes).size >= 2, 'ninguna fuente puede llevarse TODOS los planos: ' + fuentes.join(' '));
  for (let i = 1; i < fuentes.length; i++)
    assert.notEqual(fuentes[i], fuentes[i - 1],
      'dos planos seguidos de ' + fuentes[i] + ': ' + fuentes.join(' '));
});

test('una escena corta sigue yendo entera a una fuente', async () => {
  // Repartir tres segundos dejaría esquirlas que no se leen: es la regla que NO se toca.
  const p = await planLocalMix([{ id: 'corta', startFrame: 0, frames: 90 }],
    { original: 25, stock: 45, visuals: 30 }, resolver({ original: 90, stock: 90, visuals: 90 }));
  assert.equal(p.scenes[0].placements.length, 1, 'tres segundos no se parten');
});

test('el reparto en planos NO hunde la cuota de una fuente escasa', async () => {
  // Es la diferencia entre repartir por CUOTA y repartir a partes iguales: medido, las partes
  // iguales bajaban el stock del 41% al 30% con un 45% pedido, porque solo tiene material en
  // 16 de 35 escenas y necesita quedarse la mayor parte de aquellas donde lo hay.
  const escenas = Array.from({ length: 10 }, (_, i) => ({ id: 's' + i, startFrame: i * 240, frames: 240 }));
  const p = await planLocalMix(escenas, { original: 20, stock: 60, visuals: 20 },
    async (s, source) => [{ id: source + '-' + s.id, validated: true, compatible: true, capacityFrames: 240 }]);
  const total = {};
  for (const sc of p.scenes) for (const x of sc.placements) total[x.source] = (total[x.source] || 0) + x.frames;
  const suma = Object.values(total).reduce((a, b) => a + b, 0);
  const pct = Math.round(total.stock * 100 / suma);
  assert.ok(pct >= 50, 'el stock pidió 60 % y se quedó en ' + pct + '%: el reparto en planos no puede hundirlo');
});

// ── Y SIN RACHAS DE LA MISMA FUENTE ──────────────────────────────────────────────────────────
//
// MEDIDO en el mismo montaje: rachas de hasta CUATRO escenas seguidas de la misma fuente y solo
// 21 cambios en 34 transiciones. La elección por urgencia no miraba qué se usó en la anterior.
test('con material parejo, las escenas enteras alternan de fuente', async () => {
  // Con una fuente dominante (50 %) la urgencia la hace ganar una y otra vez: sin penalizar el
  // repetir salen cuatro y cinco escenas seguidas del mismo color, que es lo que John veía.
  const escenas = Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, startFrame: i * 90, frames: 90 }));
  const p = await planLocalMix(escenas, { original: 50, stock: 25, visuals: 25 },
    async (s, source) => [{ id: source + '-' + s.id, validated: true, compatible: true, capacityFrames: 90 }]);
  const fuentes = p.scenes.map(sc => sc.placements[0].source);
  let racha = 1, peor = 1;
  for (let i = 1; i < fuentes.length; i++) { racha = fuentes[i] === fuentes[i - 1] ? racha + 1 : 1; peor = Math.max(peor, racha); }
  assert.ok(peor <= 3, 'racha de ' + peor + ' escenas seguidas de la misma fuente: ' + fuentes.join(' '));
  // Y la fuente dominante sigue llevándose su parte: la variedad no puede costar la mezcla.
  const suyas = fuentes.filter(f => f === 'original').length;
  assert.ok(suyas >= 4, 'el 50 % pedido se quedó en ' + suyas + ' de 12 escenas');
});

// ── LA REGLA DE VARIEDAD: TOPE DE RACHA CON CUPO PROPORCIONAL ──────────────────────────────
//
// `PENALIZA_REPETIR` (un 10 % menos de urgencia al repetir) no bastaba: medido en el montaje de
// 37 escenas de John salían rachas de cinco, y las 15 repeticiones tenían otra fuente con
// material para la escena entera. Estos tres cubren las tres piezas del arreglo.

test('la fuente que domina NO encadena escenas cuando otra puede cubrirlas', async () => {
  // EL CASO REAL, reproducido: el stock tiene material solo al principio -- se lleva esas y
  // queda fuera --, y a partir de ahi compiten original y visuales. Visuales gana por urgencia
  // una y otra vez, y `PENALIZA_REPETIR` (un 10 %) no le quita el turno: MEDIDO sin el tope, con
  // este mismo reparto salen SIETE escenas seguidas de visuales. Con el tope, dos.
  //
  // Las seis primeras son de stock y asi deben quedarse: el stock va apurado -- 30 % pedido y
  // material en 6 de 24 escenas -- y quitarle una es quitarle cuota que no recupera. El tope
  // solo aparta a quien NO va apurada, que es el punto.
  const escenas = Array.from({ length: 24 }, (_, i) => ({ id: 's' + i, startFrame: i * 90, frames: 90 }));
  const p = await planLocalMix(escenas, { original: 20, stock: 30, visuals: 50 },
    async (s, source) => Number(s.id.slice(1)) >= 6 && source === 'stock' ? []
      : [{ id: source + '-' + s.id, validated: true, compatible: true, capacityFrames: 90 }]);
  const fuentes = p.scenes.map(sc => sc.placements[0].source);
  const rachaDe = f => {
    let n = 0, peor = 0;
    for (const x of fuentes) { n = x === f ? n + 1 : 0; peor = Math.max(peor, n); }
    return peor;
  };
  // Visuales pide 50 % de tres fuentes: su cupo es dos (ceil(0.5 x 3) = 2), no siete.
  assert.ok(rachaDe('visuals') <= 2,
    'visuales encadenó ' + rachaDe('visuals') + ' escenas: ' + fuentes.join(' '));
  // Y el stock escaso conserva las suyas: la variedad no se paga con la mezcla.
  assert.equal(fuentes.filter(f => f === 'stock').length, 6, fuentes.join(' '));
  assert.equal(p.pendingFrames, 0);
});

test('a una fuente que pide mucho se le reparte su cupo, o lo acumula en un bloque al final', async () => {
  // POR QUE EL CUPO ES PROPORCIONAL Y NO UNO FIJO: con dos fuentes vivas, alternar de una en una
  // da la mitad a cada una. Una que pide el 80 % NO PUEDE alternar -- no hay escenas --, asi que
  // negarle el turno no le quita cuota: se la APLAZA, y la cuota aplazada vuelve de golpe al
  // final. MEDIDO con este mismo reparto: con cupo fijo de uno salen doce escenas de stock
  // seguidas al final; con el cupo proporcional (ceil(0,8 x 2) = 2), ocho.
  const escenas = Array.from({ length: 20 }, (_, i) => ({ id: 's' + i, startFrame: i * 90, frames: 90 }));
  const p = await planLocalMix(escenas, { original: 0, stock: 80, visuals: 20 },
    async (s, source) => [{ id: source + '-' + s.id, validated: true, compatible: true, capacityFrames: 90 }]);
  const fuentes = p.scenes.map(sc => sc.placements[0].source);
  let racha = 1, peor = 1;
  for (let i = 1; i < fuentes.length; i++) { racha = fuentes[i] === fuentes[i - 1] ? racha + 1 : 1; peor = Math.max(peor, racha); }
  assert.ok(peor <= 10, 'el stock se apelotono en ' + peor + ' escenas seguidas: ' + fuentes.join(' '));
  // Y su 80 % sigue intacto: esto reparte el cupo, no lo recorta.
  assert.equal(fuentes.filter(f => f === 'stock').length, 16, fuentes.join(' '));
  assert.equal(p.pendingFrames, 0);
});

test('la racha se mide por el ULTIMO plano en pantalla, no por quien se llevo mas cuadros', async () => {
  // Con la escena repartida en planos intercalados las dos cosas difieren: en un visuales-stock
  // la que mas cuadros tiene es visuales, pero lo que encadena bloques EN PANTALLA es el ultimo
  // plano de esta escena contra el primero de la siguiente, que ahi es stock.
  //
  // Escenas de 7 s -- se parten en dos planos -- y mezcla repartida: MEDIDO, mirando el ultimo
  // plano no queda NI UN par de planos pegados en todo el montaje; mirando quien se llevo mas
  // cuadros quedan tres.
  const escenas = Array.from({ length: 14 }, (_, i) => ({ id: 's' + i, startFrame: i * 210, frames: 210 }));
  const p = await planLocalMix(escenas, { original: 34, stock: 33, visuals: 33 },
    async (s, source) => [
      { id: source + '-a-' + s.id, validated: true, compatible: true, capacityFrames: 210 },
      { id: source + '-b-' + s.id, validated: true, compatible: true, capacityFrames: 210 }]);
  const planos = [];
  for (const sc of p.scenes) for (const x of sc.placements) planos.push(x.source);
  const pegados = planos.filter((x, i) => i > 0 && x === planos[i - 1]).length;
  assert.equal(pegados, 0, pegados + ' planos pegados de la misma fuente: ' + planos.join(' '));
  assert.equal(p.pendingFrames, 0);
});

// ── UNA ESCENA LARGA SE PARTE AUNQUE SOLO HAYA UNA FUENTE, SI HAY DOS CLIPS ────────────────────
//
// El reparto en planos necesitaba DOS FUENTES, y hay dos casos normales en que no las hay: que
// solo una tenga material, o que la que gana vaya apurada. Entonces la escena iba entera a un
// único recurso. MEDIDO en el montaje del 23-10-2026: las escenas 8 (5,2 s), 9 (5,4 s) y 15
// (6,1 s) tenían DOS clips de stock cada una y usaron UNO -- 16,7 s de los 40,9 s que pasaban del
// techo, con el segundo clip ya descargado en disco.

test('con DOS clips y una sola fuente, la escena larga se parte en dos planos distintos', async () => {
  // Seis segundos, stock al 100 % -- ninguna otra fuente con la que repartir -- y dos clips.
  const escenas = [{ id: 's0', startFrame: 0, frames: 180 }];
  const p = await planLocalMix(escenas, { original: 0, stock: 100, visuals: 0 },
    async (s, source) => source !== 'stock' ? [] : [
      { id: 'clip-a', validated: true, compatible: true, capacityFrames: 180 },
      { id: 'clip-b', validated: true, compatible: true, capacityFrames: 180 }]);
  const planos = p.scenes[0].placements;
  assert.equal(planos.length, 2, 'se montó en ' + planos.length + ' plano(s): ' +
    JSON.stringify(planos.map(x => [x.source, x.frames])));
  assert.ok(planos.every(x => x.frames <= 105), 'algún plano pasa del techo de 3,5 s: ' +
    planos.map(x => (x.frames / 30).toFixed(1) + 's').join(' + '));
  // Y son clips DISTINTOS: dos trozos del mismo serían el mismo vídeo corriendo, que es lo que
  // esto viene a evitar.
  assert.notEqual(planos[0].resourceId, planos[1].resourceId,
    'los dos planos salieron del mismo clip: ' + planos[0].resourceId);
  assert.equal(p.pendingFrames, 0);
});

test('con UN solo clip no se parte: dos trozos del mismo vídeo no son variedad', async () => {
  const escenas = [{ id: 's0', startFrame: 0, frames: 180 }];
  const p = await planLocalMix(escenas, { original: 0, stock: 100, visuals: 0 },
    async (s, source) => source !== 'stock' ? [] :
      [{ id: 'clip-unico', validated: true, compatible: true, capacityFrames: 180 }]);
  assert.equal(p.scenes[0].placements.length, 1, 'partió una escena que solo tenía un clip');
  assert.equal(p.pendingFrames, 0);
});

test('partir en planos de la misma fuente NO mueve la mezcla', async () => {
  // Es la razón de que esto sea gratis: los planos son de la misma fuente, así que el reparto
  // final es idéntico al que salía sin partir.
  const escenas = Array.from({ length: 10 }, (_, i) => ({ id: 's' + i, startFrame: i * 180, frames: 180 }));
  const dos = async (s, source) => [
    { id: source + '-a-' + s.id, validated: true, compatible: true, capacityFrames: 180 },
    { id: source + '-b-' + s.id, validated: true, compatible: true, capacityFrames: 180 }];
  const p = await planLocalMix(escenas, { original: 20, stock: 50, visuals: 30 }, dos);
  const total = {};
  for (const sc of p.scenes) for (const x of sc.placements) total[x.source] = (total[x.source] || 0) + x.frames;
  const suma = Object.values(total).reduce((a, b) => a + b, 0);
  for (const [fuente, pedido] of [['original', 20], ['stock', 50], ['visuals', 30]]) {
    const real = Math.round((total[fuente] || 0) * 100 / suma);
    assert.ok(Math.abs(real - pedido) <= 2, fuente + ' salió al ' + real + '% y se pidió ' + pedido + '%');
  }
  assert.equal(p.pendingFrames, 0);
});

test('un clip que no cubre su trozo no cuenta como segundo plano', async () => {
  // Partir una escena de 6 s en dos pide que CADA clip aguante 3 s. Un recurso de un segundo no
  // sirve para eso: contarlo dejaría el segundo plano a medias, con un hueco al final.
  const escenas = [{ id: 's0', startFrame: 0, frames: 180 }];
  const p = await planLocalMix(escenas, { original: 0, stock: 100, visuals: 0 },
    async (s, source) => source !== 'stock' ? [] : [
      { id: 'clip-largo', validated: true, compatible: true, capacityFrames: 180 },
      { id: 'clip-corto', validated: true, compatible: true, capacityFrames: 30 }]);
  assert.equal(p.scenes[0].placements.length, 1,
    'partió contando un clip de 1 s para un trozo de 3 s: ' +
    JSON.stringify(p.scenes[0].placements.map(x => [x.resourceId, x.frames])));
  assert.equal(p.pendingFrames, 0);
});

// ── LOS CUADROS DE UNA ESCENA: UN SOLO CÁLCULO PARA TODOS ──────────────────────────────────────
//
// El montaje redondeaba cada extremo y restaba; el pase de stock restaba en segundos y redondeaba
// la resta. `round(a) - round(b)` no es `round(a - b)`, así que el clip salía a veces un cuadro
// más corto que la escena -- y por UN cuadro perdía la escena completa, porque el reparto deja
// fuera a quien no la cubre entera. MEDIDO sobre los segmentos de dos montajes reales: discrepaban
// en 8 de 30 escenas y en 2 de 21.

test('los cuadros de una escena: se redondea cada extremo y se resta, nunca al contrario', async () => {
  const { cuadrosDeEscena } = require(path.join(temp, 'mix.cjs'));
  // Los cuatro casos REALES del montaje del 22-10-2026, con los segundos que los produjeron.
  // Restar en segundos daba 86, 88, 61 y 50; el montaje esperaba 87, 87, 62 y 51.
  const casos = [
    { start: 20.56, siguiente: 23.46, montaje: 87 },
    { start: 45.58, siguiente: 48.48, montaje: 87 },
    { start: 60.22, siguiente: 62.28, montaje: 62 },
    { start: 74.94, siguiente: 76.64, montaje: 51 },
  ];
  for (const c of casos) {
    const segmentos = [{ start: c.start }, { start: c.siguiente }];
    const { primerCuadro, cuadros } = cuadrosDeEscena(segmentos, 0);
    assert.equal(primerCuadro, Math.round(c.start * 30));
    assert.equal(cuadros, Math.round(c.siguiente * 30) - Math.round(c.start * 30),
      'no coincide con el cálculo del montaje');
    // Y la prueba de que importa: la resta en segundos da otro número.
    const enSegundos = Math.round((c.siguiente - c.start) * 30);
    if (enSegundos !== cuadros)
      assert.notEqual(cuadros, enSegundos, 'este caso es justo de los que discrepan');
  }
});

test('la última escena conserva su propio final; ninguna baja de un cuadro', async () => {
  const { cuadrosDeEscena } = require(path.join(temp, 'mix.cjs'));
  const segmentos = [{ start: 0, end: 2 }, { start: 2, end: 3.5 }];
  // La última no tiene siguiente: se estira hasta su `end`.
  assert.equal(cuadrosDeEscena(segmentos, 1).cuadros, Math.round(3.5 * 30) - Math.round(2 * 30));
  // Y un segmento de duración cero sigue dando un cuadro, no cero.
  assert.equal(cuadrosDeEscena([{ start: 5, end: 5 }], 0).cuadros, 1);
});

test('las escenas salen CONTIGUAS: el final de una es el principio de la siguiente', async () => {
  // Es la razón de que el redondeo vaya así. Si no cuadran, `planLocalMix` rechaza el montaje.
  const { cuadrosDeEscena } = require(path.join(temp, 'mix.cjs'));
  const segmentos = [{ start: 0 }, { start: 1.37 }, { start: 2.68 }, { start: 4.03 }, { start: 5.11, end: 7.29 }];
  let cursor = 0;
  for (let i = 0; i < segmentos.length; i++) {
    const { primerCuadro, cuadros } = cuadrosDeEscena(segmentos, i);
    assert.equal(primerCuadro, cursor, 'hueco o solape en la escena ' + i);
    cursor += cuadros;
  }
});

// ── NUNCA DOS VECES EL MISMO CLIP EN UNA ESCENA ──────────────────────────────────────────────
//
// Las tres de abajo defienden el arreglo del 02-11-2026. El reparto entre VARIAS fuentes contaba
// los planos que podía dar cada una en CUADROS, y un recurso reutilizable -- una plantilla, un
// clip de Motion -- declara capacidad para la escena entera: decía "tres planos" donde había UN
// clip, y el bucle que coloca volvía a poner el mismo. En el vídeo real, escenas 7 y 8:
//
//     R27 -> stock -> R27 -> M06        M14 -> stock -> M14 -> R76
//
// La prueba vieja "con UN solo clip no se parte" no lo pillaba: usa `stock: 100`, y con una sola
// fuente viva se va por el reparto de una fuente, que sí tenía el guardarraíl.

/** Un recurso por fuente, del tamaño de la escena. Las plantillas y Motion son reutilizables. */
const unoPorFuente = async (s, source) => [{ id: source + '-' + s.id, validated: true,
  compatible: true, capacityFrames: s.frames, reusable: source !== 'stock' }];

test('con un clip por fuente, una escena larga no repite ningún recurso', async () => {
  // 11 s con la mezcla de John: antes salían 4 planos y uno era repetido.
  const p = await planLocalMix([{ id: '7', startFrame: 0, frames: 330 }],
    { original: 0, stock: 32, visuals: 34, motion: 34 }, unoPorFuente);
  const puestos = p.scenes[0].placements.map(x => x.resourceId);
  assert.equal(new Set(puestos).size, puestos.length,
    'un recurso sale dos veces en la misma escena: ' + puestos.join(' '));
  assert.ok(puestos.length >= 3, 'once segundos siguen dando para tres planos: ' + puestos.join(' '));
  assert.equal(p.pendingFrames, 0);
});

test('con clips distintos para todos los planos, se cortan todos', async () => {
  // La escena 2 del mismo vídeo: el stock traía DOS clips, y sus cuatro planos salieron de cuatro
  // recursos distintos. El arreglo no debe recortarle nada a una escena que sí tiene material.
  const dosDeStock = async (s, source) => source === 'stock'
    ? [{ id: 'st-a', validated: true, compatible: true, capacityFrames: s.frames },
       { id: 'st-b', validated: true, compatible: true, capacityFrames: s.frames }]
    : [{ id: source + '-uno', validated: true, compatible: true, capacityFrames: s.frames, reusable: true }];
  const p = await planLocalMix([{ id: '2', startFrame: 0, frames: 360 }],
    { original: 0, stock: 32, visuals: 34, motion: 34 }, dosDeStock);
  assert.ok(p.scenes[0].placements.length >= 4,
    'doce segundos con cuatro clips distintos dan cuatro planos: ' + p.scenes[0].placements.length);
  assert.equal(p.pendingFrames, 0);
});

test('recortar planos para no repetir NO mueve la mezcla', async () => {
  // Es la condición que hace barato el arreglo. Con escenas de duración variada -- lo que entrega
  // una transcripción real -- la cuota pendiente arrastra la diferencia a la escena siguiente.
  const dur = [240, 330, 450, 180, 270, 360, 210, 300, 390, 150, 420, 240];
  const escenas = dur.map((frames, i) => ({ id: 's' + i,
    startFrame: dur.slice(0, i).reduce((a, b) => a + b, 0), frames }));
  for (const mix of [{ original: 0, stock: 32, visuals: 34, motion: 34 },
                     { original: 40, stock: 60, visuals: 0, motion: 0 }]) {
    const p = await planLocalMix(escenas, mix, unoPorFuente);
    const total = {};
    for (const s of p.scenes) for (const x of s.placements)
      total[x.source] = (total[x.source] || 0) + x.frames;
    const suma = Object.values(total).reduce((a, b) => a + b, 0);
    for (const [fuente, pedido] of Object.entries(mix)) {
      if (!pedido) continue;
      const real = (total[fuente] || 0) * 100 / suma;
      assert.ok(Math.abs(real - pedido) <= 3,
        fuente + ' salió al ' + real.toFixed(0) + ' % y se pidió ' + pedido + ' %');
    }
    assert.equal(p.pendingFrames, 0);
  }
});
