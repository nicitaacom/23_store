"use client"

import { useId, useRef, useState } from "react"
import { FiArrowUp } from "react-icons/fi"
import { twMerge } from "tailwind-merge"

import { useSupportComposerEffects } from "./hooks/useSupportComposerEffects"
import { getUserId } from "@/utils/getUserId"
import { uploadImagesAndSendMessage } from "@/functions/support/uploadImagesAndSendMessage"
import { useI18n } from "@/locales/client"
import { useMessages } from "@/store/ui/useMessages"
import useToast from "@/store/ui/useToast"
import { PastedImagePreview } from "@/components/SupportButton/components/PastedImagePreview"

interface MessageInputProps {
  autoFocus?: boolean
  className?: string
  disabled?: boolean
  placeholder?: string
  onSend?: (messageBody: string, image: File | null) => Promise<void>
}

// http://localhost:6006/?path=/story/ui-inputs-messageinput--message
export function MessageInput({ autoFocus = true, className, disabled, placeholder, onSend }: MessageInputProps) {
  const t = useI18n()
  const { messageBodyValue, setMessageBodyValue, image, isSendingMessage } = useMessages()
  const [hasSendError, setHasSendError] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const shortcutsId = useId()

  useSupportComposerEffects(textareaRef, messageBodyValue, !onSend)

  async function submitMessage() {
    const draft = useMessages.getState()
    const messageBody = draft.messageBodyValue.trim()
    if (disabled || draft.isSendingMessage || (!messageBody && !draft.image)) return

    const submittedFrom = textareaRef.current
    useMessages.setState({ isSendingMessage: true })
    setHasSendError(false)

    try {
      if (onSend) {
        await onSend(messageBody, draft.image)
      } else if (!(await uploadImagesAndSendMessage(t, messageBody, getUserId(), draft.image))) {
        setHasSendError(true)
        return
      }

      useMessages.setState(current => ({
        messageBodyValue:
          (!onSend || textareaRef.current === submittedFrom) && current.messageBodyValue === draft.messageBodyValue
            ? ""
            : current.messageBodyValue,
        image: current.image === draft.image ? null : current.image,
      }))
    } catch {
      setHasSendError(true)
      useToast.getState().show("error", t("message.error.not_saved_title"), t("message.error.not_saved_body"))
    } finally {
      useMessages.setState({ isSendingMessage: false })
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return

    event.preventDefault()
    if (!event.repeat) void submitMessage()
  }

  return (
    <div className="w-full shrink-0 border-t border-border-color/25 px-3 pb-2 pt-3">
      <PastedImagePreview />
      <div className="support-composer flex items-end gap-2 rounded-lg border border-border-color/40 bg-foreground/20 p-1.5 transition-colors focus-within:border-info focus-within:ring-1 focus-within:ring-info">
        <textarea
          className={twMerge(
            "panel-scroll min-h-[44px] max-h-[min(7rem,28dvh)] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-2 py-2 text-base leading-6 text-title outline-none placeholder:text-subTitle focus-visible:!outline-none laptop:text-sm",
            className,
          )}
          aria-label={placeholder ?? t("support.message_placeholder")}
          aria-describedby={shortcutsId}
          data-cy="support-message-input"
          disabled={disabled}
          ref={textareaRef}
          rows={1}
          placeholder={placeholder ?? t("support.message_placeholder")}
          value={messageBodyValue}
          onChange={event => setMessageBodyValue(event.target.value)}
          onKeyDown={handleKeyDown}
          autoFocus={autoFocus}
        />
        <button
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-title text-background transition-opacity enabled:hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info disabled:bg-foreground/50 disabled:text-subTitle"
          aria-label={t("common.send_message")}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          data-cy="support-message-send"
          disabled={disabled || isSendingMessage || (!messageBodyValue.trim() && !image)}
          onClick={() => void submitMessage()}
          type="button">
          {isSendingMessage ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <FiArrowUp aria-hidden="true" size={20} />
          )}
        </button>
      </div>
      {hasSendError && (
        <p className="mt-1.5 px-1 text-xs font-medium text-danger" role="alert">
          {t("message.error.not_saved_title")}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-1 pt-1.5 text-xs">
        <p className="sr-only text-subTitle [@media(pointer:fine)]:not-sr-only" id={shortcutsId}>
          {t("support.composer_shortcuts", { send: "Ctrl/⌘ + Enter", newline: "Enter" })}
        </p>
        <p className="text-subTitle" role="status">{isSendingMessage && t("support.sending_message")}</p>
      </div>
    </div>
  )
}
