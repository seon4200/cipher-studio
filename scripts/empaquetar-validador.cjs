// Empaqueta el validador y el instalador de tandas, cada uno en UN solo fichero que se ejecuta con Node a secas, sin el
// repo ni TypeScript: `node validar-tanda-plantillas.cjs <tanda>`. Lleva dentro el codigo REAL de
// Cipher (createTestConfig, renderOne, fijarEnHueco), por eso hay que regenerarlo cuando cambie
// `src/main/visuals/demo.ts`: tests/validar-tanda.cjs comprueba que no se ha quedado atrasado.
const path = require('node:path');

const AVISO = '// GENERADO por scripts/empaquetar-validador.cjs. No editar: edite src/main/visuals/validar-tanda.ts y regenere.';

function empaquetar(destino, entrada = 'validar-tanda-cli.ts') {
  require('esbuild').buildSync({
    entryPoints: [path.join(__dirname, entrada)], bundle: true, platform: 'node',
    format: 'cjs', target: 'node20', outfile: destino, legalComments: 'none',
    banner: { js: '#!/usr/bin/env node\n' + AVISO },
  });
}

module.exports = { empaquetar };

if (require.main === module) {
  for (const [destino, entrada] of [['validar-tanda-plantillas.cjs', 'validar-tanda-cli.ts'], ['instalar-tanda-plantillas.cjs', 'instalar-tanda-cli.ts']]) {
    empaquetar(path.join(__dirname, destino), entrada);
    console.log('generado: scripts/' + destino);
  }
}
