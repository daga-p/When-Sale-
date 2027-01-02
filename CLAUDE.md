# When Sale?

An iPhone app that collects sales and promo codes from fashion, beauty, jewellery, accessories and home shops in Spain, France, Italy, Germany, the United Kingdom, the United States and Australia. The service runs without a daily team. `README.md` explains how each part works. This file lists every tool and service the project uses, what each is for, and where it meets the code.

The Expo rules for the app are in @app/AGENTS.md. The look of the app (colours, the one set of sizes, components, states) is in `DESIGN.md`: read it before adding or changing a screen.

## Parts of the repository

| Folder | What it is | Built with |
| --- | --- | --- |
| `app/` | The iPhone app | Expo SDK 58, React Native, Expo Router, TypeScript |
| `packages/core/` | Types, shop directory and rules shared by the app and the engine | TypeScript only, no dependencies |
| `packages/sourcing/` | The sourcing engine and the feed server | Node 22, TypeScript run with `tsx` |
| `docs/` | The public website, whensale.net | Plain HTML and CSS, no build step |
| `scripts/site/` | Builds the sale calendar pages of the website | Plain Node, no packages |
| `.github/workflows/` | Checks, iPhone builds, daily site refresh, trial runs | GitHub Actions |
| `Dockerfile` | The server image (engine only, without the app) | `node:22-slim` |

The app and the engine meet at one document per country: `feed/{es,fr,it,de,gb,us,au}.json`, shaped as `CountryFeed` in `packages/core/src/types.ts`.

## Commands

```bash
npm install            # npm workspaces: app and packages/*
npm run typecheck      # tsc, all three packages. Read the whole output: the app's errors come first
npm test               # vitest, all three packages
npm run lint           # expo lint, app only
node --test scripts/site/build-sales-pages.test.mjs   # the website script's tests
npm run app            # expo start
npm run source -- --country ES --shops 10             # one engine run
npm run serve          # the server: hourly schedule plus the feeds
```

Run typecheck, tests and lint before calling a change done. CI (`ci.yml`) runs the same four checks on every pull request.

To look at the app without an iPhone: in `app/`, run `npx expo export --platform web` with `EXPO_PUBLIC_SAMPLE_FEED=1`, serve `dist/`, and take pictures with Playwright. Things that only the iPhone shows: `adjustsFontSizeToFit` (ignored on the web, so long figures look cut there), haptics, notifications, the widget, and shop logos (see Brandfetch below).

## Libraries

Versions are in each `package.json`. Add app packages with `npx expo install <package>` so the version suits the SDK.

**App** (`app/package.json`)
- Screens and routes: `expo-router` (files in `app/src/app/`), `react-native-screens`, `react-native-safe-area-context`, `react-native-gesture-handler`.
- Look and motion: `react-native-reanimated`, `react-native-worklets`, `react-native-svg`, `expo-linear-gradient`, `expo-blur`, `expo-glass-effect`, `@expo/ui`, `expo-haptics`. Font: Plus Jakarta Sans from `@expo-google-fonts/plus-jakarta-sans`.
- State: `zustand`, kept on the phone with `@react-native-async-storage/async-storage`. There is no account and no sign-in.
- Alerts and reminders: `expo-notifications`. Reminders are scheduled on the phone. Push alerts come from the server.
- Home screen widget: `expo-widgets` (`app/src/widget/`). It is a second program that Apple signs separately.
- Other: `expo-localization` (en, es, fr, it, de), `expo-clipboard` (promo codes), `expo-store-review` (rating prompt), `expo-linking`, `expo-splash-screen`.
- Web preview only: `react-native-web`, `react-dom`.
- Tools: TypeScript, `vitest`, ESLint 9 with `eslint-config-expo`. The React Compiler and typed routes are switched on in `app/app.json`.

**Engine and server** (`packages/sourcing/package.json`)
- `@anthropic-ai/sdk`: the AI reading of shop pages and newsletters.
- `imapflow`: reads the newsletter inbox over IMAP. Read only.
- `mailauth`: checks an email's DKIM signature. `postal-mime`: parses the email.
- `zod`: the shape every AI reading must have.
- `tsx`: runs the TypeScript directly, on the command line and in the server image. There is no compile step.
- The server itself uses Node's built-in HTTP server and files on a volume. There is no database.

## Outside services

"In code" says where the service meets this repository. A service marked "account only" has an account but nothing in the code yet.

### What the service runs on

| Service | What it is for | In code |
| --- | --- | --- |
| GitHub | The repository, pull requests, Actions and Pages | `.github/workflows/` |
| GitHub Pages | Hosts whensale.net from `docs/` on `main` | `docs/CNAME` (do not delete) |
| Railway | Hosts the server: hourly sourcing, the country feeds, alert sending. One service built from the `Dockerfile`, a volume at `/data`, healthcheck `/health` | `Dockerfile`, `packages/sourcing/src/serve.ts`; the live address is `LIVE_FEED_URL` in `app/src/data/feed.ts` |
| Expo Application Services (EAS) | Builds the iPhone app in Expo's cloud, keeps the Apple signing, and passes builds to App Store Connect | `app/eas.json`, `iphone-build.yml` |
| Expo push service | Hands alerts to Apple | `packages/sourcing/src/alerts/push.ts`, `app/src/lib/push.ts` |
| GoDaddy | The whensale.net domain and its DNS (website and mail records) | Nothing |
| iCloud+ custom domain mail | `hello@whensale.net` for contact, and one address per country (`news-es@...`, `news-fr@...` and so on) signed up to shop newsletters, which land in a folder named `Newsletters` | `packages/sourcing/src/mail/`, IMAP host in the `Dockerfile` |

### Where promotions come from

| Service | What it is for | In code |
| --- | --- | --- |
| Claude API (Anthropic) | A small model (`claude-haiku-5-5`) reads each changed page and new email twice, and a third time when the two differ. The server uses the Message Batches service at half price | `packages/sourcing/src/extract/claude.ts`, `model.ts` |
| Shop websites | Sale pages, fetched once a day with an honest bot name (`WhenSaleBot`) and respect for `robots.txt` | `http.ts`, `robots.ts`, `html.ts` |
| Shop newsletters | For shops that turn bots away. Read from the iCloud inbox above | `sources/newsletter.ts`, `mail/` |
| Awin | Affiliate network for European shops: promotions feed and tracked links | `sources/awin.ts`, `sources/awin-advertisers.ts` |
| impact.com | Affiliate network for US shops | Account only. The website carries its verification tag |
| Skimlinks | Affiliate network that covers many shops at once | Account only (applied) |
| Brandfetch | Shop logos, loaded by the phone straight from Brandfetch by each shop's domain | `app/src/lib/logo.ts` |

### Apple

| Service | What it is for | In code |
| --- | --- | --- |
| Apple Developer Program | Membership, signing certificates, push | Kept on EAS, not here |
| App Store Connect | The store listing, screenshots, review and releases. The app is live: https://apps.apple.com/app/id6852205105 | `ascAppId` in `app/eas.json`, bundle id `net.whensale.app` in `app/app.json` |
| TestFlight | Trying a build on an iPhone before release | Production builds are sent there by `--auto-submit` |
| Apple Ads | Search ads in the App Store | Nothing |
| Xcode and the iPhone Simulator | Local runs on a Mac: `npx expo run:ios` | The `ios/` folder is generated, never edited by hand |

### Planned, not set up

Pinterest and Instagram for daily posts, CJ as a second US network, and reading promotions from social media. Nothing in the code yet.

## GitHub Actions

| Workflow | When it runs | What it does | Needs |
| --- | --- | --- | --- |
| `ci.yml` "Checks" | Every pull request and push to `main` | Typecheck, tests, lint, website script tests | Nothing |
| `iphone-build.yml` "iPhone build" | By hand, or a push to `build/**` (`build/testflight...` makes a store build, any other a simulator build) | Builds on EAS. A store build goes on to TestFlight | `EXPO_TOKEN` |
| `sale-pages.yml` "Sale calendar pages" | Daily at 05:40 UTC, or by hand | Rebuilds the sale pages under `docs/` from the live feeds and commits them to `main` | Optional variable `WHENSALE_APP_STORE_URL` |
| `trial-run.yml` "Trial sourcing run" | By hand, or a push to `trial/**` | Runs the engine once on real shops and keeps the result on the `trial-results` branch | `ANTHROPIC_API_KEY`, optional IMAP secrets |

Railway redeploys the server by itself on every merge to `main` that touches `packages/sourcing`, `packages/core`, the `Dockerfile` or the root package files. A redeploy restarts the run that is going.

## Settings and secrets

Names only. Values are never written in this repository, in a pull request, in a commit message or in a log.

| Where | Names |
| --- | --- |
| GitHub Actions secrets | `ANTHROPIC_API_KEY`, `EXPO_TOKEN`, `WHENSALE_IMAP_USER`, `WHENSALE_IMAP_PASSWORD` |
| Railway variables (secret) | `ANTHROPIC_API_KEY`, `AWIN_ACCESS_TOKEN`, `AWIN_PUBLISHER_ID`, `WHENSALE_IMAP_USER`, `WHENSALE_IMAP_PASSWORD` |
| Railway variables (not secret) | `WHENSALE_IMAP_HOST`, `WHENSALE_IMAP_FOLDER`. Keep both on the service although the `Dockerfile` sets them too |
| On EAS | The Apple distribution certificate, provisioning profiles and the App Store Connect key |
| App, at build time (`app/.env.example`) | `EXPO_PUBLIC_FEED_BASE_URL`, `EXPO_PUBLIC_SAMPLE_FEED`, `EXPO_PUBLIC_LOGO_URL` |

The engine's tuning settings (`WHENSALE_DAILY_BUDGET_USD`, `WHENSALE_EXTRACT_MODEL`, `WHENSALE_REFEREE_MODEL`, `WHENSALE_CHECK_HOURS`, `WHENSALE_BATCH`, `WHENSALE_ALERTS` and the rest) are described in `README.md`. They are left unset on Railway on purpose, so the defaults in the code rule. Change a default in the code, not on the host.

## Rules

- **The repository is public**, and so are the Actions logs and the `trial-results` branch. Keep out keys, passwords, account ids, personal details, email subjects and anything about who asked for a change.
- **Never ask for a secret in a chat and never print one.** A new secret goes straight into the GitHub Actions secrets page or the Railway variables page.
- **Cost matters.** The AI reading has one daily cap for all countries (`WHENSALE_DAILY_BUDGET_USD`, 3 by default). Do not raise the cap, read shops more often than once a day, or move to a bigger model without being asked.
- **Shops that turn bots away are not worked around.** Use their newsletters or an affiliate feed.
- **Shein stays out** of the shop directory in every country.
- **A new country** touches more than the shop list. `COUNTRIES` in `packages/core/src/types.ts` is the start; the type checker then names most of the places that need it. The rest: its sale dates in `sources/events.ts`, its page in `scripts/site/build-sales-pages.mjs` (with `soon: true` until the App Store sells the app there), its `news-xx@` address, and its App Store territory and listing.
- **One pull request at a time.** Do not stack pull requests on each other.
- **Expo changes with every SDK.** Read the versioned docs before touching an Expo or EAS call (see `app/AGENTS.md`).
- **EAS has a monthly build limit.** Do not build on every merge. Gather changes into one build.
- **Versions.** Once a version is live in the App Store, raise `expo.version` in `app/app.json` before the next store build. EAS raises the build number by itself.
- **Store screenshots follow the app.** When the look of a screen changes, the App Store screenshots and the screens in `docs/assets/screens/` are remade before the next submission.
- **The website's legal pages exist in five languages** (`docs/privacy`, `docs/terms` and the same under `docs/es`, `docs/fr`, `docs/it`, `docs/de`). A change to one needs the same change in the other four. The privacy policy must keep matching what the app and server really do.
- **Keep both verification tags** in the head of `docs/index.html` (impact.com and Awin).
- **Brandfetch logos are loaded live, never downloaded or stored**, as its terms ask. Odd logos are handled in `ODD_LOGOS` in `app/src/lib/logo.ts`.

## What cannot be done from a cloud session

- Starting a workflow with "Run workflow", and reading or setting Actions secrets and variables. Push a `build/**` or `trial/**` branch to start those two workflows. Runs and their logs can be read with `gh api`.
- Reaching the Railway dashboard, expo.dev, App Store Connect, Apple Ads, the affiliate networks, GoDaddy or the mailbox. Those need the owner's signed-in browser.
- Seeing shop logos: Brandfetch answers cloud machines with an "automated traffic" refusal. In Playwright, mock or abort `cdn.brandfetch.io`.
- Running `npx expo install` where Expo's hosts are blocked. Pin the version with `npm install -w @whensale/app` and check it against the SDK's docs.
- Making Apple signing from scratch. A build that adds a new signed part, as the widget did, must be started once by hand on a Mac: `npx eas-cli@latest build --platform ios --profile production --auto-submit` in `app/`, after checking that `git log --oneline -1` shows the latest merge.
