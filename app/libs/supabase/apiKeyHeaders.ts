/**
 * Legacy anon/service-role JWTs need Authorization to select their Postgres role.
 * New publishable/secret keys are opaque API keys and must only be sent as `apikey`.
 */
export function supabaseApiKeyHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: apiKey }
  if (!apiKey.startsWith("sb_publishable_") && !apiKey.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${apiKey}`
  }
  return headers
}
