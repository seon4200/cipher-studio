// Pasa una bandera SVG del mapamundi (OpenMoji, CC BY-SA 4.0: el video que la enseñe lleva su credito) a PNG con el
// Chromium de playwright que ya usa el mapamundi. Lo llama stock_detective.py la primera vez que hace falta cada una.
// Uso: node banderas_png.js <carpeta de salida> <codigo del pais> <carpeta del mapamundi>
const path = require('path'), fs = require('fs');
const [salida, pais, mapa] = process.argv.slice(2);
if (!salida || !/^[a-z]{2}(-[a-z0-9]+)?$/i.test(pais || '') || !mapa) { console.error('uso: <salida> <pais> <mapamundi>'); process.exit(2); }
const { chromium } = require(path.join(mapa, 'node_modules', 'playwright'));
(async () => {
  const svg = fs.readFileSync(path.join(mapa, 'banderas', pais.toLowerCase() + '.svg'), 'utf8');
  fs.mkdirSync(salida, { recursive: true });
  const nav = await chromium.launch();
  try {
    const pag = await nav.newPage({ viewport: { width: 400, height: 400 }, deviceScaleFactor: 1 });
    await pag.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg', '<svg width="400" height="400"')}</body></html>`);
    const el = await pag.$('svg');
    const tmp = path.join(salida, pais.toLowerCase() + '.png.tmp');
    await el.screenshot({ path: tmp, omitBackground: true, type: 'png' });
    fs.renameSync(tmp, path.join(salida, pais.toLowerCase() + '.png'));
  } finally { await nav.close(); }
})().catch(e => { console.error('FALLO', e.message); process.exit(1); });
