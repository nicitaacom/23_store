"use client"

import { useEffect, useState } from "react"

export function useVisualViewportBottom(isEnabled: boolean) {
  const [viewportBottom, setViewportBottom] = useState(0)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!isEnabled || !viewport) return

    function updateViewportBottom() {
      if (!viewport) return
      const bottom = viewport.scale === 1 ? window.innerHeight - viewport.height - viewport.offsetTop : 0
      setViewportBottom(Math.max(0, bottom))
    }

    updateViewportBottom()
    viewport.addEventListener("resize", updateViewportBottom)
    viewport.addEventListener("scroll", updateViewportBottom)
    window.addEventListener("resize", updateViewportBottom)
    return () => {
      viewport.removeEventListener("resize", updateViewportBottom)
      viewport.removeEventListener("scroll", updateViewportBottom)
      window.removeEventListener("resize", updateViewportBottom)
    }
  }, [isEnabled])

  return isEnabled ? viewportBottom : 0
}
