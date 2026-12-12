# 👋 Contribute to Jokik

Contribute to build an open-source E-Commerce project. Bug fixes, UI improvements, documentation, and first-time contributions are all welcome!

[![Find a task](https://img.shields.io/badge/Tasks-choose%20a%20task-8250df?style=for-the-badge&logo=github&logoColor=white)](https://github.com/users/nicitaacom/projects/5) [![Report an issue](https://img.shields.io/badge/Issues-report%20an%20issue-d73a4a?style=for-the-badge&logo=github&logoColor=white)](https://github.com/nicitaacom/23_store/issues/new)<br>
[![Ask Nikita](https://img.shields.io/badge/Ask%20Nikita-on%20LinkedIn-0a66c2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/nicitaacom/) [![Get envs and Codex](https://img.shields.io/badge/Get%20envs%20%2B%20Codex-chat%20with%20Nikita-008f83?style=for-the-badge&logo=keybase&logoColor=white)](https://jokik.fi/)

## 🎁 One month of Codex

🚀 From **November 27 to December 27, 2026**, one contributor can receive **one month of a free Codex subscription**.<br/>
Other contributors can receive **50% off their Codex subscription**, with Nikita covering the discount.

**💡 What can contributors expect?**

- 👨‍💻 Feedback and help from [Nikita, the team lead developer](https://www.linkedin.com/in/nicitaacom/).
- 👀 Once you have Codex access and share your progress in chat, Nikita gets a notification and aims to review your work within one day.
- 📈 Open-source experience for your CV: “Contributed to the open-source Jokik E-Commerce project.”
- 👑 Room to make decisions: choose `task` `UI` and `database design` without micro-management.
- 📚 A documented project and help getting from `git clone` to `pnpm dev`.
- 📋 Organized GitHub tasks and experience with an Agile Kanban board and iterations.
- 🥳 Monthly team meetups in Hamburg are coming.

**🎯 Conditions to qualify**

- Be commited to contribute to this project for the next month.
- Spend at least **50% of your token usage on Luna or Terra** contributing to this project. You can use the rest for your own projects, experiments, or learning.

**👋 How to get started:** DM Nikita on [LinkedIn](https://www.linkedin.com/in/nicitaacom/) or use the chat in the bottom-right corner of [jokik.fi](https://jokik.fi/). Include your email address so Nikita can arrange Codex access and give you access to edit GitHub tasks.

## 🚀 Get started

**You'll need:** Node.js 24 or newer, npm 12.2.3, and pnpm 12.23.0.

1. Fork the repository, then clone your fork:

   ```bash
   git clone https://github.com/YOUR_USERNAME/23_store.git
   cd 23_store
   git checkout development
   pnpm install
   ```

2. Set up development environment values:

   ```bash
   cp .env.example .env.local.development
   ```

   **You can start contributing without any environment variables.** `pnpm dev` reads `.env.local.development`, `.env.local`, then `.env.local.example`; earlier files take precedence. `.env.example` is a template and is not loaded directly. Keep development values in `.env.local.development`. AI assistants must not read `.env.local`.

   **Need access to run the project or use Codex?** DM Nikita on LinkedIn or in the jokik.fi chat with your email address to request:

   - Development environment values
   - Access to edit GitHub Projects tasks
   - A Codex subscription

   Use either link to contact Nikita:

   [![Ask Nikita](https://img.shields.io/badge/Ask%20Nikita-on%20LinkedIn-0a66c2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/nicitaacom/)&nbsp;&nbsp;[![Get envs and Codex](https://img.shields.io/badge/Get%20envs%20%2B%20Codex-chat%20with%20Nikita-008f83?style=for-the-badge&logo=keybase&logoColor=white)](https://jokik.fi/)

3. Start the website:

   ```bash
   pnpm dev
   ```

   Enter your GitHub username when asked, or set `NEXT_PUBLIC_DEVELOPER` in `.env.local`.
   The [jokik welcome message](./dev_readme.md#start-jokik-with-pnpm-dev) shows your area of responsibility and contribution stats.

   Open [localhost:3023](http://localhost:3023).

🔒 Use test services and payment credentials. Keep secrets and real customer data out of commits, issues, screenshots, and pull requests. When asking for help, share the variable name and error message, not the secret.

## 👀 Care about your eyes (healthcare)

Dim your screen in the evening to reduce bright light before bedtime; this can support sleep. On Linux systems where the display is named `eDP-1`, run:

```bash
xrandr --output eDP-1 --brightness 0.6
```

[CDC guidance on light and sleep](https://archive.cdc.gov/www_cdc_gov/niosh/emres/longhourstraining/light.html).

## 🛠️ Make a contribution

1. **Pick a task:** Choose one from the [project board](https://github.com/users/nicitaacom/projects/5).
2. **Make your changes:** Create a branch and update it from `development` before opening your PR.
   In GitHub Desktop, sync your fork's default `development` branch first, then press
   **Ctrl+Shift+U** on your branch (or **⌘+shift+u**). Alternatively, commit your
   changes and run these commands on your branch:

   ```bash
   git fetch https://github.com/nicitaacom/23_store.git development
   git merge FETCH_HEAD -m "Merge branch 'development' into contribution branch"
   ```

3. **Open a pull request:** **TAKE A SCREENSHOT FIRST** for UI changes, then push your branch and open a PR against **`development`**. Link the task and add the screenshot to the PR.

## 📸 Show your changes

For UI changes, add **before-and-after screenshots and/or a short video** to your PR. Use arrows or annotations to highlight the change. For keyboard or focus changes, a video can show the interaction clearly.

For example, this screenshot points to the input that should receive autofocus:

![Annotated screenshot pointing to the search input that should receive autofocus](./docs/contributing/autofocus-example.png)

Drag screenshots or video into the PR, or share a video link from `Streamable` `Loom` or `YouTube unlisted`

## ✅ Titles and checks

PR titles and commit subjects use `type: lowercase message`, with no final period. The only allowed scope is `chore(fix)` for maintenance fixes. The acronym `UI` may be uppercase. Types: `fix`, `upd`, `style`, `docs`, `feat`, and `chore`; add `-` before the type for removals.

```text
fix: move focus to title after image upload
docs: explain contributor setup
```

Keep commits focused and include a description. See [commit conventions](./commit-patterns.md) for details. CI checks PR titles, commits, and code; see the [CI workflow](./.github/workflows/ci.yml). If a check needs access you don't have, note it in your PR and ask for help.

💬 Questions or ideas? [DM Nikita on linkedin](https://www.linkedin.com/in/nicitaacom/)
