import { spawnSync } from 'node:child_process'

const command = process.argv[2]
if (!['dev', 'generate'].includes(command)) throw new Error('Use dev or generate')
const result = spawnSync(process.execPath, ['node_modules/nuxt/bin/nuxt.mjs', command, ...process.argv.slice(3)], {
  stdio: 'inherit', env: { ...process.env, NUXT_PUBLIC_DEMO: 'true' }
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
