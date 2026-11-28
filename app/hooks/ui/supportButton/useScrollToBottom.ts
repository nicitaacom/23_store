import { RefObject, useLayoutEffect, useRef } from "react"

import { TMessageDB } from "@/ts/support/TMessageDB"

export function useScrollToBottom(
  bottomRef: RefObject<HTMLUListElement>,
  isOpen: boolean,
  ticketId: string | null,
  lastMessage: TMessageDB | undefined,
  userId: string | undefined,
) {
  const followsLatest = useRef(true)
  const latestMessageId = lastMessage?.id
  const latestSenderId = lastMessage?.sender_id

  useLayoutEffect(() => {
    followsLatest.current = true
  }, [isOpen, ticketId])

  useLayoutEffect(() => {
    const list = bottomRef.current
    if (!isOpen || !list) return

    if (followsLatest.current || latestSenderId === userId) {
      list.scrollTop = list.scrollHeight
      followsLatest.current = true
    }

    const observer = new ResizeObserver(() => {
      if (followsLatest.current) list.scrollTop = list.scrollHeight
    })
    observer.observe(list)
    return () => observer.disconnect()
  }, [bottomRef, isOpen, latestMessageId, latestSenderId, ticketId, userId])

  return function handleScroll(event: React.UIEvent<HTMLUListElement>) {
    const { clientHeight, scrollHeight, scrollTop } = event.currentTarget
    followsLatest.current = scrollHeight - scrollTop - clientHeight <= 40
  }
}
