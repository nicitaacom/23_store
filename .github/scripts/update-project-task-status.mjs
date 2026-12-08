const endpoint = "https://api.github.com/graphql"
const projectOwner = "nicitaacom"
const projectNumber = 5
const repository = "nicitaacom/23_store"

const token = process.env.GH_PROJECTS_TOKEN
if (!token) {
  throw new Error(
    "GH_PROJECTS_TOKEN is missing. Add a repository Actions secret with access to user project #5 and this repository.",
  )
}

const pullRequestNumber = Number(process.env.PR_NUMBER)
if (!Number.isInteger(pullRequestNumber) || pullRequestNumber < 1) {
  throw new Error("PR_NUMBER must be a positive integer.")
}

const isMergedToDefaultBranch =
  process.env.PR_MERGED === "true" &&
  process.env.PR_BASE_REF === process.env.DEFAULT_BRANCH

const statusName = isMergedToDefaultBranch ? "DONE" : "In review"

async function graphql(query, variables) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  })

  const result = await response.json()
  if (!response.ok || result.errors?.length) {
    const details = result.errors?.map(({ message }) => message).join("; ")
    throw new Error(`GitHub GraphQL request failed (${response.status}): ${details ?? response.statusText}`)
  }

  return result.data
}

const projectResult = await graphql(
  `query Project($owner: String!, $number: Int!) {
    user(login: $owner) {
      projectV2(number: $number) {
        id
        title
        fields(first: 100) {
          nodes {
            ... on ProjectV2SingleSelectField {
              id
              name
              options { id name }
            }
          }
        }
      }
    }
  }`,
  { owner: projectOwner, number: projectNumber },
)

const project = projectResult.user?.projectV2
if (!project) {
  throw new Error(`Could not find user project ${projectOwner}/${projectNumber}.`)
}

const statusField = project.fields.nodes.find((field) => field.name === "Status")
const statusOption = statusField?.options.find((option) => option.name === statusName)
if (!statusField || !statusOption) {
  throw new Error(`Project ${projectNumber} must have a Status option named "${statusName}".`)
}

const pullRequestResult = await graphql(
  `query PullRequest($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      pullRequest(number: $number) {
        id
        number
        body
      closingIssuesReferences(first: 100) {
        nodes { number repository { nameWithOwner } }
      }
      }
    }
  }`,
  { owner: projectOwner, name: "23_store", number: pullRequestNumber },
)

const pullRequest = pullRequestResult.repository?.pullRequest
if (!pullRequest) {
  throw new Error(`Could not find ${repository}#${pullRequestNumber}.`)
}

const linkedProjectItemIds = new Set(
  [
    ...pullRequest.body.matchAll(
      /https?:\/\/github\.com\/users\/nicitaacom\/projects\/5\/[^)\s]*?(?:\?|&amp;|&)itemId=(\d+)/gi,
    ),
  ].map(([, itemId]) => itemId),
)
const linkedIssueNumbers = new Set(
  [...pullRequest.body.matchAll(/https?:\/\/github\.com\/nicitaacom\/23_store\/issues\/(\d+)/gi)].map(
    ([, issueNumber]) => Number(issueNumber),
  ),
)
for (const issue of pullRequest.closingIssuesReferences.nodes) {
  if (issue.repository.nameWithOwner === repository) {
    linkedIssueNumbers.add(issue.number)
  }
}

const projectItems = []
let cursor
let hasNextPage = true
while (hasNextPage) {
  const itemsResult = await graphql(
    `query ProjectItems($projectId: ID!, $cursor: String) {
      node(id: $projectId) {
        ... on ProjectV2 {
          items(first: 100, after: $cursor) {
            nodes {
              id
              fullDatabaseId
              content {
                __typename
                ... on Issue { number }
              }
            }
            pageInfo { hasNextPage endCursor }
          }
        }
      }
    }`,
    { projectId: project.id, cursor },
  )
  const connection = itemsResult.node?.items
  if (!connection) {
    throw new Error(`Could not list items in project ${projectNumber}.`)
  }
  projectItems.push(...connection.nodes)
  hasNextPage = connection.pageInfo.hasNextPage
  cursor = connection.pageInfo.endCursor
}

const targets = projectItems.filter((item) => {
  const matchesProjectLink = item.fullDatabaseId && linkedProjectItemIds.has(String(item.fullDatabaseId))
  const matchesIssue = item.content?.__typename === "Issue" && linkedIssueNumbers.has(item.content.number)
  return matchesProjectLink || matchesIssue
})

if (targets.length === 0) {
  throw new Error(
    `No task from project ${projectNumber} is linked to PR #${pullRequestNumber}. Add its project task URL or link a project issue in the PR description.`,
  )
}

for (const item of targets) {
  await graphql(
    `mutation UpdateProjectItemStatus($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
      updateProjectV2ItemFieldValue(input: {
        projectId: $projectId
        itemId: $itemId
        fieldId: $fieldId
        value: { singleSelectOptionId: $optionId }
      }) {
        projectV2Item { id }
      }
    }`,
    {
      projectId: project.id,
      itemId: item.id,
      fieldId: statusField.id,
      optionId: statusOption.id,
    },
  )
  console.log(`Set linked task item ${item.id} to "${statusName}".`)
}
