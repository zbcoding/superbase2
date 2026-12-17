import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import { storageErrorResponse } from '@/lib/api/self-hosted/storage'
import { createSb2Handlers } from '@/lib/superbase2/route'
import { getStorageClient } from '@/lib/superbase2/storage-client'

interface UpdateBucketBody {
  public: boolean
  allowed_mime_types?: string[] | null
  file_size_limit?: number | string | null
}

export const Route = createFileRoute('/api/superbase2/storage/$ref/buckets/$id/')({
  server: {
    handlers: createSb2Handlers(
      {
        GET: async ({ params }) => {
          const supabase = getStorageClient(params.ref)
          const { data, error } = await supabase.storage.getBucket(params.id)
          if (error) return storageErrorResponse(error)

          return Response.json(data)
        },
        PATCH: async ({ request, params }) => {
          const supabase = getStorageClient(params.ref)
          const {
            public: isPublicBucket,
            allowed_mime_types: allowedMimeTypes,
            file_size_limit: fileSizeLimit,
          } = await parseJsonBody<UpdateBucketBody>(request)

          const { data, error } = await supabase.storage.updateBucket(params.id, {
            public: isPublicBucket,
            allowedMimeTypes,
            fileSizeLimit,
          })
          if (error) return storageErrorResponse(error)

          return Response.json(data)
        },
        DELETE: async ({ params }) => {
          const supabase = getStorageClient(params.ref)
          const { data, error } = await supabase.storage.deleteBucket(params.id)
          if (error) return storageErrorResponse(error)

          return Response.json(data)
        },
      },
      { guard: 'project' }
    ),
  },
})
