"use client"

import { useEffect } from "react"

import { releasePusherChannel, retainPusherChannel } from "@/libs/pusher"

interface UseSubscribeToTicketClosedProps {
  isEnabled?: boolean
  onCloseBySupport?: () => void
  onCloseByUser?: () => void
  ticketId: string | null
}

export const useSubscribeToTicketClosed = ({
  isEnabled = true,
  onCloseBySupport,
  onCloseByUser,
  ticketId,
}: UseSubscribeToTicketClosedProps) => {
  useEffect(() => {
    if (!isEnabled || !ticketId) return

    const channelName = ticketId

    const channel = retainPusherChannel(channelName)

    const handleCloseByUser = () => onCloseByUser?.()
    const handleCloseBySupport = () => onCloseBySupport?.()

    channel.bind("tickets:closeByUser", handleCloseByUser)
    channel.bind("tickets:closeBySupport", handleCloseBySupport)

    return () => {
      channel.unbind("tickets:closeByUser", handleCloseByUser)
      channel.unbind("tickets:closeBySupport", handleCloseBySupport)
      releasePusherChannel(channelName)
    }
  }, [isEnabled, onCloseBySupport, onCloseByUser, ticketId])
}
