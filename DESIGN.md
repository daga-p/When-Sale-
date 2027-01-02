# When Sale? design

The look of the iPhone app, written down once. People and AI tools both read this file before they add or change a screen. The values live in `app/src/theme/tokens.ts`: colours in `light`, `dark` and `brand`, text sizes in `sizes`, figure sizes in `figure`, corners in `radius`, and `TAP` and `TILE_HEIGHT`. Where this file and the code differ, fix whichever is wrong and keep the two in step.

## Feel

Pink, bold and sparkly, and still sleek. Light pink is the ground of every screen. White cards carry what is read. Hot pink glitter, twinkling stars and the unicorn give the app its character, and they stay as they are: do not take glitter or sparkle off a surface that has it.

The unicorn is an accent with a face, not a cartoon on every card. He peeks over the large card on Today and over the code on an offer page, stands in the glitter ball on empty screens, and fills a free place in a grid.

## Colour

Every colour has one job.

| Name | Light | Dark | Job |
| --- | --- | --- | --- |
| Ground | `#FFD8E8` to `#FFC7DE`, glow `#FFE9F2` top left | `#1F0A16` to `#160610`, glow `#40112C` | The back of every screen |
| Card | `#FFFFFF` | `#321325` | Anything that is read |
| Blush | `#FFEAF3` | `rgba(255,92,168,0.18)` | Soft tiles, chips, unselected controls |
| Hairline | `#FFE0EC` | `rgba(255,255,255,0.09)` | Lines between rows |
| Ink | `#1D0914` | `#FFF1F7` | Main text; the selected chip in small doses |
| Secondary | `#6E3A55` | `#E3B5CB` | Supporting text |
| Deep pink | `#B8005F` | `#FF8FC0` | Links and small pink text |
| Numeral | `#E0057A` | `#FF5CA8` | Discount figures on cards |
| Glitter surface | `#E8087F`, `#DB0478`, `#BE0067` on a diagonal, bloom `#FF86BD` top right | the same | Live offers, headers, the main button |
| Holo | `#FFD0E6`, `#E6CCFF`, `#CFE6FF`, `#FFEBCF` | the same | A promo code, and nothing else |

- Body text needs 4.5:1 against its ground, large text and controls 3:1. White on the glitter surface passes everywhere but the light bloom (2.2:1), so words in that corner sit on a white pill, in ink.
- Dark mode is its own theme: deep berry ground, lighter cards, re-tuned pinks. Check a new screen in both.
- Colour never carries a meaning alone. "Ends soon", "new" and "code" each have an icon or a word too.

## Type

One family, Plus Jakarta Sans, in four weights: medium 500, semibold 600, bold 700, extrabold 800. Headings are extrabold with tight tracking. Sentence case everywhere; the only capitals are the small label over a promo code and a shop's category line.

| Step | Size | Used for |
| --- | --- | --- |
| Caption | 12 | Tab names, chip text, small notes |
| Small | 13 | Supporting lines, dates, counts |
| Body | 15 | Running text, row titles |
| Lead | 17 | Card titles, shop names on large cards |
| Heading | 20 | Section headings |
| Title | 28 | Screen messages, empty states |
| Screen title | 42 | Today, Calendar, Shops, Saved |

Discount figures have their own four sizes: 22 in rows, 28 on tiles, 54 on the large card, 92 on an offer page. Figures use tabular numerals.

Use these steps only. No half sizes. Text may grow to 130% with the phone's text size; large figures stay fixed.

A row that leads with its figure, as in Saved and in search results, uses the tile size, 28. A figure made of words ("3 for 2", "Free delivery") steps down to a text size.

Today, Calendar, the shop page, Saved, Search, the offer page and the shared cards and controls are on these steps. Settings, onboarding, the alerts list and the widget still hold a few older sizes and corners; move each onto the steps when it is next changed.

## Spacing and shape

- Spacing steps: 4, 8, 12, 16, 20, 28. Screen edge padding is 16 for cards and 20 for text.
- Corners: 14 inside a card, 22 on controls, 28 on cards, fully round on pills and round buttons. A corner inside another is smaller than the one around it.
- Anything tappable is at least 44 points high, drawn, not only by an invisible margin. The two halves of a switch such as List and Month are drawn inside a 44 point control and are tappable over all of its height.
- One main action per screen: the glitter button, 58 high, pinned to the bottom where the thumb is.

## Surfaces

- Flat: the ground. Raised: white cards with a soft pink shadow (`rgba(184,0,95,0.10)`). Floating: the glass tab bar and round top buttons.
- Glass and blur are for the tab bar and floating controls only. Text that is read sits on a solid card.
- A row that scrolls sideways fades out at its edge.

## Components

- **Large card** (Today): glitter surface, the first offer at the followed shops. At least 150 high. "up to" stands on the figure's line, and one line under it says what the sale covers and how many more offers the shop has. Its corner holds the end date or the promo code on a white pill.
- **Shop tile** (Today): white, 150 high, always the same height. Name on one line, figure, title on one line, then one chip and the count of other offers as a small "+9". The chip is the first that applies: a clock with the time left, the promo code, new today or yesterday. A tile whose offer ends within a day turns candy pink with glitter and a ticking countdown.
- **Season card** (Calendar): glitter surface. The one that is on now also says which day of the season it is and opens Today.
- **Row**: for lists inside one card, with hairlines between rows. Shop or title, a supporting line, then the figure on the right, 22 points. At least 64 high.
- **Chips**: 44 high, ink when selected, white when not. A chip filters; a badge only informs, is 26 to 28 high and cannot be tapped. A badge that would say 0 is not shown.
- **Order pill**: opens a menu of the choices with a tick on the current one.
- **Sheets**: choices such as the country open as a bottom sheet.
- **Shop mark**: the shop's logo from Brandfetch, or its first letter on one of five tints when the logo cannot be read.

## States

Every screen is designed for these, not only for the day it is full.

- **Loading**: pale placeholder shapes of the content, which breathe gently. Never the empty message while the answer is still on its way.
- **Empty**: the unicorn in the glitter ball, one plain sentence, one button.
- **Offline or failed**: say what happened and give a "Try again" button. Pull to refresh is an extra, never the only way.
- **Long text**: names and titles cut at one or two lines with an ellipsis, so cards in a row keep one height.

## Motion

- Sparkle, twinkle and the unicorn's bob, blink and hop are decoration. All of it stops when the phone's Reduce Motion setting is on.
- A press shrinks the control to 97% at once, before anything loads.
- Haptics are for selection taps and for the copied promo code. Nothing else buzzes.
- Interface changes take 120 to 300 milliseconds. Nothing takes longer than half a second.

## Voice

Plain and honest. Say what is known and what is not, once: "Ends: Not announced", "Expected dates", "Checked 35 min ago". A button says what it does ("Shop at Mango", "Try again"). Never invent a discount, a date or urgency.

The app speaks English, Spanish, French, Italian and German. French and German are the longest: check a new screen in both at 375 points wide. A word that stands alone can need another form than the same word in a sentence ("2 Tage" on a chip, "Endet in 2 Tagen" in a line), so give it its own string.

## Do and don't

- Do keep pink on every screen.
- Do keep the glitter, the sparkles and the unicorn as they are.
- Do give each screen one main action.
- Don't add a text size, corner size or colour that is not in this file. Change the file first.
- Don't put white words in the light corner of a glitter card.
- Don't show an empty message while something is still loading.
