import type { StudioRedirect } from '../../redirects.shared'

// SB2 has no `default` project ref, so legacy self-hosted URLs go to the
// org-scoped multi-project home instead of looping on "You do not have
// access to this project".
const FALLBACK = '/org/default-org-slug'

export const SB2_SELF_HOSTED_REDIRECTS: StudioRedirect[] = [
  { source: '/', destination: FALLBACK, permanent: false },
  { source: '/register', destination: FALLBACK, permanent: false },
  { source: '/signup', destination: FALLBACK, permanent: false },
  { source: '/signin', destination: FALLBACK, permanent: false },
  { source: '/login', destination: FALLBACK, permanent: false },
  { source: '/log-in', destination: FALLBACK, permanent: false },
  // Old bookmarks deep inside the single-project UI would otherwise fan out to
  // dozens of failing /api/platform/projects/default/* calls.
  { source: '/project/default', destination: FALLBACK, permanent: false },
  { source: '/project/default/:path*', destination: FALLBACK, permanent: false },
  { source: '/project/:ref/building', destination: '/project/:ref', permanent: false },
]

export const isSb2Enabled = () => process.env.NEXT_PUBLIC_SUPERBASE2_ENABLED !== 'false'
