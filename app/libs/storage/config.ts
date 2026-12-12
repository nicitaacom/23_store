import { storageConfig } from "@/config/storageConfig"
import type { TStorageProviderName } from "@/ts/storage"

export const UPLOAD_SIGNATURE_SECONDS = 300
export const R2_UPLOAD_PREFIX = "temp-uploads/"
// Retain existing upload sessions and cleanup inventories through the prefix rename.
export const R2_UPLOAD_PREFIXES = [R2_UPLOAD_PREFIX, "uploads/"] as const
export const SUPABASE_STAGING_BUCKET = "23_upload-staging"
export const SUPABASE_STAGING_MAX_BYTES = 50 * 1024 ** 2

export function activeStorageProvider(): TStorageProviderName {
  // The isolated browser suite runs its own local Supabase Storage service.
  if (process.env.NEXT_PUBLIC_E2E === "true" && process.env.NEXT_PUBLIC_PRODUCTION_URL === "http://127.0.0.1:3023") return "supabase"
  return storageConfig.provider
}

export function fileChangesPaused(): boolean {
  return storageConfig.migrationPaused
}

export function r2Credentials() {
  const accountId = process.env.R2_ACCOUNT_ID
  const accessKeyId = process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY
  const bucket = process.env.R2_BUCKET
  if (!accountId || !/^[a-f0-9]{32}$/i.test(accountId) || !accessKeyId || !secretAccessKey || !bucket)
    throw new Error("Configure R2 account, credentials and public application bucket")
  return { accountId, accessKeyId, secretAccessKey, bucket }
}
