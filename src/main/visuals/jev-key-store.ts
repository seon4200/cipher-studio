import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

export interface SecretProtection {
  isEncryptionAvailable(): boolean
  encryptString(value: string): Buffer
  decryptString(value: Buffer): string
}

/** Same Electron safeStorage architecture as SIWC; never falls back to plaintext. */
export class JevKeyStore {
  private file: string
  constructor(userDataPath: string, private protection: SecretProtection) {
    this.file = path.join(userDataPath, 'jev', 'key.bin')
  }
  async configured(): Promise<boolean> {
    try { return (await fs.stat(this.file)).isFile() } catch { return false }
  }
  async save(key: string): Promise<void> {
    if (!this.protection.isEncryptionAvailable()) throw new Error('El cifrado del sistema no está disponible.')
    if (typeof key !== 'string' || !key.trim() || key.length > 16384 || /[\r\n\0]/.test(key))
      throw new Error('La clave está vacía o tiene un formato inválido.')
    const encrypted = this.protection.encryptString(key)
    await fs.mkdir(path.dirname(this.file), { recursive: true })
    const temporary = this.file + '.' + randomUUID() + '.tmp'
    try {
      await fs.writeFile(temporary, encrypted, { mode: 0o600, flag: 'wx' })
      await fs.rename(temporary, this.file)
    } finally { await fs.rm(temporary, { force: true }) }
  }
  async readForRequest(): Promise<string | null> {
    if (!await this.configured()) return null
    if (!this.protection.isEncryptionAvailable()) throw new Error('El cifrado del sistema no está disponible.')
    try { return this.protection.decryptString(await fs.readFile(this.file)) }
    catch { throw new Error('Windows no pudo descifrar la clave Jev para este usuario.') }
  }
}
