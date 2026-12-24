"use client"

import { Fragment, RefObject, useRef, useState } from "react"
import { BiSupport } from "react-icons/bi"
import { FiMessageSquare, FiX } from "react-icons/fi"

import { useSupportDropdownTicketClosedState } from "../hooks/useSupportDropdownTicketClosedState"
import { DragAndDropArea } from "./DragAndDropArea/DragAndDropArea"
import { MarkTicketAsCompletedUser } from "./MarkTicketAsCompletedUser"
import { MessageBox } from "./MessageBox"
import { getAnonymousId } from "@/functions/getAnonymousId"
import { getSupportMessageDayLabel, isSupportMessageSameDay } from "@/utils/support/getSupportMessageDayLabel"
import { useLoading } from "@/store/ui/useLoading"
import { useMarkMessagesAsSeen } from "@/hooks/ui/supportButton/useMarkMessagesAsSeen"
import { useMessages } from "@/store/ui/useMessages"
import { useScopedI18n } from "@/locales/client"
import { useScrollToBottom } from "@/hooks/ui/supportButton/useScrollToBottom"
import { useSubscribeToTicketMessages } from "@/hooks/support/useSubscribeToTicketMessages"
import { useSupportDropdown } from "@/store/ui/useSupportDropdown"
import useUser from "@/store/user/useUser"
import { MessageInput } from "@/components/ui/Inputs/MessageInput"

// http://localhost:6006/?path=/story/support-supportexample--open-conversation
export default function SupportButtonDropdown({ panelRef }: { panelRef: RefObject<HTMLElement> }) {
  const t = useScopedI18n("support")
  const bottomRef = useRef<HTMLUListElement>(null)
  const { user } = useUser()
  const userId = user?.id || getAnonymousId()
  const { isLoading } = useLoading()
  const { isDropdown, closeDropdown } = useSupportDropdown()
  const { messages, ticketId, setMessages } = useMessages()
  const lastMessage = messages.at(-1)

  // Animate arrivals after the conversation first opens.
  const [initialIds] = useState(() => new Set(messages.map(message => message.id)))

  useMarkMessagesAsSeen(isDropdown, ticketId, messages, userId, isLoading)
  const handleScroll = useScrollToBottom(bottomRef, isDropdown && !isLoading, ticketId, lastMessage, userId)
  const { isClosedBySupport } = useSupportDropdownTicketClosedState(ticketId, setMessages)

  useSubscribeToTicketMessages({
    isEnabled: !!userId && isDropdown,
    messages,
    setMessages,
    ticketId,
  })

  return (
    <section
      className="support-chat-panel relative flex h-[520px] max-h-[calc(100dvh-max(1rem,env(safe-area-inset-bottom))-5rem-env(safe-area-inset-top)-var(--support-viewport-bottom,0px))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-border-color/30 bg-background text-title shadow-[0_18px_60px_rgba(0,0,0,0.26)] outline-none laptop:max-h-[calc(100dvh-6rem-env(safe-area-inset-top))]"
      aria-labelledby="support-chat-title"
      data-cy="support-chat-panel"
      id="support-chat"
      ref={panelRef}
      tabIndex={-1}>
      <header className="flex shrink-0 items-center gap-3 border-b border-border-color/25 px-3 py-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-foreground/40 text-title">
          <BiSupport aria-hidden="true" size={19} />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-semibold leading-5" id="support-chat-title">{t("title")}</h1>
          <p className="mt-0.5 text-xs text-subTitle">{t("response_time", { number: 15 })}</p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {(ticketId && messages.length > 0 || isClosedBySupport) && (
            <MarkTicketAsCompletedUser
              isClosedBySupport={isClosedBySupport}
              key={ticketId || "empty-ticket"}
              messagesLength={messages.length}
              ticketId={ticketId}
            />
          )}
          <button
            className="flex h-11 w-11 items-center justify-center rounded-md text-subTitle transition-colors hover:bg-foreground/40 hover:text-title focus-visible:outline focus-visible:outline-2 focus-visible:outline-info"
            aria-label={t("close_chat")}
            data-cy="support-chat-close"
            onClick={closeDropdown}
            type="button">
            <FiX aria-hidden="true" size={20} />
          </button>
        </div>
      </header>

      {isLoading ? (
        <div className="flex min-h-0 flex-1 items-center justify-center px-4">
          <p className="text-sm text-subTitle" role="status">{t("loading_messages")}…</p>
        </div>
      ) : messages.length ? (
        <div className="flex min-h-0 flex-1 flex-col" role="log" aria-label={t("title")}>
          <ul
            className="panel-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4"
            onScroll={handleScroll}
            ref={bottomRef}>
            {messages.map((message, index) => (
              <Fragment key={message.id}>
                {(index === 0 || !isSupportMessageSameDay(messages[index - 1].created_at, message.created_at)) && (
                  <li className="flex items-center gap-2 text-xs text-subTitle before:h-px before:flex-1 before:bg-border-color/20 after:h-px after:flex-1 after:bg-border-color/20">
                    <time dateTime={message.created_at}>{getSupportMessageDayLabel(message.created_at)}</time>
                  </li>
                )}
                <MessageBox animateEntry={!initialIds.has(message.id)} message={message} />
              </Fragment>
            ))}
          </ul>
        </div>
      ) : (
        <div className="panel-scroll grid min-h-0 flex-1 place-items-center overflow-y-auto px-5 py-4 text-center">
          <div className="grid justify-items-center gap-1.5">
            <div className="mb-1.5 flex h-11 w-11 items-center justify-center rounded-xl bg-foreground/40 text-subTitle">
              <FiMessageSquare aria-hidden="true" size={21} />
            </div>
            <p className="text-sm font-semibold text-title">{t("no_messages_yet")}</p>
            <p className="text-sm text-subTitle">{t("start_conversation")}</p>
          </div>
        </div>
      )}

      <MessageInput disabled={isLoading} placeholder={t("message_placeholder")} autoFocus={false} />
      {!isLoading && <DragAndDropArea />}
    </section>
  )
}
