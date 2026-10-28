const fs=require('fs'),path=require('path'),vm=require('vm'),os=require('os'),{spawn}=require('child_process'),{once}=require('events');
const {createCanvas,Image,GlobalFonts,Path2D}=require('@napi-rs/canvas');
// Iconos: catalogo local (lucide, ISC) y el dibujante. Si faltan, el motor no dibuja iconos y
// cada plantilla pinta su geometria de siempre; por eso se cargan sin tumbar el render.
let ICONOS={},dibujarIcono=null;
try{ICONOS=JSON.parse(fs.readFileSync(path.join(__dirname,'iconos.json'),'utf8'));dibujarIcono=require('./dibujar-icono.js').dibujarIcono;}catch(e){}
(async()=>{
 process.chdir(__dirname);const began=performance.now();const cfg=JSON.parse(fs.readFileSync(process.argv[2]||'config-marca-blanca.json'));const mode=process.argv[3]||'preview';
 for(const[f,fam]of[['Sans.otf','Sans'],['Sans-Bold.otf','Sans'],['Serif-Italic.otf','Editorial']])GlobalFonts.registerFromPath(path.join(__dirname,'fonts',f),fam);
 const canvas=createCanvas(1080,1920),ctx={console,Image,Path2D,ICONOS,dibujarIcono,document:{getElementById:()=>canvas,createElement:()=>createCanvas(1080,1920),fonts:{load:async()=>[]}}};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync('scene.js','utf8'),ctx);await ctx.ready;const meta=await ctx.configure(cfg);
 const stem=path.basename(process.argv[2]||'config-marca-blanca.json','.json');
 if(mode==='preview'){
  const out=path.join('review',stem);fs.mkdirSync(out,{recursive:true});
  for(const q of meta.timeline){ctx.renderAt(q.start+q.duration*.78);const small=createCanvas(360,640);small.getContext('2d').drawImage(canvas,0,0,360,640);fs.writeFileSync(path.join(out,q.id+'.jpg'),small.toBuffer('image/jpeg'));}
  console.log(JSON.stringify({config:stem,scenes:meta.timeline.length,seconds:(performance.now()-began)/1000}));return;
 }
 const dest=path.resolve(process.argv[4]||'muestra-marca-blanca.mp4'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cipher-whitelabel-')),video=path.join(tmp,'complete.mp4');
 const ff=spawn('ffmpeg',['-v','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size','1080x1920','-framerate','30','-i','pipe:0','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',video],{stdio:['pipe','inherit','inherit']});let error;ff.stdin.on('error',e=>error=e);const ended=new Promise((res,rej)=>ff.once('close',n=>n===0?res():rej(Error('ffmpeg '+n))));
 for(let i=0;i<meta.frames;i++){if(error)throw error;ctx.renderAt(i/30);if(!ff.stdin.write(canvas.data()))await once(ff.stdin,'drain');}ff.stdin.end();await ended;
 fs.writeFileSync(dest,fs.readFileSync(video));fs.rmSync(tmp,{recursive:true});fs.writeFileSync(dest+'.report.json',JSON.stringify({frames:meta.frames,duration:meta.duration,width:1080,height:1920,fps:30,scenes:meta.timeline.map(x=>x.id),seconds:(performance.now()-began)/1000},null,2));console.log('SAVED',dest);
})().catch(e=>{console.error(e);process.exitCode=1});
