import { app, safeStorage } from 'electron'
import path from 'node:path'
import fs from 'node:fs/promises'
import os from 'node:os'
import net from 'node:net'
import { JevKeyStore } from '../src/main/visuals/jev-key-store'
app.setName('cipher-studio')
app.setPath('userData', path.join(app.getPath('appData'), 'cipher-studio'))
app.whenReady().then(async () => {
  let stage = 'INPUT'
  let temporary = ''
  const selfTest = process.argv.includes('--self-test')
  try {
    const pipeName = process.argv.find(value => value.startsWith('--pipe='))?.slice(7)
    if (!pipeName || !/^cipher-jev-[a-f0-9]{32}$/.test(pipeName)) throw new Error()
    const stream = net.connect('\\\\.\\pipe\\' + pipeName)
    stream.setTimeout(30000, () => stream.destroy(new Error('INPUT_TIMEOUT')))
    let input = ''
    for await (const chunk of stream) {
      input += chunk.toString('utf8')
      if (input.length > 20000) throw new Error()
    }
    stage = !input.length ? 'JSON_EMPTY' : input.includes('\u0000') ? 'JSON_ENCODING' : input.charCodeAt(0) === 0xfeff ? 'JSON_BOM' : 'JSON'
    const payload = JSON.parse(input)
    input = ''
    stage = 'ENCRYPTION'
    if (selfTest) temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'cipher-jev-cli-test-'))
    const store = new JevKeyStore(temporary || app.getPath('userData'), safeStorage)
    await store.save(payload.key)
    stage = 'VERIFY'
    if (await store.readForRequest() !== payload.key) throw new Error()
    if (selfTest && (await fs.readFile(path.join(temporary, 'jev', 'key.bin'))).includes(Buffer.from(payload.key))) throw new Error()
    payload.key = ''
    if (temporary) await fs.rm(temporary, { recursive: true, force: true })
    console.log(selfTest ? 'CIPHER_JEV_SELF_TEST_OK' : 'CIPHER_JEV_SAVED_OK')
    app.exit(0)
  } catch {
    if (temporary) await fs.rm(temporary, { recursive: true, force: true }).catch(() => {})
    console.error('CIPHER_JEV_ERROR_' + stage)
    app.exit(1)
  }
})
