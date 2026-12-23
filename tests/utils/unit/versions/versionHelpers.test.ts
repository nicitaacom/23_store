import { beforeEach, describe, expect, it, vi } from "vitest"

import { applyVersions } from "@/versions/versionHelpers"

const versions = vi.hoisted(() => ({ select: vi.fn(), updateSchema: vi.fn(), sendAnnouncement: vi.fn() }))

vi.mock("@/libs/supabase/supabaseAdmin", () => ({ supabaseAdmin: { from: () => ({ select: versions.select }) } }))
vi.mock("@/versions/v0/v.0.1/v.0.1.1/update_v.0.1.1", () => ({ schemaVersion: "0.1.1", updateV_0_1_1: versions.updateSchema }))
vi.mock("@/versions/v0/v.0.1/v.0.1.2/update_v.0.1.2", () => ({ announcementVersion: "0.1.2", updateV_0_1_2: versions.sendAnnouncement }))

describe("release versions", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    const applied: string[] = []
    versions.select.mockImplementation(async () => ({
      data: applied.map(version => ({ version, applied_at: "2026-11-28T00:00:00Z" })),
      error: null,
    }))
    versions.updateSchema.mockImplementation(async () => { applied.push("0.1.1") })
    versions.sendAnnouncement.mockImplementation(async () => { applied.push("0.1.2") })
  })

  it("executes each pending version once across repeated deployments", async () => {
    const expected = [
      { version: "0.1.1", type: "schema", status: "applied" },
      { version: "0.1.2", type: "announcement", status: "applied" },
    ]
    expect(await applyVersions(true)).toEqual(expected)
    expect(await applyVersions(true)).toEqual(expected)
    expect(versions.updateSchema).toHaveBeenCalledOnce()
    expect(versions.sendAnnouncement).toHaveBeenCalledOnce()
  })

  it("leaves the announcement pending during the database stage", async () => {
    expect(await applyVersions(false)).toEqual([
      { version: "0.1.1", type: "schema", status: "applied" },
      { version: "0.1.2", type: "announcement", status: "pending" },
    ])
    expect(versions.sendAnnouncement).not.toHaveBeenCalled()
  })
})
