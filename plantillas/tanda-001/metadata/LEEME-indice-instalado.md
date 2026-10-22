# Copia del índice INSTALADO (R01–R48)

`indice-instalado-r01-r48.json` es una copia de seguridad del índice que vive en la biblioteca
instalada del usuario (`%APPDATA%/cipher-studio/visuals-library/versions/templates-2026-10-21.2/
metadata/indice-plantillas.json`), tomada el 22-10-2026 **después** de corregir R26.

## Por qué existe

Ese fichero combina las dos tandas (R01–R28 y R29–R48) y **no se genera desde este repo**: el
índice del repo (`indice-plantillas.json`) solo cubre R29–R48. Si la biblioteca se reinstala
desde cero, la corrección de R26 se perdería sin dejar rastro.

## Qué se corrigió en R26

El índice declaraba `pieza1..pieza4` mientras el motor dibuja leyendo `sujeto`, `contrario`,
`meta` y `opcion1` (ver `scripts/tanda-iconos-r01-r28.py`, bloque de R26). El emparejamiento
rellenaba `pieza1`, el motor miraba `sujeto`, y el puzzle salía LISO en todos los vídeos.

El generador ya está corregido, así que una tanda nueva nace bien. Esta copia sirve para
restaurar la instalación actual sin regenerarla.

## Cómo comprobarlo

`node --test tests/iconos-plantillas.cjs` incluye "cada bindingKey del índice la lee de verdad
el motor de su paquete", que lee la biblioteca INSTALADA y falla si alguna ranura queda muerta.
