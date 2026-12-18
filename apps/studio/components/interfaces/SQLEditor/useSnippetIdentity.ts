import { useParams } from 'common'
import { useMemo } from 'react'

import { generateSnippetTitle } from './SQLEditor.constants'
import { deriveSnippetIdentity } from './SQLEditor.utils'
import { generateUuid } from '@/lib/api/snippets.browser'
import { sb2SnippetIdScope } from '@/lib/superbase2/snippet-ids'
import { useSqlEditorV2StateSnapshot } from '@/state/sql-editor/sql-editor-state'

/**
 * Derives the stable snippet id + display name for the editor from the URL.
 *
 * For `/sql/new` (or no id) a fresh name + uuid are generated; otherwise the URL
 * id is used. `isLoading` is true while an existing snippet's content is still
 * being fetched.
 */
export function useSnippetIdentity() {
  const { id: urlId, ref } = useParams()
  const snapV2 = useSqlEditorV2StateSnapshot()

  // generate a new snippet title and an id to be used for new snippets. The dependency on urlId is to avoid a bug which
  // shows up when clicking on the SQL Editor while being in the SQL editor on a random snippet.
  const [generatedNewSnippetName, generatedId] = useMemo(() => {
    const name = generateSnippetTitle()
    // sb2: scope the id to the project, matching the server
    return [name, generateUuid([sb2SnippetIdScope(ref), `${name}.sql`])]
  }, [urlId, ref])

  const { id, isLoading } = deriveSnippetIdentity({
    urlId,
    generatedId,
    snippets: snapV2.snippets,
  })

  return { id, urlId, generatedNewSnippetName, isLoading }
}
