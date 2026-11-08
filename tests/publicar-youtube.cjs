/**
 * APARTADO PUBLICAR · YOUTUBE: el permiso de Google, la subida por bloques y el almacén
 * cifrado de los canales.
 *
 *   node --test tests/publicar-youtube.cjs
 *   npm run test:youtube
 *
 * No toca la red ni Google: los módulos reciben el `fetcher` por parámetro, igual que los de
 * Facebook, así que aquí se les pasa uno falso. El almacén recibe un cifrado de juguete (un
 * XOR) en lugar del safeStorage de Electron, que no existe fuera de la app.
 *
 * Las pruebas que más importan son tres, y las tres vigilan un fallo que en producción no se
 * ve hasta que ya es tarde:
 *
 *   · «el permiso permanente NO aparece en el fichero del disco» — que lo guardado está
 *     cifrado de verdad y no solo envuelto;
 *   · «programar manda SIEMPRE privacidad y hora juntas» — mandar la hora sola hace que
 *     YouTube publique al momento sin avisar;
 *   · «el bloque es múltiplo de 256 KB» — Google corta la subida a mitad si no lo es, con un
 *     error que no lo explica.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmps = [];
const tmp = (p) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); tmps.push(d); return d; };
process.on('exit', () => { for (const t of tmps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch (e) {} } });

const dir = tmp('publicar-yt-');
const compilar = (relativo, nombre) => {
  require('esbuild').buildSync({
    entryPoints: [path.resolve(__dirname, '..', relativo)],
    bundle: true, platform: 'node', format: 'cjs',
    outfile: path.join(dir, nombre), external: ['electron'],
  });
  return require(path.join(dir, nombre));
};

const YT = compilar('src/main/publicar/youtube.ts', 'yt.cjs');
const CS = compilar('src/main/publicar/canales-store.ts', 'canales.cjs');

const REFRESH = '1//04' + 'z'.repeat(60);
const ACCESO = 'ya29.' + 'a'.repeat(80);

/* ───────────────────────── respuestas falsas ───────────────────────── */

/** Una respuesta con la forma que espera el módulo: `ok`, `status`, `headers.get` y `json()`. */
const resp = (status, cuerpo, cabeceras) => {
  const bajas = {};
  for (const [k, v] of Object.entries(cabeceras || {})) bajas[k.toLowerCase()] = v;
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (n) => (n in bajas ? bajas[n] : bajas[String(n).toLowerCase()] ?? null) },
    json: async () => {
      if (cuerpo === undefined) throw new Error('sin cuerpo');
      return cuerpo;
    },
  };
};

/** Guarda lo que se le pide y devuelve lo que le digas, por trozo de URL. */
function fetcherFalso (rutas) {
  const llamadas = [];
  const f = async (url, o) => {
    llamadas.push({ url: String(url), cabeceras: (o && o.headers) || {}, cuerpo: o && o.body });
    for (const [trozo, dar] of Object.entries(rutas)) {
      if (String(url).includes(trozo)) {
        if (typeof dar === 'function') return dar(String(url), o);
        // Si ya es una respuesta hecha, se devuelve tal cual. Envolverla otra vez convertía
        // la respuesta en el cuerpo, y tres pruebas pasaban por el motivo equivocado.
        if (dar && typeof dar.json === 'function') return dar;
        return resp(200, dar);
      }
    }
    return resp(404, { error: { code: 404, message: 'ruta no prevista en el test' } });
  };
  f.llamadas = llamadas;
  return f;
}

/** Un fetcher que finge la subida en dos pasos, con 308 por cada bloque que falta. */
function subidor (tamano, opciones) {
  const o = opciones || {};
  const trozos = [];
  const f = async (url, init) => {
    const u = String(url);
    if (u.includes('/upload/youtube/v3/videos')) {
      f.apertura = { url: u, cabeceras: init.headers, cuerpo: JSON.parse(init.body) };
      if (o.aperturaFalla) return o.aperturaFalla;
      return resp(200, {}, { Location: 'https://subida.googleapis.com/sesion-1' });
    }
    if (u.includes('subida.googleapis.com')) {
      const rango = init.headers['Content-Range'];
      trozos.push({ rango, bytes: init.body.byteLength, cabeceras: init.headers });
      if (o.atascado) return resp(308, undefined, { Range: 'bytes=0-99' });
      const fin = Number(rango.split(' ')[1].split('-')[1].split('/')[0]);
      if (fin + 1 >= tamano) return resp(200, { id: 'VID-OK' });
      return resp(308, undefined, { Range: 'bytes=0-' + fin });
    }
    return resp(404, { error: { code: 404, message: 'ruta no prevista en el test' } });
  };
  f.trozos = trozos;
  return f;
}

const ceros = async (desde, hasta) => new Uint8Array(Math.max(0, hasta - desde));

/* ───────────────────────── el permiso ───────────────────────── */

test('la dirección de Google lleva PKCE S256, y pide el permiso permanente a las claras', () => {
  const u = new URL(YT.urlDeAutorizacion({
    clientId: 'cli-123', redirectUri: 'http://127.0.0.1:5050/youtube/callback',
    challenge: 'reto-abc', state: 'estado-xyz',
  }));
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(u.searchParams.get('code_challenge'), 'reto-abc');
  assert.equal(u.searchParams.get('state'), 'estado-xyz');
  assert.equal(u.searchParams.get('response_type'), 'code');

  // Estos dos son los que hacen que Google mande el refresh_token. Sin ellos la conexión
  // dura una hora y se cae sin que nadie entienda por qué.
  assert.equal(u.searchParams.get('access_type'), 'offline');
  assert.equal(u.searchParams.get('prompt'), 'consent');
});

test('se piden los dos alcances que hacen falta, y ninguno más', () => {
  const u = new URL(YT.urlDeAutorizacion({
    clientId: 'c', redirectUri: 'http://127.0.0.1:1/x', challenge: 'r', state: 's',
  }));
  const alcances = (u.searchParams.get('scope') || '').split(' ').filter(Boolean);
  assert.deepEqual(alcances.sort(), [
    'https://www.googleapis.com/auth/youtube.readonly',
    'https://www.googleapis.com/auth/youtube.upload',
  ]);
});

test('canjear el código manda el verificador y devuelve el permiso permanente', async () => {
  const f = fetcherFalso({
    'oauth2.googleapis.com/token': resp(200, {
      access_token: ACCESO, refresh_token: REFRESH, expires_in: 3599,
    }),
  });
  const acceso = await YT.canjearCodigo({
    clientId: 'cli', clientSecret: 'sec', code: 'cod-1', verifier: 'verif-1',
    redirectUri: 'http://127.0.0.1:1/x', fetcher: f, ahora: 1_000_000,
  });

  const enviado = new URLSearchParams(f.llamadas[0].cuerpo);
  assert.equal(enviado.get('code_verifier'), 'verif-1');
  assert.equal(enviado.get('grant_type'), 'authorization_code');
  assert.equal(enviado.get('client_secret'), 'sec');

  assert.equal(acceso.refreshToken, REFRESH);
  assert.equal(acceso.caducaEn, 1_000_000 + 3599 * 1000);
});

test('si Google no devuelve acceso, no se inventa uno', async () => {
  const f = fetcherFalso({ 'oauth2.googleapis.com/token': resp(200, { token_type: 'Bearer' }) });
  await assert.rejects(() => YT.canjearCodigo({
    clientId: 'c', clientSecret: 's', code: 'x', verifier: 'v',
    redirectUri: 'http://127.0.0.1:1/x', fetcher: f,
  }), (e) => e.codigo === 'RESPUESTA_RARA');
});

test('un permiso revocado pide reconectar, no reintentar', async () => {
  const f = fetcherFalso({
    'oauth2.googleapis.com/token': resp(400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }),
  });
  await assert.rejects(() => YT.refrescarAcceso({
    clientId: 'c', clientSecret: 's', refreshToken: REFRESH, fetcher: f,
  }), (e) => e.codigo === 'TOKEN_INVALIDO' && e.reconectar === true);
});

test('renovar no manda ningún código y no borra el permiso que ya tienes', async () => {
  // Google NO repite el refresh_token al renovar. Si esto devolviera algo distinto de null,
  // quien llame podría sobrescribir el permiso bueno con nada.
  const f = fetcherFalso({
    'oauth2.googleapis.com/token': resp(200, { access_token: ACCESO, expires_in: 3600 }),
  });
  const acceso = await YT.refrescarAcceso({
    clientId: 'c', clientSecret: 's', refreshToken: REFRESH, fetcher: f, ahora: 0,
  });
  const enviado = new URLSearchParams(f.llamadas[0].cuerpo);
  assert.equal(enviado.get('grant_type'), 'refresh_token');
  assert.equal(enviado.get('code'), null);
  assert.equal(acceso.accessToken, ACCESO);
  assert.equal(acceso.refreshToken, null);
});

/* ───────────────────────── el canal ───────────────────────── */

test('el canal se lee con el token en la cabecera, nunca en la dirección', async () => {
  const f = fetcherFalso({
    'youtube/v3/channels': resp(200, { items: [{ id: 'UC-1', snippet: { title: 'Mi canal' } }] }),
  });
  const canal = await YT.canalDelAcceso({ accessToken: ACCESO, fetcher: f });
  assert.deepEqual(canal, { id: 'UC-1', titulo: 'Mi canal' });

  assert.equal(f.llamadas[0].cabeceras.Authorization, 'Bearer ' + ACCESO);
  assert.ok(!f.llamadas[0].url.includes(ACCESO), 'el token no puede viajar en la URL');
});

test('una cuenta de Google sin canal se dice con esas palabras', async () => {
  const f = fetcherFalso({ 'youtube/v3/channels': resp(200, { items: [] }) });
  await assert.rejects(
    () => YT.canalDelAcceso({ accessToken: ACCESO, fetcher: f }),
    (e) => e.codigo === 'SIN_PAGINAS' && /canal de YouTube/i.test(e.message),
  );
});

/* ───────────────────────── la subida ───────────────────────── */

test('el bloque es múltiplo de 256 KB', () => {
  // Google lo exige. Si no lo es, la subida se rompe a mitad con un error que no lo explica.
  assert.equal(YT.TAMANO_BLOQUE % (256 * 1024), 0);
});

test('programar manda SIEMPRE la privacidad y la hora juntas', async () => {
  const tamano = 1024;
  const f = subidor(tamano);
  const cuando = Date.now() + 2 * 60 * 60 * 1000;
  const r = await YT.subirVideo({
    accessToken: ACCESO, nombre: 'v.mp4', tamanoBytes: tamano, leerTrozo: ceros,
    titulo: 'Un título', programarPara: cuando, fetcher: f,
  });

  const status = f.apertura.cuerpo.status;
  assert.equal(status.privacyStatus, 'private', 'programar sin privado = público al momento');
  assert.equal(status.publishAt, new Date(cuando).toISOString());
  assert.equal(r.programadaPara, Math.floor(cuando / 1000));
  assert.equal(r.idVideo, 'VID-OK');
});

test('sin programar sale público y SIN hora de publicación', async () => {
  const f = subidor(512);
  await YT.subirVideo({
    accessToken: ACCESO, nombre: 'v.mp4', tamanoBytes: 512, leerTrozo: ceros,
    titulo: 'Otro', fetcher: f,
  });
  assert.equal(f.apertura.cuerpo.status.privacyStatus, 'public');
  assert.equal('publishAt' in f.apertura.cuerpo.status, false);
});

test('una hora pasada se detecta ANTES de subir un solo byte', async () => {
  const f = subidor(1024);
  await assert.rejects(() => YT.subirVideo({
    accessToken: ACCESO, nombre: 'v.mp4', tamanoBytes: 1024, leerTrozo: ceros,
    titulo: 'T', programarPara: Date.now() - 60_000, fetcher: f,
  }), (e) => e.codigo === 'HORA_INVALIDA');
  assert.equal(f.trozos.length, 0, 'no se puede haber enviado nada');
  assert.equal(f.apertura, undefined, 'ni siquiera se abre la sesión');
});

test('un vídeo sin título no se sube', async () => {
  const f = subidor(1024);
  await assert.rejects(() => YT.subirVideo({
    accessToken: ACCESO, nombre: 'v.mp4', tamanoBytes: 1024, leerTrozo: ceros,
    titulo: '   ', fetcher: f,
  }), (e) => e.codigo === 'ARCHIVO');
  assert.equal(f.apertura, undefined);
});

test('la declaración de contenido para niños viaja siempre, también cuando es no', async () => {
  const f = subidor(256);
  await YT.subirVideo({
    accessToken: ACCESO, nombre: 'v.mp4', tamanoBytes: 256, leerTrozo: ceros,
    titulo: 'T', fetcher: f,
  });
  // YouTube rechaza la subida si falta. Que sea `false` y no «ausente» es la diferencia.
  assert.equal(f.apertura.cuerpo.status.selfDeclaredMadeForKids, false);
});

test('el vídeo se manda por bloques, siguiendo lo que Google dice que le falta', async () => {
  const tamano = YT.TAMANO_BLOQUE * 2 + 1024;
  const f = subidor(tamano);
  const visto = [];
  const r = await YT.subirVideo({
    accessToken: ACCESO, nombre: 'grande.mp4', tamanoBytes: tamano, leerTrozo: ceros,
    titulo: 'Grande', fetcher: f, onProgreso: (p) => visto.push(p.enviados),
  });

  assert.equal(f.trozos.length, 3);
  assert.equal(f.trozos[0].rango, 'bytes 0-' + (YT.TAMANO_BLOQUE - 1) + '/' + tamano);
  assert.equal(f.trozos[2].rango, 'bytes ' + (YT.TAMANO_BLOQUE * 2) + '-' + (tamano - 1) + '/' + tamano);
  assert.equal(r.idVideo, 'VID-OK');
  assert.equal(visto[visto.length - 1], tamano, 'el progreso tiene que llegar al final');
});

test('la apertura lleva el tamaño por delante y el token en la cabecera', async () => {
  const f = subidor(4096);
  await YT.subirVideo({
    accessToken: ACCESO, nombre: 'v.mp4', tamanoBytes: 4096, leerTrozo: ceros,
    titulo: 'T', fetcher: f,
  });
  assert.equal(f.apertura.cabeceras['X-Upload-Content-Length'], '4096');
  assert.equal(f.apertura.cabeceras.Authorization, 'Bearer ' + ACCESO);
  assert.ok(!f.apertura.url.includes(ACCESO), 'el token no puede viajar en la URL');
  assert.ok(f.apertura.url.includes('uploadType=resumable'));
});

test('si Google no avanza, la subida se para en vez de dar vueltas', async () => {
  const tamano = YT.TAMANO_BLOQUE * 3;
  const f = subidor(tamano, { atascado: true });
  await assert.rejects(() => YT.subirVideo({
    accessToken: ACCESO, nombre: 'v.mp4', tamanoBytes: tamano, leerTrozo: ceros,
    titulo: 'T', fetcher: f,
  }), (e) => e.codigo === 'RESPUESTA_RARA' && /atasc/i.test(e.message));
  assert.ok(f.trozos.length <= 3, 'no puede quedarse reintentando sin fin');
});

test('la cuota agotada se dice como lo que es, no como un error raro', async () => {
  const f = subidor(1024, {
    aperturaFalla: resp(403, { error: { code: 403, message: 'The request cannot be completed because you have exceeded your quota.' } }),
  });
  await assert.rejects(() => YT.subirVideo({
    accessToken: ACCESO, nombre: 'v.mp4', tamanoBytes: 1024, leerTrozo: ceros,
    titulo: 'T', fetcher: f,
  }), (e) => e.codigo === 'LIMITE');
});

test('el título se recorta a lo que YouTube acepta en vez de que lo rechace él', async () => {
  const f = subidor(256);
  await YT.subirVideo({
    accessToken: ACCESO, nombre: 'v.mp4', tamanoBytes: 256, leerTrozo: ceros,
    titulo: 'x'.repeat(300), descripcion: 'y'.repeat(6000), fetcher: f,
  });
  assert.equal(f.apertura.cuerpo.snippet.title.length, 100);
  assert.equal(f.apertura.cuerpo.snippet.description.length, 5000);
});

/* ───────────────────────── el almacén ───────────────────────── */

/** Cifrado de juguete: XOR con 0x5A. Basta para que el texto plano no quede legible. */
const xor = (b) => Buffer.from(b.map(v => v ^ 0x5A));
const cifradoDeJuguete = (disponible = true) => ({
  isEncryptionAvailable: () => disponible,
  encryptString: (valor) => xor(Buffer.from(valor, 'utf8')),
  decryptString: (buf) => xor(Buffer.from(buf)).toString('utf8'),
});

const canalDePrueba = (id, titulo) => ({
  id, titulo, refreshToken: REFRESH + '-' + id, conectadoEn: '2026-11-05T10:00:00.000Z',
});

test('el permiso permanente NO aparece en el fichero del disco', async () => {
  const ud = tmp('ud-yt-');
  const store = new CS.CanalesStore(ud, cifradoDeJuguete());
  await store.guardarCredenciales('cli-123.apps.googleusercontent.com', 'SECRETO-DE-GOOGLE');
  await store.anadirCanal(canalDePrueba('UC-1', 'Canal Uno'));

  const bruto = fs.readFileSync(path.join(ud, 'publicar', 'youtube.bin'));
  const comoTexto = bruto.toString('utf8');
  const comoLatin = bruto.toString('latin1');
  for (const secreto of [REFRESH, 'SECRETO-DE-GOOGLE']) {
    assert.ok(!comoTexto.includes(secreto), 'el secreto no puede leerse en el fichero');
    assert.ok(!comoLatin.includes(secreto), 'ni en latin1');
  }
  // Y aun así se lee bien al descifrarlo.
  const leido = await store.leer();
  assert.equal(leido.canales[0].refreshToken, REFRESH + '-UC-1');
  assert.equal(leido.clientSecret, 'SECRETO-DE-GOOGLE');
});

test('sin el cifrado del sistema no se guarda nada en claro', async () => {
  const store = new CS.CanalesStore(tmp('ud-yt-'), cifradoDeJuguete(false));
  await assert.rejects(() => store.guardarCredenciales('cli', 'sec'), /cifrado del sistema/i);
  assert.equal(await store.configurado(), false);
});

test('cambiar la app de Google tira los canales, porque sus permisos ya no abren nada', async () => {
  const ud = tmp('ud-yt-');
  const store = new CS.CanalesStore(ud, cifradoDeJuguete());
  await store.guardarCredenciales('cli-A', 'sec-A');
  await store.anadirCanal(canalDePrueba('UC-1', 'Canal Uno'));
  assert.equal((await store.leer()).canales.length, 1);

  const despues = await store.guardarCredenciales('cli-B', 'sec-B');
  assert.equal(despues.canales.length, 0, 'un refresh_token solo vale para la app que lo pidió');
  assert.equal(despues.activo, null);
});

test('volver a guardar las MISMAS credenciales no desconecta nada', async () => {
  const ud = tmp('ud-yt-');
  const store = new CS.CanalesStore(ud, cifradoDeJuguete());
  await store.guardarCredenciales('cli-A', 'sec-A');
  await store.anadirCanal(canalDePrueba('UC-1', 'Canal Uno'));

  const despues = await store.guardarCredenciales('  cli-A  ', 'sec-A');
  assert.equal(despues.canales.length, 1);
  assert.equal(despues.activo, 'UC-1');
});

test('reconectar el mismo canal lo reemplaza, no lo duplica', async () => {
  const ud = tmp('ud-yt-');
  const store = new CS.CanalesStore(ud, cifradoDeJuguete());
  await store.guardarCredenciales('cli', 'sec');
  await store.anadirCanal(canalDePrueba('UC-1', 'Canal Uno'));
  await store.anadirCanal({ ...canalDePrueba('UC-1', 'Canal Uno Renombrado'), refreshToken: 'nuevo-permiso' });

  const leido = await store.leer();
  assert.equal(leido.canales.length, 1);
  assert.equal(leido.canales[0].titulo, 'Canal Uno Renombrado');
  assert.equal(leido.canales[0].refreshToken, 'nuevo-permiso');
});

test('el primer canal queda marcado solo, y el segundo no roba el puesto', async () => {
  const ud = tmp('ud-yt-');
  const store = new CS.CanalesStore(ud, cifradoDeJuguete());
  await store.guardarCredenciales('cli', 'sec');
  assert.equal((await store.anadirCanal(canalDePrueba('UC-1', 'Uno'))).activo, 'UC-1');
  assert.equal((await store.anadirCanal(canalDePrueba('UC-2', 'Dos'))).activo, 'UC-1');
  assert.equal((await store.marcarActivo('UC-2')).activo, 'UC-2');
});

test('un canal sin permiso permanente no se guarda', async () => {
  const ud = tmp('ud-yt-');
  const store = new CS.CanalesStore(ud, cifradoDeJuguete());
  await store.guardarCredenciales('cli', 'sec');
  await assert.rejects(
    () => store.anadirCanal({ id: 'UC-9', titulo: 'Sin permiso', refreshToken: '', conectadoEn: 'x' }),
    /permiso permanente/i,
  );
});

test('quitar un canal conserva las credenciales y mueve el marcado', async () => {
  const ud = tmp('ud-yt-');
  const store = new CS.CanalesStore(ud, cifradoDeJuguete());
  await store.guardarCredenciales('cli', 'sec');
  await store.anadirCanal(canalDePrueba('UC-1', 'Uno'));
  await store.anadirCanal(canalDePrueba('UC-2', 'Dos'));

  const despues = await store.quitarCanal('UC-1');
  assert.equal(despues.canales.length, 1);
  assert.equal(despues.activo, 'UC-2');
  assert.equal(despues.clientSecret, 'sec', 'no hay que volver a pegar el secreto');
});

test('el permiso de un canal sale con sus credenciales, listo para renovar', async () => {
  const ud = tmp('ud-yt-');
  const store = new CS.CanalesStore(ud, cifradoDeJuguete());
  await store.guardarCredenciales('cli-A', 'sec-A');
  await store.anadirCanal(canalDePrueba('UC-1', 'Uno'));

  assert.deepEqual(await store.permisoDe('UC-1'), {
    refreshToken: REFRESH + '-UC-1', clientId: 'cli-A', clientSecret: 'sec-A',
  });
  assert.equal(await store.permisoDe('UC-404'), null);
});

test('no se puede añadir un canal antes de configurar la app de Google', async () => {
  const store = new CS.CanalesStore(tmp('ud-yt-'), cifradoDeJuguete());
  await assert.rejects(() => store.anadirCanal(canalDePrueba('UC-1', 'Uno')), /credenciales/i);
});

test('un fichero corrupto o de otra versión no se usa a medias', async () => {
  const ud = tmp('ud-yt-');
  const store = new CS.CanalesStore(ud, cifradoDeJuguete());
  const ruta = path.join(ud, 'publicar', 'youtube.bin');
  fs.mkdirSync(path.dirname(ruta), { recursive: true });

  fs.writeFileSync(ruta, xor(Buffer.from('esto no es json', 'utf8')));
  await assert.rejects(() => store.leer(), /corrupto/i);

  fs.writeFileSync(ruta, xor(Buffer.from(JSON.stringify({ version: 9, canales: [] }), 'utf8')));
  await assert.rejects(() => store.leer(), /formato/i);
});

test('desconectar borra el fichero entero', async () => {
  const ud = tmp('ud-yt-');
  const store = new CS.CanalesStore(ud, cifradoDeJuguete());
  await store.guardarCredenciales('cli', 'sec');
  await store.anadirCanal(canalDePrueba('UC-1', 'Uno'));
  await store.borrar();
  assert.equal(await store.configurado(), false);
  assert.equal(await store.leer(), null);
});
