# Corrección del ingreso seguro de Jev

Se reprodujo el fallo de PowerShell con un valor aleatorio de prueba: el helper Electron recibía stdin vacío (`CIPHER_JEV_ERROR_JSON_EMPTY`). No fallaba el cifrado.

Se reemplazó stdin por una tubería local de Windows con nombre aleatorio y ACL limitada al usuario actual. Los argumentos contienen únicamente el nombre del canal, nunca la clave. Se conserva Electron safeStorage y se comprueba el descifrado después de guardar. Los diagnósticos son códigos fijos, sin datos de entrada.

Comando ejecutado en el checkout: `powershell -NoProfile -File .\scripts\set-jev-key.ps1 -SelfTest`.

Resultado: `Autoprueba cifrada completa: OK. Almacen real sin cambios.`

La autoprueba recorrió PowerShell → canal local → Electron → archivo cifrado → lectura y comparación; verificó que el archivo no contuviera el valor de prueba y eliminó la carpeta temporal. No usó ni guardó una clave real. Sigue pendiente el ingreso oculto por el usuario y la llamada autenticada a TypeSafe.
