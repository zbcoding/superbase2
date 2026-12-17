import { createFileRoute } from '@tanstack/react-router'

import { getAuthClient } from '@/lib/superbase2/auth-client'
import { createSb2Handlers } from '@/lib/superbase2/route'

export const Route = createFileRoute('/api/superbase2/auth/$ref/users/$id/factors')({
  server: {
    handlers: createSb2Handlers(
      {
        DELETE: async ({ params }) => {
          const supabase = getAuthClient(params.ref)
          const userId = params.id
          const { data: factors, error } = await supabase.auth.admin.mfa.listFactors({ userId })
          if (error) {
            return Response.json({ error: { message: error.message } }, { status: 400 })
          }

          const results = await Promise.all(
            (factors?.factors ?? []).map((factor) =>
              supabase.auth.admin.mfa.deleteFactor({ id: factor.id, userId })
            )
          )
          const failed = results.find((result) => result.error)
          if (failed?.error) {
            return Response.json({ error: { message: failed.error.message } }, { status: 400 })
          }

          return Response.json({ data: null, error: null })
        },
      },
      { guard: 'project' }
    ),
  },
})
