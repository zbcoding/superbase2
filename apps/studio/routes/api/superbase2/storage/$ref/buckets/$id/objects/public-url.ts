import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import {
  getStoragePublicOrigin,
  missingStoragePublicUrlResponse,
  remapStoragePublicUrl,
} from '@/lib/api/self-hosted/storage'
import { createSb2Handlers } from '@/lib/superbase2/route'
import { getStorageClient } from '@/lib/superbase2/storage-client'

export const Route = createFileRoute('/api/superbase2/storage/$ref/buckets/$id/objects/public-url')(
  {
    server: {
      handlers: createSb2Handlers(
        {
          POST: async ({ request, params }) => {
            const supabase = getStorageClient(params.ref)
            const { path } = await parseJsonBody<{ path: string }>(request)

            const publicOrigin = getStoragePublicOrigin()
            if (!publicOrigin) return missingStoragePublicUrlResponse()

            const { data } = supabase.storage.from(params.id).getPublicUrl(path)

            // change the domain name to the SUPABASE_PUBLIC_URL since SUPABASE_URL is not accessible from the client
            data.publicUrl = remapStoragePublicUrl(data.publicUrl, publicOrigin)

            return Response.json(data)
          },
        },
        { guard: 'project' }
      ),
    },
  }
)
