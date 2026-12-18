import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import { storageErrorResponse } from '@/lib/api/self-hosted/storage'
import { createSb2Handlers } from '@/lib/superbase2/route'
import { getStorageClient } from '@/lib/superbase2/storage-client'

type CreateIndexOptions = Parameters<
  ReturnType<ReturnType<typeof getStorageClient>['storage']['vectors']['from']>['createIndex']
>[0]

type CreateVectorIndexBody = Pick<
  CreateIndexOptions,
  'indexName' | 'dataType' | 'dimension' | 'distanceMetric'
> & { metadataKeys?: string[] }

export const Route = createFileRoute('/api/superbase2/storage/$ref/vector-buckets/$id/indexes/')({
  server: {
    handlers: createSb2Handlers(
      {
        GET: async ({ params }) => {
          const supabase = getStorageClient(params.ref)
          const bucket = supabase.storage.vectors.from(params.id)
          const { data, error } = await bucket.listIndexes({ maxResults: 100 })

          if (error) return storageErrorResponse(error, 500)

          const indexes = await Promise.all(
            data.indexes.map(
              async ({ indexName }) => (await bucket.getIndex(indexName)).data?.index
            )
          )

          return Response.json({ indexes, nextToken: data.nextToken })
        },
        POST: async ({ request, params }) => {
          const supabase = getStorageClient(params.ref)
          const { indexName, dataType, dimension, distanceMetric, metadataKeys } =
            await parseJsonBody<CreateVectorIndexBody>(request)

          const { data, error } = await supabase.storage.vectors.from(params.id).createIndex({
            indexName,
            dataType,
            dimension,
            distanceMetric,
            metadataConfiguration: { nonFilterableMetadataKeys: metadataKeys },
          })
          if (error) return storageErrorResponse(error)
          return Response.json(data)
        },
      },
      { guard: 'project' }
    ),
  },
})
