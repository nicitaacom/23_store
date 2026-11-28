import PusherServer from "pusher"
import PusherClient from "pusher-js"

export const pusherServer = new PusherServer({
  appId: process.env.PUSHER_APP_ID,
  key: process.env.NEXT_PUBLIC_PUSHER_APP_KEY,
  secret: process.env.PUSHER_SECRET,
  cluster: "eu",
  useTLS: true,
})

let pusherClientInstance: PusherClient | null = null

export function getPusherClient() {
  if (!pusherClientInstance) {
    pusherClientInstance = new PusherClient(process.env.NEXT_PUBLIC_PUSHER_APP_KEY, { cluster: "eu" })
  }
  return pusherClientInstance
}

export function subscribePusherChannel(channelName: string) {
  const pusherClient = getPusherClient()

  if (pusherClient.connection.state === "disconnected") pusherClient.connect()

  return pusherClient.channels?.find(channelName) ?? pusherClient.subscribe(channelName)
}

const channelSubscribers = new Map<string, number>()

export function retainPusherChannel(channelName: string) {
  const channel = subscribePusherChannel(channelName)
  channelSubscribers.set(channelName, (channelSubscribers.get(channelName) ?? 0) + 1)
  return channel
}

export function releasePusherChannel(channelName: string) {
  const subscribers = channelSubscribers.get(channelName)
  if (!subscribers) return
  if (subscribers > 1) {
    channelSubscribers.set(channelName, subscribers - 1)
    return
  }

  channelSubscribers.delete(channelName)
  const pusherClient = getPusherClient()
  pusherClient.unsubscribe(channelName)
  if (Object.keys(pusherClient.channels.channels).length === 0) pusherClient.disconnect()
}
