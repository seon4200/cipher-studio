/**
 * MIRAR LAS ÚLTIMAS PUBLICACIONES YA PUBLICADAS de una Página · sólo lee.
 *
 *   npx electron tests/mirar-publicadas.js "Desarrollo"
 *
 * Dice QUÉ clase de publicación es cada una (foto, enlace, estado…), su enlace para abrirla, y
 * si el permiso lo permite, cuánta gente la ha visto. Lo que NO puede decir es qué hará el
 * algoritmo: eso no lo sabe nadie de antemano.
 *
 * Va dentro de Electron porque el token está cifrado con el cifrado de Windows. No se imprime.
 */
const { app, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const BUSCADO = (process.argv[2] || 'Desarrollo').toLowerCase();
app.setName('cipher-studio');
app.setPath('userData', path.join(app.getPath('appData'), 'cipher-studio'));

app.whenReady().then(async () => {
  const fichero = path.join(app.getPath('userData'), 'publicar', 'facebook.bin');
  if (!fs.existsSync(fichero) || !safeStorage.isEncryptionAvailable()) { console.log('SIN_PAGINAS'); app.exit(1); return; }
  let registro;
  try { registro = JSON.parse(safeStorage.decryptString(fs.readFileSync(fichero))); }
  catch (e) { console.log('NO_SE_PUDO_DESCIFRAR: ' + (e && e.message)); app.exit(1); return; }

  const pagina = (registro.paginas || []).find(
    (p) => p.id === BUSCADO || String(p.nombre || '').toLowerCase().includes(BUSCADO));
  if (!pagina) { console.log('NO_ENCONTRADA'); app.exit(1); return; }
  const token = pagina.token;
  console.log('Página: ' + pagina.nombre + ' (' + pagina.id + ')\n');

  const G = 'https://graph.facebook.com/v21.0';
  const pedir = async (ruta) => {
    const r = await fetch(G + ruta, { headers: { Authorization: 'Bearer ' + token } });
    return { http: r.status, j: await r.json().catch(() => null) };
  };

  const campos = 'id,created_time,message,status_type,permalink_url,is_published,attachments{media_type,type}';
  const a = await pedir('/' + pagina.id + '/published_posts?fields=' + campos + '&limit=5');
  if (a.j && a.j.error) { console.log('ERROR: ' + a.j.error.message); app.exit(1); return; }
  const posts = (a.j && a.j.data) || [];
  console.log('=== LAS ' + posts.length + ' ÚLTIMAS YA PUBLICADAS ===');

  for (const p of posts) {
    const att = p.attachments && p.attachments.data && p.attachments.data[0];
    console.log('\n' + new Date(p.created_time).toLocaleString('es-ES', { timeZone: 'America/Bogota' }));
    console.log('  texto     : ' + String(p.message || '(sin texto)').replace(/\s+/g, ' ').slice(0, 70));
    console.log('  clase     : ' + (p.status_type || '?') + (att ? '  ·  adjunto: ' + (att.media_type || att.type) : ''));
    console.log('  publicada : ' + (p.is_published === false ? 'NO' : 'sí'));
    console.log('  enlace    : ' + (p.permalink_url || '(sin enlace)'));

    // El alcance, si el permiso llega. Si no, se dice en vez de callarlo.
    const m = await pedir('/' + p.id + '/insights?metric=post_impressions,post_impressions_unique,post_engaged_users,post_clicks');
    if (m.j && m.j.error) {
      console.log('  alcance   : no se puede leer (' + m.j.error.message.slice(0, 70) + ')');
    } else {
      const d = (m.j && m.j.data) || [];
      if (!d.length) console.log('  alcance   : sin datos todavía (recién publicada)');
      for (const x of d) {
        const v = x.values && x.values[0] && x.values[0].value;
        console.log('  ' + String(x.name).padEnd(24) + (v === undefined ? '-' : v));
      }
    }
  }
  console.log('\n(no se ha publicado, borrado ni cambiado nada)');
  app.exit(0);
});
