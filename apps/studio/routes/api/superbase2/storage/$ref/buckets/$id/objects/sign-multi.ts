import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import {
  getStoragePublicOrigin,
  missingStoragePublicUrlResponse,
  remapStoragePublicUrl,
  storageErrorResponse,
} from '@/lib/api/self-hosted/storage'
import { createSb2Handlers } from '@/lib/superbase2/route'
import { getStorageClient } from '@/lib/superbase2/storage-client'

export const Route = createFileRoute('/api/superbase2/storage/$ref/buckets/$id/objects/sign-multi')(
  {
    server: {
      handlers: createSb2Handlers(
        {
          POST: async ({ request, params }) => {
            const supabase = getStorageClient(params.ref)
            const { path, expiresIn = 60 * 60 * 24 } = await parseJsonBody<{
              path: string[]
              expiresIn?: number
            }>(request)

            const publicOrigin = getStoragePublicOrigin()
            if (!publicOrigin) return missingStoragePublicUrlResponse()

            const { data, error } = await supabase.storage
              .from(params.id)
              .createSignedUrls(path, expiresIn)

            if (error) return storageErrorResponse(error)

            const remapped = (data ?? []).map((item) => {
              if (!item.signedUrl) return item
              return {
                ...item,
                signedUrl: remapStoragePublicUrl(item.signedUrl, publicOrigin),
              }
            })

            return Response.json(remapped, { status: 201 })
          },
        },
        { guard: 'project' }
      ),
    },
  }
)
