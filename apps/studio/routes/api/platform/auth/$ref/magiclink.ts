import { createFileRoute } from '@tanstack/react-router'

import { createSb2AuthSenderHandlers } from '@/lib/superbase2/auth-senders'

export const Route = createFileRoute('/api/platform/auth/$ref/magiclink')({
  server: {
    handlers: createSb2AuthSenderHandlers('magiclink', 'email', 'auth'),
  },
})
