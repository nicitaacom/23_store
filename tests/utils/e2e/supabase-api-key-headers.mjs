export function supabaseApiKeyHeaders(apiKey) {
  const headers = { apikey: apiKey }
  if (!apiKey.startsWith("sb_publishable_") && !apiKey.startsWith("sb_secret_")) {
    headers.authorization = `Bearer ${apiKey}`
  }
  return headers
}
