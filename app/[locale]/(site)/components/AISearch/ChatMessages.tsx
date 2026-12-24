"use client"

import { motion, AnimatePresence } from "framer-motion"
import { BsStars } from "react-icons/bs"

import { TAIChatMessage } from "@/ts/types/TAIChatMessage"
import { MessageBoxAI } from "./MessageBoxAI"
import { useScopedI18n } from "@/locales/client"

type Props = { conversation: TAIChatMessage[]; isLoading: boolean; chatEndRef: React.RefObject<HTMLDivElement> }

// http://localhost:6006/?path=/story/commerce-aisearch--search-entry-point
export function ChatMessages({ conversation, isLoading, chatEndRef }: Props) {
  const t = useScopedI18n("aichat")
  return (
    <div className="flex min-h-[5.5rem] flex-1 flex-col overflow-hidden rounded-xl laptop:min-h-0 border border-border-color bg-foreground-accent/30 backdrop-blur-sm" data-cy="ai-chat-messages">
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-y-contain px-2 py-1 laptop:min-h-[360px] laptop:gap-3 laptop:p-4">
        {conversation.length === 0 && <EmptyState title={t("emptystate.title")} subtitle={t("emptystate.subtitle")} />}

        <AnimatePresence mode="popLayout">
          {conversation.map((message, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}>
              <MessageBoxAI role={message.role} text={message.text} imageUrl={message.imageUrl} />
            </motion.div>
          ))}
        </AnimatePresence>

        {isLoading && <LoadingIndicator />}

        <div ref={chatEndRef} />
      </div>
    </div>
  )
}

function EmptyState({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="my-auto flex shrink-0 items-center gap-2 laptop:flex-col laptop:gap-3 laptop:py-8">
      <div className="shrink-0 rounded-full border border-success/20 bg-success/10 p-1.5 laptop:p-3">
        <BsStars className="text-lg text-success laptop:text-3xl" aria-hidden="true" />
      </div>
      <div className="min-w-0 space-y-0.5 laptop:space-y-1.5 laptop:text-center">
        <p className="text-sm font-semibold leading-tight text-title laptop:text-base">{title}</p>
        <p className="max-w-sm text-xs leading-tight text-subTitle laptop:text-sm">{subtitle}</p>
      </div>
    </div>
  )
}

function LoadingIndicator() {
  return (
    <motion.div
      className="flex justify-start"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}>
      <div className="px-4 py-3 rounded-lg bg-foreground-accent border border-border-color">
        <div className="flex gap-1.5">
          {[0, 200, 400].map(delay => (
            <motion.span
              className="w-2 h-2 rounded-full bg-subTitle"
              key={delay}
              animate={{ y: [0, -3, 0] }}
              transition={{ duration: 1, repeat: Infinity, delay: delay / 1000 }}
            />
          ))}
        </div>
      </div>
    </motion.div>
  )
}
