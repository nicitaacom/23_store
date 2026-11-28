# 23 Store &nbsp;<br/><sub>[live demo](https://23-store.vercel.app/)</sub>

[![23-store-overview](https://i.imgur.com/F7cHLzw.jpeg)](https://youtu.be/xZ1DOfFfpc8)

![create-product-flow](./public/create-product-flow.jpg)

![support-chat-flow](./public/support-chat-flow.png)

### Internationalisation (EN / FI / RU / SE)

![languages-dropdown](./public/docs/i18n/LanguagesDropdown.png)

---

---

## Performance

| Date       | Mobile | Desktop |
| ---------- | ------ | ------- |
| 01.03.2024 | 35     | 73      |
| 24.03.2024 | 74     | 94      |
| 15.07.2024 | 65     | 99      |
| 16.08.2025 | **85** | **92**  |

![perf-85-mobile](https://i.imgur.com/bqmLWzW.png)
![perf-92-desktop](https://i.imgur.com/FwBjtBt.png)

---

## Stack

| Layer               | Tech                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Framework           | Next.js 16 + TypeScript + Tailwind                                                                                                     |
| Auth + DB + Storage | Supabase                                                                                                                               |
| Payments            | Stripe · PayPal · MetaMask                                                                                                             |
| State               | Zustand                                                                                                                                |
| Real-time           | Pusher                                                                                                                                 |
| AI                  | OpenAI GPT-5.4-nano on AWS Lambda for new-product i18n; GPT-6 Luna for product-text edits, category suggestions, and print-area checks |
| Email               | Resend                                                                                                                                 |
| Price data          | CoinMarketCap API                                                                                                                      |
| Infra               | Vercel (web) + Docker (local)                                                                                                          |

---

## DB schema overview

Full SQL (tables, RLS policies, storage buckets, backup function) → [dev_readme-supbase-sql.md](./dev_readme-supbase-sql.md)

---

## Contributing

1. Read [`CONTRIBUTING.md`](https://github.com/nicitaacom/23_store/blob/development/CONTRIBUTING.md).
2. Open [tasks](https://github.com/users/nicitaacom/projects/5) — pick any.
3. Fork the repository, then create a PR — done! 🎉

<svg xmlns="http://www.w3.org/2000/svg" width="900" height="330" viewBox="0 0 900 330" role="img" aria-labelledby="contribution-title" aria-describedby="contribution-desc">
  <title id="contribution-title">Three steps to contribute to 23_store</title>
  <desc id="contribution-desc">Read CONTRIBUTING.md, choose any project task, then fork 23_store and create a pull request from your fork.</desc>
  <rect width="900" height="330" fill="#001306"/>
  <rect x="1.5" y="1.5" width="897" height="327" rx="16" fill="none" stroke="#247451" stroke-width="3"/>
  <text x="22" y="35" fill="#e6edf3" font-family="Arial, sans-serif" font-size="21" font-weight="700">Your first contribution</text>
  <g font-family="Arial, sans-serif">
    <g transform="translate(16 48)">
      <rect width="276" height="262" rx="10" fill="#0d1117" stroke="#30363d"/>
      <text x="14" y="27" fill="#a1edbd" font-size="12" font-weight="700">01</text>
      <text x="42" y="27" fill="#e6edf3" font-size="14" font-weight="700">Read CONTRIBUTING.md</text>
      <rect x="10" y="43" width="256" height="203" rx="5" fill="#010409" stroke="#30363d"/>
      <text x="20" y="62" fill="#8b949e" font-size="10">nicitaacom / 23_store</text>
      <path d="M10 72H266" stroke="#30363d"/>
      <text x="20" y="91" fill="#c9d1d9" font-size="9">Code　 Issues　 Pull requests　 Projects</text>
      <path d="M10 99H266" stroke="#30363d"/>
      <text x="20" y="119" fill="#2f81f7" font-size="11">CONTRIBUTING.md</text>
      <path d="M20 127H256" stroke="#30363d"/>
      <text x="20" y="150" fill="#e6edf3" font-size="12" font-weight="700">Get started</text>
      <text x="20" y="171" fill="#c9d1d9" font-size="10">Setup · tasks · pull requests</text>
      <text x="20" y="193" fill="#8b949e" font-size="10">No environment variables needed</text>
      <text x="20" y="216" fill="#c9d1d9" font-size="10">Read the guide, then choose a task.</text>
    </g>
    <path d="M296 179H306M301 175L306 179L301 183" fill="none" stroke="#2dd4bf" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    <g transform="translate(312 48)">
      <rect width="276" height="262" rx="10" fill="#0d1117" stroke="#30363d"/>
      <text x="14" y="27" fill="#a1edbd" font-size="12" font-weight="700">02</text>
      <text x="42" y="27" fill="#e6edf3" font-size="14" font-weight="700">Open tasks · pick any</text>
      <rect x="10" y="43" width="256" height="203" rx="5" fill="#010409" stroke="#30363d"/>
      <text x="20" y="62" fill="#8b949e" font-size="10">github.com / Projects / 5</text>
      <path d="M10 72H266" stroke="#30363d"/>
      <text x="20" y="94" fill="#e6edf3" font-size="12" font-weight="700">23_store tasks</text>
      <rect x="20" y="106" width="105" height="119" rx="5" fill="#0d1117" stroke="#30363d"/>
      <rect x="137" y="106" width="119" height="119" rx="5" fill="#0d1117" stroke="#30363d"/>
      <text x="29" y="124" fill="#8b949e" font-size="10">Todo</text>
      <text x="146" y="124" fill="#8b949e" font-size="10">In progress</text>
      <rect x="27" y="133" width="91" height="34" rx="4" fill="#161b22" stroke="#30363d"/>
      <text x="34" y="154" fill="#c9d1d9" font-size="9">#112 · Welcome</text>
      <rect x="27" y="175" width="91" height="38" rx="4" fill="#161b22" stroke="#30363d"/>
      <text x="34" y="198" fill="#2f81f7" font-size="9">Pick any open task</text>
      <rect x="144" y="133" width="105" height="45" rx="4" fill="#161b22" stroke="#30363d"/>
      <text x="152" y="159" fill="#c9d1d9" font-size="9">Your contribution</text>
    </g>
    <path d="M592 179H602M597 175L602 179L597 183" fill="none" stroke="#2dd4bf" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    <g transform="translate(608 48)">
      <rect width="276" height="262" rx="10" fill="#0d1117" stroke="#30363d"/>
      <text x="14" y="27" fill="#a1edbd" font-size="12" font-weight="700">03</text>
      <text x="42" y="27" fill="#e6edf3" font-size="14" font-weight="700">Fork, then create a PR</text>
      <rect x="10" y="43" width="256" height="203" rx="5" fill="#010409" stroke="#30363d"/>
      <text x="20" y="62" fill="#8b949e" font-size="10">nicitaacom / 23_store</text>
      <rect x="209" y="49" width="48" height="20" rx="4" fill="#21262d" stroke="#8b949e"/>
      <text x="218" y="63" fill="#c9d1d9" font-size="9">Fork</text>
      <path d="M10 72H266" stroke="#30363d"/>
      <text x="20" y="91" fill="#8b949e" font-size="9">Code　 Issues　 Pull requests</text>
      <path d="M20 99H256" stroke="#30363d"/>
      <text x="20" y="119" fill="#e6edf3" font-size="12" font-weight="700">All pull requests</text>
      <rect x="20" y="130" width="120" height="23" rx="4" fill="#0d1117" stroke="#30363d"/>
      <text x="27" y="145" fill="#8b949e" font-size="9">is:pr state:open</text>
      <rect x="147" y="130" width="109" height="23" rx="4" fill="#238636" stroke="#2ea043"/>
      <text x="154" y="145" fill="#ffffff" font-size="9" font-weight="700">New pull request</text>
      <text x="20" y="181" fill="#c9d1d9" font-size="10">base: development</text>
      <text x="20" y="199" fill="#c9d1d9" font-size="10">compare: your-fork / branch</text>
      <text x="20" y="224" fill="#8b949e" font-size="10">Open the PR from your fork. Done! 🎉</text>
    </g>
  </g>
</svg>

---

## ⚠️ Decisions Made Against

**Maintaining This Project**

I fix one issue - see another - fix another - see the next one - it's never ending mirage<br/>
All these successfull people are telling one advice - **focus** - so I will focus on 1 project instead of 3<br/>
Contributors are always welcome.

---

## Feedback

Found a bug? [Open an issue](https://github.com/nicitaacom/23_store/issues/new).
