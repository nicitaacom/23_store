"use client"

import { type CSSProperties, useRef } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { BiSupport } from "react-icons/bi"

import { useSupportChatFocus } from "./hooks/useSupportChatFocus"
import { Button } from "../ui"
import useEscOrClickOutside from "@/hooks/useOnEscOrClickOutside"
import { useMessages } from "@/store/ui/useMessages"
import { useScopedI18n } from "@/locales/client"
import { useSupportDropdown } from "@/store/ui/useSupportDropdown"
import { useVisualViewportBottom } from "@/hooks/useVisualViewportBottom"
import SupportButtonDropdown from "@/components/SupportButton/components/SupportButtonDropdown"

// export feault in order to lazy import this
// http://localhost:6006/?path=/story/support-supportexample--closed-button
export default function SupportButton() {
  const t = useScopedI18n("support")
  const dropdownRef = useRef<HTMLDivElement>(null)
  const launcherRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const prefersReducedMotion = useReducedMotion()
  const { unseenMessagesNumber } = useMessages()
  const { isDropdown, closeDropdown, toggle } = useSupportDropdown()

  const viewportBottom = useVisualViewportBottom(isDropdown)

  useSupportChatFocus(panelRef, launcherRef, isDropdown)
  useEscOrClickOutside(dropdownRef, closeDropdown, { closeOnEscape: true, isHookEnabled: isDropdown })

  return (
    <div
      style={{ "--support-viewport-bottom": `${viewportBottom}px` } as CSSProperties}
      className={`fixed bottom-[calc(max(1rem,env(safe-area-inset-bottom))+var(--support-viewport-bottom))] right-4 ${isDropdown ? "z-[1500]" : "z-[120]"} laptop:bottom-5 laptop:right-5`}
      ref={dropdownRef}>
      {isDropdown && (
        <motion.div
          className="support-chat-panel-container pointer-events-auto absolute bottom-[calc(100%+14px)] right-0"
          initial={prefersReducedMotion ? false : { y: 4 }}
          animate={{ y: 0 }}
          transition={{ type: "tween", duration: 0.15 }}>
          <SupportButtonDropdown panelRef={panelRef} />
        </motion.div>
      )}

      <Button
        className="support-chat-launcher relative h-12 w-12 border border-success/30 bg-background/95 px-0 shadow-compact backdrop-blur-xl transition-colors duration-150 hover:border-success/45 hover:bg-foreground/80 desktop:h-14 desktop:w-14"
        data-cy="open-support"
        variant="default-outline"
        size="icon-md"
        rounded="lg"
        ref={launcherRef}
        onClick={toggle}
        aria-controls={isDropdown ? "support-chat" : undefined}
        aria-expanded={isDropdown}
        aria-label={t(isDropdown ? "close_chat" : "open_chat")}>
        <BiSupport className="h-6 w-6 text-icon-color desktop:h-7 desktop:w-7" />
        {unseenMessagesNumber > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-[20px] rounded border border-background bg-success px-1.5 py-0.5 text-[10px] font-semibold text-title-foreground">
            {unseenMessagesNumber > 99 ? "99+" : unseenMessagesNumber}
          </span>
        )}
      </Button>
    </div>
  )
}
