import { createFileRoute } from '@tanstack/react-router'

import { createSb2AuthSenderHandlers } from '@/lib/superbase2/auth-senders'

export const Route = createFileRoute('/api/superbase2/auth/$ref/invite')({
  server: {
    handlers: createSb2AuthSenderHandlers('invite', 'email', 'project'),
  },
})
