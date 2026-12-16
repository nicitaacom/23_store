import { execFileSync } from "node:child_process"
import { pathToFileURL } from "node:url"

const api = "https://api.github.com"
const projectOwner = "nicitaacom"
const projectNumber = 5
const repository = "nicitaacom/23_store"

async function requestGitHub(path, token, body) {
  const response = await fetch(api + path, {
    method: body ? "POST" : "GET",
    headers: {
      accept: "application/vnd.github+json",
      authorization: "Bearer " + token,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  })

  const result = await response.json()
  if (!response.ok || result.errors?.length) {
    const details = result.errors?.map(({ message }) => message).join("; ")
    throw new Error("GitHub request failed (" + response.status + "): " + (details ?? result.message ?? response.statusText))
  }

  return result
}

async function graphql(token, query, variables) {
  const result = await requestGitHub("/graphql", token, { query, variables })
  return result.data
}

export async function updateProjectTasks({ commits, defaultBranch, githubToken, projectToken }) {
  const linkedProjectItemIds = new Set()
  const linkedIssueNumbers = new Set()

  for (const sha of commits) {
    const pullRequests = await requestGitHub("/repos/" + repository + "/commits/" + sha + "/pulls?per_page=100", githubToken)
    for (const pullRequest of pullRequests) {
      if (
        !pullRequest.merged_at ||
        pullRequest.merge_commit_sha !== sha ||
        pullRequest.base.ref !== defaultBranch ||
        pullRequest.base.repo.full_name !== repository
      ) continue

      const result = await graphql(
        githubToken,
        `query PullRequest($owner: String!, $name: String!, $number: Int!) {
          repository(owner: $owner, name: $name) {
            pullRequest(number: $number) {
              body
              closingIssuesReferences(first: 100) { nodes { number repository { nameWithOwner } } }
            }
          }
        }`,
        { owner: projectOwner, name: "23_store", number: pullRequest.number },
      )
      const mergedPr = result.repository?.pullRequest
      if (!mergedPr) throw new Error("Could not read merged pull request #" + pullRequest.number + ".")

      for (const [, itemId] of mergedPr.body.matchAll(/https?:\/\/github\.com\/users\/nicitaacom\/projects\/5\/[^)\s]*?(?:\?|&amp;|&)itemId=(\d+)/gi)) {
        linkedProjectItemIds.add(itemId)
      }
      for (const [, issueNumber] of mergedPr.body.matchAll(/https?:\/\/github\.com\/nicitaacom\/23_store\/issues\/(\d+)/gi)) {
        linkedIssueNumbers.add(Number(issueNumber))
      }
      for (const issue of mergedPr.closingIssuesReferences.nodes) {
        if (issue.repository.nameWithOwner === repository) linkedIssueNumbers.add(issue.number)
      }
    }
  }

  if (!linkedProjectItemIds.size && !linkedIssueNumbers.size) {
    console.log("No linked project tasks on pull requests merged in this push.")
    return
  }
  if (!projectToken) throw new Error("GH_PROJECTS_TOKEN is required to update user project #5.")

  const projectResult = await graphql(
    projectToken,
    `query Project($owner: String!, $number: Int!) {
      user(login: $owner) {
        projectV2(number: $number) {
          id
          fields(first: 100) {
            nodes { ... on ProjectV2SingleSelectField { id name options { id name } } }
          }
        }
      }
    }`,
    { owner: projectOwner, number: projectNumber },
  )

  const project = projectResult.user?.projectV2
  if (!project) throw new Error("Could not find user project " + projectOwner + "/" + projectNumber + ".")

  const statusField = project.fields.nodes.find(field => field.name === "Status")
  const doneOption = statusField?.options.find(option => option.name.replace(/^[^\p{L}\p{N}]+/u, "").trim() === "DONE")
  if (!doneOption) throw new Error("Project #5 must have a Status option named DONE.")

  let cursor = null
  let updatedCount = 0
  do {
    const result = await graphql(
      projectToken,
      `query ProjectItems($projectId: ID!, $cursor: String) {
        node(id: $projectId) {
          ... on ProjectV2 {
            items(first: 100, after: $cursor) {
              nodes { id fullDatabaseId content { ... on Issue { number repository { nameWithOwner } } } }
              pageInfo { hasNextPage endCursor }
            }
          }
        }
      }`,
      { projectId: project.id, cursor },
    )

    const items = result.node?.items
    if (!items) throw new Error("Could not list items in project #5.")

    for (const item of items.nodes) {
      const matchesProjectLink = linkedProjectItemIds.has(String(item.fullDatabaseId))
      const matchesIssue = item.content?.repository?.nameWithOwner === repository && linkedIssueNumbers.has(item.content.number)
      if (!matchesProjectLink && !matchesIssue) continue

      await graphql(
        projectToken,
        `mutation UpdateProjectItemStatus($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
          updateProjectV2ItemFieldValue(input: {
            projectId: $projectId,
            itemId: $itemId,
            fieldId: $fieldId,
            value: { singleSelectOptionId: $optionId }
          }) { projectV2Item { id } }
        }`,
        { projectId: project.id, itemId: item.id, fieldId: statusField.id, optionId: doneOption.id },
      )
      updatedCount += 1
      console.log("Set linked task item " + item.id + " to DONE.")
    }

    cursor = items.pageInfo.hasNextPage ? items.pageInfo.endCursor : null
  } while (cursor)

  if (!updatedCount) console.log("The linked issues are absent from project #5.")
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { PREVIOUS_SHA, GITHUB_SHA, DEFAULT_BRANCH, GH_TOKEN, GH_PROJECTS_TOKEN } = process.env
  const shaPattern = /^[a-f0-9]{40}$/
  if (!shaPattern.test(PREVIOUS_SHA) || !shaPattern.test(GITHUB_SHA)) throw new Error("Expected the before and after commit SHAs for this push.")
  if (!DEFAULT_BRANCH || !GH_TOKEN) throw new Error("DEFAULT_BRANCH and GH_TOKEN are required.")
  const commits = execFileSync("git", ["rev-list", "--first-parent", PREVIOUS_SHA + ".." + GITHUB_SHA], { encoding: "utf8" })
    .split(/\s+/).filter(Boolean)
  await updateProjectTasks({ commits, defaultBranch: DEFAULT_BRANCH, githubToken: GH_TOKEN, projectToken: GH_PROJECTS_TOKEN })
}
