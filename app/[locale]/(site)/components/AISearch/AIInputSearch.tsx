"use client"

import { useEffect, useId, useState } from "react"
import { BiChevronDown, BiChevronLeft, BiChevronRight } from "react-icons/bi"
import { BsStars } from "react-icons/bs"
import { useSwipeable } from "react-swipeable"
import { twMerge } from "tailwind-merge"

import { useAIChat } from "./hooks/useAIChat"
import { ChatHeader } from "./ChatHeader"
import { ChatInput } from "./ChatInput"
import { ChatMessages } from "./ChatMessages"
import { MemoryDebug } from "../MemoryDebug"
import { useScopedI18n } from "@/locales/client"
import { useSupportDropdown } from "@/store/ui/useSupportDropdown"
import { useVisualViewportBottom } from "@/hooks/useVisualViewportBottom"

// http://localhost:6006/?path=/story/commerce-aisearch--search-entry-point
export function AIInputSearch() {
  const t = useScopedI18n("aichat")
  const {
    promptValue,
    setPromptValue,
    conversation,
    memory,
    debugContext,
    isLoading,
    chatEndRef,
    inputRef,
    handleSubmit,
    generateImage,
    addToCart,
    handleKeyPress,
    handleTextareaInput,
  } = useAIChat()
  const desktopChatId = useId()
  const [isDesktopCollapsed, setIsDesktopCollapsed] = useState(false)
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null)
  const [isExpanded, setIsExpanded] = useState(false)
  const viewportBottom = useVisualViewportBottom(isExpanded && isDesktop === false)

  useEffect(() => useSupportDropdown.subscribe(({ isDropdown }) => {
    if (isDropdown) setIsExpanded(false)
  }), [])

  function openAssistant() {
    useSupportDropdown.getState().closeDropdown()
    setIsExpanded(true)
  }

  useEffect(() => {
    if (typeof window === "undefined") return

    const mediaQuery = window.matchMedia("(min-width: 1024px)")

    const updateLayout = () => {
      setIsDesktop(mediaQuery.matches)

      if (mediaQuery.matches) {
        setIsExpanded(false)
      }
    }

    updateLayout()

    mediaQuery.addEventListener("change", updateLayout)

    return () => {
      mediaQuery.removeEventListener("change", updateLayout)
    }
  }, [])

  const assistantBody = (
    <>
      <ChatMessages conversation={conversation} isLoading={isLoading} chatEndRef={chatEndRef} />
      <ChatInput
        promptValue={promptValue}
        setPromptValue={setPromptValue}
        isLoading={isLoading}
        inputRef={inputRef}
        handleSubmit={handleSubmit}
        generateImage={generateImage}
        addToCart={addToCart}
        handleKeyPress={handleKeyPress}
        handleTextareaInput={handleTextareaInput}
      />
      {viewportBottom === 0 && (
        <div className="contents max-[1023px]:[@media(max-height:480px)]:hidden">
          <MemoryDebug memory={memory} debugContext={debugContext} />
        </div>
      )}
    </>
  )

  const swipeHandlers = useSwipeable({
    onSwipedUp: ({ absY }) => {
      if (absY > 24) openAssistant()
    },
    onSwipedDown: ({ absY }) => {
      if (absY > 24) setIsExpanded(false)
    },
    delta: 10,
    trackMouse: false,
    preventScrollOnSwipe: isExpanded,
  })

  if (isDesktop === null) {
    return null
  }

  if (isDesktop) {
    return (
      <aside
        className={twMerge(
          "panel-scroll min-h-0 overflow-x-hidden overflow-y-auto rounded-[4px] border border-border-color/20 bg-background/90 shadow-2xl shadow-black/10 [container-type:inline-size]",
          isDesktopCollapsed ? "w-12 py-2" : "px-4 py-2",
        )}
        aria-label={t("header_title")}
        data-ai-chat-collapsed={isDesktopCollapsed || undefined}>
        <div className="flex h-full min-h-0 w-full flex-col gap-5 font-primary">
          <div className={twMerge("flex shrink-0 items-start gap-2", isDesktopCollapsed ? "justify-center" : "justify-between")}>
            {!isDesktopCollapsed && <ChatHeader />}
            <button
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border-color/30 text-success hover:bg-success/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-success"
              aria-controls={desktopChatId}
              aria-expanded={!isDesktopCollapsed}
              aria-label={t(isDesktopCollapsed ? "expand_chat" : "collapse_chat")}
              onClick={() => setIsDesktopCollapsed(isCollapsed => !isCollapsed)}
              type="button">
              {isDesktopCollapsed ? (
                <BiChevronLeft className="text-xl" aria-hidden="true" />
              ) : (
                <BiChevronRight className="text-xl" aria-hidden="true" />
              )}
            </button>
          </div>
          <div className={isDesktopCollapsed ? "hidden" : "contents"} id={desktopChatId}>
            {assistantBody}
          </div>
        </div>
      </aside>
    )
  }

  // Leave a 16px margin on both sides and room for the support button.
  const mobileSheetWidth = "calc(100% - 16px - 4.75rem)"
  const bottom = `calc(max(1rem, env(safe-area-inset-bottom)) + ${viewportBottom}px)`
  const openSheetHeight = `min(72dvh, 680px, calc(100dvh - 4.5rem - ${bottom}))`

  return (
    <div
      style={{
        width: isExpanded ? mobileSheetWidth : "3rem",
        bottom,
        height: isExpanded ? openSheetHeight : "3rem",
      }}
      className="fixed right-[4.75rem] z-[110] flex flex-col overflow-hidden rounded-lg border border-border-color/30 bg-background/95 shadow-compact backdrop-blur-xl transition-[height,width] duration-300 laptop:hidden">
      <button
        className={twMerge("flex h-12 w-full shrink-0 items-center", isExpanded ? "gap-3 border-b border-success/10 px-3 text-left" : "justify-center")}
        {...swipeHandlers}
        data-cy="ai-chat-toggle"
        type="button"
        onClick={() => isExpanded ? setIsExpanded(false) : openAssistant()}
        aria-label={t("header_title")}
        aria-expanded={isExpanded}>
        <BsStars className="shrink-0 text-xl text-success" />
        {isExpanded && (
          <>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-title">{t("header_title")}</span>
            <BiChevronDown className="shrink-0 text-xl text-success" />
          </>
        )}
      </button>

      <div className={twMerge("min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-y-contain px-2 py-1", isExpanded ? "flex" : "hidden")}>
        {assistantBody}
      </div>
    </div>
  )
}
