import type { AdminUserAttributes } from '@supabase/supabase-js'
import { createFileRoute } from '@tanstack/react-router'

import { parseJsonBody } from '@/lib/api/apiHelpers'
import { getAuthClient } from '@/lib/superbase2/auth-client'
import { createSb2Handlers } from '@/lib/superbase2/route'

export const Route = createFileRoute('/api/superbase2/auth/$ref/users/')({
  server: {
    handlers: createSb2Handlers(
      {
        POST: async ({ request, params }) => {
          const supabase = getAuthClient(params.ref)
          const body = await parseJsonBody<AdminUserAttributes>(request)
          const { data, error } = await supabase.auth.admin.createUser(body)

          if (error) return Response.json({ error: { message: error.message } }, { status: 400 })
          return Response.json(data.user)
        },
      },
      { guard: 'project' }
    ),
  },
})
