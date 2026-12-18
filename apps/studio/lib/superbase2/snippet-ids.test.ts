import fs from 'node:fs/promises'
import os from 'node:os'
import nodePath from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { runWithSb2SnippetsDir } from './snippets-context'
import { createSqlSnippetSkeletonV2 } from '@/components/interfaces/SQLEditor/SQLEditor.utils'
import { generateDeterministicUuid } from '@/lib/api/snippets.browser'
import {
  createFolder,
  deleteSnippet,
  getSnippets,
  saveSnippet,
  SnippetSchema,
  updateSnippet,
} from '@/lib/api/snippets.utils'
import type * as Constants from '@/lib/constants'

const flags = vi.hoisted(() => ({ sb2Enabled: true, snippetsDir: '' }))
vi.mock('@/lib/constants', async (importOriginal) => ({
  ...(await importOriginal<typeof Constants>()),
  get SUPERBASE2_ENABLED() {
    return flags.sb2Enabled
  },
}))
// The stock folder (SNIPPETS_MANAGEMENT_FOLDER), used outside a project request.
vi.mock('@/lib/api/snippets.constants', () => ({
  get SNIPPETS_DIR() {
    return flags.snippetsDir
  },
}))

const REF_A = 'aaaaaaaaaaaaaaaaaaaa'
const REF_B = 'bbbbbbbbbbbbbbbbbbbb'

// Each SuperBase² project has its own snippets folder, but ids are derived from
// folder + file name. Unscoped, a snippet named "query" in project A and one in
// project B share an id: the client store keeps only one of them, and saving
// B's editor tab by id overwrites A's file.
let root: string
const inProject = <T>(ref: string, fn: () => Promise<T>) =>
  runWithSb2SnippetsDir(nodePath.join(root, ref), fn)

const snippet = (fields: { name: string; sql?: string; folder_id?: string | null }) =>
  SnippetSchema.parse({
    id: crypto.randomUUID(),
    type: 'sql',
    visibility: 'user',
    name: fields.name,
    folder_id: fields.folder_id ?? null,
    content: { sql: fields.sql ?? '', content_id: '', schema_version: '1.0' },
  })

const readSql = (ref: string, file: string) => fs.readFile(nodePath.join(root, ref, file), 'utf-8')

/** Id the SQL editor assigns to a new snippet while the browser is on `/project/<ref>`. */
const predictedId = (ref: string, fields: { name: string; folder_id?: string }) => {
  vi.stubGlobal('window', { location: { pathname: `/project/${ref}/sql/new` } })
  return createSqlSnippetSkeletonV2({ ...fields, sql: '', owner_id: 1, project_id: 1 }).id
}

beforeEach(async () => {
  root = await fs.mkdtemp(nodePath.join(os.tmpdir(), 'sb2-snippets-'))
  flags.sb2Enabled = true
  flags.snippetsDir = root
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await fs.rm(root, { recursive: true, force: true })
})

describe('sb2 snippet ids on the server', () => {
  it('gives same-named snippets and folders in two projects different ids', async () => {
    const savedA = await inProject(REF_A, () => saveSnippet(snippet({ name: 'query' })))
    const savedB = await inProject(REF_B, () => saveSnippet(snippet({ name: 'query' })))
    expect(savedB.id).not.toBe(savedA.id)

    const folderA = await inProject(REF_A, () => createFolder('reports'))
    const folderB = await inProject(REF_B, () => createFolder('reports'))
    expect(folderB.id).not.toBe(folderA.id)
  })

  it("never resolves project A's ids inside project B", async () => {
    const savedA = await inProject(REF_A, () =>
      saveSnippet(snippet({ name: 'query', sql: 'select 1;' }))
    )
    const savedB = await inProject(REF_B, () =>
      saveSnippet(snippet({ name: 'query', sql: 'select 2;' }))
    )

    await expect(inProject(REF_B, () => deleteSnippet(savedA.id))).rejects.toThrow('not found')
    await inProject(REF_B, () =>
      updateSnippet(savedB.id, { content: { sql: 'select 3;', content_id: '' } })
    )

    expect(await readSql(REF_A, 'query.sql')).toBe('select 1;')
    expect(await readSql(REF_B, 'query.sql')).toBe('select 3;')

    const { snippets } = await inProject(REF_B, () => getSnippets({ includeContent: false }))
    expect(snippets.map((s) => s.id)).toEqual([savedB.id])
  })
})

describe('sb2 snippet ids on the client', () => {
  it('predicts the id the server assigns in the same project', async () => {
    const saved = await inProject(REF_B, () => saveSnippet(snippet({ name: 'query' })))
    expect(predictedId(REF_B, { name: 'query' })).toBe(saved.id)
    expect(predictedId(REF_A, { name: 'query' })).not.toBe(saved.id)

    const folder = await inProject(REF_B, () => createFolder('reports'))
    const savedInFolder = await inProject(REF_B, () =>
      saveSnippet(snippet({ name: 'query', folder_id: folder.id }))
    )
    expect(predictedId(REF_B, { name: 'query', folder_id: folder.id })).toBe(savedInFolder.id)
  })

  it('keeps upstream ids when SuperBase² is disabled', async () => {
    flags.sb2Enabled = false
    const upstreamId = generateDeterministicUuid(['query.sql'])

    expect(predictedId(REF_B, { name: 'query' })).toBe(upstreamId)
    // Outside a project request the server serves the stock folder with unscoped ids.
    const saved = await saveSnippet(snippet({ name: 'query' }))
    expect(saved.id).toBe(upstreamId)
  })
})
