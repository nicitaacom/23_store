import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { lstat, mkdir, readFile, realpath, symlink, writeFile } from "node:fs/promises"
import path from "node:path"

const safePaths = [".", ":(exclude,glob)**/.env*"]
const isEnvironmentPath = name => name.split("/").some(part => part.startsWith(".env"))

export async function snapshotSource(root, destination) {
  function git(args) {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 })
  }

  const revision = git(["rev-parse", "HEAD"]).trim()
  const status = () => git(["status", "--porcelain=v1", "--untracked-files=all", "--", ...safePaths])
  const dirtyState = status()
  const paths = [...new Set(git(["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...safePaths])
    .split("\0").filter(name => name && !isEnvironmentPath(name)))].sort()
  const files = {}
  for (const name of paths) {
    const source = path.join(root, name)
    const info = await lstat(source).catch(error => {
      if (error.code !== "ENOENT") throw error
      return null
    })
    if (!info) continue
    // Reject links before opening files. Dependency links are added separately.
    if (!info.isFile() || await realpath(source) !== source) {
      throw new Error(`The source snapshot requires a regular file at ${name}`)
    }
    const content = await readFile(source)
    const target = path.join(destination, name)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, content, { mode: info.mode })
    files[name] = createHash("sha256").update(content).digest("hex")
  }
  if (!Object.keys(files).length) throw new Error("The sanitized source snapshot is empty")
  if (revision !== git(["rev-parse", "HEAD"]).trim() || dirtyState !== status()) {
    throw new Error("The checkout changed during the source snapshot")
  }
  await symlink(path.join(root, "node_modules"), path.join(destination, "node_modules"), "dir")
  const fingerprint = createHash("sha256").update(JSON.stringify(files)).digest("hex")
  return { revision, dirty: Boolean(dirtyState), fingerprint, files }
}
