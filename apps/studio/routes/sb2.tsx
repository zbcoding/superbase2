import { createFileRoute } from '@tanstack/react-router'

import { Sb2Dashboard } from '@/components/interfaces/SuperBase2/Sb2Dashboard'

export const Route = createFileRoute('/sb2')({
  component: Sb2Dashboard,
})
