// DO NOT import anything here

declare namespace API {
  type EmailsSendRequest = {
    from?: string
    fromEmailUsername?: "payment"
    sessionId?: string | null
    walletIntentId?: string | null
    to: string | null
    subject: string
    html: string
  }

  type EmailsSendResponse = {
    status: number
    resendId?: string
  }

  type EmailsRequestReplanishmentRequest = {
    owner_id: string
    subject: string
    html: string
  }

  type EmailsRequestReplanishmentResponse = {
    status: number
    resendId?: string
  }
}
