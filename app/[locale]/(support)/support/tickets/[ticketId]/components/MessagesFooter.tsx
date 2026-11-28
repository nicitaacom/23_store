"use client"

import { useEffect } from "react"

import { getSupportImageBucketAndFolder } from "@/functions/uploadImageFolder"
import { getTimestampFileName } from "@/functions/support/image/getTimestampFileName"
import { getUserAvatarUrl, getUserName } from "@/utils/user"
import { supportSDK } from "@/sdk/SupportSDK/SupportSDK"
import { uploadImageFn } from "@/functions/uploadImageFn"
import { useI18n } from "@/locales/client"
import { useMessages } from "@/store/ui/useMessages"
import { useSupportReplyDrafts } from "@/[locale]/(support)/store/useSupportReplyDrafts"
import useToast from "@/store/ui/useToast"
import useUser from "@/store/user/useUser"
import { MessageInput } from "@/components/ui/Inputs/MessageInput"

// http://localhost:6006/?path=/story/support-supportdashboard--desktop-ticket-list
export function MessagesFooter({ ticket_id }: { ticket_id: string }) {
  const toast = useToast()
  const t = useI18n()
  const { user } = useUser()
  const { messageBodyValue, setMessageBodyValue } = useMessages()
  const { setDraft, clearDraft } = useSupportReplyDrafts()

  // Seed this ticket's draft into the shared composer on mount / ticket change, and on unmount reset the
  // shared value so the chat window's composer (same useMessages) never inherits a support draft.
  useEffect(() => {
    setMessageBodyValue(useSupportReplyDrafts.getState().draftsByTicketId[ticket_id] ?? "")
    return () => setMessageBodyValue("")
  }, [ticket_id, setMessageBodyValue])

  // Keep the per-ticket draft in sync as support types, so switching tickets preserves each unsent reply.
  useEffect(() => {
    if (messageBodyValue) setDraft(ticket_id, messageBodyValue)
    else clearDraft(ticket_id)
  }, [messageBodyValue, ticket_id, setDraft, clearDraft])

  async function handleSend(messageBody: string, image: File | null) {
    const submittedDraft = useSupportReplyDrafts.getState().draftsByTicketId[ticket_id]
    let images: string[] | undefined = undefined
    if (image) {
      const uploadImageResp = await uploadImageFn({
        t,
        imageFile: image,
        ...getSupportImageBucketAndFolder(),
        fileName: getTimestampFileName(image.name),
      })
      if (!uploadImageResp || typeof uploadImageResp === "string") {
        console.error("Support reply image upload failed", uploadImageResp)
        throw new Error("Support reply image upload failed")
      }
      images = [uploadImageResp.publicUrl]
    }

    const response = await supportSDK.sendMessage({
      messageBody,
      ticketId: ticket_id,
      senderId: user?.id || "",
      senderUsername: getUserName(user),
      senderAvatarUrl: getUserAvatarUrl(user),
      images,
      messageSender: "support",
    })
    if (response.realtimeDelivered === false || response.ticketMetadataUpdated === false) {
      toast.show("warning", t("message.warning.notification_title"), t("message.warning.notification_body"))
    }
    if (useSupportReplyDrafts.getState().draftsByTicketId[ticket_id] === submittedDraft) clearDraft(ticket_id)
  }

  return <MessageInput onSend={handleSend} placeholder={t("support.reply_placeholder")} />
}
