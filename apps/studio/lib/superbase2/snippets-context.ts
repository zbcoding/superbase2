import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Per-request snippets directory. SuperBase² keeps each project's SQL snippets
 * in its own folder; `lib/api/snippets.utils.ts` reads the active one from here
 * and falls back to `SNIPPETS_MANAGEMENT_FOLDER` outside a project request.
 */
const projectSnippetsDir = new AsyncLocalStorage<string>()

export const getSb2SnippetsDir = () => projectSnippetsDir.getStore()

export const runWithSb2SnippetsDir = <T>(dir: string, fn: () => T): T =>
  projectSnippetsDir.run(dir, fn)
