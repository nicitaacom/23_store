import http from "node:http"
import { randomUUID } from "node:crypto"

const IMAGE = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="

function send(response, status, body, requestId = `req_${randomUUID()}`) {
  response.writeHead(status, {
    "content-type": "application/json",
    "request-id": requestId,
    "x-request-id": requestId,
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
  })
  response.end(JSON.stringify(body))
}

function assistantText() {
  return "Local store assistant reply for the monthly group check."
}

export function startLocalProvider(port = 54329) {
  const cases = new Map([
    ["Which mug is blue?", ["success"]],
    ["Recover after the limit", ["rate-limit", "success"]],
    ["Still rate limited", ["rate-limit", "rate-limit"]],
    ["Disconnect after submission", ["disconnect"]],
    ["Missing response identifier", ["malformed"]],
  ])
  const journal = []

  const server = http.createServer(async (request, response) => {
    if (request.method === "OPTIONS") {
      response.writeHead(204, {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
      })
      response.end()
      return
    }
    const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`)
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const pathName = url.pathname

    if (pathName === "/healthz") return send(response, 200, { ok: true })
    if (pathName === "/journal" && request.method === "GET") return send(response, 200, journal)

    if (request.method === "POST" && pathName === "/v1/responses") {
      let prompt
      try {
        prompt = JSON.parse(Buffer.concat(chunks).toString()).input?.[0]?.content
      } catch {
        return send(response, 400, { error: { message: "Invalid provider request" } })
      }
      const result = cases.get(prompt)?.shift() ?? "unexpected"
      const requestId = `req_${randomUUID()}`
      journal.push({ path: pathName, requestId, result })
      if (result === "disconnect") return response.destroy()
      if (result === "rate-limit") return send(response, 429, { error: { message: "Controlled rate limit", code: "rate_limit_exceeded" } }, requestId)
      if (result === "unexpected") return send(response, 400, { error: { message: "Unregistered provider call" } }, requestId)
      const text = assistantText()
      return send(response, 200, {
        ...(result === "malformed" ? {} : { id: "resp_e2e_local" }),
        object: "response",
        status: "completed",
        output_text: text,
        output: [{
          type: "message",
          role: "assistant",
          content: [{ type: "output_text", text }],
        }],
        choices: [{ message: { role: "assistant", content: text } }],
      }, requestId)
    }

    if (pathName === "/v1/embeddings") {
      return send(response, 200, {
        object: "list",
        data: [{ object: "embedding", index: 0, embedding: Array.from({ length: 8 }, () => 0.01) }],
      })
    }

    if (pathName === "/v1/images/generations") {
      return send(response, 200, { created: 1, data: [{ b64_json: IMAGE }] })
    }

    if (request.method === "POST" && pathName === "/v1/checkout/sessions") {
      const requestId = `req_${randomUUID()}`
      const fields = new URLSearchParams(Buffer.concat(chunks).toString())
      journal.push({
        path: pathName, requestId, result: "success",
        sessionId: "cs_test_e2e_local",
        quantity: fields.get("line_items[0][quantity]"),
        unitAmount: fields.get("line_items[0][price_data][unit_amount]"),
      })
      return send(response, 200, {
        id: "cs_test_e2e_local",
        object: "checkout.session",
        livemode: false,
        mode: "payment",
        status: "open",
        url: "http://127.0.0.1:3023/en/payment?status=canceled&session_id=cs_test_e2e_local",
      }, requestId)
    }

    if (request.method === "POST" && pathName === "/v1/products") {
      return send(response, 200, { id: `prod_e2e_${randomUUID().slice(0, 8)}`, object: "product", active: true })
    }

    if (request.method === "POST" && pathName === "/v1/prices") {
      return send(response, 200, {
        id: `price_e2e_${randomUUID().slice(0, 8)}`,
        object: "price",
        active: true,
        currency: "usd",
        unit_amount: 1250,
        livemode: false,
      })
    }

    if (pathName.startsWith("/v1/")) {
      const id = pathName.split("/").filter(Boolean).at(-1) || "e2e"
      return send(response, 200, { id, object: "list", data: [], livemode: false, deleted: request.method === "DELETE" })
    }

    send(response, 404, { error: { message: `No local provider route for ${pathName}`, type: "invalid_request_error" } })
  })

  return new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen(port, "127.0.0.1", () => resolve(server))
  })
}
