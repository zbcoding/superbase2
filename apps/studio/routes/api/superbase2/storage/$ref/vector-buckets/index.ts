import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import { storageErrorResponse } from '@/lib/api/self-hosted/storage'
import { createSb2Handlers } from '@/lib/superbase2/route'
import { getStorageClient } from '@/lib/superbase2/storage-client'

const createVectorBucketBodySchema = z.object({
  bucketName: z.string(),
})

export const Route = createFileRoute('/api/superbase2/storage/$ref/vector-buckets/')({
  server: {
    handlers: createSb2Handlers(
      {
        GET: async ({ params }) => {
          const supabase = getStorageClient(params.ref)
          const { data, error } = await supabase.storage.vectors.listBuckets()
          if (error) return storageErrorResponse(error, 500)

          return Response.json(data)
        },
        POST: async ({ request, params }) => {
          const supabase = getStorageClient(params.ref)
          const body = await parseJsonBody(request)
          const parsed = createVectorBucketBodySchema.safeParse(body)
          if (!parsed.success) {
            return Response.json({ error: { message: 'Invalid request body' } }, { status: 400 })
          }

          const { data, error } = await supabase.storage.vectors.createBucket(
            parsed.data.bucketName
          )
          if (error) return storageErrorResponse(error)
          return Response.json(data)
        },
      },
      { guard: 'project' }
    ),
  },
})
