import assert from "node:assert/strict"
import { PassThrough, Readable } from "node:stream"
import { test } from "node:test"

import { getLevel } from "../scripts/dev/contributions.mjs"
import { checkDeveloper } from "../scripts/dev/prompt.mjs"

async function runPrompt(developer, answers = "", isTTY = false) {
  const input = Readable.from([answers])
  input.isTTY = isTTY
  const output = new PassThrough()
  const allowed = await checkDeveloper(developer, input, output)
  return { allowed, text: output.read().toString() }
}

test("nicitaacom must confirm all ten questions", async context => {
  context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 202 }))
  const { allowed, text } = await runPrompt(" @NicitaaCom ", "YES\ny\n".repeat(5))
  assert.equal(allowed, true)
  assert.match(text, /👋 Hello nicitaacom\n📍 Area of your responsibility:/)
  assert.doesNotMatch(text, /Thank you for contributing/)
  assert.match(text, /WN8 6\/6 \(purple\)/)
  assert.equal(text.match(/\[y\/N\]/g).length, 10)
  assert.match(text, /10\/10 Do you still want to proceed\?/)
  assert.doesNotMatch(text, /project/i)
})

test("no, blank, invalid input and early EOF all keep jokik closed", async context => {
  context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }))
  for (const answer of ["no\n", "\n", "maybe\n", ""]) {
    const { allowed, text } = await runPrompt("nicitaacom", "y\n".repeat(9) + answer)
    assert.equal(allowed, false)
    assert.match(text, /10\/10/)
  }
  const firstNo = await runPrompt("nicitaacom", "no\n")
  assert.equal(firstNo.allowed, false)
  assert.doesNotMatch(firstNo.text, /2\/10/)
})

test("a missing login prompts for a name and applies the same focus questions", async context => {
  context.mock.method(globalThis, "fetch", async () => {
    throw new Error("offline")
  })
  const { allowed, text } = await runPrompt(undefined, "nicitaacom\nn\n", true)
  assert.equal(allowed, false)
  assert.match(text, /Who is working on jokik/)
  assert.match(text, /1\/10/)
  assert.equal((await runPrompt(undefined, "", true)).allowed, false)
  assert.equal((await runPrompt(undefined)).allowed, true)
})

test("Samar gets a welcome and weekly GitHub totals without focus questions", async context => {
  context.mock.method(globalThis, "fetch", async () =>
    Response.json([
      {
        author: { login: "SamarKumar4355" },
        total: 25,
        weeks: [
          { a: 10, d: 2 },
          { a: 5, d: 7 },
        ],
      },
      { author: { login: "nicitaacom" }, total: 2000, weeks: [] },
    ]),
  )
  const { allowed, text } = await runPrompt("samarkumar4355")
  assert.equal(allowed, true)
  assert.match(text, /👋 Hello samarkumar4355\n🙏 Thank you for contributing to jokik\n📍 Area of your responsibility: undefined/)
  assert.match(text, /GitHub · 25 commits · \+15 \/ −9 lines/)
  assert.doesNotMatch(text, /\[y\/N\]/)
})

test("new contributors start at red even when GitHub is unavailable", async context => {
  context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 403 }))
  const { allowed, text } = await runPrompt("new-contributor")
  assert.equal(allowed, true)
  assert.match(text, /GitHub snapshot · 0 commits .*WN8 1\/6 \(red\)/)
})

test("six colors follow commit counts and reserve purple for the leaders", () => {
  const colors = ["254;14;0", "254;121;3", "248;244;3", "96;255;0", "2;201;179", "208;66;243"]
  for (const [index, commits] of [2, 18, 50, 200, 1864, 1865].entries()) {
    assert.ok(getLevel(commits, 1865, true).startsWith(`\x1b[38;2;${colors[index]}mWN8 ${index + 1}/6`))
  }
})
