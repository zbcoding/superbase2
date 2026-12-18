import { IS_PLATFORM } from 'common'

import { SUPERBASE2_ENABLED } from '@/lib/constants'

const PROJECT_REF_IN_PATH = /\/project\/([^/]+)/

/**
 * Self-hosted snippet and folder ids are derived from folder + file name, but
 * SuperBase² keeps a snippets folder per project, so the same name in two
 * projects would share an id. Ids are therefore prefixed with the project ref,
 * as the server does in `lib/api/snippets.utils.ts`; both sides must agree so
 * the client can predict a new snippet's id.
 *
 * Returns undefined (no prefix, upstream ids) outside SuperBase² self-hosting.
 * Without an explicit ref it uses the `/project/<ref>` of the current page,
 * which is where every snippet is created.
 */
export function sb2SnippetIdScope(projectRef?: string): string | undefined {
  if (!SUPERBASE2_ENABLED || IS_PLATFORM) return undefined
  if (projectRef !== undefined || typeof window === 'undefined') return projectRef
  return PROJECT_REF_IN_PATH.exec(window.location.pathname)?.[1]
}
