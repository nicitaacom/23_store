# 👋 Contribute to Jokik

Help us build an open-source E-Commerce project. Bug fixes, UI improvements, documentation, and first-time contributions are all welcome!

**[Find a task](https://github.com/users/nicitaacom/projects/5)** · **[Report a bug](https://github.com/nicitaacom/23_store/issues/new)** · **[Ask Nikita for help](https://www.linkedin.com/in/nicitaacom/)**

## 🎁 One month of Codex

🚀 From **November 27 to December 27, 2026**, one contributor can receive **one month of a free Codex subscription**.

**💡 What can contributors expect?**

- 👨‍💻 Feedback from [Nikita, the team lead developer](https://www.linkedin.com/in/nicitaacom/).
- 📚 A documented project and help getting from `git clone` to `pnpm dev`.
- 📋 Organized GitHub tasks and experience with an Agile Kanban board and iterations.
- 📈 Open-source experience for your CV: “Contributed to the open-source Jokik E-Commerce project.”

**🎯 Conditions to qualify**

- Be willing to contribute to this project for the next month.
- Spend at least **50% of your token usage on Luna or Terra** contributing to this project. You can use the rest for your own projects, experiments, or learning.

**👋 How to start:** [Message Nikita on LinkedIn](https://www.linkedin.com/in/nicitaacom/) or [express your interest in the comments on issue #112](https://github.com/nicitaacom/23_store/issues/112).

## 🚀 Get started

**You'll need:** Node.js 22 and pnpm 10.34.9.

1. Fork the repository, then clone your fork:

   ```bash
   git clone https://github.com/YOUR_USERNAME/23_store.git
   cd 23_store
   git checkout development
   pnpm install
   ```

2. Create your local configuration:

   ```bash
   cp .env.example .env.local
   ```

   [`.env.example`](./.env.example) lists the variables. [Ask Nikita](https://www.linkedin.com/in/nicitaacom/) which development values or service access can be shared privately for your task. You don't need to configure every integration before choosing a task. For your own Supabase project, see the [SQL setup guide](./dev_readme-supbase-sql.md).

3. Start the app:

   ```bash
   pnpm dev
   ```

   Open [localhost:3023](http://localhost:3023). Some features need additional service configuration; ask for help if you're stuck.

🔒 Use test services and payment credentials. Keep secrets and real customer data out of commits, issues, screenshots, and pull requests. When asking for help, share the variable name and error message, not the secret.

## 🛠️ Make a contribution

![A four-step beginner contribution path: choose an issue, check setup, make the change, and share a pull request](./docs/contributing/beginner-task-map.svg)

1. Pick a task from the [project board](https://github.com/users/nicitaacom/projects/5) and comment or contact Nikita to coordinate.
2. Create a branch in your fork from `development`, named after the task (for example, `imp-close_avatarDropdown_onClickOutside`).
3. Read the relevant feature docs and [plans](./plans/), plus the [ESLint](./dev_readme-eslint.md) and [commit](./commit-patterns.md) conventions.
4. Make your changes and run relevant checks, such as `pnpm lint`, `pnpm type-check`, and related tests. Mention anything you couldn't test.
5. Open a pull request against **`development`** and link the task. Work-in-progress PRs are welcome!

## 📸 Show your changes

For UI changes, add **before-and-after screenshots and/or a short video** to your PR. Use arrows or annotations to highlight the change. For keyboard or focus changes, a video can show the interaction clearly.

For example, this screenshot points to the input that should receive autofocus:

![Annotated screenshot pointing to the search input that should receive autofocus](./docs/contributing/autofocus-example.png)

Drag screenshots or video into the PR, or share a video link from `Streamable` `Loom` or `YouTube unlisted`

## ✅ Titles and checks

PR titles and commit subjects use `type: lowercase message`, with no scope or final period. The acronym `UI` may be uppercase. Types: `fix`, `upd`, `style`, `docs`, `feat`, and `chore`; add `-` before the type for removals.

```text
fix: move focus to title after image upload
docs: explain contributor setup
```

Keep commits focused and include a description. See [commit conventions](./commit-patterns.md) for details. CI checks PR titles, commits, and code; see the [CI workflow](./.github/workflows/ci.yml). If a check needs access you don't have, note it in your PR and ask for help.

💬 Questions or ideas? [Message Nikita](https://www.linkedin.com/in/nicitaacom/) — we're happy to help you get started.
