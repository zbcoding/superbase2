import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import { storageErrorResponse } from '@/lib/api/self-hosted/storage'
import { createSb2Handlers } from '@/lib/superbase2/route'
import { getStorageClient } from '@/lib/superbase2/storage-client'

export const Route = createFileRoute('/api/superbase2/storage/$ref/buckets/$id/objects/')({
  server: {
    handlers: createSb2Handlers(
      {
        DELETE: async ({ request, params }) => {
          const supabase = getStorageClient(params.ref)
          const { paths } = await parseJsonBody<{ paths: string[] }>(request)

          const { data, error } = await supabase.storage.from(params.id).remove(paths)
          if (error) return storageErrorResponse(error)

          return Response.json(data)
        },
      },
      { guard: 'project' }
    ),
  },
})
