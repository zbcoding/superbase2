import { afterEach, describe, expect, it, vi } from 'vitest'

import { matchRedirect } from '../../redirects.shared'

// sb2 has no `default` project, so legacy self-hosted URLs must not land on
// /project/default (which loops on "You do not have access to this project").
describe('SuperBase² self-hosted redirects', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('sends legacy /project/default deep links to the org home', () => {
    expect(
      matchRedirect({ pathname: '/project/default/editor', search: {}, isPlatform: false })
    ).toEqual({ destination: '/org/default-org-slug', permanent: false })
  })

  it('keeps upstream self-hosted redirects when SuperBase² is disabled', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPERBASE2_ENABLED', 'false')
    expect(matchRedirect({ pathname: '/', search: {}, isPlatform: false })).toEqual({
      destination: '/project/default',
      permanent: false,
    })
    expect(
      matchRedirect({ pathname: '/project/default/editor', search: {}, isPlatform: false })
    ).toBeNull()
  })
})
