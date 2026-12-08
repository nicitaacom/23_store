// The isolated run uses loopback HTTP services and local child processes.
const { Socket } = require("node:net")
const connect = Socket.prototype.connect
const loopback = new Set(["127.0.0.1", "::1", "localhost"])

Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0]
  const host = options && typeof options === "object"
    ? (options.path && !options.port ? null : options.host || "localhost")
    : typeof options === "number" || /^\d+$/.test(options) ? args[1] || "localhost" : null
  if (host && !loopback.has(host)) {
    const error = new Error("The local acceptance server attempted an external connection")
    error.code = "E2E_EXTERNAL_CONNECTION"
    queueMicrotask(() => this.destroy(error))
    return this
  }
  return connect.apply(this, args)
}
