'use strict';
// FUERA LOS BANCOS DE PAGO: su vista previa es la foto con la marca de agua encima.
// MEDIDO el 04-11-2026: la estatua de Sun Tzu del video final lleva «dreamstime» en el centro.
// Se fija que la busqueda web los descarte, sin tocar a las fuentes gratuitas.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let temp, F;
before(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-bancos-'));
  require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/main/visuals/fuentes-imagen.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(temp, 'f.cjs') });
  F = require(path.join(temp, 'f.cjs'));
});
after(async () => { await fs.rm(temp, { recursive: true, force: true }); });

test('reconoce los bancos de pago, también desde sus servidores de imágenes', () => {
  for (const u of ['https://www.dreamstime.com/sun-tzu-stone-statue', 'https://thumbs.dreamstime.com/b/x.jpg',
    'https://www.shutterstock.com/image-photo/businessman', 'https://media.istockphoto.com/id/1.jpg',
    'https://as1.ftcdn.net/v2/jpg/0.jpg', 'https://www.photos.com/featured/nietzsche', 'https://static.vecteezy.com/a.jpg'])
    assert.equal(F.esBancoDePago(u), true, u);
});

test('deja pasar las fuentes gratuitas y las páginas corrientes', () => {
  for (const u of ['https://commons.wikimedia.org/w/index.php?curid=95963', 'https://www.pexels.com/photo/1/',
    'https://pixabay.com/photos/x', 'https://www.britannica.com/biography/Sun-Tzu', 'https://www.ebay.com/itm/1',
    'https://notdreamstime.com/a', undefined, 'no es una url'])
    assert.equal(F.esBancoDePago(u), false, String(u));
});

test('la búsqueda web descarta los resultados de bancos de pago y avisa', async () => {
  const previa = process.env.SERPER_API_KEY;
  process.env.SERPER_API_KEY = 'prueba';
  const avisos = [];
  const respuesta = { images: [
    { imageUrl: 'https://thumbs.dreamstime.com/b/suntzu.jpg', link: 'https://www.dreamstime.com/sun-tzu', title: 'Sun Tzu Stone Statue' },
    { imageUrl: 'https://upload.wikimedia.org/a.jpg', link: 'https://commons.wikimedia.org/wiki/File:A.jpg', title: 'Sun Tzu' },
  ] };
  try {
    const r = await F.buscarWeb('Sun Tzu statue', { fetcher: async () => ({ ok: true, json: async () => respuesta }),
      alProgreso: m => avisos.push(m) });
    assert.equal(r.length, 1);
    assert.match(r[0].pagina, /wikimedia/);
    assert.ok(avisos.some(a => /bancos de pago/.test(a)), 'tiene que avisar: ' + avisos.join(' | '));
  } finally { if (previa === undefined) delete process.env.SERPER_API_KEY; else process.env.SERPER_API_KEY = previa; }
});
