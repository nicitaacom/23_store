import { createInterface } from "node:readline"

import { getContributorMessage } from "./contributions.mjs"

const questions = [
  "Do you want to work on jokik even if it takes your focus away from your current priority?",
  "Do you understand the consequences, including that you might end up doing nothing?",
  "Do you understand that solving problem X can bring you straight to problem Y?",
  "Do you understand that being unfocused is bad for you?",
  "Have you watched all four YouTube videos about focus on the jokik notice page?",
  "Do you agree that letting jokik distract you is a bad decision?",
  "Do you agree that you will never get this time back and there are no refunds for time?",
  "Do you understand that this may take more time than you think?",
  "If you decide to focus on jokik, do you agree it must be your ONLY main focus?",
  "Do you still want to proceed?",
]

export async function checkDeveloper(developer, input, output) {
  const terminal = createInterface({ input, output })
  const answers = terminal[Symbol.asyncIterator]()
  async function ask(prompt) {
    output.write(prompt)
    return (await answers.next()).value?.trim()
  }

  try {
    const username = developer?.trim() || (await ask("Who is working on jokik? Enter your GitHub username: "))
    // start-server-and-test gives Cypress an empty input stream.
    if (username === undefined && !input.isTTY) return true
    const login = username?.replace(/^@/, "").toLowerCase()
    if (!login || !/^[a-z0-9-]+(?:\[bot\])?$/.test(login)) return false

    output.write((await getContributorMessage(login, output.isTTY && !process.env.NO_COLOR)) + "\n")
    if (login !== "nicitaacom") return true

    for (const [index, question] of questions.entries()) {
      const answer = await ask(`${index + 1}/${questions.length} ${question} [y/N] `)
      if (!/^y(es)?$/i.test(answer ?? "")) return false
    }
    return true
  } finally {
    terminal.close()
  }
}
