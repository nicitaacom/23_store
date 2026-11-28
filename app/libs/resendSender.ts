export type TEmailSenderUsername = "legal" | "updates" | "payment"

export function getStoreEmailSender(fromEmailUsername: TEmailSenderUsername): string {
  return `${fromEmailUsername}@jokik.fi`
}
