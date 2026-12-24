"use client"

import { AiOutlineSearch, AiOutlineSend } from "react-icons/ai"
import { HiOutlineSparkles } from "react-icons/hi2"
import { BsCart3 } from "react-icons/bs"

import { useScopedI18n } from "@/locales/client"
import { Button } from "@/components/ui/Button"

type Props = {
  promptValue: string
  setPromptValue: (value: string) => void
  isLoading: boolean
  inputRef: React.RefObject<HTMLTextAreaElement>
  handleSubmit: () => void
  generateImage: () => void
  addToCart: () => void
  handleKeyPress: (event: React.KeyboardEvent) => void
  handleTextareaInput: (event: React.FormEvent<HTMLTextAreaElement>) => void
}

// http://localhost:6006/?path=/story/commerce-aisearch--search-entry-point
export function ChatInput({
  promptValue,
  setPromptValue,
  isLoading,
  inputRef,
  handleSubmit,
  generateImage,
  addToCart,
  handleKeyPress,
  handleTextareaInput,
}: Props) {
  const t = useScopedI18n("aichat")
  return (
    <div className="shrink-0 rounded-xl border-2 border-border-color bg-foreground-accent hover:border-success/50 focus-within:border-success transition-colors duration-200">
      <div className="flex flex-wrap items-center gap-2 px-2 py-2 laptop:flex-nowrap laptop:gap-3 laptop:px-4 laptop:py-3 laptop:[@container(max-width:359px)]:gap-2 laptop:[@container(max-width:359px)]:px-2">
        <div className="order-last flex w-full items-center gap-2 laptop:order-none laptop:w-auto">
          <Button
            className="text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-700/40 transition-colors"
            data-cy="ai-chat-generate-image"
            variant="ghost"
            size="icon-md"
            rounded="lg"
            onClick={generateImage}
            disabled={isLoading}
            title={t("generate_image")}>
            <HiOutlineSparkles className="text-xl" />
          </Button>

          <Button
            data-cy="ai-chat-add-to-cart"
            variant="ghost"
            size="icon-md"
            rounded="lg"
            onClick={addToCart}
            disabled={isLoading}
            title={t("add_to_cart")}>
            <BsCart3 className="text-xl" />
          </Button>

          <div className="hidden h-6 w-px bg-border-color laptop:block" />
        </div>

        <div className="hidden text-subTitle laptop:block laptop:[@container(max-width:359px)]:hidden">
          <AiOutlineSearch className="text-xl" />
        </div>

        <textarea
          className="hide-scrollbar min-h-[40px] leading-5 max-h-[min(120px,20dvh)] min-w-0 flex-1 bg-transparent
          text-title placeholder:text-subTitle outline-none text-base resize-none laptop:text-[15px] overflow-y-auto"
          data-cy="ai-chat-input"
          ref={inputRef}
          placeholder={t("describe_placeholder")}
          value={promptValue}
          onChange={event => {
            const value = event.target.value
            if (value.length <= 500) setPromptValue(value)
          }}
          onKeyDown={handleKeyPress}
          onInput={handleTextareaInput}
          disabled={isLoading}
          rows={1}
        />

        <div className="flex items-center gap-2">
          <div className="hidden laptop:flex items-center gap-1 px-2 py-1 rounded-md bg-background border border-border-color laptop:[@container(max-width:359px)]:hidden">
            <span className="text-xs font-medium text-subTitle">⌘</span>
            {/* eslint-disable-next-line local-rules/no-untranslated-ui -- keyboard shortcut glyph, not language-specific text */}
            <span className="text-xs font-medium text-subTitle">K</span>
          </div>

          <Button
            className="disabled:border-border-color/35 disabled:bg-background/55 disabled:text-subTitle"
            data-cy="ai-chat-send"
            variant="success"
            size="md"
            rounded="lg"
            onClick={handleSubmit}
            disabled={!promptValue.trim() || isLoading}
            aria-label={t("button.send")}
            rightIcon={<AiOutlineSend className="text-base" />}>
            <span className="hidden laptop:inline text-sm">{t("button.send")}</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
