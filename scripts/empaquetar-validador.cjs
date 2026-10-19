// Empaqueta el validador de tandas en UN solo fichero que se ejecuta con Node a secas, sin el
// repo ni TypeScript: `node validar-tanda-plantillas.cjs <tanda>`. Lleva dentro el codigo REAL de
// Cipher (createTestConfig, renderOne, fijarEnHueco), por eso hay que regenerarlo cuando cambie
// `src/main/visuals/demo.ts`: tests/validar-tanda.cjs comprueba que no se ha quedado atrasado.
const path = require('node:path');

const AVISO = '// GENERADO por scripts/empaquetar-validador.cjs. No editar: edite src/main/visuals/validar-tanda.ts y regenere.';

function empaquetar(destino) {
  require('esbuild').buildSync({
    entryPoints: [path.join(__dirname, 'validar-tanda-cli.ts')], bundle: true, platform: 'node',
    format: 'cjs', target: 'node20', outfile: destino, legalComments: 'none',
    banner: { js: '#!/usr/bin/env node\n' + AVISO },
  });
}

module.exports = { empaquetar };

if (require.main === module) {
  const destino = path.join(__dirname, 'validar-tanda-plantillas.cjs');
  empaquetar(destino);
  console.log('validador generado: ' + path.relative(path.join(__dirname, '..'), destino));
}
