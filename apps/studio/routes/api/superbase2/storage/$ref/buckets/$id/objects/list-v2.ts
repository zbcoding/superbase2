import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import { getStorageErrorStatus } from '@/lib/api/self-hosted/storage'
import { createSb2Handlers } from '@/lib/superbase2/route'
import { getStorageClient } from '@/lib/superbase2/storage-client'

type ListV2Options = Parameters<
  ReturnType<ReturnType<typeof getStorageClient>['storage']['from']>['listV2']
>[0]

export const Route = createFileRoute('/api/superbase2/storage/$ref/buckets/$id/objects/list-v2')({
  server: {
    handlers: createSb2Handlers(
      {
        POST: async ({ request, params }) => {
          const supabase = getStorageClient(params.ref)
          const body = await parseJsonBody<ListV2Options>(request)

          const { data, error } = await supabase.storage.from(params.id).listV2(body)
          if (error) {
            return Response.json(
              { error: error.message },
              { status: getStorageErrorStatus(error, 500) }
            )
          }

          return Response.json(data)
        },
      },
      { guard: 'project' }
    ),
  },
})
