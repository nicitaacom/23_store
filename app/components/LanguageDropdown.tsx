"use client"

import { useRef, useState } from "react"
import Image from "next/image"
import { usePathname, useSearchParams } from "next/navigation"
import { TbChevronDown, TbWorld } from "react-icons/tb"
import { twMerge } from "tailwind-merge"

import { TLocaleTag } from "@/ts/types/i18n/TLocaleTag"
import { useLanguageDropdownHandlers } from "./hooks/useLanguageDropdownHandlers"
import { getLocalePath } from "@/utils/locale"
import { useCurrentLocale } from "@/locales/client"
import useOnEscOrClickOutside from "@/hooks/useOnEscOrClickOutside"

type Locale = {
  code: TLocaleTag
  name: string
  flag: string
}

const locales: Locale[] = [
  { code: "en", name: "English", flag: "/languages/EN.jpg" },
  { code: "fi", name: "Suomi", flag: "/languages/FI.svg" },
  { code: "ru", name: "Русский", flag: "/languages/RU.png" },
  { code: "se", name: "Svenska", flag: "/languages/SE.png" },
]

interface LanguageDropdownProps {
  className?: string
  isDropUp?: boolean
  locale?: TLocaleTag
}

function CurrentLocaleLanguageDropdown(props: Omit<LanguageDropdownProps, "locale">) {
  const locale = useCurrentLocale()
  return <LanguageDropdownContent {...props} locale={locale} />
}

function LanguageDropdownContent({ className, isDropUp = false, locale }: LanguageDropdownProps & { locale: TLocaleTag }) {
  const { handleChangeLanguage, isLocalLoading } = useLanguageDropdownHandlers()
  const [showDropdown, setShowDropdown] = useState(false)
  const dropdownContainerRef = useRef<HTMLDivElement>(null)

  const pathname = usePathname() || "/"
  const searchParams = useSearchParams()
  const currentLocale = locales.find(localeOption => localeOption.code === locale)

  useOnEscOrClickOutside(dropdownContainerRef, () => setShowDropdown(false), { isHookEnabled: showDropdown })

  const getLocaleHref = (code: TLocaleTag) => {
    const query = searchParams.toString()
    return `${getLocalePath(code, pathname)}${query ? `?${query}` : ""}`
  }

  return (
    <div className={twMerge("relative inline-flex h-11 w-[130px] items-center", className)} ref={dropdownContainerRef}>
      {/* Trigger — w-full so it stretches to whatever width the container is */}
      <button
        className="flex h-9 w-full items-center gap-1.5 rounded border border-border-color/35 bg-background/55 px-2.5
        text-sm leading-none text-title transition-colors duration-150 hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70"
        data-cy="language-trigger"
        disabled={isLocalLoading}
        type="button"
        onClick={() => setShowDropdown(!showDropdown)}
        aria-expanded={showDropdown}>
        {currentLocale ? (
          <Image
            className="w-[18px] h-[13px] rounded-sm object-cover"
            src={currentLocale.flag}
            alt={currentLocale.name}
            width={18}
            height={13}
            sizes="18px"
          />
        ) : (
          <TbWorld className="text-icon-color" size={14} />
        )}
        <span className="text-xs font-medium uppercase tracking-wide">{currentLocale?.code}</span>
        <TbChevronDown
          className={`ml-auto text-icon-color transition-transform duration-150 ${showDropdown ? "rotate-180" : ""}`}
          size={12}
        />
      </button>

      {/* Panel opens below the trigger by default, or above it (dropUp) — e.g. when pinned to the bottom of the mobile aside */}
      <div
        className={twMerge(
          "absolute right-0 z-50 w-[130px] overflow-hidden rounded border border-border-color/35 bg-background shadow-compact transition-all duration-150",
          isDropUp ? "bottom-full mb-1" : "top-full mt-1",
          showDropdown ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0",
        )}>
        {locales.map(localeOption => (
          <a
            className={`flex min-h-[44px] w-full items-center gap-2 whitespace-nowrap px-3 py-2 text-left text-sm transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/70 ${
              locale === localeOption.code ? "bg-brand/15 text-brand hover:bg-brand/25" : "text-title hover:bg-foreground-accent"
            }`}
            data-cy={`language-${localeOption.code}`}
            key={localeOption.code}
            href={getLocaleHref(localeOption.code)}
            aria-current={locale === localeOption.code ? "page" : undefined}
            aria-disabled={isLocalLoading}
            onClick={e => {
              void handleChangeLanguage(e, localeOption.code)
              setShowDropdown(false)
            }}>
            <Image
              className="w-[18px] h-[13px] rounded-sm object-cover"
              src={localeOption.flag}
              alt=""
              width={18}
              height={13}
              sizes="18px"
            />
            {localeOption.name}
          </a>
        ))}
      </div>
    </div>
  )
}

// http://localhost:6006/?path=/story/navigation-navbar--anonymous
export function LanguageDropdown({ locale, ...props }: LanguageDropdownProps) {
  return locale ? <LanguageDropdownContent {...props} locale={locale} /> : <CurrentLocaleLanguageDropdown {...props} />
}
