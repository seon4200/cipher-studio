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
 assert.deepEqual(Object.values(p.scenes[0].trace).map(t=>t.redistributedFrames),[0,0,0]);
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
 assert.equal(cursor,707);assert.deepEqual(totals,{original:120,stock:233,visuals:354});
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
