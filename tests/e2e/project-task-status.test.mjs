import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { test } from "node:test"

import { updateProjectTasks } from "../../.github/scripts/update-project-task-status.mjs"

const repository = "nicitaacom/23_store"
const branch = "development"
const githubToken = "read-token"
const projectToken = "project-token"
const merge = (number, sha, ref = branch) => ({
  number,
  merge_commit_sha: sha,
  merged_at: "2026-12-12T20:00:00Z",
  base: { ref, repo: { full_name: repository } },
})

test("marks tasks linked by multiple PRs in a push as DONE", async context => {
  const updates = []
  const pullRequestsRead = []
  const pagesRead = []
  const commits = ["merge-a", "direct-push", "merge-b"]

  context.mock.method(globalThis, "fetch", async (url, request) => {
    const { authorization } = request.headers
    if (request.method === "GET") {
      assert.equal(authorization, "Bearer " + githubToken)
      const sha = new URL(url).pathname.split("/").at(-2)
      if (sha === "merge-a") {
        return Response.json([merge(126, sha), { ...merge(128, sha), merged_at: null }, merge(125, "older-merge")])
      }
      if (sha === "merge-b") return Response.json([merge(127, sha), merge(129, sha, "another-branch")])
      assert.equal(sha, "direct-push")
      return Response.json([])
    }

    const { query, variables } = JSON.parse(request.body)
    if (query.includes("query PullRequest")) {
      assert.equal(authorization, "Bearer " + githubToken)
      pullRequestsRead.push(variables.number)
      const pullRequest = variables.number === 126
        ? { body: "[Task](https://github.com/users/nicitaacom/projects/5/views/1?pane=issue&itemId=338335640)", closingIssuesReferences: { nodes: [] } }
        : { body: "", closingIssuesReferences: { nodes: [{ number: 42, repository: { nameWithOwner: repository } }] } }
      return Response.json({ data: { repository: { pullRequest } } })
    }

    assert.equal(authorization, "Bearer " + projectToken)
    if (query.includes("query Project(")) {
      const options = [{ id: "todo", name: "📝 TODO" }, { id: "done", name: "✅️ DONE" }]
      return Response.json({ data: { user: { projectV2: { id: "project", fields: { nodes: [{ id: "status", name: "Status", options }] } } } } })
    }
    if (query.includes("query ProjectItems")) {
      pagesRead.push(variables.cursor)
      const items = variables.cursor
        ? {
          nodes: [
            { id: "right-repo", content: { number: 42, repository: { nameWithOwner: repository } } },
            { id: "wrong-repo", content: { number: 42, repository: { nameWithOwner: "another/repo" } } },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        }
        : {
          nodes: [{ id: "draft-item", fullDatabaseId: 338335640, content: {} }],
          pageInfo: { hasNextPage: true, endCursor: "next-page" },
        }
      return Response.json({ data: { node: { items } } })
    }

    assert.match(query, /mutation UpdateProjectItemStatus/)
    updates.push(variables)
    return Response.json({ data: { updateProjectV2ItemFieldValue: { projectV2Item: { id: variables.itemId } } } })
  })

  await updateProjectTasks({ commits, defaultBranch: branch, githubToken, projectToken })

  assert.deepEqual(pullRequestsRead, [126, 127])
  assert.deepEqual(pagesRead, [null, "next-page"])
  assert.deepEqual(updates, [
    { projectId: "project", fieldId: "status", optionId: "done", itemId: "draft-item" },
    { projectId: "project", fieldId: "status", optionId: "done", itemId: "right-repo" },
  ])
})

test("skips board calls when the push has no task links", async context => {
  const github = context.mock.method(globalThis, "fetch", async () => Response.json([]))
  await updateProjectTasks({ commits: ["direct-push"], defaultBranch: branch, githubToken })
  assert.equal(github.mock.callCount(), 1)
})

test("runs status updates only on pushes to the trusted default branch", async () => {
  const path = new URL("../../.github/workflows/project-task-status.yml", import.meta.url)
  const workflow = await readFile(path, "utf8")
  assert.match(workflow, /^on:\s+push:\s+branches: \[development\]/m)
  assert.doesNotMatch(workflow, /pull_request_target|pull_request.head/)
  assert.match(workflow, /github.ref_name == github.event.repository.default_branch/)
  assert.match(workflow, /fetch-depth: 0/)
})
