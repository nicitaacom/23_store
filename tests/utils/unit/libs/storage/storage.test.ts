import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { storageConfig } from "@/config/storageConfig"

import { activeStorageProvider } from "@/libs/storage/config"
import { cancelStorageCapacity, reserveStorageCapacity, STORAGE_CAPACITY_BYTES } from "@/libs/storage/capacity"
import { completeBackupStorageUploads, completeStorageUpload, prepareBackupStorageUploads, prepareStorageUpload, validateStorageUpload } from "@/libs/storage/uploads"
import { isStoragePath, resolveStorageReference, STORAGE_BUCKETS, storagePublicUrl } from "@/libs/storage/references"
import type { TStorageActor } from "@/libs/storage/authorization"
import type { IStorageProvider, TStorageObject, TStorageUploadRequest, TStorageUploadSession } from "@/ts/storage"

const state = vi.hoisted(() => {
  const values = new Map<string, unknown>()
  const hashes = new Map<string, Record<string, string>>()
  return { values, hashes, provider: null as IStorageProvider | null,
    redis: {
      get: vi.fn(async (key: string) => values.get(key) ?? null),
      set: vi.fn(async (key: string, value: unknown, options?: { nx?: boolean }) => {
        if (options?.nx && values.has(key)) return null
        values.set(key, value); return "OK"
      }),
      del: vi.fn(async (key: string) => Number(values.delete(key))),
      eval: vi.fn(async (script: string, keys: string[], args: string[]) => {
        if (values.get(keys[0]) !== args[0]) return 0
        if (script.includes("expire")) return 1
        return Number(values.delete(keys[0]))
      }),
      hset: vi.fn(async (key: string, record: Record<string, string>) => { hashes.set(key, { ...hashes.get(key), ...record }); return 1 }),
      hgetall: vi.fn(async (key: string) => hashes.get(key) ?? null),
      hexists: vi.fn(async (key: string, field: string) => Number(Object.hasOwn(hashes.get(key) ?? {}, field))),
      hdel: vi.fn(async (key: string, ...fields: string[]) => { const record = hashes.get(key); for (const field of fields) if (record) delete record[field]; return fields.length }),
      lpush: vi.fn(async () => 1),
    },
  }
})
vi.mock("@/libs/storage/state", () => ({ storageRedis: () => state.redis,
  uploadKey: (id: string) => `upload:${id}`,
  fileKey: ({ reference }: TStorageUploadSession) => `lock:${reference.provider}:${reference.bucket}/${reference.path}`,
  releaseFileLock: async (session: TStorageUploadSession, id: string) => {
    const key = `lock:${session.reference.provider}:${session.reference.bucket}/${session.reference.path}`
    if (state.values.get(key) === id) state.values.delete(key)
  },
}))
vi.mock("@/libs/storage/authorization", () => ({
  StorageRequestError: class extends Error { status: number; constructor(message: string, status = 400) { super(message); this.status = status } },
  authorizedStorageFolder: vi.fn(async (actor: TStorageActor) => actor.guest ? actor.guestFolder : "verifiedowner"),
}))
vi.mock("@/libs/storage/providers", () => ({ storageProvider: () => state.provider,
  listStorageObjects: async (provider: IStorageProvider, bucket: TStorageObject["bucket"], prefix: string) => (await provider.list(bucket, prefix)).objects,
}))

const actor: TStorageActor = { id: "verified-user", email: "owner@example.com", admin: false, guest: false, guestFolder: null }
const input: TStorageUploadRequest = { bucket: "23_avatar-images", filename: "avatar.png", contentType: "image/png", size: 8 }
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
let files: Map<string, TStorageObject>

function installProvider(name: "supabase" | "r2"): IStorageProvider {
  const provider: IStorageProvider = {
    name,
    list: vi.fn(async (bucket, prefix = "") => ({ objects: [...files.values()].filter(file => file.bucket === bucket && file.path.startsWith(prefix)), cursor: null })),
    inspect: vi.fn(async (bucket, path, staging = false) => files.get(staging ? `staging/${path}` : `${bucket}/${path}`) ?? null),
    signUpload: vi.fn(async () => ({ signedUrl: "https://private.example/signed", headers: { "Content-Type": "image/png" }, formField: null })),
    signDownload: vi.fn(async () => "https://private.example/download"),
    readSample: vi.fn(async () => png),
    publish: vi.fn(async session => {
      const object = files.get(`staging/${session.stagePath}`)
      if (!object) throw new Error("Staged file missing")
      files.set(`${session.reference.bucket}/${session.reference.path}`, { ...object, ...session.reference })
    }),
    delete: vi.fn(async (bucket, path, staging = false) => { files.delete(staging ? `staging/${path}` : `${bucket}/${path}`) }),
    listStaging: vi.fn(async () => ({ objects: [], cursor: null })),
    publicUrl: (bucket, path) => storagePublicUrl(name, bucket, path),
    measureBytes: vi.fn(async () => [...files.values()].reduce((bytes, file) => bytes + file.size, 0)),
  }
  state.provider = provider
  return provider
}
function stage(id: string, overrides: Partial<TStorageObject> = {}) {
  const session = state.values.get(`upload:${id}`) as TStorageUploadSession
  files.set(`staging/${session.stagePath}`, { ...session.reference, path: session.stagePath, size: session.size,
    contentType: session.contentType, updatedAt: new Date().toISOString(), etag: "staged-etag", ...overrides })
}

const initialStorageConfig = { ...storageConfig }
afterEach(() => { Object.assign(storageConfig, initialStorageConfig) })

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-10-11T12:00:00Z"))
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://source.example")
  vi.stubEnv("NEXT_PUBLIC_R2_PUBLIC_URL", "https://files.example")
  storageConfig.migrationPaused = false
  state.values.clear(); state.hashes.clear(); files = new Map(); vi.clearAllMocks()
})
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers() })

describe("configured storage references", () => {
  it("uses R2 by default and preserves an explicit Supabase rollback selection", () => {
    expect(activeStorageProvider()).toBe("r2")
    storageConfig.provider = "supabase"
    expect(activeStorageProvider()).toBe("supabase")
  })
  it.each(STORAGE_BUCKETS)("round trips encoded names in %s through both providers", bucket => {
    for (const provider of ["supabase", "r2"] as const) {
      const path = `owner/product/файл ${"長".repeat(100)}.png`
      expect(resolveStorageReference(`${storagePublicUrl(provider, bucket, path)}?v=1`)).toEqual({ provider, bucket, path })
    }
  })
  it("preserves external URLs and rejects encoded separators and unsafe paths", () => {
    expect(resolveStorageReference("https://unconfigured.supabase.co/storage/v1/object/public/23_avatar-images/a.png")).toBeNull()
    expect(resolveStorageReference("https://files.example/23_avatar-images/owner%2Fother/file.png")).toBeNull()
    for (const path of ["../file", "/absolute", "a//b", "a\\b", "a/./b", "a\0b"]) expect(isStoragePath(path)).toBe(false)
  })
})

describe("ADMIN backup provider selection", () => {
  const admin = { ...actor, admin: true }
  beforeEach(() => { storageConfig.provider = "supabase"; installProvider("r2") })
  it("allows an ADMIN to copy to R2 while live storage remains Supabase", async () => {
    const destinations = await prepareBackupStorageUploads(admin, [input], "r2")
    expect(destinations[0].reference.provider).toBe("r2")
    expect(storageConfig.provider).toBe("supabase")
  })
  it("skips existing paths before reserving capacity or signing uploads, and overwrites when unchecked", async () => {
    const provider = state.provider!
    files.set(`${input.bucket}/${input.filename}`, { provider: "r2", bucket: input.bucket, path: input.filename,
      size: input.size, contentType: input.contentType, updatedAt: null, etag: "existing" })
    expect(await prepareBackupStorageUploads(admin, [input], "r2", true)).toEqual([
      { skipped: true, reason: "already-exists", reference: { provider: "r2", bucket: input.bucket, path: input.filename } },
    ])
    expect(provider.signUpload).not.toHaveBeenCalled()
    expect(provider.measureBytes).not.toHaveBeenCalled()
    expect(state.values.size).toBe(0)
    const destinations = await prepareBackupStorageUploads(admin, [input], "r2", false)
    expect(destinations[0]).toHaveProperty("uploadId")
    expect(provider.signUpload).toHaveBeenCalledOnce()
    expect(provider.measureBytes).toHaveBeenCalledOnce()
  })
  it("reserves and signs only missing files in a mixed skip batch", async () => {
    const provider = state.provider!
    files.set(`${input.bucket}/${input.filename}`, { provider: "r2", bucket: input.bucket, path: input.filename,
      size: input.size, contentType: input.contentType, updatedAt: null, etag: "existing" })
    const destinations = await prepareBackupStorageUploads(admin, [input, { ...input, filename: "new.png" }], "r2", true)
    expect(destinations).toHaveLength(2)
    expect(destinations.filter(destination => "skipped" in destination)).toHaveLength(1)
    expect(provider.signUpload).toHaveBeenCalledOnce()
    expect([...state.hashes.values()].flatMap(record => Object.keys(record))).toHaveLength(1)
  })
  it("rejects provider overrides outside ADMIN backup imports", async () => {
    await expect(prepareBackupStorageUploads(actor, [input], "r2")).rejects.toThrow("ADMIN role required")
    await expect(prepareStorageUpload(admin, input, false, "r2")).rejects.toThrow("Provider selection requires")
    expect(state.hashes.size).toBe(0)
  })
  it("validates every file before reserving storage and releases unsent signatures after failure", async () => {
    await expect(prepareBackupStorageUploads(admin, [input, { ...input, filename: "../invalid" }], "r2")).rejects.toThrow("Invalid bucket or filename")
    expect(state.values.size).toBe(0)
    vi.mocked(state.provider!.signUpload).mockResolvedValueOnce({ signedUrl: "https://staging.example/one", headers: {}, formField: null }).mockRejectedValueOnce(new Error("Signing unavailable"))
    await expect(prepareBackupStorageUploads(admin, [input, { ...input, filename: "second.png" }], "r2")).rejects.toThrow("Signing unavailable")
    expect([...state.values.keys()].filter(key => key.startsWith("upload:") || key.startsWith("lock:"))).toEqual([])
    expect([...state.hashes.values()].every(record => Object.keys(record).length === 0)).toBe(true)
  })
  it("measures once per batch and atomically enforces capacity for every ADMIN file", async () => {
    const provider = state.provider!
    const batch = Array.from({ length: 16 }, (_, index) => ({ ...input, filename: `owner/${index}.png` }))
    vi.mocked(provider.measureBytes).mockResolvedValue(STORAGE_CAPACITY_BYTES - 16 * input.size * 2)
    const destinations = await prepareBackupStorageUploads(admin, batch, "r2")
    expect(provider.measureBytes).toHaveBeenCalledOnce()
    expect(destinations).toHaveLength(16)
    expect(destinations.every(destination => (state.values.get(`upload:${destination.uploadId}`) as TStorageUploadSession).stagePath.startsWith("temp-uploads/"))).toBe(true)
    await expect(prepareBackupStorageUploads(admin, [{ ...input, filename: "extra.png" }], "r2")).rejects.toMatchObject({ status: 413 })
    expect(provider.signUpload).toHaveBeenCalledTimes(16)
  })
  it("rejects an oversized whole batch before signing any file or leaving locks", async () => {
    vi.mocked(state.provider!.measureBytes).mockResolvedValue(STORAGE_CAPACITY_BYTES - 30)
    await expect(prepareBackupStorageUploads(admin, [input, { ...input, filename: "second.png" }], "r2")).rejects.toMatchObject({ status: 413 })
    expect(state.provider!.signUpload).not.toHaveBeenCalled()
    expect([...state.values.keys()].filter(key => key.startsWith("upload:") || key.startsWith("lock:"))).toEqual([])
    await expect(prepareBackupStorageUploads(admin, [input, input], "r2")).rejects.toThrow("Duplicate file paths")
  })
  it("publishes a bounded batch under one capacity lease, verifies each file and retries idempotently", async () => {
    const provider = state.provider!
    const destinations = await prepareBackupStorageUploads(admin, Array.from({ length: 4 }, (_, index) => ({ ...input, filename: `owner/${index}.png` })), "r2")
    for (const destination of destinations) stage(destination.uploadId)
    stage(destinations[2].uploadId, { size: input.size + 1 })
    const completeBackupStorageUploadsResp = await completeBackupStorageUploads(admin, destinations.map(destination => destination.uploadId))
    expect(completeBackupStorageUploadsResp.filter(result => "publicUrl" in result)).toHaveLength(3)
    expect(completeBackupStorageUploadsResp.find(result => result.uploadId === destinations[2].uploadId)).toMatchObject({ error: "Stored file does not match the authorized size or image type" })
    expect(provider.publish).toHaveBeenCalledTimes(3)
    expect([...state.values.keys()].some(key => key.endsWith(":completing"))).toBe(false)
    const completedIds = completeBackupStorageUploadsResp.filter(result => "publicUrl" in result).map(result => result.uploadId)
    expect(await completeBackupStorageUploads(admin, completedIds)).toEqual(expect.arrayContaining(completeBackupStorageUploadsResp.filter(result => "publicUrl" in result)))
    expect(provider.publish).toHaveBeenCalledTimes(3)
    expect(provider.measureBytes).toHaveBeenCalledOnce()
  })
  it("rejects non-ADMIN, foreign sessions, duplicate ids and more than four completions", async () => {
    const destinations = await prepareBackupStorageUploads(admin, [input], "r2")
    const id = destinations[0].uploadId
    await expect(completeBackupStorageUploads(actor, [id])).rejects.toMatchObject({ status: 403 })
    expect(await completeBackupStorageUploads({ ...admin, id: "other" }, [id])).toEqual([{ uploadId: id, error: "Upload does not belong to this caller" }])
    await expect(completeBackupStorageUploads(admin, [id, id])).rejects.toThrow("distinct upload ids")
    await expect(completeBackupStorageUploads(admin, Array.from({ length: 5 }, (_, index) => `${index}0000000-0000-0000-0000-000000000000`))).rejects.toThrow("distinct upload ids")
    expect(state.provider!.publish).not.toHaveBeenCalled()
  })
})

describe.each(["supabase", "r2"] as const)("%s upload workflow", name => {
  beforeEach(() => { storageConfig.provider = name; installProvider(name) })
  it("publishes verified bytes, retains immutable temporary keys and completes idempotently", async () => {
    const prepared = await prepareStorageUpload(actor, input); stage(prepared.uploadId)
    const completed = await completeStorageUpload(actor, prepared.uploadId)
    expect(completed.publicUrl).toContain(`?v=${prepared.uploadId}`)
    expect(files.has(`${input.bucket}/verifiedowner/avatar.png`)).toBe(true)
    expect([...files.keys()].some(key => key.startsWith("staging/"))).toBe(true)
    expect(await completeStorageUpload(actor, prepared.uploadId)).toEqual(completed)
    expect(state.provider?.publish).toHaveBeenCalledTimes(1)
  })
  it("rejects a forged folder and another caller's completion", async () => {
    await expect(prepareStorageUpload(actor, { ...input, folder: "victim" })).rejects.toMatchObject({ status: 403 })
    const prepared = await prepareStorageUpload(actor, input)
    await expect(completeStorageUpload({ ...actor, id: "victim" }, prepared.uploadId)).rejects.toMatchObject({ status: 403 })
    expect(state.provider?.publish).not.toHaveBeenCalled()
  })
  it("rejects expired completion and mismatched actual sizes before publication", async () => {
    const prepared = await prepareStorageUpload(actor, input); stage(prepared.uploadId, { size: 9 })
    await expect(completeStorageUpload(actor, prepared.uploadId)).rejects.toMatchObject({ status: 400 })
    expect(state.provider?.publish).not.toHaveBeenCalled()
    vi.advanceTimersByTime(301000)
    await expect(completeStorageUpload(actor, prepared.uploadId)).rejects.toMatchObject({ status: 410 })
  })
  it("rejects spoofed image bytes and unsupported MIME declarations", async () => {
    const prepared = await prepareStorageUpload(actor, input); stage(prepared.uploadId)
    vi.mocked(state.provider!.readSample).mockResolvedValue(new Uint8Array([1, 2, 3]))
    await expect(completeStorageUpload(actor, prepared.uploadId)).rejects.toMatchObject({ status: 400 })
    expect(files.has(`${input.bucket}/verifiedowner/avatar.png`)).toBe(false)
    expect(() => validateStorageUpload({ ...input, contentType: "image/svg+xml" })).toThrow()
    expect(() => validateStorageUpload({ ...input, size: 50 * 1024 ** 2 + 1 })).toThrow()
  })
  it("allocates distinct filenames for simultaneous pending uploads", async () => {
    const first = await prepareStorageUpload(actor, input)
    const second = await prepareStorageUpload(actor, input)
    expect(first.reference.path).toBe("verifiedowner/avatar.png")
    expect(second.reference.path).toBe("verifiedowner/avatar_1.png")
  })
  it("overwrites an avatar and returns a fresh delivery URL", async () => {
    files.set(`${input.bucket}/verifiedowner/avatar.png`, { provider: name, bucket: input.bucket, path: "verifiedowner/avatar.png",
      size: 3, contentType: "image/png", etag: "old", updatedAt: null })
    const prepared = await prepareStorageUpload(actor, { ...input, upsert: true }); stage(prepared.uploadId)
    await completeStorageUpload(actor, prepared.uploadId)
    expect(files.get(`${input.bucket}/verifiedowner/avatar.png`)?.size).toBe(8)
  })
  it("preserves the existing avatar when a replacement fails image verification", async () => {
    const previous: TStorageObject = { provider: name, bucket: input.bucket, path: "verifiedowner/avatar.png",
      size: 3, contentType: "image/png", etag: "previous", updatedAt: null }
    files.set(`${input.bucket}/${previous.path}`, previous)
    const prepared = await prepareStorageUpload(actor, { ...input, upsert: true }); stage(prepared.uploadId)
    vi.mocked(state.provider!.readSample).mockResolvedValue(new Uint8Array([1, 2, 3]))
    await expect(completeStorageUpload(actor, prepared.uploadId)).rejects.toMatchObject({ status: 400 })
    expect(files.get(`${input.bucket}/${previous.path}`)).toEqual(previous)
    expect([...files.keys()].some(key => key.startsWith("staging/"))).toBe(false)
    expect(state.provider?.publish).not.toHaveBeenCalled()
  })
})

describe("shared application capacity", () => {
  it("reserves outstanding uploads and rejects crossing 10 GB before signing", async () => {
    const provider = installProvider("r2")
    vi.mocked(provider.measureBytes).mockResolvedValue(STORAGE_CAPACITY_BYTES - 20)
    await reserveStorageCapacity(provider, "first", 12)
    await expect(reserveStorageCapacity(provider, "second", 12)).rejects.toMatchObject({ status: 413 })
    await cancelStorageCapacity(provider, "first")
    await reserveStorageCapacity(provider, "second", 12)
    expect(provider.signUpload).not.toHaveBeenCalled()
  })
  it("permits an exact boundary and blocks when inventory is unknown", async () => {
    const provider = installProvider("r2")
    vi.mocked(provider.measureBytes).mockResolvedValue(STORAGE_CAPACITY_BYTES - 16)
    await reserveStorageCapacity(provider, "boundary", 16)
    vi.mocked(provider.measureBytes).mockRejectedValue(new Error("Provider unavailable"))
    await expect(reserveStorageCapacity(provider, "unknown", 1)).rejects.toThrow("Provider unavailable")
  })
  it("releases an expired reservation after staging has been removed", async () => {
    const provider = installProvider("r2")
    await reserveStorageCapacity(provider, "abandoned", 16, "uploads/old/file.png")
    vi.advanceTimersByTime(27 * 60 * 60 * 1000)
    await reserveStorageCapacity(provider, "new", 16)
    expect(provider.inspect).toHaveBeenCalledWith("23_support-guest-images", "uploads/old/file.png", true)
    expect(provider.delete).not.toHaveBeenCalled()
    expect(Object.hasOwn(state.hashes.get("storage:23:capacity:r2:reservations") ?? {}, "abandoned")).toBe(false)
  })
  it("enforces the shared capacity for verified ADMIN backup uploads", async () => {
    const provider = installProvider("r2"); storageConfig.provider = "r2"
    vi.mocked(provider.measureBytes).mockResolvedValue(STORAGE_CAPACITY_BYTES - 15)
    await expect(prepareStorageUpload({ ...actor, admin: true }, { ...input, filename: "owner/avatar.png", upsert: true }, true)).rejects.toMatchObject({ status: 413 })
    expect(provider.signUpload).not.toHaveBeenCalled()
  })
})
