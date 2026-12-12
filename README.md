# 23 Store

**[Live demo](https://23-store.vercel.app/)** · [Video tour](https://youtu.be/xZ1DOfFfpc8) · [Contributing](#contributing) · [Store features](#store-features) · [Tech stack](#tech-stack) · [Performance](#performance)

23 Store is Jokik’s open-source storefront. Sellers can list products in four languages, and shoppers can browse the catalog, pay for orders, and chat with support.

[![Watch the 23 Store walkthrough on YouTube](https://i.imgur.com/F7cHLzw.jpeg)](https://youtu.be/xZ1DOfFfpc8)

## Contributing

First-time contributors are welcome. Bug fixes, design improvements, translations, and documentation all help.

1. Read the [contribution guide](./CONTRIBUTING.md) for setup steps and testing tips.
2. Choose an open task on the [GitHub board](https://github.com/users/nicitaacom/projects/5).
3. Fork the repository, make your change, and open a pull request against `development`.

Link the task in your pull request and describe what you tested. For visual changes, include before-and-after screenshots or a short video.

![Three steps to contribute to 23 Store](./docs/contributing/first-contribution.svg)

> **Maintenance note from Nikita**
>
> Each fix led me to another issue. I’ve stepped back from day-to-day maintenance so I can focus on one priority at a time.

## Store features

<details>
<summary><strong>Product listings</strong> · See how sellers create a product</summary>

Sellers add photos, set a price, and write a description. The store translates the title and description into the supported languages.

![Steps for creating a product listing](./public/create-product-flow.jpg)

</details>

<details>
<summary><strong>Support chat</strong> · Follow a customer conversation</summary>

![Customer and support team views of a chat](./public/support-chat-flow.png)

</details>

<details>
<summary><strong>Languages</strong> · English, Finnish, Russian, and Swedish</summary>

![Language menu with English, Suomi, Русский, and Svenska](./public/docs/i18n/LanguagesDropdown.png)

</details>

## Tech stack

| Area | Technology |
| --- | --- |
| Website | Next.js 16, TypeScript, Tailwind CSS |
| Authentication and database | Supabase Auth and PostgreSQL |
| File storage | Supabase Storage or Cloudflare R2 |
| Payments | Stripe, PayPal, MetaMask, Solana via Phantom |
| State and real-time updates | Zustand and Pusher |
| Product translations | OpenAI GPT-5.4-nano on AWS Lambda |
| Product edits, category suggestions, and print area checks | OpenAI GPT-6 Luna |
| Email | Resend |
| Price data | CoinMarketCap API |
| Hosting and local services | Vercel and Docker |

[Developer guide](./dev_readme.md) · [Database schema and access policies](./dev_readme-supbase-sql.md) · [File storage guide](./dev_readme-storage.md)

## Performance

Historical scores out of 100. The August 2025 scores link to the original reports.

| Date | Mobile | Desktop |
| --- | ---: | ---: |
| 16 Aug 2025 | [**85**](https://i.imgur.com/bqmLWzW.png) | [**92**](https://i.imgur.com/FwBjtBt.png) |
| 15 Jul 2024 | 65 | 99 |
| 24 Mar 2024 | 74 | 94 |
| 1 Mar 2024 | 35 | 73 |

## Feedback

Found a bug or have a suggestion? [Open an issue](https://github.com/nicitaacom/23_store/issues/new).
