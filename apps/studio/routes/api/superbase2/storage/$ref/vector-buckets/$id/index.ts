import { createFileRoute } from '@tanstack/react-router'

import { storageErrorResponse } from '@/lib/api/self-hosted/storage'
import { createSb2Handlers } from '@/lib/superbase2/route'
import { getStorageClient } from '@/lib/superbase2/storage-client'

export const Route = createFileRoute('/api/superbase2/storage/$ref/vector-buckets/$id/')({
  server: {
    handlers: createSb2Handlers(
      {
        GET: async ({ params }) => {
          const supabase = getStorageClient(params.ref)
          const { data, error } = await supabase.storage.vectors.getBucket(params.id)
          if (error) return storageErrorResponse(error)
          return Response.json(data.vectorBucket)
        },
        DELETE: async ({ params }) => {
          const supabase = getStorageClient(params.ref)
          const { data, error } = await supabase.storage.vectors.deleteBucket(params.id)
          if (error) return storageErrorResponse(error)
          return Response.json(data)
        },
      },
      { guard: 'project' }
    ),
  },
})
