import { RefObject, useLayoutEffect } from "react"

import { useMessages } from "@/store/ui/useMessages"
import { useSupportPrefilledMessage } from "@/store/ui/useSupportPrefilledMessage"

export function useSupportComposerEffects(
  textareaRef: RefObject<HTMLTextAreaElement>,
  messageBodyValue: string,
  useCustomerPrefill: boolean,
) {
  const prefilledMessage = useSupportPrefilledMessage(state => state.message)

  useLayoutEffect(() => {
    if (!useCustomerPrefill || !prefilledMessage) return

    const draft = useMessages.getState()
    if (!draft.messageBodyValue.trim() && !draft.isSendingMessage) draft.setMessageBodyValue(prefilledMessage)
    useSupportPrefilledMessage.getState().clear()
  }, [prefilledMessage, useCustomerPrefill])

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return

    function resizeTextarea(element: HTMLTextAreaElement) {
      const previousScrollTop = element.scrollTop
      element.style.height = "0px"
      element.style.height = `${element.scrollHeight}px`
      element.scrollTop = previousScrollTop
    }

    resizeTextarea(textarea)

    let previousWidth = textarea.clientWidth
    const observer = new ResizeObserver(() => {
      if (textarea.clientWidth === previousWidth) return
      previousWidth = textarea.clientWidth
      resizeTextarea(textarea)
    })
    observer.observe(textarea)
    return () => observer.disconnect()
  }, [messageBodyValue, textareaRef])
}
