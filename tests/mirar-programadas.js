/**
 * MIRAR LO PROGRAMADO EN UNA PÁGINA · sólo lee, no borra ni publica.
 *
 *   npx electron tests/mirar-programadas.js "Desarrollo"
 *
 * Se ejecuta dentro de Electron a propósito: el token de cada Página está cifrado con el
 * cifrado de Windows (`safeStorage`) y SÓLO se puede abrir desde dentro de la app. Desde un
 * script de Node suelto no hay manera, y tampoco debería haberla.
 *
 * El token NO se imprime nunca.
 */
const { app, safeStorage } = require('electron');
const path = require('node:path');

const BUSCADO = (process.argv[2] || 'Desarrollo').toLowerCase();

// Lanzado suelto, Electron usaría `AppData\Roaming\Electron` y no encontraría nada. Se apunta
// a la carpeta de CIPHER, que es donde la app guarda las Páginas. Sólo se lee.
app.setName('cipher-studio');
app.setPath('userData', require('node:path').join(app.getPath('appData'), 'cipher-studio'));

app.whenReady().then(async () => {
  // Se descifra el mismo fichero que usa la app, con el mismo cifrado. No se importa la clase
  // porque el empaquetado no la exporta; el formato es el de `paginas-store.ts`: JSON cifrado
  // con `safeStorage`, versión 1.
  const fs = require('node:fs');
  const fichero = path.join(app.getPath('userData'), 'publicar', 'facebook.bin');
  if (!fs.existsSync(fichero)) { console.log('SIN_PAGINAS: no hay nada conectado en ' + fichero); app.exit(1); return; }
  if (!safeStorage.isEncryptionAvailable()) { console.log('SIN_CIFRADO: Windows no ofrece el cifrado.'); app.exit(1); return; }

  let registro;
  try {
    registro = JSON.parse(safeStorage.decryptString(fs.readFileSync(fichero)));
  } catch (e) {
    console.log('NO_SE_PUDO_DESCIFRAR: ' + (e && e.message));
    app.exit(1);
    return;
  }
  if (!registro || registro.version !== 1) { console.log('FORMATO_DESCONOCIDO'); app.exit(1); return; }

  const tokenDe = (id) => {
    const p = (registro.paginas || []).find((x) => x.id === id);
    return p ? p.token : null;
  };

  const paginas = registro.paginas || [];
  console.log('Páginas conectadas: ' + paginas.map((p) => p.nombre + ' (' + p.id + ')').join(' · '));

  // Por nombre o por identificador: hay Páginas con el nombre en caracteres de ancho completo
  // («Ｂｅｓｔ Ｍｏｍｅｎｔｓ»), que no casan con lo que uno teclea.
  const pagina = paginas.find((p) => p.id === BUSCADO || String(p.nombre || '').toLowerCase().includes(BUSCADO));
  if (!pagina) { console.log('NO_ENCONTRADA: ninguna Página contiene «' + BUSCADO + '»'); app.exit(1); return; }
  console.log('\nMirando: ' + pagina.nombre + ' (' + pagina.id + ')');

  const token = tokenDe(pagina.id);
  if (!token) { console.log('SIN_TOKEN para esa Página.'); app.exit(1); return; }

  const G = 'https://graph.facebook.com/v21.0';
  const pedir = async (ruta) => {
    const r = await fetch(G + ruta, { headers: { Authorization: 'Bearer ' + token } });
    return { http: r.status, j: await r.json().catch(() => null) };
  };

  // 1 · Lo que Facebook considera «publicaciones programadas»: lo que sale en el Planificador.
  const a = await pedir('/' + pagina.id + '/scheduled_posts?fields=id,message,scheduled_publish_time&limit=100');
  console.log('\n=== PUBLICACIONES PROGRAMADAS (las que salen en el Planificador) === HTTP ' + a.http);
  if (a.j && a.j.error) console.log('  ERROR: ' + a.j.error.message);
  else {
    const d = (a.j && a.j.data) || [];
    console.log('  ' + d.length + ' programada(s)');
    for (const x of d) {
      console.log('   ' + new Date(Number(x.scheduled_publish_time) * 1000).toLocaleString('es-ES', { timeZone: 'America/Bogota' })
        + '  ' + x.id + '  ' + String(x.message || '(sin texto)').replace(/\s+/g, ' ').slice(0, 46));
    }
  }

  // 2 · Las fotos sin publicar: lo que dejó el camino viejo, invisible en el Planificador.
  const b = await pedir('/' + pagina.id + '/promotable_posts?is_published=false&fields=id,scheduled_publish_time&limit=100');
  console.log('\n=== SIN PUBLICAR (lo que dejó el camino viejo) === HTTP ' + b.http);
  if (b.j && b.j.error) console.log('  ERROR: ' + b.j.error.message);
  else {
    const d = (b.j && b.j.data) || [];
    console.log('  ' + d.length + ' sin publicar');
    for (const x of d.slice(0, 40)) {
      console.log('   ' + (x.scheduled_publish_time
        ? new Date(Number(x.scheduled_publish_time) * 1000).toLocaleString('es-ES', { timeZone: 'America/Bogota' })
        : 'sin hora') + '  ' + x.id);
    }
  }

  console.log('\n(no se ha borrado ni publicado nada)');
  app.exit(0);
});
