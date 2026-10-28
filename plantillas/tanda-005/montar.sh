#!/usr/bin/env bash
# Ensambla los dos scene.js desde las piezas, renderiza las veinte y arma las hojas de
# contacto al 45 %. Por debajo del 40 % no se puede juzgar un render: un punto de 5 px se
# vuelve 1 px y se dan por rotas plantillas que estan bien.
set -e
D="$(cd "$(dirname "$0")" && pwd)"
FFMPEG="/c/Users/John Benites/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.1.1-full_build/bin/ffmpeg"
export NODE_PATH="C:/graphify/animation-editorial-package-20261006/node_modules"
SALIDA="${1:-$D/hojas}"

cab() {
cat <<EOF
// CIPHER · tanda 005 · $1 — diez movimientos de guion nuevos, todos con hueco de imagen.
//
// De donde salen: cuatro de cuatro videos de referencia de motion graphics (sin narracion:
// medido, cero cortes de silencio, o sea musica, asi que se leyeron las maquetas y no el
// audio) y dieciseis de medir 1.388 escenas reales de John -- 1.275 intenciones distintas,
// cada una con la confianza que le dio Jev. Donde Jev elige flojo es donde el catalogo no
// sabe dibujar lo que se esta narrando. Media global 0,54; lo que baja de ahi es un agujero.
//
// Dos hipotesis mias que la medicion tumbo y que por eso NO estan: "potencial frente a hecho"
// (54 escenas, 0,54) y "hecho fechado y situado" (25 escenas, 0,54). Parecian huecos al leer
// las peores escenas; contadas enteras, estan en la media.
//
// LOS HUECOS VAN \`required: true\` POR DECISION DE JOHN (27-10-2026), como la tanda 004.
// CADA HUECO SE SOSTIENE VACIO: con foto la pone, sin foto dibuja lo de siempre -- no un
// marco hueco --, que es la mecanica de las ranuras de icono, no la de slotCard.
//
// Lo demas: texto solo en title/labels/caption; ninguna declara \`values\`; el motor no escribe
// cifras (van en el rotulo y el dibujo las obedece, via \`cifraDe\`); nada de objetos fijos
// atados a un tema -- donde hace falta un objeto va como ranura de icono o como hueco.
EOF
}

for par in "r81-r90:R81-R90:_defs-r81-r90.js" "r91-r100:R91-R100:_defs-r91-r100.js"; do
  paq="${par%%:*}"; resto="${par#*:}"; rot="${resto%%:*}"; defs="${resto#*:}"
  cab "$rot" > "$D/packages/$paq/scene.js"
  cat "$D/_infra.js" "$D/_hueco.js" "$D/$defs" "$D/_interfaz.js" >> "$D/packages/$paq/scene.js"
  node --check "$D/packages/$paq/scene.js"
  ( cd "$D/packages/$paq" && node mirar.cjs config-lleno.json hojas-lleno 0.88 >/dev/null
                             node mirar.cjs config-vacio.json hojas-vacio 0.88 >/dev/null )
done
echo "veinte renderizadas, con foto y sin foto"

mkdir -p "$SALIDA"
hoja() { local nom="$1" dir="$2"; shift 2
  local tmp="$SALIDA/.t"; rm -rf "$tmp"; mkdir -p "$tmp"; local i=1
  for id in "$@"; do cp "$dir/$id-88.jpg" "$tmp/$(printf %02d $i).jpg"; i=$((i+1)); done
  "$FFMPEG" -hide_banner -v error -y -framerate 1 -i "$tmp/%02d.jpg" \
    -vf "scale=486:864,tile=5x1:padding=8:margin=8:color=0x1a1a1a" -frames:v 1 "$SALIDA/$nom.png"
  rm -rf "$tmp"; }
for modo in lleno vacio; do
  hoja "$modo-A" "$D/packages/r81-r90/hojas-$modo"   R81 R82 R83 R84 R85
  hoja "$modo-B" "$D/packages/r81-r90/hojas-$modo"   R86 R87 R88 R89 R90
  hoja "$modo-C" "$D/packages/r91-r100/hojas-$modo"  R91 R92 R93 R94 R95
  hoja "$modo-D" "$D/packages/r91-r100/hojas-$modo"  R96 R97 R98 R99 R100
done
echo "hojas en $SALIDA"
