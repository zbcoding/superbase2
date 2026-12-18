import { AsyncLocalStorage } from 'node:async_hooks'
import nodePath from 'node:path'

/**
 * Per-request snippets directory. SuperBase² keeps each project's SQL snippets
 * in its own folder; `lib/api/snippets.utils.ts` reads the active one from here
 * and falls back to `SNIPPETS_MANAGEMENT_FOLDER` outside a project request.
 */
const projectSnippetsDir = new AsyncLocalStorage<string>()

export const getSb2SnippetsDir = () => projectSnippetsDir.getStore()

/**
 * Ref of the project whose snippets folder (`<SNIPPETS_MANAGEMENT_FOLDER>/<ref>`)
 * is active, used to scope snippet and folder ids to that project.
 */
export const getSb2SnippetsRef = () => {
  const dir = getSb2SnippetsDir()
  return dir === undefined ? undefined : nodePath.basename(dir)
}

export const runWithSb2SnippetsDir = <T>(dir: string, fn: () => T): T =>
  projectSnippetsDir.run(dir, fn)
