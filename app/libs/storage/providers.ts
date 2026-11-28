import {
  CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand,
  ListObjectsV2Command, PutObjectCommand, S3Client,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

import type { TBuckets } from "@/ts/types/TBuckets"
import { isStoragePath, STORAGE_BUCKETS, storagePublicUrl } from "./references"
import { r2Credentials, R2_UPLOAD_PREFIXES, SUPABASE_STAGING_BUCKET, SUPABASE_STAGING_MAX_BYTES, UPLOAD_SIGNATURE_SECONDS } from "./config"
import supabaseAdmin from "@/libs/supabase/supabaseAdmin"
import { supabaseApiKeyHeaders } from "@/libs/supabase/apiKeyHeaders"
import type { IStorageProvider, TStorageObject, TStoragePage, TStorageProviderName, TStorageUploadSession } from "@/ts/storage"

const PAGE_SIZE = 100

async function requireResponse(response: Response): Promise<Response> {
  if (!response.ok) throw new Error(`Storage request failed (${response.status})`)
  return response
}

function storageErrorMessage(error: unknown): string {
  if (typeof error === "string") return error
  if (error instanceof Error) return error.message
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message
  return ""
}

function missingStorageResource(error: unknown): boolean {
  return /related resource does not exist|bucket not found|specified bucket does not exist|resource was not found|nosuchbucket/i.test(storageErrorMessage(error))
}

function missingStoredObject(error: unknown): boolean {
  if (!error || typeof error !== "object") return missingStorageResource(error)
  const metadata = "$metadata" in error ? error.$metadata : undefined
  const status = metadata && typeof metadata === "object" && "httpStatusCode" in metadata ? metadata.httpStatusCode : undefined
  const name = "name" in error && typeof error.name === "string" ? error.name : ""
  return status === 404 || name === "NotFound" || name === "NoSuchKey" || missingStorageResource(error)
}

async function createPrivateUploadBucket(): Promise<void> {
  const { error } = await supabaseAdmin.storage.createBucket(SUPABASE_STAGING_BUCKET, {
    public: false, fileSizeLimit: SUPABASE_STAGING_MAX_BYTES,
  })
  if (error && !/already exists|resourcealreadyexists|duplicate/i.test(error.message)) throw new Error(error.message)
}

export class SupabaseStorageProvider implements IStorageProvider {
  name = "supabase" as const

  async list(bucket: TBuckets, prefix = "", cursor: string | null = null): Promise<TStoragePage> {
    return this.listBucket(bucket, prefix, cursor)
  }

  private async listBucket(bucket: string, prefix = "", cursor: string | null = null): Promise<TStoragePage> {
    const state: { folders: string[]; offset: number } = cursor
      ? JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) : { folders: [prefix], offset: 0 }
    if (!Array.isArray(state.folders) || !Number.isSafeInteger(state.offset) || state.offset < 0 ||
      state.folders.length > 10000 || state.folders.some(folder => typeof folder !== "string" ||
        (prefix && folder !== prefix && !folder.startsWith(`${prefix}/`)) || (folder && !isStoragePath(folder))))
      throw new Error("Invalid storage cursor")
    const objects: TStorageObject[] = []
    let pages = 0
    while (state.folders.length && objects.length < PAGE_SIZE && pages++ < 10) {
      const folder = state.folders[0]
      const { data: entries, error } = await supabaseAdmin.storage.from(bucket).list(folder, {
        limit: PAGE_SIZE, offset: state.offset, sortBy: { column: "name", order: "asc" },
      })
      if (error) throw new Error(error.message)
      for (const entry of entries ?? []) {
        const path = folder ? `${folder}/${entry.name}` : entry.name
        if (!entry.id) state.folders.push(path)
        else objects.push({
          provider: this.name, bucket: bucket as TBuckets, path, size: Number(entry.metadata?.size ?? NaN),
          contentType: entry.metadata?.mimetype ?? "application/octet-stream", updatedAt: entry.updated_at ?? null,
          etag: entry.metadata?.eTag ?? null,
        })
      }
      if ((entries?.length ?? 0) < PAGE_SIZE) { state.folders.shift(); state.offset = 0 }
      else state.offset += PAGE_SIZE
    }
    return { objects, cursor: state.folders.length ? Buffer.from(JSON.stringify(state)).toString("base64url") : null }
  }

  async inspect(bucket: TBuckets, path: string, staging = false): Promise<TStorageObject | null> {
    const storageBucket = staging ? SUPABASE_STAGING_BUCKET : bucket
    const folder = path.split("/").slice(0, -1).join("/")
    const name = path.slice(path.lastIndexOf("/") + 1)
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data: entries, error } = await supabaseAdmin.storage.from(storageBucket).list(folder,
        { search: name, offset, limit: PAGE_SIZE, sortBy: { column: "name", order: "asc" } })
      if (error) {
        if (!missingStorageResource(error)) throw new Error(error.message)
        if (storageBucket === SUPABASE_STAGING_BUCKET) await createPrivateUploadBucket()
        return null
      }
      const entry = entries?.find(entry => entry.name === name && entry.id)
      if (entry) return { provider: this.name, bucket, path, size: Number(entry.metadata?.size ?? NaN),
        contentType: entry.metadata?.mimetype ?? "application/octet-stream", updatedAt: entry.updated_at ?? null,
        etag: entry.metadata?.eTag ?? null }
      if ((entries?.length ?? 0) < PAGE_SIZE) return null
    }
  }

  async signUpload(uploadPath: string, _contentType: string, _size: number) {
    return this.signPreparedUpload(uploadPath)
  }

  private async signPreparedUpload(uploadPath: string, created = false): Promise<{ signedUrl: string; headers: Record<string, string>; formField: string }> {
    const { data: upload, error } = await supabaseAdmin.storage.from(SUPABASE_STAGING_BUCKET).createSignedUploadUrl(uploadPath)
    if (error && missingStorageResource(error) && !created) {
      await createPrivateUploadBucket()
      return this.signPreparedUpload(uploadPath, true)
    }
    if (error || !upload) throw new Error(error?.message ?? "Upload signing failed")
    // eslint-disable-next-line local-rules/no-banned-words -- Required HTTP freshness header.
    return { signedUrl: upload.signedUrl, headers: { "cache-control": "max-age=0" }, formField: "" }
  }

  async signDownload(bucket: TBuckets, path: string): Promise<string> {
    return this.signBucketDownload(bucket, path)
  }

  private async signBucketDownload(bucket: string, path: string): Promise<string> {
    const { data: download, error } = await supabaseAdmin.storage.from(bucket).createSignedUrl(path, UPLOAD_SIGNATURE_SECONDS)
    if (error || !download) throw new Error(error?.message ?? "Download signing failed")
    return download.signedUrl
  }

  async readSample(bucket: TBuckets, path: string, staging = false): Promise<Uint8Array> {
    const url = await this.signBucketDownload(staging ? SUPABASE_STAGING_BUCKET : bucket, path)
    const response = await requireResponse(await fetch(url, { headers: { Range: "bytes=0-4095" }, cache: "no-store" }))
    // Cancel after the sample even when a provider ignores Range.
    const reader = response.body?.getReader()
    if (!reader) throw new Error("Storage returned no file content")
    const sample = new Uint8Array(4096)
    let length = 0
    try {
      while (length < sample.length) {
        const chunk = await reader.read()
        if (chunk.done) break
        const bytes = chunk.value.subarray(0, sample.length - length)
        sample.set(bytes, length)
        length += bytes.length
      }
      return sample.subarray(0, length)
    }
    finally { await reader.cancel() }
  }

  async publish(session: TStorageUploadSession): Promise<void> {
    // Provider-side copy keeps backup bytes outside Next.js, including overwrite operations.
    const secretKey = process.env.SUPABASE_SECRET_KEY
    if (!secretKey) throw new Error("SUPABASE_SECRET_KEY is not configured")
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/copy`, {
      method: "POST", headers: {
        ...supabaseApiKeyHeaders(secretKey),
        "Content-Type": "application/json", "x-upsert": String(session.upsert),
      },
      body: JSON.stringify({ bucketId: SUPABASE_STAGING_BUCKET, sourceKey: session.stagePath,
        destinationBucket: session.reference.bucket, destinationKey: session.reference.path,
        // eslint-disable-next-line local-rules/no-banned-words -- Required provider freshness metadata.
        metadata: { cacheControl: "max-age=0, must-revalidate", mimetype: session.contentType } }),
      signal: AbortSignal.timeout(30000),
    })
    await requireResponse(response)
  }

  async delete(bucket: TBuckets, path: string, staging = false): Promise<void> {
    const { error } = await supabaseAdmin.storage.from(staging ? SUPABASE_STAGING_BUCKET : bucket).remove([path])
    if (error) throw new Error(error.message)
  }

  async listStaging(cursor: string | null = null) { return this.listBucket(SUPABASE_STAGING_BUCKET, "", cursor) }
  publicUrl(bucket: TBuckets, path: string) { return storagePublicUrl(this.name, bucket, path) }
  async measureBytes(): Promise<number> {
    let bytes = 0
    for (const bucket of [...STORAGE_BUCKETS, SUPABASE_STAGING_BUCKET]) {
      let cursor: string | null = null
      try {
        do {
          const page = await this.listBucket(bucket, "", cursor)
          for (const object of page.objects) bytes += verifiedByteCount(object.size)
          cursor = page.cursor
        } while (cursor)
      } catch (error) {
        if (!missingStorageResource(error)) throw error
        if (bucket === SUPABASE_STAGING_BUCKET) await createPrivateUploadBucket()
      }
    }
    return verifiedByteCount(bytes)
  }
}

export class R2StorageProvider implements IStorageProvider {
  name = "r2" as const
  private client: S3Client
  private config: ReturnType<typeof r2Credentials>

  constructor() {
    this.config = r2Credentials()
    storagePublicUrl(this.name, "23_avatar-images", "configuration-check")
    this.client = new S3Client({ region: "auto", forcePathStyle: true, endpoint: `https://${this.config.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: this.config.accessKeyId, secretAccessKey: this.config.secretAccessKey },
      requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
      requestHandler: { connectionTimeout: 10000, requestTimeout: 30000 } })
  }

  private keyFor(bucket: TBuckets, path: string, staging = false) {
    if (staging && (!R2_UPLOAD_PREFIXES.some(prefix => path.startsWith(prefix)) || !isStoragePath(path)))
      throw new Error("Invalid temporary upload path")
    return staging ? path : `${bucket}/${path}`
  }

  async list(bucket: TBuckets, prefix = "", cursor: string | null = null): Promise<TStoragePage> {
    const response = await this.client.send(new ListObjectsV2Command({ Bucket: this.config.bucket,
      Prefix: `${bucket}/${prefix}${prefix && !prefix.endsWith("/") ? "/" : ""}`,
      ContinuationToken: cursor ?? undefined, MaxKeys: PAGE_SIZE }))
    return { objects: (response.Contents ?? []).filter(object => object.Key && !object.Key.endsWith("/")).map(object => ({
      provider: this.name, bucket, path: (object.Key as string).slice(bucket.length + 1), size: object.Size ?? 0,
      contentType: "application/octet-stream", updatedAt: object.LastModified?.toISOString() ?? null, etag: object.ETag ?? null,
    })), cursor: response.IsTruncated ? response.NextContinuationToken ?? null : null }
  }

  async inspect(bucket: TBuckets, path: string, staging = false): Promise<TStorageObject | null> {
    try {
      const response = await this.client.send(new HeadObjectCommand({ Bucket: this.config.bucket, Key: this.keyFor(bucket, path, staging) }))
      return { provider: this.name, bucket, path, size: response.ContentLength ?? 0,
        contentType: response.ContentType ?? "application/octet-stream", updatedAt: response.LastModified?.toISOString() ?? null,
        etag: response.ETag ?? null }
    } catch (error) {
      if (missingStoredObject(error)) return null
      throw error
    }
  }

  async signUpload(stagePath: string, contentType: string, size: number) {
    const getSignedUrlResp = await getSignedUrl(this.client, new PutObjectCommand({ Bucket: this.config.bucket,
      Key: this.keyFor("23_support-guest-images", stagePath, true),
    // eslint-disable-next-line local-rules/no-banned-words -- Required provider freshness metadata.
      ContentType: contentType, ContentLength: size, IfNoneMatch: "*", CacheControl: "no-store" }),
    { expiresIn: UPLOAD_SIGNATURE_SECONDS, signableHeaders: new Set(["content-type", "content-length", "if-none-match"]) })
    return { signedUrl: getSignedUrlResp, headers: { "Content-Type": contentType, "If-None-Match": "*" }, formField: null }
  }

  async signDownload(bucket: TBuckets, path: string) {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.config.bucket, Key: this.keyFor(bucket, path) }),
      { expiresIn: UPLOAD_SIGNATURE_SECONDS })
  }

  async readSample(bucket: TBuckets, path: string, staging = false): Promise<Uint8Array> {
    const response = await this.client.send(new GetObjectCommand({ Bucket: this.config.bucket,
      Key: this.keyFor(bucket, path, staging), Range: "bytes=0-4095" }))
    return await response.Body?.transformToByteArray() ?? new Uint8Array()
  }

  async publish(session: TStorageUploadSession): Promise<void> {
    const { bucket, path } = session.reference
    const object = await this.inspect(bucket, session.stagePath, true)
    if (!object?.etag) throw new Error("Staged upload is missing")
    if (!session.upsert && await this.inspect(bucket, path)) throw new Error("File already exists; prepare a new filename")
    await this.client.send(new CopyObjectCommand({ Bucket: this.config.bucket, Key: this.keyFor(bucket, path),
      CopySource: `${this.config.bucket}/${session.stagePath.split("/").map(encodeURIComponent).join("/")}`,
      CopySourceIfMatch: object.etag, MetadataDirective: "REPLACE", ContentType: session.contentType,
      // eslint-disable-next-line local-rules/no-banned-words -- Required provider freshness metadata.
      CacheControl: "max-age=0, must-revalidate", Metadata: { upload: session.stagePath } }))
  }

  async delete(bucket: TBuckets, path: string, staging = false) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.config.bucket, Key: this.keyFor(bucket, path, staging) }))
  }

  async listStaging(cursor: string | null = null): Promise<TStoragePage> {
    // New cursors cover both prefixes; a previous raw R2 cursor continues the legacy prefix.
    const state: { prefixIndex: number; token?: string } = cursor?.startsWith("r2-temp:")
      ? JSON.parse(Buffer.from(cursor.slice(8), "base64url").toString("utf8")) : { prefixIndex: cursor ? 1 : 0, token: cursor ?? undefined }
    const prefix = R2_UPLOAD_PREFIXES[state.prefixIndex]
    if (!prefix || (state.token !== undefined && typeof state.token !== "string")) throw new Error("Invalid temporary upload cursor")
    const response = await this.client.send(new ListObjectsV2Command({ Bucket: this.config.bucket, Prefix: prefix,
      ContinuationToken: state.token, MaxKeys: PAGE_SIZE }))
    if (response.IsTruncated && !response.NextContinuationToken) throw new Error("Incomplete temporary upload inventory")
    const next = response.IsTruncated ? { prefixIndex: state.prefixIndex, token: response.NextContinuationToken }
      : state.prefixIndex + 1 < R2_UPLOAD_PREFIXES.length ? { prefixIndex: state.prefixIndex + 1 } : null
    return { objects: (response.Contents ?? []).filter(object => object.Key?.startsWith(prefix)).map(object => ({ provider: this.name,
      bucket: "23_support-guest-images", path: object.Key ?? "", size: object.Size ?? 0,
      contentType: "application/octet-stream", updatedAt: object.LastModified?.toISOString() ?? null, etag: object.ETag ?? null })),
    cursor: next ? `r2-temp:${Buffer.from(JSON.stringify(next)).toString("base64url")}` : null }
  }
  publicUrl(bucket: TBuckets, path: string) { return storagePublicUrl(this.name, bucket, path) }
  async inventoryTotals(): Promise<{ bytes: number; objects: number }> {
    let bytes = 0
    let objects = 0
    let cursor: string | undefined
    do {
      const response = await this.client.send(new ListObjectsV2Command({ Bucket: this.config.bucket,
        ContinuationToken: cursor, MaxKeys: 1000 }))
      for (const object of response.Contents ?? []) {
        bytes += verifiedByteCount(object.Size)
        objects += 1
      }
      if (response.IsTruncated && !response.NextContinuationToken) throw new Error("Incomplete R2 byte inventory")
      cursor = response.IsTruncated ? response.NextContinuationToken : undefined
    } while (cursor)
    return { bytes: verifiedByteCount(bytes), objects }
  }

  async measureBytes(): Promise<number> {
    return (await this.inventoryTotals()).bytes
  }
}

function verifiedByteCount(bytes: number | undefined): number {
  if (!Number.isSafeInteger(bytes) || bytes === undefined || bytes < 0) throw new Error("Storage byte usage is unknown")
  return bytes
}

export function storageProvider(name: TStorageProviderName): IStorageProvider {
  return name === "r2" ? new R2StorageProvider() : new SupabaseStorageProvider()
}

export async function listStorageObjects(provider: IStorageProvider, bucket: TBuckets, prefix = ""): Promise<TStorageObject[]> {
  const objects: TStorageObject[] = []
  let cursor: string | null = null
  do {
    const page = await provider.list(bucket, prefix, cursor)
    objects.push(...page.objects)
    cursor = page.cursor
  } while (cursor)
  return objects
}
