import type { TStorageProviderName } from "@/ts/storage"

type TStorageConfig = {
  provider: TStorageProviderName
  migrationPaused: boolean
  cleanupEnabled: boolean
  r2AccountStandardOnly: boolean
}

export const storageConfig: TStorageConfig = {
  provider: "r2",
  migrationPaused: false,
  cleanupEnabled: false,
  r2AccountStandardOnly: false,
}
