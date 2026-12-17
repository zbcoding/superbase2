// wrapFetchWithSentry only adds a span, trace meta tags, and a flush. errors
// are captured in start.ts, because only the sentry middleware sees handler throws.
import './instrument.server.mjs'

import { wrapFetchWithSentry } from '@sentry/tanstackstart-react'
import handler, { createServerEntry, type ServerEntry } from '@tanstack/react-start/server-entry'

import { handleSb2Request } from '@/lib/superbase2/rewrites'

const requestHandler: ServerEntry = wrapFetchWithSentry({
  fetch(request: Request) {
    return handleSb2Request(request, process.env.NEXT_PUBLIC_BASE_PATH, async (sb2Request) =>
      handler.fetch(sb2Request)
    )
  },
})

// eslint-disable-next-line no-restricted-exports
export default createServerEntry(requestHandler)
