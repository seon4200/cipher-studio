import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { PaginaConToken } from './facebook';

/**
 * ALMACÉN DE LAS PÁGINAS · la misma arquitectura que `src/main/visuals/jev-key-store.ts`,
 * que ya está probada en producción: safeStorage de Electron (que en Windows es DPAPI, atado
 * a tu usuario), fichero con permisos 0600, escritura atómica, y NUNCA una caída a texto
 * plano. Si el cifrado del sistema no está disponible, esto falla a la vista en vez de
 * guardar los tokens legibles.
 *
 * Diferencia con el de Jev: ahí se guarda una clave sola; aquí un registro con las tres
 * Páginas, sus tokens y los permisos, serializado a JSON antes de cifrarlo.
 *
 * El fichero NO va al proyecto ni al repositorio: vive en la carpeta de datos de usuario de
 * la app. Así no hay forma de que un token acabe en un commit.
 */

export interface SecretProtection {
  isEncryptionAvailable(): boolean;
  encryptString(value: string): Buffer;
  decryptString(value: Buffer): string;
}

export interface RegistroPublicar {
  version: 1;
  paginas: PaginaConToken[];
  permisos: string[];
  activa: string | null;
  guardadoEn: string;
  /** Nombres de Páginas que Facebook listó sin token. Opcional: los registros guardados
   *  antes de que esto existiera no lo traen, y se leen igual. */
  sinToken?: string[];
}

const LIMITE_BYTES = 256 * 1024;

export class PaginasStore {
  private file: string;

  constructor(userDataPath: string, private protection: SecretProtection) {
    this.file = path.join(userDataPath, 'publicar', 'facebook.bin');
  }

  cifradoDisponible(): boolean {
    try { return this.protection.isEncryptionAvailable(); } catch { return false; }
  }

  async configurado(): Promise<boolean> {
    try { return (await fs.stat(this.file)).isFile(); } catch { return false; }
  }

  async guardar(registro: RegistroPublicar): Promise<void> {
    if (!this.cifradoDisponible()) {
      throw new Error('El cifrado del sistema no está disponible, así que no se guarda nada: los tokens no se escriben en claro.');
    }
    if (!registro || registro.version !== 1 || !Array.isArray(registro.paginas) || !registro.paginas.length) {
      throw new Error('El registro de Páginas está vacío o mal formado.');
    }
    const texto = JSON.stringify(registro);
    if (texto.length > LIMITE_BYTES) throw new Error('El registro de Páginas es absurdamente grande.');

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
  async leer(): Promise<RegistroPublicar | null> {
    if (!await this.configurado()) return null;
    if (!this.cifradoDisponible()) {
      throw new Error('El cifrado del sistema no está disponible, así que no se pueden leer las Páginas guardadas.');
    }
    let texto: string;
    try {
      texto = this.protection.decryptString(await fs.readFile(this.file));
    } catch {
      throw new Error('Windows no pudo descifrar las Páginas guardadas para este usuario. Vuelve a conectar.');
    }
    let registro: any;
    try { registro = JSON.parse(texto); } catch {
      throw new Error('El archivo de Páginas está corrupto. Vuelve a conectar.');
    }
    if (!registro || registro.version !== 1 || !Array.isArray(registro.paginas)) {
      throw new Error('El archivo de Páginas tiene un formato que esta versión no entiende.');
    }
    return registro as RegistroPublicar;
  }

  /** Para una llamada concreta: el token de una Página, o null si no está. */
  async tokenDe(idPagina: string): Promise<string | null> {
    const registro = await this.leer();
    if (!registro) return null;
    const pagina = registro.paginas.find(p => p.id === idPagina);
    return pagina ? pagina.token : null;
  }

  async marcarActiva(idPagina: string): Promise<RegistroPublicar> {
    const registro = await this.leer();
    if (!registro) throw new Error('No hay Páginas conectadas.');
    if (!registro.paginas.some(p => p.id === idPagina)) {
      throw new Error('Esa Página no está entre las conectadas.');
    }
    const siguiente: RegistroPublicar = { ...registro, activa: idPagina };
    await this.guardar(siguiente);
    return siguiente;
  }

  async borrar(): Promise<void> {
    await fs.rm(this.file, { force: true });
  }
}
