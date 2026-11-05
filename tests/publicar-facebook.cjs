/**
 * APARTADO PUBLICAR · la lectura de la cuenta y el almacén cifrado de las Páginas.
 *
 *   node --test tests/publicar-facebook.cjs
 *   npm run test:publicar
 *
 * No toca la red ni Facebook: el módulo recibe el `fetcher` por parámetro, igual que
 * `src/main/youtube.ts`, así que aquí se le pasa uno falso. El almacén recibe un cifrado de
 * juguete (un XOR) en lugar del safeStorage de Electron, que no existe fuera de la app.
 *
 * La prueba que más importa es «el token no aparece en el fichero»: es la que demuestra que
 * lo que se escribe en disco está cifrado de verdad y no solo envuelto.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmps = [];
const tmp = (p) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); tmps.push(d); return d; };
process.on('exit', () => { for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} } });

const dir = tmp('publicar-');
const compilar = (relativo, nombre) => {
  require('esbuild').buildSync({
    entryPoints: [path.resolve(__dirname, '..', relativo)],
    bundle: true, platform: 'node', format: 'cjs',
    outfile: path.join(dir, nombre), external: ['electron'],
  });
  return require(path.join(dir, nombre));
};

const FB = compilar('src/main/publicar/facebook.ts', 'fb.cjs');
const ST = compilar('src/main/publicar/paginas-store.ts', 'store.cjs');

const TOKEN = 'EAABsbCS1iHgBA' + 'x'.repeat(60);

/* ───────────────────────── el fetcher falso ───────────────────────── */

/** Guarda lo que se le pide y devuelve lo que le digas. */
function fetcherFalso (rutas) {
  const llamadas = [];
  const f = async (url, opciones) => {
    llamadas.push({ url: String(url), cabeceras: (opciones && opciones.headers) || {} });
    for (const [trozo, cuerpo] of Object.entries(rutas)) {
      if (String(url).includes(trozo)) {
        return { ok: true, status: 200, json: async () => cuerpo };
      }
    }
    return { ok: false, status: 404, json: async () => ({ error: { code: 803, message: 'ruta no prevista en el test' } }) };
  };
  f.llamadas = llamadas;
  return f;
}

const PERMISOS_OK = {
  data: [
    { permission: 'pages_show_list', status: 'granted' },
    { permission: 'pages_manage_posts', status: 'granted' },
    { permission: 'pages_read_engagement', status: 'granted' },
    { permission: 'publish_video', status: 'granted' },
    { permission: 'pages_messaging', status: 'declined' },
  ],
};

const TRES_PAGINAS = {
  data: [
    { id: '101', name: 'Página Uno', access_token: 'tok-uno', tasks: ['CREATE_CONTENT', 'MANAGE'] },
    { id: '202', name: 'Página Dos', access_token: 'tok-dos', tasks: ['CREATE_CONTENT'] },
    { id: '303', name: 'Página Tres', access_token: 'tok-tres', tasks: ['ANALYZE'] },
  ],
};

/* ───────────────────────── limpiarToken ───────────────────────── */

test('limpiarToken acepta un token normal y le quita los espacios de los bordes', () => {
  assert.equal(FB.limpiarToken('  ' + TOKEN + '  '), TOKEN);
});

test('limpiarToken rechaza lo que no es un token', () => {
  for (const malo of ['', '   ', null, undefined, 42, 'con espacio enmedio', TOKEN + '\n' + TOKEN, 'x'.repeat(5000)]) {
    assert.throws(() => FB.limpiarToken(malo), /ErrorPublicar|token/i, 'debería rechazar: ' + String(malo).slice(0, 20));
  }
});

test('limpiarToken marca el código TOKEN_MAL_FORMADO', () => {
  try { FB.limpiarToken('pegado con saltos\r\n'); assert.fail('no lanzó'); }
  catch (e) { assert.equal(e.codigo, 'TOKEN_MAL_FORMADO'); }
});

/* ───────────────────────── leerCuenta ───────────────────────── */

test('leerCuenta devuelve los permisos concedidos y las Páginas con su token', async () => {
  const f = fetcherFalso({ '/me/permissions': PERMISOS_OK, '/me/accounts': TRES_PAGINAS });
  const lectura = await FB.leerCuenta({ userToken: TOKEN, fetcher: f });

  assert.deepEqual(lectura.permisos.sort(),
    ['pages_manage_posts', 'pages_read_engagement', 'pages_show_list', 'publish_video']);
  assert.equal(lectura.paginas.length, 3);
  assert.equal(lectura.paginas[0].nombre, 'Página Uno');
  assert.equal(lectura.paginas[0].token, 'tok-uno');
  assert.deepEqual(lectura.paginas[2].tareas, ['ANALYZE']);
});

test('un permiso declinado NO cuenta como concedido', async () => {
  const f = fetcherFalso({ '/me/permissions': PERMISOS_OK, '/me/accounts': TRES_PAGINAS });
  const lectura = await FB.leerCuenta({ userToken: TOKEN, fetcher: f });
  assert.ok(!lectura.permisos.includes('pages_messaging'));
});

test('el token viaja en la cabecera Authorization y NUNCA en la URL', async () => {
  const f = fetcherFalso({ '/me/permissions': PERMISOS_OK, '/me/accounts': TRES_PAGINAS });
  await FB.leerCuenta({ userToken: TOKEN, fetcher: f });

  assert.ok(f.llamadas.length >= 2, 'debería haber llamado dos veces');
  for (const llamada of f.llamadas) {
    assert.equal(llamada.cabeceras.Authorization, 'Bearer ' + TOKEN);
    assert.ok(!llamada.url.includes(TOKEN), 'el token se colvó en la URL: ' + llamada.url);
    assert.ok(!llamada.url.includes('access_token='), 'la URL lleva access_token=: ' + llamada.url);
  }
});

test('si faltan permisos imprescindibles, lo dice y nombra los que faltan', async () => {
  const flojos = { data: [{ permission: 'pages_show_list', status: 'granted' }] };
  const f = fetcherFalso({ '/me/permissions': flojos, '/me/accounts': TRES_PAGINAS });
  try {
    await FB.leerCuenta({ userToken: TOKEN, fetcher: f });
    assert.fail('no lanzó');
  } catch (e) {
    assert.equal(e.codigo, 'FALTAN_PERMISOS');
    assert.match(e.message, /pages_manage_posts/);
  }
});

test('si no hay permisos suficientes no se llega ni a pedir las Páginas', async () => {
  const flojos = { data: [] };
  const f = fetcherFalso({ '/me/permissions': flojos, '/me/accounts': TRES_PAGINAS });
  await assert.rejects(() => FB.leerCuenta({ userToken: TOKEN, fetcher: f }));
  assert.ok(!f.llamadas.some(l => l.url.includes('/me/accounts')), 'no debería haber pedido las Páginas');
});

test('una cuenta sin Páginas da SIN_PAGINAS y lo explica', async () => {
  const f = fetcherFalso({ '/me/permissions': PERMISOS_OK, '/me/accounts': { data: [] } });
  try {
    await FB.leerCuenta({ userToken: TOKEN, fetcher: f });
    assert.fail('no lanzó');
  } catch (e) {
    assert.equal(e.codigo, 'SIN_PAGINAS');
    assert.match(e.message, /Páginas/);
  }
});

test('una Página sin token se informa, NO se descarta en silencio', async () => {
  const mezcla = {
    data: [
      { id: '101', name: 'Con llave', access_token: 'tok-uno', tasks: ['CREATE_CONTENT'] },
      { id: '202', name: 'Sin llave', tasks: ['CREATE_CONTENT'] },
      { id: '303', name: 'Llave vacía', access_token: '', tasks: ['CREATE_CONTENT'] },
    ],
  };
  const f = fetcherFalso({ '/me/permissions': PERMISOS_OK, '/me/accounts': mezcla });
  const lectura = await FB.leerCuenta({ userToken: TOKEN, fetcher: f });

  assert.deepEqual(lectura.paginas.map(p => p.id), ['101'], 'solo la que trae llave se puede usar');
  assert.deepEqual(lectura.sinToken, ['Sin llave', 'Llave vacía'], 'las otras dos deben quedar nombradas');
});

test('cuando todas traen token, sinToken va vacío', async () => {
  const f = fetcherFalso({ '/me/permissions': PERMISOS_OK, '/me/accounts': TRES_PAGINAS });
  const lectura = await FB.leerCuenta({ userToken: TOKEN, fetcher: f });
  assert.deepEqual(lectura.sinToken, []);
});

test('si NINGUNA Página trae token, el error las nombra y dice qué hacer', async () => {
  const ninguna = { data: [{ id: '202', name: 'Sin llave', tasks: ['CREATE_CONTENT'] }] };
  const f = fetcherFalso({ '/me/permissions': PERMISOS_OK, '/me/accounts': ninguna });
  try {
    await FB.leerCuenta({ userToken: TOKEN, fetcher: f });
    assert.fail('no lanzó');
  } catch (e) {
    assert.equal(e.codigo, 'SIN_PAGINAS');
    assert.match(e.message, /Sin llave/, 'debe nombrar la Página');
    assert.match(e.message, /business_management/, 'debe decir cómo arreglarlo');
  }
});

test('publicar se mide con pages_manage_posts, ya no con publish_video', () => {
  assert.equal(FB.PERMISO_PUBLICAR, 'pages_manage_posts');
  assert.equal(FB.PERMISO_VIDEO, undefined, 'publish_video ya no debe existir en el modulo');
});

test('el error 190 pide reconectar', async () => {
  const f = fetcherFalso({ '/me/permissions': { error: { code: 190, message: 'Session has expired' } } });
  try {
    await FB.leerCuenta({ userToken: TOKEN, fetcher: f });
    assert.fail('no lanzó');
  } catch (e) {
    assert.equal(e.codigo, 'TOKEN_INVALIDO');
    assert.equal(e.reconectar, true);
  }
});

test('el límite de llamadas se distingue de un token malo', async () => {
  const f = fetcherFalso({ '/me/permissions': { error: { code: 4, message: 'rate limit' } } });
  try {
    await FB.leerCuenta({ userToken: TOKEN, fetcher: f });
    assert.fail('no lanzó');
  } catch (e) {
    assert.equal(e.codigo, 'LIMITE');
    assert.equal(e.reconectar, false);
  }
});

test('si la red falla se dice que es la red, no que el token esté mal', async () => {
  const f = async () => { throw new Error('getaddrinfo ENOTFOUND'); };
  try {
    await FB.leerCuenta({ userToken: TOKEN, fetcher: f });
    assert.fail('no lanzó');
  } catch (e) {
    assert.equal(e.codigo, 'RED');
  }
});

test('se siguen las páginas de resultados de Facebook', async () => {
  let vuelta = 0;
  const f = async (url) => {
    if (String(url).includes('/me/permissions')) return { ok: true, status: 200, json: async () => PERMISOS_OK };
    vuelta++;
    if (vuelta === 1) {
      return { ok: true, status: 200, json: async () => ({
        data: [{ id: '1', name: 'A', access_token: 't1', tasks: ['CREATE_CONTENT'] }],
        paging: { next: 'https://graph.facebook.com/v25.0/me/accounts?after=xyz' },
      }) };
    }
    return { ok: true, status: 200, json: async () => ({
      data: [{ id: '2', name: 'B', access_token: 't2', tasks: ['CREATE_CONTENT'] }],
    }) };
  };
  const lectura = await FB.leerCuenta({ userToken: TOKEN, fetcher: f });
  assert.deepEqual(lectura.paginas.map(p => p.id), ['1', '2']);
});

test('un paging.next que apunte fuera de Facebook se ignora', async () => {
  const f = async (url) => {
    if (String(url).includes('/me/permissions')) return { ok: true, status: 200, json: async () => PERMISOS_OK };
    return { ok: true, status: 200, json: async () => ({
      data: [{ id: '1', name: 'A', access_token: 't1', tasks: ['CREATE_CONTENT'] }],
      paging: { next: 'https://evil.example.com/robar?token=1' },
    }) };
  };
  const lectura = await FB.leerCuenta({ userToken: TOKEN, fetcher: f });
  assert.equal(lectura.paginas.length, 1);
});

test('puedePublicarEn exige CREATE_CONTENT', () => {
  assert.equal(FB.puedePublicarEn({ tareas: ['CREATE_CONTENT', 'MANAGE'] }), true);
  assert.equal(FB.puedePublicarEn({ tareas: ['ANALYZE', 'MODERATE'] }), false);
  assert.equal(FB.puedePublicarEn({ tareas: [] }), false);
});

/* ───────────────────────── publicar una foto ───────────────────────── */

/** Fetcher que se queda con el FormData para poder mirarlo campo a campo. */
function fetcherPost (respuesta = { id: 'foto-1', post_id: '101_999' }) {
  const llamadas = [];
  const f = async (url, opciones) => {
    llamadas.push({
      url: String(url),
      metodo: (opciones && opciones.method) || 'GET',
      cabeceras: (opciones && opciones.headers) || {},
      cuerpo: opciones && opciones.body,
    });
    return { ok: true, status: 200, json: async () => respuesta };
  };
  f.llamadas = llamadas;
  return f;
}

const FOTO = { nombre: 'portada.png', bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) };
const AHORA = Date.UTC(2026, 10, 5, 12, 0, 0);
const EN_UNA_HORA = AHORA + 60 * 60 * 1000;

test('validarProgramacion acepta una hora con margen de sobra', () => {
  const segundos = FB.validarProgramacion(EN_UNA_HORA, AHORA);
  assert.equal(segundos, Math.floor(EN_UNA_HORA / 1000));
});

test('validarProgramacion rechaza menos de 10 minutos y las horas pasadas', () => {
  for (const malo of [AHORA + 5 * 60 * 1000, AHORA, AHORA - 60 * 60 * 1000]) {
    try { FB.validarProgramacion(malo, AHORA); assert.fail('no lanzó para ' + malo); }
    catch (e) { assert.equal(e.codigo, 'HORA_INVALIDA'); }
  }
  assert.throws(() => FB.validarProgramacion(NaN, AHORA), /no se entienden/);
});

test('validarProgramacion NO pone tope máximo: una fecha lejana pasa', () => {
  const dentroDeUnAno = AHORA + 365 * 24 * 60 * 60 * 1000;
  assert.equal(FB.validarProgramacion(dentroDeUnAno, AHORA), Math.floor(dentroDeUnAno / 1000));
});

test('publicar ahora NO manda published ni scheduled_publish_time', async () => {
  const f = fetcherPost();
  await FB.publicarFoto({ pageId: '101', pageToken: 'tok', archivo: FOTO, mensaje: 'hola', fetcher: f });

  const envio = f.llamadas[0];
  assert.equal(envio.metodo, 'POST');
  assert.match(envio.url, /\/101\/photos$/);
  assert.equal(envio.cuerpo.get('published'), null, 'no debe mandar published');
  assert.equal(envio.cuerpo.get('scheduled_publish_time'), null, 'no debe mandar la hora');
  assert.equal(envio.cuerpo.get('message'), 'hola');
  assert.ok(envio.cuerpo.get('source'), 'la foto tiene que ir en source');
});

test('programar manda SIEMPRE los dos campos juntos', async () => {
  const f = fetcherPost();
  await FB.publicarFoto({
    pageId: '101', pageToken: 'tok', archivo: FOTO,
    programarPara: EN_UNA_HORA, ahora: AHORA, fetcher: f,
  });

  const cuerpo = f.llamadas[0].cuerpo;
  // Mandar la hora sin published=false publica al instante y Facebook ignora la hora en
  // silencio. Esta prueba existe para que ese fallo no pueda volver a entrar.
  assert.equal(cuerpo.get('published'), 'false');
  assert.equal(cuerpo.get('scheduled_publish_time'), String(Math.floor(EN_UNA_HORA / 1000)));
});

test('el token de la Página va en la cabecera, también al publicar', async () => {
  const f = fetcherPost();
  await FB.publicarFoto({ pageId: '101', pageToken: 'tok-de-pagina', archivo: FOTO, fetcher: f });

  assert.equal(f.llamadas[0].cabeceras.Authorization, 'Bearer tok-de-pagina');
  assert.ok(!f.llamadas[0].url.includes('tok-de-pagina'), 'el token no puede ir en la URL');
});

test('un mensaje vacío o en blanco no se manda', async () => {
  const f = fetcherPost();
  await FB.publicarFoto({ pageId: '101', pageToken: 'tok', archivo: FOTO, mensaje: '   ', fetcher: f });
  assert.equal(f.llamadas[0].cuerpo.get('message'), null);
});

test('devuelve los identificadores que da Facebook', async () => {
  const f = fetcherPost({ id: 'foto-77', post_id: '101_abc' });
  const r = await FB.publicarFoto({ pageId: '101', pageToken: 'tok', archivo: FOTO, fetcher: f });
  assert.deepEqual(r, { idMedio: 'foto-77', idPost: '101_abc', programadaPara: null });
});

test('un archivo vacío o gigante se rechaza antes de llamar a Facebook', async () => {
  const f = fetcherPost();
  await assert.rejects(
    () => FB.publicarFoto({ pageId: '101', pageToken: 'tok', archivo: { nombre: 'x.png', bytes: new Uint8Array(0) }, fetcher: f }),
    /vac/i);
  await assert.rejects(
    () => FB.publicarFoto({ pageId: '101', pageToken: 'tok', archivo: { nombre: 'x.png', bytes: new Uint8Array(FB.MAXIMO_IMAGEN_BYTES + 1) }, fetcher: f }),
    /tope/i);
  assert.equal(f.llamadas.length, 0, 'no debería haber llamado a Facebook');
});

test('un id de Página con forma rara no se envía', async () => {
  const f = fetcherPost();
  await assert.rejects(() => FB.publicarFoto({ pageId: 'me', pageToken: 'tok', archivo: FOTO, fetcher: f }));
  assert.equal(f.llamadas.length, 0);
});

test('un 190 al publicar también pide reconectar', async () => {
  const f = async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 190, message: 'expired' } }) });
  try {
    await FB.publicarFoto({ pageId: '101', pageToken: 'tok', archivo: FOTO, fetcher: f });
    assert.fail('no lanzó');
  } catch (e) {
    assert.equal(e.codigo, 'TOKEN_INVALIDO');
    assert.equal(e.reconectar, true);
  }
});

/* ───────────────────────── publicar un vídeo ───────────────────────── */

/** Finge las tres fases de Facebook: abre sesión, pide trozos, y cierra. */
function fetcherVideo (o = {}) {
  const tamano = o.tamano || 1000;
  const trozo = o.trozo || 400;
  const llamadas = [];
  let desde = 0;
  const f = async (url, init) => {
    const cuerpo = init && init.body;
    const fase = cuerpo && cuerpo.get ? cuerpo.get('upload_phase') : null;
    llamadas.push({ url: String(url), fase, cuerpo });

    if (fase === 'start') {
      return { ok: true, status: 200, json: async () => ({
        upload_session_id: 'ses-1', video_id: 'vid-9',
        start_offset: '0', end_offset: String(Math.min(trozo, tamano)),
      }) };
    }
    if (fase === 'transfer') {
      // Un Facebook atascado devuelve siempre el mismo byte de inicio.
      if (o.atascado) return { ok: true, status: 200, json: async () => ({ start_offset: '0', end_offset: String(tamano) }) };
      desde = Math.min(desde + trozo, tamano);
      return { ok: true, status: 200, json: async () => ({ start_offset: String(desde), end_offset: String(tamano) }) };
    }
    return { ok: true, status: 200, json: async () => ({ success: true, post_id: '101_vid' }) };
  };
  f.llamadas = llamadas;
  return f;
}

const leerCeros = async (desde, hasta) => new Uint8Array(Math.max(0, hasta - desde));

test('el vídeo va al host de vídeo, no al normal', async () => {
  const f = fetcherVideo();
  await FB.publicarVideo({ pageId: '101', pageToken: 'tok', nombre: 'v.mp4', tamanoBytes: 1000, leerTrozo: leerCeros, fetcher: f });
  for (const l of f.llamadas) assert.match(l.url, /^https:\/\/graph-video\.facebook\.com\//);
});

test('las tres fases ocurren en orden y los bloques se reparten', async () => {
  const f = fetcherVideo({ tamano: 1000, trozo: 400 });
  const r = await FB.publicarVideo({ pageId: '101', pageToken: 'tok', nombre: 'v.mp4', tamanoBytes: 1000, leerTrozo: leerCeros, fetcher: f });

  assert.deepEqual(f.llamadas.map(l => l.fase), ['start', 'transfer', 'transfer', 'transfer', 'finish']);
  assert.equal(r.idMedio, 'vid-9');
  assert.equal(r.idPost, '101_vid');
});

test('el título y la descripción viajan en la fase de cierre, no antes', async () => {
  const f = fetcherVideo();
  await FB.publicarVideo({
    pageId: '101', pageToken: 'tok', nombre: 'v.mp4', tamanoBytes: 1000, leerTrozo: leerCeros,
    titulo: 'Mi título', descripcion: 'Mi descripción', fetcher: f,
  });
  const cierre = f.llamadas.find(l => l.fase === 'finish');
  assert.equal(cierre.cuerpo.get('title'), 'Mi título');
  assert.equal(cierre.cuerpo.get('description'), 'Mi descripción');

  const apertura = f.llamadas.find(l => l.fase === 'start');
  assert.equal(apertura.cuerpo.get('title'), null, 'el título no va en la apertura');
});

test('programar un vídeo manda los dos campos juntos, y en el cierre', async () => {
  const f = fetcherVideo();
  await FB.publicarVideo({
    pageId: '101', pageToken: 'tok', nombre: 'v.mp4', tamanoBytes: 1000, leerTrozo: leerCeros,
    programarPara: EN_UNA_HORA, ahora: AHORA, fetcher: f,
  });
  const cierre = f.llamadas.find(l => l.fase === 'finish');
  assert.equal(cierre.cuerpo.get('published'), 'false');
  assert.equal(cierre.cuerpo.get('scheduled_publish_time'), String(Math.floor(EN_UNA_HORA / 1000)));
});

test('una hora inválida se detecta ANTES de subir un solo byte', async () => {
  const f = fetcherVideo();
  await assert.rejects(() => FB.publicarVideo({
    pageId: '101', pageToken: 'tok', nombre: 'v.mp4', tamanoBytes: 1000, leerTrozo: leerCeros,
    programarPara: AHORA + 60 * 1000, ahora: AHORA, fetcher: f,
  }), /10 minutos/);
  // Lo que importa de esta prueba: no se gastó ni una llamada. Validar al final significaría
  // subir medio giga para que lo rechacen por la hora.
  assert.equal(f.llamadas.length, 0);
});

test('va avisando del progreso bloque a bloque', async () => {
  const f = fetcherVideo({ tamano: 1000, trozo: 400 });
  const avisos = [];
  await FB.publicarVideo({
    pageId: '101', pageToken: 'tok', nombre: 'v.mp4', tamanoBytes: 1000, leerTrozo: leerCeros,
    fetcher: f, onProgreso: p => avisos.push(p),
  });
  assert.equal(avisos.length, 3);
  assert.deepEqual(avisos.map(a => a.enviados), [400, 800, 1000]);
  assert.equal(avisos[2].total, 1000);
});

test('se leen del disco exactamente los trozos que Facebook pide', async () => {
  const f = fetcherVideo({ tamano: 1000, trozo: 400 });
  const pedidos = [];
  await FB.publicarVideo({
    pageId: '101', pageToken: 'tok', nombre: 'v.mp4', tamanoBytes: 1000, fetcher: f,
    leerTrozo: async (desde, hasta) => { pedidos.push([desde, hasta]); return new Uint8Array(hasta - desde); },
  });
  assert.deepEqual(pedidos, [[0, 400], [400, 1000], [800, 1000]]);
});

test('si Facebook no avanza, la subida se para en vez de girar para siempre', async () => {
  const f = fetcherVideo({ atascado: true });
  await assert.rejects(() => FB.publicarVideo({
    pageId: '101', pageToken: 'tok', nombre: 'v.mp4', tamanoBytes: 1000, leerTrozo: leerCeros, fetcher: f,
  }), /atascada/);
});

test('un vídeo de tamaño cero no se intenta subir', async () => {
  const f = fetcherVideo();
  await assert.rejects(() => FB.publicarVideo({
    pageId: '101', pageToken: 'tok', nombre: 'v.mp4', tamanoBytes: 0, leerTrozo: leerCeros, fetcher: f,
  }), /vac/i);
  assert.equal(f.llamadas.length, 0);
});

/* ───────────────────────── el almacén ───────────────────────── */

/** Cifrado de juguete: XOR con 0x5A. Basta para que el texto plano no quede legible. */
const xor = (b) => Buffer.from(b.map(v => v ^ 0x5A));
const cifradoDeJuguete = (disponible = true) => ({
  isEncryptionAvailable: () => disponible,
  encryptString: (valor) => xor(Buffer.from(valor, 'utf8')),
  decryptString: (buf) => xor(Buffer.from(buf)).toString('utf8'),
});

const registroDePrueba = () => ({
  version: 1,
  paginas: [
    { id: '101', nombre: 'Página Uno', token: 'tok-uno-secretisimo', tareas: ['CREATE_CONTENT'] },
    { id: '202', nombre: 'Página Dos', token: 'tok-dos-secretisimo', tareas: ['CREATE_CONTENT'] },
  ],
  permisos: ['pages_manage_posts'],
  activa: '101',
  guardadoEn: '2026-11-05T12:00:00.000Z',
});

test('guardar y leer devuelve el mismo registro', async () => {
  const store = new ST.PaginasStore(tmp('ud-'), cifradoDeJuguete());
  assert.equal(await store.leer(), null, 'sin guardar nada debería ser null');

  await store.guardar(registroDePrueba());
  const leido = await store.leer();
  assert.equal(leido.paginas.length, 2);
  assert.equal(leido.paginas[0].token, 'tok-uno-secretisimo');
  assert.equal(leido.activa, '101');
});

test('el token NO aparece en el fichero del disco', async () => {
  const ud = tmp('ud-');
  const store = new ST.PaginasStore(ud, cifradoDeJuguete());
  await store.guardar(registroDePrueba());

  const ruta = path.join(ud, 'publicar', 'facebook.bin');
  const bytes = fs.readFileSync(ruta);
  assert.ok(!bytes.includes(Buffer.from('tok-uno-secretisimo')), 'el token está en claro en el disco');
  assert.ok(!bytes.includes(Buffer.from('pages_manage_posts')), 'el contenido no está cifrado');
});

test('sin cifrado del sistema NO se guarda nada, ni en claro', async () => {
  const ud = tmp('ud-');
  const store = new ST.PaginasStore(ud, cifradoDeJuguete(false));
  await assert.rejects(() => store.guardar(registroDePrueba()), /cifrado/i);
  assert.equal(fs.existsSync(path.join(ud, 'publicar', 'facebook.bin')), false, 'no debería existir el fichero');
});

test('un registro vacío o mal formado no se guarda', async () => {
  const store = new ST.PaginasStore(tmp('ud-'), cifradoDeJuguete());
  await assert.rejects(() => store.guardar({ version: 1, paginas: [] }));
  await assert.rejects(() => store.guardar({ version: 9, paginas: [{ id: 'x' }] }));
  await assert.rejects(() => store.guardar(null));
});

test('tokenDe saca el token de una Página y null si no está', async () => {
  const store = new ST.PaginasStore(tmp('ud-'), cifradoDeJuguete());
  await store.guardar(registroDePrueba());
  assert.equal(await store.tokenDe('202'), 'tok-dos-secretisimo');
  assert.equal(await store.tokenDe('no-existe'), null);
});

test('marcarActiva cambia la Página y rechaza una que no esté', async () => {
  const store = new ST.PaginasStore(tmp('ud-'), cifradoDeJuguete());
  await store.guardar(registroDePrueba());

  const tras = await store.marcarActiva('202');
  assert.equal(tras.activa, '202');
  assert.equal((await store.leer()).activa, '202', 'debería quedar guardado');
  await assert.rejects(() => store.marcarActiva('999'), /no está/);
});

test('un fichero corrupto se dice, no se ignora en silencio', async () => {
  const ud = tmp('ud-');
  const store = new ST.PaginasStore(ud, cifradoDeJuguete());
  await store.guardar(registroDePrueba());
  fs.writeFileSync(path.join(ud, 'publicar', 'facebook.bin'), Buffer.from('basura que no descifra'));
  await assert.rejects(() => store.leer(), /corrupto|descifrar|formato/i);
});

test('borrar deja el almacén como si nunca se hubiera conectado', async () => {
  const store = new ST.PaginasStore(tmp('ud-'), cifradoDeJuguete());
  await store.guardar(registroDePrueba());
  await store.borrar();
  assert.equal(await store.configurado(), false);
  assert.equal(await store.leer(), null);
});
