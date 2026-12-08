const INTL_LOCALES: Record<string, string> = {
  en: "en-US",
  fi: "fi-FI",
  ru: "ru-RU",
  se: "sv-SE",
}

export function formatCurrency(number: number, locale = "en") {
  return new Intl.NumberFormat(INTL_LOCALES[locale] ?? (locale || INTL_LOCALES.en), {
    currency: "USD",
    style: "currency",
  }).format(number)
}
