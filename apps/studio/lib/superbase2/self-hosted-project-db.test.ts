import { beforeEach, describe, expect, it, vi } from 'vitest'

import { generateTypescriptTypes } from '@/lib/api/self-hosted/generate-types'
import { getDatabaseOperations, getDebuggingOperations } from '@/lib/api/self-hosted/mcp'
import { applyAndTrackMigrations, listMigrationVersions } from '@/lib/api/self-hosted/migrations'

// In SuperBase² every project has its own database. The self-hosted helpers
// behind MCP and the v1 API must target the project named by the ref; dropping
// it silently reads (or migrates!) the main stack's database instead.

const { executeQuery, getLints, fetchGet } = vi.hoisted(() => ({
  executeQuery: vi.fn(),
  getLints: vi.fn(),
  fetchGet: vi.fn(),
}))

vi.mock('@/lib/api/self-hosted/query', () => ({ executeQuery }))
vi.mock('@/lib/api/self-hosted/lints', () => ({ getLints }))
vi.mock('@/data/fetchers', () => ({ fetchGet }))
vi.mock('@/lib/api/self-hosted/util', () => ({
  assertSelfHosted: vi.fn(),
  getConnectionString: ({ ref }: { ref?: string }) => `postgresql://db/${ref ?? 'main'}`,
  encryptString: (value: string) => `enc(${value})`,
}))

const REF = 'aaaaaaaaaaaaaaaaaaaa'

beforeEach(() => {
  executeQuery.mockReset().mockResolvedValue({ data: [], error: undefined })
  getLints.mockReset().mockResolvedValue({ data: [], error: undefined })
  fetchGet.mockReset().mockResolvedValue({ types: '' })
})

describe('self-hosted helpers target the project database', () => {
  it('migrations run against the given project', async () => {
    await listMigrationVersions({ ref: REF })
    await applyAndTrackMigrations({ query: 'create table t ()', name: 'm', ref: REF })

    expect(executeQuery.mock.calls.length).toBeGreaterThan(0)
    for (const [options] of executeQuery.mock.calls) {
      expect(options.ref).toBe(REF)
    }
  })

  it("type generation reads the project's database, not pg-meta's default", async () => {
    await generateTypescriptTypes({ ref: REF })
    const [, { headers }] = fetchGet.mock.lastCall!
    expect(headers['x-connection-encrypted']).toBe(`enc(postgresql://db/${REF})`)
  })

  it('type generation without a ref keeps the upstream behavior', async () => {
    const headers = { Authorization: 'Bearer token' }
    await generateTypescriptTypes({ headers })
    expect(fetchGet.mock.lastCall![1]).toEqual({ headers })
  })

  it('MCP migration and advisor tools pass the project ref through', async () => {
    const db = getDatabaseOperations({})
    await db.listMigrations(REF)
    await db.applyMigration(REF, { query: 'select 1', name: 'm' })
    for (const [options] of executeQuery.mock.calls) {
      expect(options.ref).toBe(REF)
    }

    const debugging = getDebuggingOperations({})
    await debugging.getSecurityAdvisors(REF)
    await debugging.getPerformanceAdvisors(REF)
    expect(getLints).toHaveBeenCalledTimes(2)
    for (const [options] of getLints.mock.calls) {
      expect(options.ref).toBe(REF)
    }
  })
})
