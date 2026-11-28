"use client"

import { RefObject, useEffect } from "react"

/**
 * Smart, reusable Esc + Click-outside handler
 * Works perfectly when nested (dropdown inside modal, modal inside drawer, etc.)
 *
 * Features:
 * • First Esc → blurs active element (input, textarea, etc.)
 * • Second Esc → runs onTrigger
 * • Stops propagation + capture phase → inner components win over parents
 * • Optional ignoreInputs → close even if an input is focused
 *
 * @param ref            – ref of the container (dropdown, modal, popover…)
 * @param onClose      – callback that closes/hides the component
 * @param options
 *   - isHookEnabled   – only activate when true (e.g. isOpen / isShowDropdown)
 *   - isInner         – true for nested components (dropdown inside modal)
 *   - ignoreInputs    – if true → treat inputs like any other element and close immediately
 *
 * @example
 * // 1. Dropdown inside a modal (inner component)
 * useEscOrClickOutside(ref, closeDropdown, {
 *   isHookEnabled: isOpen,
 *   isInner: true,          // important – blocks modal's Esc handler
 * })
 *
 * @example
 * // 2. Modal / Drawer / Popover (outer component)
 * useEscOrClickOutside(ref, onClose, {
 *   isHookEnabled: isOpen,
 *   // isInner defaults to false → modal can receive Esc when nothing inside is focused
 *   ignoreInputs: true,     // optional – close modal even if an input is focused
 * })
 */
function useEscOrClickOutside(
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
  options: {
    /** Turn the whole hook on/off – usually your isOpen / isShowDropdown state */
    isHookEnabled?: boolean
    /** Set true for dropdowns/comboboxes inside modals (blocks parent listeners) */
    isInner?: boolean
    /** If true → ignore focused inputs and close immediately on Esc */
    ignoreInputs?: boolean
    /** Close on Escape while any element has focus. */
    closeOnEscape?: boolean
    /** Keep Escape handling while leaving outside clicks to an explicit close button. */
    ignoreOutsideClicks?: boolean
  } = {},
) {
  const { isHookEnabled = true, isInner = false, ignoreInputs = false, closeOnEscape = false, ignoreOutsideClicks = false } = options

  useEffect(() => {
    if (!isHookEnabled) return

    const isIgnoredNode = (clickedNode: unknown) => {
      if (!(clickedNode instanceof Node)) return false

      const clickedElement = clickedNode instanceof Element ? clickedNode : clickedNode.parentElement
      return !!clickedElement?.closest("[data-click-outside-ignore]")
    }

    const handleClick = (e: MouseEvent) => {
      if (ignoreOutsideClicks) return
      if (isIgnoredNode(e.target)) return

      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose()
        if (isInner) e.stopPropagation()
      }
    }

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing) return
      if (!ref.current) return

      const active = document.activeElement
      const isInputFocused = active && ["INPUT", "TEXTAREA", "SELECT"].includes((active.tagName || "").toUpperCase())

      if (closeOnEscape || (ignoreInputs && isInputFocused)) {
        onClose()
        e.stopPropagation()
        return
      }

      if (!ignoreInputs && isInputFocused && ref.current.contains(active)) {
        e.stopPropagation()
        return
      }

      if (ref.current.contains(active)) {
        ;(active as HTMLElement)?.blur?.()
        e.stopPropagation()
        return
      }

      onClose()
      e.stopPropagation()
    }

    // Capture phase → we run BEFORE any parent listener
    document.addEventListener("keydown", handleEsc, true)
    document.addEventListener("mousedown", handleClick, true)
    document.addEventListener("contextmenu", handleClick, true)

    return () => {
      document.removeEventListener("keydown", handleEsc, true)
      document.removeEventListener("mousedown", handleClick, true)
      document.removeEventListener("contextmenu", handleClick, true)
    }
  }, [ref, onClose, isHookEnabled, isInner, ignoreInputs, closeOnEscape, ignoreOutsideClicks])
}

export default useEscOrClickOutside
