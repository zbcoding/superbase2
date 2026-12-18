import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// `generate-keys.sh --coolify` only prints env vars (no .env write, no prompt),
// so it has to work without a terminal: over ssh, in CI, or via curl | sh.
const script = resolve(__dirname, '../../../../docker/utils/generate-keys.sh')

function run(args: string[]) {
  // stdin 'ignore' = no terminal, as in ssh/CI/curl | sh
  return spawnSync('sh', [script, ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf-8',
    timeout: 20_000,
  })
}

describe('docker/utils/generate-keys.sh', () => {
  it('--coolify prints the Coolify env vars without a terminal', () => {
    const { status, stdout, stderr } = run(['--coolify'])
    expect(stderr).toBe('')
    expect(status).toBe(0)
    expect(stdout).toContain('SUPABASE_PUBLIC_URL=')
    expect(stdout).toContain('SERVICE_ROLE_KEY=')
  })

  it('still refuses to write .env without a terminal unless asked to', () => {
    const { status, stderr } = run([])
    expect(status).toBe(1)
    expect(stderr).toContain('--update-env')
  })
})
