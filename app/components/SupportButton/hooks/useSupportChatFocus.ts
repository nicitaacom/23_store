import { RefObject, useLayoutEffect } from "react"

export function useSupportChatFocus(
  panelRef: RefObject<HTMLElement>,
  launcherRef: RefObject<HTMLButtonElement>,
  isOpen: boolean,
) {
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!isOpen || !panel) return

    const opener = document.activeElement
    const returnFocusTo = opener instanceof HTMLElement && opener !== document.body && !panel.contains(opener)
      ? opener
      : launcherRef.current
    const isDesktopPointer = window.matchMedia("(pointer: fine)").matches
    const composer = isDesktopPointer ? panel.querySelector<HTMLTextAreaElement>("textarea:enabled") : null
    const initialFocus = composer ?? panel
    initialFocus.focus({ preventScroll: true })

    return () => {
      if (panel.contains(document.activeElement) || document.activeElement === document.body) {
        returnFocusTo?.focus({ preventScroll: true })
      }
    }
  }, [isOpen, launcherRef, panelRef])
}
