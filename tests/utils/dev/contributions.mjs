import contributors from "./contributors.json" with { type: "json" }

const levels = [
  ["red", "#fe0e00"],
  ["orange", "#fe7903"],
  ["yellow", "#f8f403"],
  ["green", "#60ff00"],
  ["turquoise", "#02c9b3"],
  ["purple", "#d042f3"],
]

export function getLevel(commits, highest, color) {
  // A logarithmic scale keeps small contributions distinct even with thousands of commits at the top.
  const index = highest ? Math.floor((Math.log1p(commits) / Math.log1p(highest)) * (levels.length - 1)) : 0
  const [name, hex] = levels[index]
  const label = `WN8 ${index + 1}/${levels.length} (${name})`
  if (!color) return label

  const rgb = hex
    .slice(1)
    .match(/../g)
    .map(pair => parseInt(pair, 16))
  return `\x1b[38;2;${rgb.join(";")}m${label}\x1b[0m`
}

async function fetchContributions() {
  try {
    const response = await fetch("https://api.github.com/repos/nicitaacom/23_store/stats/contributors", {
      signal: AbortSignal.timeout(1500),
    })
    if (response.status !== 200) return contributors
    const rows = await response.json()
    if (!rows.length) return contributors
    return Object.fromEntries(
      rows.map(({ author, total, weeks }) => [
        author.login.toLowerCase(),
        {
          commits: total,
          additions: weeks.reduce((sum, week) => sum + week.a, 0),
          deletions: weeks.reduce((sum, week) => sum + week.d, 0),
        },
      ]),
    )
  } catch {
    return contributors
  }
}

export async function getContributorMessage(login, color) {
  const stats = await fetchContributions()
  const { commits = 0, additions = 0, deletions = 0 } = stats[login] ?? {}
  const highest = Math.max(...Object.values(stats).map(contributor => contributor.commits))
  const source = stats === contributors ? "GitHub snapshot" : "GitHub"
  return [
    `👋 Hello ${login}`,
    ...(login === "nicitaacom" ? [] : ["🙏 Thank you for contributing to jokik"]),
    `📍 Area of your responsibility: ${contributors[login]?.area ?? "undefined"}`,
    `📊 ${source} · ${commits} commits · +${additions} / −${deletions} lines · ${getLevel(commits, highest, color)}`,
  ].join("\n")
}
