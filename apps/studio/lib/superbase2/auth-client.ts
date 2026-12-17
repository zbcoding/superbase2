import { createClient, SupabaseClient } from '@supabase/supabase-js'

import { getProject, isSuperBase2Enabled, isValidProjectRef } from './projects'

/**
 * Resolve a supabase-js client for `/platform/auth/[ref]/...` admin requests.
 *
 * In SuperBase² mode each project has its own GoTrue container with its own
 * JWT_SECRET, reachable through the main Kong's per-project route
 * (`/project/<ref>/auth/v1/...`). The stock handlers always create a client
 * against the main-stack `SUPABASE_URL` + `SUPABASE_SERVICE_KEY`, which writes
 * users into the shared `postgres` DB instead of the per-project DB.
 */
export function getAuthClient(ref: string | undefined): SupabaseClient {
  const client = getSuperbase2AuthClient(ref)
  if (client) return client

  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!)
}

export function getSuperbase2AuthClient(ref: string | undefined): SupabaseClient | undefined {
  if (isSuperBase2Enabled() && ref && isValidProjectRef(ref)) {
    const project = getProject(ref)
    if (project) {
      const kongUrl = process.env.SUPABASE_URL || 'http://kong:8000'
      return createClient(`${kongUrl}/project/${ref}`, project.service_role_key)
    }
  }

  return undefined
}

/**
 * Resolve the per-project GoTrue base URL + service-role key for raw
 * fetch-based handlers (invite/magiclink/otp/recover) that don't go through
 * supabase-js.
 */
export function getAuthEndpoint(ref: string | undefined): { url: string; serviceKey: string } {
  const endpoint = getSuperbase2AuthEndpoint(ref)
  if (endpoint) return endpoint

  return {
    url: `${process.env.SUPABASE_URL}/auth/v1`,
    serviceKey: process.env.SUPABASE_SERVICE_KEY!,
  }
}

export function getSuperbase2AuthEndpoint(
  ref: string | undefined
): { url: string; serviceKey: string } | undefined {
  if (isSuperBase2Enabled() && ref && isValidProjectRef(ref)) {
    const project = getProject(ref)
    if (project) {
      const kongUrl = process.env.SUPABASE_URL || 'http://kong:8000'
      return {
        url: `${kongUrl}/project/${ref}/auth/v1`,
        serviceKey: project.service_role_key,
      }
    }
  }

  return undefined
}
