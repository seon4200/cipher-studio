import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron'
import renderer from 'vite-plugin-electron-renderer'
import path from 'path'

// Allows a completely isolated verification build without cleaning or replacing
// the protected dist/ artifacts in the working copy.
const outputRoot = process.env.CIPHER_BUILD_ROOT ? path.resolve(process.env.CIPHER_BUILD_ROOT) : __dirname

export default defineConfig({
  root: path.join(__dirname, 'src/renderer'),
  // Electron loads the compiled renderer with file://, so assets must resolve
  // relative to dist/ rather than from the filesystem root.
  base: './',
  publicDir: path.join(__dirname, 'public'),
  server: {
    watch: {
      ignored: ['**/project-state.json']
    }
  },
  plugins: [
    react(),
    electron([
      {
        entry: path.join(__dirname, 'src/main/index.ts'),
        onstart(options) {
          options.startup()
        },
        vite: {
          build: {
            outDir: path.join(outputRoot, 'dist-electron/main'),
            minify: false,
            sourcemap: true,
            rollupOptions: {
              // ── LOS OPCIONALES DE `ws` NO SE EMPAQUETAN ─────────────────────────────────────
              //
              // El SDK de Google (`@google/genai`) arrastra `ws`, que importa `bufferutil` y
              // `utf-8-validate` solo para ir mas rapido. No vienen instalados, asi que el
              // empaquetado del proceso principal moria con "Could not resolve bufferutil
              // imported by ws" y el montaje entero se quedaba sin construir.
              //
              // `ws` ya los envuelve en try/catch y funciona sin ellos: declararlos externos deja
              // que ese try/catch haga su trabajo en vez de romper la compilacion.
              external: ['bufferutil', 'utf-8-validate'],
            },
          },
        },
      },
      {
        entry: path.join(__dirname, 'src/preload/index.ts'),
        onstart(options) {
          options.reload()
        },
        vite: {
          build: {
            outDir: path.join(outputRoot, 'dist-electron/preload'),
            minify: false,
            sourcemap: true,
          },
        },
      },
    ]),
    renderer(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src/renderer/src'),
    },
  },
  build: {
    outDir: path.join(outputRoot, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      // Al declarar input explicito Vite deja de detectar index.html solo: hay que
      // listar los DOS o la app se queda sin punto de entrada.
      input: {
        principal: path.join(__dirname, 'src/renderer/index.html'),
        grafico: path.join(__dirname, 'src/renderer/grafico.html'),
      },
    },
  }
})
