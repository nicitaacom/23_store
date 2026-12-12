import { describe, expect, it } from "vitest"

import { describeProductCreationError } from "@/functions/describeProductCreationError"

describe("describeProductCreationError", () => {
  it("reports an offline device without repeating each failed image request", () => {
    const message = describeProductCreationError(new TypeError("Image 1: Failed to fetch"), "compressing product images", false)
    expect(message).toContain("No response while compressing product images")
    expect(message).toContain("device reports no internet connection")
    expect(message).toContain("check the product list before starting another creation")
    expect(message).not.toContain("Failed to fetch")
    expect(message).not.toMatch(/try again|retry/i)
  })

  it("does not claim the device is offline when the browser reports online", () => {
    const message = describeProductCreationError(new TypeError("Failed to fetch"), "publishing the product", true)
    expect(message).toContain("connection or service may be unavailable")
    expect(message).toContain("Check the product list before starting another creation")
    expect(message).not.toMatch(/try again|retry/i)
  })

  it("replaces the storage 404 sentence with the lost file and the next step", () => {
    const message = describeProductCreationError(new Error("The related resource does not exist"), "uploading product images", true)
    expect(message).toContain("uploading product images")
    expect(message).toContain("could not find the upload location")
    expect(message).toContain("this step was not saved")
    expect(message).toContain("Check the product list before starting another creation")
    expect(message).toContain("contact the store administrator")
    expect(message).not.toMatch(/try again|retry/i)
  })

  it("keeps a specific server error", () => {
    expect(describeProductCreationError(new Error("Image 2: size exceeds 1 MB"), "compressing product images", true)).toBe(
      "compressing product images: Image 2: size exceeds 1 MB",
    )
  })
})
