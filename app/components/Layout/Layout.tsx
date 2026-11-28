"use client"

import { useEffect } from "react"
import { User } from "@supabase/supabase-js"

import type { TLocaleTag } from "@/ts/types/i18n/TLocaleTag"
import { useSetLayoutLanguage } from "./hooks/useSetLayoutLanguage"
import { useSetUser } from "./hooks/useSetUser"
import useDarkModeStore from "@/store/ui/useDarkModeStore"
import { SeasonalBackdrop } from "@/components/SeasonalBackdrop"

interface LayoutProps {
  children: React.ReactNode
  user: User | null
  preferredLanguage: TLocaleTag | null
}

// http://localhost:6006/?path=/story/navigation-navbar--anonymous
export default function Layout({ children, user, preferredLanguage }: LayoutProps) {
  const darkMode = useDarkModeStore()

  useSetUser(user)
  useSetLayoutLanguage(user?.id ?? null, preferredLanguage)

  //children is a server component
  //more info - https://www.youtube.com/watch?v=9YuHTGAAyu0
  useEffect(() => {
    const htmlElement = document.documentElement
    const prefersDarkMode = window.matchMedia("(prefers-color-scheme: dark)").matches

    // Set initial mode based on system preference
    htmlElement.classList.toggle("light", !prefersDarkMode)
    htmlElement.classList.toggle("dark", prefersDarkMode)

    // Update mode when darkMode state changes
    htmlElement.classList.toggle("light", !darkMode.isDarkMode)
    htmlElement.classList.toggle("dark", darkMode.isDarkMode)
    htmlElement.dataset.clientReady = "true"
  }, [darkMode.isDarkMode])

  return (
    <>
      <SeasonalBackdrop />
      <main
        className="relative z-10 flex min-h-screen w-full flex-col overflow-x-clip
        bg-background text-title
        transition-colors duration-300">
        {children}
      </main>
    </>
  )
}
