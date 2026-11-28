import { Redis } from "@upstash/redis"

import type { TUpdRedisConfig } from "../types/TUpdRedisConfig"

const updateIfUnchanged = `
  if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
  redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
  return 1
`

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

function updateRecord(record: Record<string, unknown>, patch: Record<string, unknown>, mode: TUpdRedisConfig["mode"]) {
  if (mode === "push") return { ...record, ...patch }
  const updated = { ...record }
  for (const key of Object.keys(patch)) delete updated[key]
  return updated
}

function getUpdatedValue(current: unknown, config: TUpdRedisConfig): Record<string, unknown> | unknown[] | string {
  const { data, mode, update } = config
  if (update === "object") {
    if (!isRecord(current) || !isRecord(data)) return "Provide a property object to update the existing Redis object."
    return updateRecord(current, data, mode)
  }

  if (!Array.isArray(current)) return "The Redis key must contain an array."
  if (mode === "delete" && typeof data === "string") return current.filter(item => item !== data)
  if (!isRecord(data)) return "Provide a property object to update the items in the Redis array."
  return current.map(item => isRecord(item) ? updateRecord(item, data, mode) : item)
}

export async function updRedisAction(config: TUpdRedisConfig): Promise<void | string> {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return "Configure the project's Redis URL and token."
  }

  try {
    const redis = Redis.fromEnv({ automaticDeserialization: false })
    for (let attempt = 0; attempt < 3; attempt++) {
      const raw = await redis.get<string>(config.key)
      if (raw === null) return `No data found in ${config.key}.`

      const updated = getUpdatedValue(JSON.parse(raw), config)
      if (typeof updated === "string") return updated

      const updateResponse = await redis.eval<[string, string], number>(
        updateIfUnchanged, [config.key], [raw, JSON.stringify(updated)],
      )
      if (Number(updateResponse) === 1) return
    }

    return `The Redis value for ${config.key} changed during the update. Run the version again.`
  } catch {
    return `Could not update the Redis value for ${config.key}.`
  }
}
