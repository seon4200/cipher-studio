import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { SecretProtection } from './paginas-store';

/**
 * ALMACÉN DE LOS CANALES DE YOUTUBE · misma arquitectura que `paginas-store.ts`: safeStorage
 * de Electron (DPAPI en Windows, atado a tu usuario de Windows), fichero 0600, escritura
 * atómica y ninguna caída a texto plano.
 *
 * Aquí se guardan dos cosas distintas y las dos son secretas:
 *
 *   · las credenciales de la app de Google (client id y secreto), que tú creas una vez en
 *     Google Cloud y valen para todos los canales;
 *   · un `refresh_token` por canal, que es el permiso permanente. El `access_token` de una
 *     hora NO se guarda nunca: se pide al vuelo antes de cada subida, porque guardar algo que
 *     caduca en una hora solo serviría para tener que comprobar si sigue vivo.
 */

export interface CanalGuardado {
  id: string;
  titulo: string;
  refreshToken: string;
  conectadoEn: string;
}

export interface RegistroYoutube {
  version: 1;
  clientId: string;
  clientSecret: string;
  canales: CanalGuardado[];
  activo: string | null;
  guardadoEn: string;
}

const LIMITE_BYTES = 256 * 1024;

export class CanalesStore {
  private file: string;

  constructor(userDataPath: string, private protection: SecretProtection) {
    this.file = path.join(userDataPath, 'publicar', 'youtube.bin');
  }

  cifradoDisponible(): boolean {
    try { return this.protection.isEncryptionAvailable(); } catch { return false; }
  }

  async configurado(): Promise<boolean> {
    try { return (await fs.stat(this.file)).isFile(); } catch { return false; }
  }

  async guardar(registro: RegistroYoutube): Promise<void> {
    if (!this.cifradoDisponible()) {
      throw new Error('El cifrado del sistema no está disponible, así que no se guarda nada: los permisos de Google no se escriben en claro.');
    }
    if (!registro || registro.version !== 1 || !Array.isArray(registro.canales)) {
      throw new Error('El registro de canales está mal formado.');
    }
    if (!registro.clientId || !registro.clientSecret) {
      throw new Error('Faltan las credenciales de la app de Google.');
    }
    const texto = JSON.stringify(registro);
    if (texto.length > LIMITE_BYTES) throw new Error('El registro de canales es absurdamente grande.');

    const cifrado = this.protection.encryptString(texto);
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const temporal = this.file + '.' + randomUUID() + '.tmp';
    try {
      await fs.writeFile(temporal, cifrado, { mode: 0o600, flag: 'wx' });
      await fs.rename(temporal, this.file);
    } finally {
      await fs.rm(temporal, { force: true });
    }
  }

  /** null si no hay nada guardado. Lanza si hay algo pero no se puede descifrar. */
  async leer(): Promise<RegistroYoutube | null> {
    if (!await this.configurado()) return null;
    if (!this.cifradoDisponible()) {
      throw new Error('El cifrado del sistema no está disponible, así que no se pueden leer los canales guardados.');
    }
    let texto: string;
    try {
      texto = this.protection.decryptString(await fs.readFile(this.file));
    } catch {
      throw new Error('Windows no pudo descifrar los canales guardados para este usuario. Vuelve a conectar.');
    }
    let registro: any;
    try { registro = JSON.parse(texto); } catch {
      throw new Error('El archivo de canales está corrupto. Vuelve a conectar.');
    }
    if (!registro || registro.version !== 1 || !Array.isArray(registro.canales)) {
      throw new Error('El archivo de canales tiene un formato que esta versión no entiende.');
    }
    return registro as RegistroYoutube;
  }

  /**
   * Guarda las credenciales de la app de Google conservando los canales ya conectados.
   *
   * Si cambian, los canales se borran: un `refresh_token` solo vale para la app que lo pidió,
   * así que dejarlos ahí sería guardar permisos que ya no abren nada.
   */
  async guardarCredenciales(clientId: string, clientSecret: string): Promise<RegistroYoutube> {
    const id = (clientId || '').trim();
    const secreto = (clientSecret || '').trim();
    if (!id || !secreto) throw new Error('Hacen falta el ID de cliente y el secreto de la app de Google.');

    const antes = await this.leer().catch(() => null);
    const mismas = antes?.clientId === id && antes?.clientSecret === secreto;
    const siguiente: RegistroYoutube = {
      version: 1,
      clientId: id,
      clientSecret: secreto,
      canales: mismas ? (antes?.canales ?? []) : [],
      activo: mismas ? (antes?.activo ?? null) : null,
      guardadoEn: new Date().toISOString(),
    };
    await this.guardar(siguiente);
    return siguiente;
  }

  /** Añade el canal, o reemplaza su permiso si ya estaba (reconectar el mismo canal). */
  async anadirCanal(canal: CanalGuardado): Promise<RegistroYoutube> {
    const registro = await this.leer();
    if (!registro) throw new Error('Primero hay que guardar las credenciales de la app de Google.');
    if (!canal.id || !canal.refreshToken) {
      throw new Error('Google no devolvió un permiso permanente para ese canal. Vuelve a conectarlo.');
    }
    const canales = registro.canales.filter(c => c.id !== canal.id);
    canales.push(canal);
    const siguiente: RegistroYoutube = {
      ...registro,
      canales,
      activo: registro.activo && canales.some(c => c.id === registro.activo) ? registro.activo : canal.id,
      guardadoEn: new Date().toISOString(),
    };
    await this.guardar(siguiente);
    return siguiente;
  }

  async marcarActivo(idCanal: string): Promise<RegistroYoutube> {
    const registro = await this.leer();
    if (!registro) throw new Error('No hay canales conectados.');
    if (!registro.canales.some(c => c.id === idCanal)) {
      throw new Error('Ese canal no está entre los conectados.');
    }
    const siguiente: RegistroYoutube = { ...registro, activo: idCanal };
    await this.guardar(siguiente);
    return siguiente;
  }

  /** Quita un canal y conserva las credenciales, para no tener que volver a pegarlas. */
  async quitarCanal(idCanal: string): Promise<RegistroYoutube> {
    const registro = await this.leer();
    if (!registro) throw new Error('No hay canales conectados.');
    const canales = registro.canales.filter(c => c.id !== idCanal);
    const siguiente: RegistroYoutube = {
      ...registro,
      canales,
      activo: registro.activo === idCanal ? (canales[0]?.id ?? null) : registro.activo,
      guardadoEn: new Date().toISOString(),
    };
    await this.guardar(siguiente);
    return siguiente;
  }

  /** El permiso permanente de un canal, para pedir un acceso nuevo. */
  async permisoDe(idCanal: string): Promise<{ refreshToken: string; clientId: string; clientSecret: string } | null> {
    const registro = await this.leer();
    if (!registro) return null;
    const canal = registro.canales.find(c => c.id === idCanal);
    if (!canal) return null;
    return { refreshToken: canal.refreshToken, clientId: registro.clientId, clientSecret: registro.clientSecret };
  }

  async borrar(): Promise<void> {
    await fs.rm(this.file, { force: true });
  }
}
