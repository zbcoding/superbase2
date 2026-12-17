import { createFileRoute } from '@tanstack/react-router'

import { createSb2AuthSenderHandlers } from '@/lib/superbase2/auth-senders'

export const Route = createFileRoute('/api/platform/auth/$ref/recover')({
  server: { handlers: createSb2AuthSenderHandlers('recover', 'email', 'auth') },
})
