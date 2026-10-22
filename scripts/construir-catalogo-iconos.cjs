'use strict';
/**
 * CONSTRUIR `plantillas/comun/iconos.json` DESDE LUCIDE.
 *
 * POR QUE NO SE LEE CON UNA EXPRESION REGULAR. El catalogo anterior se extrajo con un patron de
 * texto y se dejo fuera 1 de cada 20 iconos: lucide escribe los de UN SOLO nodo en una linea
 * (`const __iconNode = [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]];`) y los de varios
 * nodos en varias. Faltaban, entre otros, `check` -- el icono de "si" -- sin que nada avisara: un
 * nombre que no esta en el catalogo simplemente no se dibuja.
 *
 * Aqui se IMPORTA cada modulo y se lee su `__iconNode`, que es el dato real que usa lucide. No hay
 * forma de que el formato del fichero cambie el resultado.
 *
 * LOS ALIAS TAMBIEN CUENTAN. 205 de los 1.760 ficheros no son iconos sino nombres ANTIGUOS que
 * reexportan al nuevo (`alert-triangle.js` -> `triangle-alert.js`). Importan porque quien elige el
 * icono es un modelo de lenguaje, y pedira el nombre que aprendio: si `alert-triangle` no resuelve,
 * la escena se queda sin icono y nada avisa. Se guardan en `alias` y los resuelve `dibujarIcono`.
 *
 * El `key` de cada nodo (identificador interno de React) se tira: no dibuja nada y ocupa espacio.
 *
 * Uso:  node scripts/construir-catalogo-iconos.cjs [destino.json]
 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ORIGEN = path.join(__dirname, '..', 'node_modules', 'lucide-react', 'dist', 'esm', 'icons');
const DESTINO = process.argv[2] || path.join(__dirname, '..', 'plantillas', 'comun', 'iconos.json');

/** Los tipos que `dibujar-icono.js` sabe pintar. Uno desconocido deberia saltar a la vista. */
const DIBUJABLES = new Set(['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);

(async () => {
  if (!fs.existsSync(ORIGEN)) throw new Error('No esta lucide-react en node_modules: ' + ORIGEN);
  const ficheros = fs.readdirSync(ORIGEN)
    .filter(f => f.endsWith('.js') && !f.endsWith('.map') && f !== 'index.js');

  const catalogo = {};
  const alias = {};
  const raros = new Set();
  const ilegibles = [];
  for (const f of ficheros) {
    const nombre = path.basename(f, '.js');
    // Un alias es `export { default } from './nombre-nuevo.js';`: no tiene nodos propios.
    const destinoAlias = /from\s+'\.\/([a-z0-9-]+)\.js'/.exec(fs.readFileSync(path.join(ORIGEN, f), 'utf8'));
    try {
      const mod = await import(pathToFileURL(path.join(ORIGEN, f)).href);
      const nodos = mod.__iconNode;
      if (!Array.isArray(nodos) || !nodos.length) {
        if (destinoAlias && destinoAlias[1] !== nombre) alias[nombre] = destinoAlias[1];
        else ilegibles.push(nombre);
        continue;
      }
      catalogo[nombre] = nodos.map(([tipo, attrs]) => {
        if (!DIBUJABLES.has(tipo)) raros.add(tipo);
        const limpio = {};
        for (const [k, v] of Object.entries(attrs || {})) if (k !== 'key') limpio[k] = v;
        return [tipo, limpio];
      });
    } catch { ilegibles.push(nombre); }
  }

  // Un alias que apunta a un icono que no existe no sirve: se tira para que el catalogo no mienta.
  for (const [viejo, nuevo] of Object.entries(alias)) if (!catalogo[nuevo]) delete alias[viejo];

  const ordenado = {};
  for (const n of Object.keys(catalogo).sort()) ordenado[n] = catalogo[n];
  const aliasOrdenado = {};
  for (const n of Object.keys(alias).sort()) aliasOrdenado[n] = alias[n];
  fs.mkdirSync(path.dirname(DESTINO), { recursive: true });
  fs.writeFileSync(DESTINO, JSON.stringify({ iconos: ordenado, alias: aliasOrdenado }));

  console.log(JSON.stringify({
    destino: DESTINO, iconos: Object.keys(ordenado).length, alias: Object.keys(aliasOrdenado).length,
    ficheros: ficheros.length, ilegibles, kb: Math.round(fs.statSync(DESTINO).size / 1024),
    tiposNoDibujables: [...raros],
  }, null, 2));
})().catch(e => { console.error(e); process.exitCode = 1; });
