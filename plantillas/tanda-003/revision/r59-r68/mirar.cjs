// Saca fotogramas a tamano completo de cada plantilla, en varios momentos de la animacion.
// Usa el MISMO arranque que render.cjs (el vm con Path2D, el catalogo y el dibujante
// inyectados), asi que lo que sale aqui es lo que saldria en Cipher.
const fs=require('fs'),path=require('path'),vm=require('vm');
const {createCanvas,Image,GlobalFonts,Path2D}=require('@napi-rs/canvas');
let ICONOS={},dibujarIcono=null;
try{ICONOS=JSON.parse(fs.readFileSync(path.join(__dirname,'iconos.json'),'utf8'));dibujarIcono=require('./dibujar-icono.js').dibujarIcono;}catch(e){}
(async()=>{
 process.chdir(__dirname);
 const cfg=JSON.parse(fs.readFileSync(process.argv[2]));
 const salida=process.argv[3]||'hojas';
 const momentos=(process.argv[4]||'0.45,0.85').split(',').map(Number);
 for(const[f,fam]of[['Sans.otf','Sans'],['Sans-Bold.otf','Sans'],['Serif-Italic.otf','Editorial']])GlobalFonts.registerFromPath(path.join(__dirname,'fonts',f),fam);
 const canvas=createCanvas(1080,1920),ctx={console,Image,Path2D,ICONOS,dibujarIcono,document:{getElementById:()=>canvas,createElement:()=>createCanvas(1080,1920),fonts:{load:async()=>[]}}};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync('scene.js','utf8'),ctx);
 await ctx.ready;const meta=await ctx.configure(cfg);
 fs.mkdirSync(salida,{recursive:true});
 for(const q of meta.timeline)for(const m of momentos){
  ctx.renderAt(q.start+q.duration*m);
  fs.writeFileSync(path.join(salida,`${q.id}-${String(Math.round(m*100)).padStart(2,'0')}.jpg`),canvas.toBuffer('image/jpeg',0.94));
 }
 console.log('fotogramas:',meta.timeline.length*momentos.length,'->',salida);
})().catch(e=>{console.error(e);process.exitCode=1});
