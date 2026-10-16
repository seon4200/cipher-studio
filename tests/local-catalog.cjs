const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
let root,catalog;
before(async()=>{
 root=await fs.mkdtemp(path.join(os.tmpdir(),'cipher-catalog-'));
 require('esbuild').buildSync({entryPoints:[path.join(__dirname,'../src/main/visuals/local-catalog.ts')],bundle:true,platform:'node',format:'cjs',outfile:path.join(root,'catalog.cjs')});
 catalog=require(path.join(root,'catalog.cjs'));
});
after(async()=>{await fs.rm(root,{recursive:true,force:true})});
test('shortlist uses local meaning and stable IDs, with no invented fallback',()=>{
 const data=Array.from({length:20},(_,i)=>({id:'image-'+i,kind:'image',description:'crecimiento semilla',tags:['agua'],available:true,compatible:true}));
 assert.equal(catalog.shortlistLocalCandidates(data,'semilla agua').length,8);
 assert.deepEqual(catalog.shortlistLocalCandidates(data,'avion'),[]);
});
test('none is accepted; unknown IDs and invalid confidence are rejected',async()=>{
 assert.equal(await catalog.validateLocalChoice([],{candidateId:null}),null);
 await assert.rejects(catalog.validateLocalChoice([],{candidateId:'invented'}));
 await assert.rejects(catalog.validateLocalChoice([],{candidateId:null,confidence:2}));
});
test('chosen file is checked again immediately before acceptance',async()=>{
 const file=path.join(root,'asset.png');await fs.writeFile(file,'local-test-fixture');
 const candidate={id:'asset',file,available:true,compatible:true,sha256:crypto.createHash('sha256').update('local-test-fixture').digest('hex')};
 assert.equal((await catalog.validateLocalChoice([candidate],{candidateId:'asset',confidence:0.7})).id,'asset');
 await fs.writeFile(file,'changed');await assert.rejects(catalog.validateLocalChoice([candidate],{candidateId:'asset'}));
 await fs.unlink(file);await assert.rejects(catalog.validateLocalChoice([candidate],{candidateId:'asset'}));
});
