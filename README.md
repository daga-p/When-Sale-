# When Sale?

An iPhone app that collects sales, promo codes and flash offers from fashion, beauty, jewellery and accessories shops, with a calendar of upcoming sales and alerts when a followed shop starts one. It launches in Spain, France, Italy, the United Kingdom and the United States.

The service is built to run without a daily team: promotions are found, checked, published and expired automatically.

## What is in this repository

| Folder | What it is |
| --- | --- |
| `app/` | The iPhone app, built with Expo and React Native. |
| `packages/core/` | What the app and the sourcing engine share: the shape of a shop, a promotion and a country feed, the shop directory, and the rules that arrange the Today screen. |
| `packages/sourcing/` | The sourcing engine. It reads partner feeds and shop websites, turns what it finds into promotions, checks them and publishes one feed per country. |
| `docs/` | The public website for [whensale.net](https://whensale.net). |

The app and the engine meet at one document per country, `feed/es.json`, `feed/fr.json` and so on. The engine writes it and the app reads it. Its shape is `CountryFeed` in `packages/core/src/types.ts`.

## Getting started

You need Node 22 or newer.

```bash
npm install
npm run typecheck   # types, in all three packages
npm test            # automated tests, in all three packages
npm run lint        # lint, in the app
```

## The app

```bash
npm run app         # starts Expo; press i for the iOS simulator or w for the browser
```

While you develop, the app shows made-up sample promotions so every screen has something on it. A release build never shows them: with no feed address it shows its empty states. To read real feeds, copy `app/.env.example` to `app/.env` and set `EXPO_PUBLIC_FEED_BASE_URL` to where the engine publishes.

What is built so far:

- Onboarding: welcome, categories, shops to follow, and the alerts step that asks for notification permission.
- Today: the biggest live sale from followed shops, the other live promotions, what starts soon, and suggestions from shops not followed yet. It has an empty state for quiet days.
- The promotion page: discount, countdown, promo code with one-tap copy, dates and conditions, "Did it work?", save, share, and a reminder that the phone itself schedules.
- A Shops tab to follow and unfollow shops, and to change country.
- Light and dark mode, and English, Spanish, French and Italian.

Calendar, Saved, Search and the alerts list are designed but not built yet. Their tabs and buttons say so.

Where things are:

- `app/src/app/` holds the screens. Each file is a route.
- `app/src/components/` holds the building blocks. `Sparkle.tsx` and `Surface.tsx` are the look: glitter, twinkling stars, the hot pink surface and the screen ground.
- `app/src/theme/tokens.ts` holds every colour, for light and dark mode.
- `app/src/i18n/` holds the four languages. English is the source, and a test checks that the others match it.
- `app/src/data/feed.ts` loads and caches the country feed.

All motion is decoration, and it stops when Reduce Motion is on.

To build for an iPhone or TestFlight, use [EAS Build](https://docs.expo.dev/build/introduction/) with an Expo account and the Apple Developer account. No Mac is needed.

## The sourcing engine

```bash
npm run source -- --country ES --shops 10
```

One run, for each shop that is due (shop websites twice a day, the partner feed hourly):

1. reads the Awin partner feed, when the Awin details are set;
2. fetches the shop's sale pages, respecting `robots.txt`, and skips pages that have not changed;
3. opens the newsletter inbox, when one is set, and takes the emails of the last three days that come from a shop in the directory (see below);
4. has a small Claude model read each changed page and each new email twice, independently, and keeps what both readings agree on. When they differ, or one fails, a stronger model reads it once more and a promotion is kept when any two of the three readings agree;
5. checks every candidate against fixed rules: the discount, the code and a quote must really be on the page, dates must make sense, and tracking links are never fetched;
6. publishes what passes, retries what failed, and drops what fails three times;
7. expires promotions that ended or are no longer seen;
8. writes the country's feed and the state to `.sourcing-data/`.

No step waits for a person. One daily budget, shared by all countries, caps the cost of the AI reading: at 80% only the most popular shops are still read, and at 100% none are until the next day.

Settings, as environment variables:

| Variable | What it is for |
| --- | --- |
| `ANTHROPIC_API_KEY` | The AI reading. Without it, run with `--no-ai` and the engine still reads partner feeds and builds the sale calendar. |
| `AWIN_PUBLISHER_ID`, `AWIN_ACCESS_TOKEN` | The Awin partner feed. Optional until the Awin account exists. |
| `WHENSALE_DAILY_BUDGET_USD` | The daily cap on AI reading, for all countries together. 10 by default. |
| `WHENSALE_EXTRACT_MODEL` | The Claude model that reads every changed page, twice. `claude-haiku-5-5` by default. |
| `WHENSALE_REFEREE_MODEL` | The Claude model that settles a page the two readings differ on. `claude-opus-5-6` by default. `none` turns it off. |
| `WHENSALE_CHECK_HOURS` | How long to leave a shop's website between checks. 12 by default. |
| `WHENSALE_IMAP_HOST`, `WHENSALE_IMAP_USER`, `WHENSALE_IMAP_PASSWORD` | The newsletter inbox, read over IMAP. Optional. `WHENSALE_IMAP_PORT` (993) and `WHENSALE_IMAP_FOLDER` (`INBOX`) can be set too. |
| `WHENSALE_EMAIL_DIR` | A folder of saved `.eml` files to read in place of an IMAP inbox. |
| `WHENSALE_DATA_DIR` | Where feeds and state are written. `.sourcing-data` by default. |
| `WHENSALE_USER_AGENT` | How the engine introduces itself to shop websites. |

To sign in to the Claude API on your own computer:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

The referee model needs an Anthropic account with 30-day data retention. Its requests ask Anthropic to fall back to another model by itself when it declines a page. The small reader model has no such fallback, so a page it declines goes to the referee.

### Newsletters

Some of the biggest shops turn automated visitors away from their websites. The engine does not try to get around that. It reads what those shops send out themselves: their newsletters.

- One inbox is signed up to each shop's newsletter, with an address that ends in the country: `news-es@...` for a shop's Spanish newsletter, `news-fr@...` for its French one (`news+es@...` works too). Many shops send every country's newsletter from one domain, and the ending is how the engine tells them apart.
- An email is read only when its sender's domain belongs to a shop in the directory and its DKIM signature proves that it really comes from that domain. The engine checks the signature itself, against the key the sender publishes in DNS. Anything else in the mailbox is left unread, and nothing about it is logged or kept.
- Point the reader at a folder that holds only the newsletters (`WHENSALE_IMAP_FOLDER`) when the mailbox is also used for other mail.
- The inbox is only read. Nothing in it is changed, answered or deleted, and no link in an email is ever opened. A promotion from a newsletter links to the shop's own home page.
- An offer with an end date is shown until that date. One without is shown for a week after the last email that carried it.

Not built yet: running the engine on a schedule on a server, a hosted database in place of the files, Instagram and Facebook, and sending push notifications.

### The shop directory

`packages/core/src/directory/seed.ts` lists about 40 to 50 shops per country, taken from the product brief. The web addresses were written from general knowledge and each one needs checking before launch.

## The website

`docs/` holds the public website for [whensale.net](https://whensale.net): the home page, privacy policy, terms of use and support page. It is plain HTML and CSS with no build step, no cookies and no third-party scripts, and GitHub Pages serves the folder as it is.

- `docs/index.html` is the home page.
- `docs/privacy/`, `docs/terms/` and `docs/support/` hold the other pages.
- `docs/assets/site.css` holds every style. The colours and fonts at the top of that file follow the app's design.
- `docs/assets/fonts/` holds Plus Jakarta Sans, used under the SIL Open Font License (see `OFL.txt` there).

To preview it on your computer, run `python3 -m http.server --directory docs` and open http://localhost:8000.
