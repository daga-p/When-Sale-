# When Sale?

An iPhone app that collects sales, promo codes and flash offers from fashion, beauty, jewellery, accessories and home shops, with a calendar of upcoming sales and alerts when a followed shop starts one. It launched in Spain, France, Italy, the United Kingdom and the United States, and Germany and Australia were added in January 2027.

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

The app reads the live feeds that the server publishes. To work on a screen with something on it whatever the shops are doing, copy `app/.env.example` to `app/.env` and set `EXPO_PUBLIC_SAMPLE_FEED=1`: the app then shows made-up sample promotions. They are only ever shown when asked for like this. The same file can point the app at another server with `EXPO_PUBLIC_FEED_BASE_URL`.

Shop logos are loaded from [Brandfetch](https://brandfetch.com/developers/logo-api) by each shop's domain, straight from its servers as its terms ask. A shop it does not know, or a phone without a connection, shows the shop's initial instead. `EXPO_PUBLIC_LOGO_URL` names another logo service, or switches logos off with `off`.

What is built so far:

- Onboarding: welcome, categories, shops to follow, and the alerts step that asks for notification permission.
- Today: one tile for each followed shop with something on, in the order you pick (what ends first, the biggest, the newest), what starts soon, and suggestions from shops not followed yet. It shows pale placeholder tiles while it loads, a "Try again" button when the sales cannot be loaded, and an empty state for quiet days.
- The promotion page: discount, countdown, promo code with one-tap copy, dates and conditions, "Did it work?", save, share, and a reminder that the phone itself schedules.
- A Shops tab to follow and unfollow shops, and to change country, and a page for each shop.
- Calendar: the sale season that is on now and which day of it today is, the offers that end next, and what is coming up in the next eleven months, as a list or month by month.
- Saved: saved promotions and reminders. A saved promotion that has ended stays for a week.
- Search: shops, sales and codes as you type.
- Settings: alerts, country, language, categories and appearance. It opens from Today, beside the bell, from Saved and from the alerts list.
- The alerts list behind Today's bell: what started or changed at followed shops in the last seven days.
- Light and dark mode, and English, Spanish, French, Italian and German.

The look of the app, with its one set of text sizes, corners and spacing, is written down in [`DESIGN.md`](DESIGN.md).

How alerts are sent is under "Alerts" further down.

Where things are:

- `app/src/app/` holds the screens. Each file is a route.
- `app/src/components/` holds the building blocks. `Sparkle.tsx` and `Surface.tsx` are the look: glitter, twinkling stars, the hot pink surface and the screen ground.
- `app/src/theme/tokens.ts` holds every colour, for light and dark mode.
- `app/src/i18n/` holds the five languages. English is the source, and a test checks that the others match it.
- `app/src/data/feed.ts` loads and caches the country feed.

All motion is decoration, and it stops when Reduce Motion is on.

To send a new version to TestFlight, open the repository's Actions tab, pick "iPhone build", press "Run workflow" and choose `production`. [EAS Build](https://docs.expo.dev/build/introduction/) builds it in Expo's cloud and passes it on to App Store Connect, and it shows up in TestFlight some minutes after the build ends. The build number goes up by itself. The Apple signing and the App Store Connect key were set up once with `npx testflight` and are kept on the Expo account. No Mac is needed.

### The home screen widget

The app has a widget for the iPhone home screen in three sizes: today's best sales from the shops you follow, the strongest first, with every shop's best promotion ahead of a second one from any shop. It is built with [expo-widgets](https://docs.expo.dev/versions/latest/sdk/widgets/) and lives in `app/src/widget`.

A widget cannot fetch anything and cannot run the app's code. So whenever the feed is loaded, or a shop is followed or unfollowed, the app works out the coming week for it: what to show now, at each midnight, and each time a promotion of a followed shop starts or ends. After a week without the app being opened, the widget asks to be opened instead of showing promotions nobody has checked. Tapping a row opens that promotion.

`DealsWidget.tsx` is handed to the widget as text and runs there alone, so its function can use nothing from outside its own body. What it shows is chosen by `bestDeals` and `widgetMoments` in `packages/core`, which are tested.

The widget is a second program inside the app, and Apple signs it separately. The first build that contains it has to be started by hand on a Mac, so that the signing for the widget can be made:

```
cd app
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

After that one build, new versions go to TestFlight from the Actions tab as before. To see the widget in the Simulator, make the native project again first: `npx expo prebuild --platform ios --clean`, then `npx expo run:ios`.

## The sourcing engine

```bash
npm run source -- --country ES --shops 10
```

One run, for each shop that is due (shop websites once a day, the partner feed hourly):

1. reads the Awin partner feed, when the Awin details are set;
2. fetches the shop's sale pages, respecting `robots.txt`, and skips pages that have not changed;
3. opens the newsletter inbox, when one is set, and takes the emails of the last three days that come from a shop in the directory (see below);
4. has a small Claude model read each changed page and each new email twice, independently, and keeps what both readings agree on. When they differ, or one fails, the page is read a third time and a promotion is kept when any two of the three readings agree;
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
| `WHENSALE_DAILY_BUDGET_USD` | The daily cap on AI reading, for all countries together. 3 by default. |
| `WHENSALE_EXTRACT_MODEL` | The Claude model that reads every changed page, twice. `claude-haiku-5-5` by default. |
| `WHENSALE_REFEREE_MODEL` | The Claude model that reads a page a third time when the two readings differ. `claude-haiku-5-5` by default, the same small model under its own instructions. A stronger model such as `claude-opus-5-6` is more careful and cost about forty times as much per reading. `none` turns the third reading off. |
| `WHENSALE_CHECK_HOURS` | How long to leave a shop's website between checks. 24 by default. |
| `WHENSALE_IMAP_HOST`, `WHENSALE_IMAP_USER`, `WHENSALE_IMAP_PASSWORD` | The newsletter inbox, read over IMAP. Optional. `WHENSALE_IMAP_PORT` (993) and `WHENSALE_IMAP_FOLDER` (`INBOX`) can be set too. |
| `WHENSALE_EMAIL_DIR` | A folder of saved `.eml` files to read in place of an IMAP inbox. |
| `WHENSALE_DATA_DIR` | Where feeds and state are written. `.sourcing-data` by default. The server has no default: see below. |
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

Not built yet: Instagram and Facebook, and sending push notifications.

### The server

```bash
npm run serve
```

One small process does both halves of the job, with nobody attending it:

- Every hour it asks the engine what is due. A shop's website comes up once a day, or within the hour when the reading of one of its pages failed or stayed unsettled (three tries at most, until the page changes). The hours in between cost little or nothing: they retire what has ended, and pick up new newsletters and the partner feed.
- It takes the readings at the batch price. The texts of a country's changed pages and new emails are handed to Claude's [Message Batches](https://platform.claude.com/docs/en/build-with-claude/batch-processing) service in one lot at the end of the country's turn, at half the usual price, and a later turn, usually the next, takes the readings back and publishes what they found. So a promotion shows up an hour or a few after its page was fetched. What the readings are reckoned to cost counts against the daily budget when they are handed over, and the bill corrects it. A reading the batch does not give is taken at once at the usual price, and so is the third reading of a page the first two differ on, so a batch that goes wrong costs a little more and never leaves a shop unread. The texts that wait are kept in the state, which is one more reason for the state to stay private.
- It serves what the engine published: `GET /feed/es.json`, `/feed/fr.json`, `/feed/it.json`, `/feed/de.json`, `/feed/gb.json`, `/feed/us.json` and `/feed/au.json`, which is where the app's `EXPO_PUBLIC_FEED_BASE_URL` points. `GET /health` says whether a run is going and when the last one ended. Nothing else is served.
- After each hourly turn it sends the alerts that are due, as described under [Alerts](#alerts).

A country is read a few shops at a time, and after each handful its state is saved and its feed published. So a restart in the middle of a run, as happens with every new deployment, costs the reading of a few shops at most, and a country's first promotions are out minutes before its last. A run that fails never takes the feeds offline: the last published feed stays up until the next good run. When the AI reader cannot be used at all, because the key is wrong or revoked or the account is out of credit, the reading stops at the first page and no shop counts as checked, so the next hourly turn picks everything up again once the key works.

The server needs a folder that survives restarts, because its state lives there: what each page looked like, what is published, and what was spent today. Set `WHENSALE_DATA_DIR`, or mount a volume on a host that announces it (`RAILWAY_VOLUME_MOUNT_PATH`). Without one the server still serves the sale calendar, but it keeps the AI reading switched off. After a restart it would have forgotten what it had read and what it had spent, and would pay for all of it again.

| Variable | What it is for |
| --- | --- |
| `PORT` | The port to listen on. 8080 by default. Most hosts set it. |
| `WHENSALE_TICK_MINUTES` | How often the server asks the engine what is due. 60 by default, 5 at the least. |
| `WHENSALE_AI` | `off` keeps the AI reading switched off even when a key is set. |
| `WHENSALE_BATCH` | `off` takes every reading at once, at the usual price, as the command line does. |
| `WHENSALE_ALERTS` | `off` sends no alerts. `confirmed` sends them only for promotions from a partner feed or seen by two sources. Left out, every promotion in the feed can bring one. |
| `EXPO_ACCESS_TOKEN` | Only needed when "enhanced push security" is switched on for the Expo project. A secret: set it on the host. |

The engine's own settings, in the table further up, apply too. The secrets among them (`ANTHROPIC_API_KEY`, `WHENSALE_IMAP_USER`, `WHENSALE_IMAP_PASSWORD`) are set on the host and never in this repository.

### Alerts

A phone that allows alerts tells the server where to send them: `PUT /devices` with the address Expo's push service gave the app, the country, the language, the time zone, the followed shops and the three switches of the alerts screen. `DELETE /devices` takes it off the list again, and the app sends that by itself when alerts are switched off. That is everything the server knows about a phone. There is no account and no name, the list is never given out, and a phone that has not been heard from for half a year is forgotten. The list is kept in `state/devices.json` in the lasting data folder, so phones are only taken on where there is one.

After each hourly turn the server works out what every phone is owed since it last heard from us:

- **A sale starts**: a promotion of a followed shop went live, or was found already running.
- **New promo code**: the same, for a promotion that is a code and nothing else.
- **Ending soon**: a promotion is 24 hours from its end.

The app's alerts list asks the very same question of the feed (`alertEvents` in `packages/core`), so the list and the notifications always agree, and the list works with notifications switched off.

Three rules keep alerts welcome. Nothing is sent between 22:00 and 08:00 by the phone's own clock. A phone hears from us once in three hours at most. And whatever came up in the meantime is told in one notification, not several. News older than a day is let go. Websites are read once a day and the server looks once an hour, so an alert follows a sale by hours, not minutes.

Notifications go out through [Expo's push service](https://docs.expo.dev/push-notifications/sending-notifications/), which hands them to Apple. A phone that the service reports as gone is taken off the list.

The `Dockerfile` at the root builds the server, without the app. To run it on [Railway](https://railway.com/):

1. Create a project from this repository. Railway finds the `Dockerfile` by itself.
2. Attach a volume to the service, with `/data` as its mount path.
3. Add the secrets as variables of the service.
4. Under Networking, generate a domain. The feeds are then at `https://<that domain>/feed/es.json`.
5. Under Settings, set the healthcheck path to `/health`.

To try the image on your own computer:

```bash
docker build -t whensale-server .
docker run --rm -p 8080:8080 -v whensale-data:/data -e WHENSALE_DATA_DIR=/data whensale-server
```

### The shop directory

`packages/core/src/directory/seed.ts` lists about 40 to 50 shops per country, taken from the product brief. The web addresses were written from general knowledge and each one needs checking before launch.

## The website

`docs/` holds the public website for [whensale.net](https://whensale.net): the home page, privacy policy, terms of use and support page. It is plain HTML and CSS with no build step, no cookies and no third-party scripts, and GitHub Pages serves the folder as it is.

- `docs/index.html` is the home page. Its head carries two site verification tags, `impact-site-verification` (impact.com) and `verification` (Awin). Keep both: the affiliate networks check them to confirm who owns the site.
- `docs/privacy/`, `docs/terms/` and `docs/support/` hold the other pages.
- `docs/es/`, `docs/fr/`, `docs/it/` and `docs/de/` hold the Spanish, French, Italian and German versions of the privacy policy and terms. They follow the English pages section by section, so a change to one language needs the same change in the other four.
- `docs/assets/site.css` holds every style. The colours and fonts at the top of that file follow the app's design.
- `docs/assets/screens/` holds the app screens shown on the home page. They are pictures of the app's web build with the live United Kingdom feed, at the size of the App Store screenshots. Remake them when the store screenshots change, and update the date in the "Take a look inside" section.
- `docs/assets/fonts/` holds Plus Jakarta Sans, used under the SIL Open Font License (see `OFL.txt` there).

To preview it on your computer, run `python3 -m http.server --directory docs` and open http://localhost:8000.
