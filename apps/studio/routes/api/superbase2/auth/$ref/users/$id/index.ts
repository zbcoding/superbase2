import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import { getAuthClient } from '@/lib/superbase2/auth-client'
import { createSb2Handlers } from '@/lib/superbase2/route'

export const Route = createFileRoute('/api/superbase2/auth/$ref/users/$id/')({
  server: {
    handlers: createSb2Handlers(
      {
        PATCH: async ({ request, params }) => {
          const supabase = getAuthClient(params.ref)
          const { ban_duration } = await parseJsonBody<{
            ban_duration?: string
          }>(request)
          const { data, error } = await supabase.auth.admin.updateUserById(params.id, {
            ban_duration,
          })

          if (error) return Response.json({ error: { message: error.message } }, { status: 400 })
          return Response.json(data.user)
        },
        DELETE: async ({ params }) => {
          const supabase = getAuthClient(params.ref)
          const { data, error } = await supabase.auth.admin.deleteUser(params.id)

          if (error) return Response.json({ error: { message: error.message } }, { status: 400 })
          return Response.json(data)
        },
      },
      { guard: 'project' }
    ),
  },
})
