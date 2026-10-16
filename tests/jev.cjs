const {test,before,after}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs/promises');const path=require('node:path');const os=require('node:os');const crypto=require('node:crypto');
let root,JevClient,candidate;
before(async()=>{root=await fs.mkdtemp(path.join(os.tmpdir(),'cipher-jev-contract-'));
require('esbuild').buildSync({entryPoints:[path.join(__dirname,'../src/main/visuals/jev.ts')],bundle:true,platform:'node',format:'cjs',outfile:path.join(root,'jev.cjs')});
({JevClient}=require(path.join(root,'jev.cjs')));const file=path.join(root,'image.png');await fs.writeFile(file,'test-image');
candidate={id:'local-image',kind:'image',description:'Una idea',tags:['idea'],available:true,compatible:true,renderStatus:'image-hash-verified',file,sha256:crypto.createHash('sha256').update('test-image').digest('hex')};
});
after(async()=>{await fs.rm(root,{recursive:true,force:true})});
const scene={id:'s',visualIntent:'idea',requirements:['idea']};
const payload=(choice='local-image')=>({model:'jev-version-test',answers:{selection:{type:'choice',choice,confidence:0.8,probabilities:{'local-image':0.8,'__none_adequate__':0.2}}},usage:{input_tokens:20,output_tokens:1}});
test('missing protected key never calls network',async()=>{let calls=0;const client=new JevClient(async()=>null,async()=>{calls++;throw Error()});await assert.rejects(client.models(),{code:'JEV_KEY_REQUIRED'});assert.equal(calls,0)});
test('request uses fixed official endpoint, typed choices and metadata without local paths',async()=>{
let request;const client=new JevClient(async()=>'synthetic-test-only',async(url,options)=>{request={url,options};return new Response(JSON.stringify(payload()),{headers:{'x-request-id':'fixture-request'}})});
const r=await client.select(scene,[candidate],'jev-latest');assert.equal(request.url,'https://api.typesafe.ai/v1/systemone');assert.equal(request.options.redirect,'error');
const body=JSON.parse(request.options.body);assert.equal(body.questions.selection.type,'choice');assert.ok(body.questions.selection.criteria.__none_adequate__);assert.equal(request.options.body.includes(candidate.file),false);
assert.equal(r.candidate.id,candidate.id);assert.equal(r.confidence,0.8);assert.equal(r.providerRequestId,'fixture-request');assert.equal(r.actualModel,'jev-version-test');
});
test('none adequate remains a valid unfilled selection',async()=>{const client=new JevClient(async()=>'synthetic-test-only',async()=>new Response(JSON.stringify(payload('__none_adequate__'))));assert.equal((await client.select(scene,[candidate],'jev-latest')).candidate,null)});
test('unknown choice, bad probabilities, missing usage and malformed JSON fail closed',async()=>{
const unknown=payload('invented');const bad=payload();bad.answers.selection.probabilities['local-image']=9;const missing=payload();delete missing.usage;
for(const body of [JSON.stringify(unknown),JSON.stringify(bad),JSON.stringify(missing),'not-json']){
const client=new JevClient(async()=>'synthetic-test-only',async()=>new Response(body));await assert.rejects(client.select(scene,[candidate],'jev-latest'),{code:'JEV_RESPONSE_INVALID'});
}});
test('auth and network failures never expose bodies or secrets',async()=>{
const client=new JevClient(async()=>'synthetic-test-only',async()=>new Response('body-must-not-leak',{status:401}));
await assert.rejects(client.models(),e=>e.code==='JEV_AUTH'&&!e.message.includes('body-must-not-leak'));
const network=new JevClient(async()=>'synthetic-test-only',async()=>{throw Error('secret-must-not-leak')});
await assert.rejects(network.models(),e=>e.code==='JEV_NETWORK'&&!e.message.includes('secret-must-not-leak'));
});
test('models are discovered from the authenticated catalog',async()=>{const client=new JevClient(async()=>'synthetic-test-only',async()=>new Response(JSON.stringify({models:[{name:'jev-latest'}]})));assert.deepEqual(await client.models(),['jev-latest'])});
