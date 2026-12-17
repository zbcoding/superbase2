/**
 * SuperBase² — authentication and CSRF protection for API routes.
 *
 * Two independent layers:
 *
 *  1. CSRF protection (checkCsrf) is ALWAYS active for mutating requests,
 *     regardless of SUPERBASE2_AUTH. It accepts a request when the Origin
 *     matches the configured public URL (covers the stock Studio UI, which
 *     can't send a custom token) OR a valid double-submit token is present
 *     (covers the sb2 dashboard page). A forged cross-site POST has neither,
 *     so it is rejected. This is the primary defense behind Kong basic-auth,
 *     which the browser replays automatically and therefore does NOT stop CSRF.
 *
 *  2. HTTP basic-auth (requireAuth) is defense-in-depth for when port 3000 is
 *     exposed directly (bypassing Kong). Active when SUPERBASE2_AUTH=true.
 *     NOTE: for this to work behind Kong, the dashboard route's basic-auth
 *     plugin must use `hide_credentials: false` so the Authorization header
 *     reaches Studio (see templates/kong-base.yml.tpl).
 */

import crypto from 'crypto'

import { getProject, isSuperBase2Enabled, isValidProjectRef } from './projects'

/**
 * Outcome of a guard: either a rejection to return as-is, or permission to
 * proceed, optionally with a Set-Cookie value to attach to the response.
 */
export type GuardResult = { reject: Response } | { reject?: undefined; setCookie?: string }

const PASS: GuardResult = {}

function reject(status: number, message: string, headers?: HeadersInit): GuardResult {
  return { reject: Response.json({ error: { message } }, { status, headers }) }
}

function basicAuthEnabled(): boolean {
  return process.env.SUPERBASE2_AUTH === 'true'
}

/** Basic-auth check (when SUPERBASE2_AUTH=true). */
export function requireAuth(request: Request): GuardResult {
  if (basicAuthEnabled()) return verifyBasicAuth(request)
  return PASS
}

/** Combined guard for sb2 API routes: basic-auth (when enabled) + CSRF. */
export function guardSb2(request: Request): GuardResult {
  const auth = requireAuth(request)
  if (auth.reject) return auth
  return checkCsrf(request)
}

/** guardSb2, plus SB2 must be enabled and `ref` must name a known project. */
export function guardSb2Project(request: Request, ref: string | undefined): GuardResult {
  const result = guardSb2(request)
  if (result.reject) return result
  if (!isSuperBase2Enabled()) return reject(404, 'SuperBase² is not enabled')
  if (!ref || !isValidProjectRef(ref) || !getProject(ref)) return reject(404, 'Project not found')
  return result
}

// ── Basic auth verification ──────────────────────────────────────────────────

function verifyBasicAuth(request: Request): GuardResult {
  const expectedUser = process.env.DASHBOARD_USERNAME || 'supabase'
  const expectedPass = process.env.DASHBOARD_PASSWORD

  // Fail closed: if basic-auth is enabled but no password is configured,
  // reject rather than silently allowing every request through.
  if (!expectedPass) {
    return reject(500, 'SUPERBASE2_AUTH is enabled but DASHBOARD_PASSWORD is not set')
  }

  const authHeader = request.headers.get('authorization')
  if (!authHeader || !authHeader.startsWith('Basic ')) {
    return reject(401, 'Authentication required', {
      'WWW-Authenticate': 'Basic realm="SuperBase²"',
    })
  }

  const decoded = Buffer.from(authHeader.slice(6), 'base64').toString('utf-8')
  const colonIndex = decoded.indexOf(':')
  if (colonIndex === -1) return reject(401, 'Invalid credentials')

  const user = decoded.slice(0, colonIndex)
  const pass = decoded.slice(colonIndex + 1)

  // Compare SHA-256 digests so both operands are fixed-length: this avoids the
  // length side-channel that a raw length check before timingSafeEqual leaks.
  const userMatch = crypto.timingSafeEqual(sha256(user), sha256(expectedUser))
  const passMatch = crypto.timingSafeEqual(sha256(pass), sha256(expectedPass))

  if (!userMatch || !passMatch) return reject(401, 'Invalid credentials')

  return PASS
}

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value).digest()
}

// ── CSRF protection ──────────────────────────────────────────────────────────

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * CSRF protection for mutating requests (POST, PATCH, DELETE, PUT).
 *
 * Always active. A mutating request is accepted when EITHER:
 *   - its Origin (or Referer) matches the configured public URL — covers the
 *     stock Studio UI, which cannot send a custom header; or
 *   - it carries a valid double-submit token — covers the sb2 dashboard page.
 *
 * A forged cross-site request has a foreign Origin and no token, so it is
 * rejected. Safe methods always pass and seed the token cookie.
 */
export function checkCsrf(request: Request): GuardResult {
  const isSafe = SAFE_METHODS.has(request.method)

  // Same-origin requests are not CSRF: a cross-site attacker cannot set the
  // Origin header to our public URL. This is what lets the stock Studio UI
  // (which doesn't send the sb2 token) mutate storage/auth/pg-meta safely.
  if (!isSafe && isSameOrigin(request)) return PASS

  const csrfCookie = parseCookie(request.headers.get('cookie') || '', 'sb2_csrf')

  if (!csrfCookie) {
    const token = crypto.randomBytes(32).toString('hex')
    const isHttps =
      process.env.NODE_ENV === 'production' || request.headers.get('x-forwarded-proto') === 'https'
    const setCookie = `sb2_csrf=${token}; Path=/; SameSite=Strict; Max-Age=86400${isHttps ? '; Secure' : ''}`
    if (isSafe) return { setCookie }
    return reject(403, 'CSRF token missing. Retry the request.', { 'Set-Cookie': setCookie })
  }

  if (isSafe) return PASS

  const csrfHeader = request.headers.get('x-sb2-csrf')
  const headerBuf = Buffer.from(csrfHeader || '')
  const cookieBuf = Buffer.from(csrfCookie)
  const csrfMatch =
    headerBuf.length === cookieBuf.length && crypto.timingSafeEqual(headerBuf, cookieBuf)
  if (!csrfHeader || !csrfMatch) return reject(403, 'CSRF token mismatch')

  return PASS
}

function parseCookie(cookieHeader: string, name: string): string | undefined {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${escapedName}=([^;]+)`))
  return match?.[1]
}

/**
 * True when the request's Origin (or Referer fallback) matches an allowed
 * origin derived from SUPABASE_PUBLIC_URL / API_EXTERNAL_URL.
 *
 * Comparing against the configured public URL (not the Host header) is
 * deliberate: behind Kong the upstream Host is the internal `studio:3000`,
 * so a host-based comparison would never match. When no public URL is
 * configured (e.g. bare local dev) there is nothing to compare against, so
 * this returns false and the request must fall back to the token check.
 */
function isSameOrigin(request: Request): boolean {
  const allowed = new Set<string>()
  for (const envUrl of [process.env.SUPABASE_PUBLIC_URL, process.env.API_EXTERNAL_URL]) {
    if (!envUrl) continue
    try {
      allowed.add(new URL(envUrl).origin)
    } catch {
      // Malformed env URL — ignore
    }
  }
  if (allowed.size === 0) return false

  const source = request.headers.get('origin') || request.headers.get('referer')
  if (!source) return false
  try {
    return allowed.has(new URL(source).origin)
  } catch {
    return false
  }
}
