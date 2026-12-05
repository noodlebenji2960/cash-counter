# Cash Counter

Count tills and safes by denomination, and see how each till splits into its float and the
amount to bank. A web app that installs on a phone and works without a connection.

**Live:** https://noodlebenji2960.github.io/cash-counter/

## What it does

- **Tills.** Type a quantity, a total or (for coins) a weight for each euro note and coin; the
  other two follow. The app adds up the till and splits it into the float to keep and the
  banking, listing the pieces of each.
- **Safes.** Count coins in bank rolls and loose, notes loose, and add other items by name
  and value.
- **History.** A chart and table of the cash in the tills from count to count.
- **Your setup.** Add, rename and remove tills and safes; choose English or Spanish, and a
  light or dark appearance.
- **Private.** Everything you count stays in the browser's storage. There is no server and
  no account.
- **Made for phones.** Android and iPhone alike: number keypads, large touch targets, nothing
  hidden behind hover, clear of the notch and home bar, and installable on the home screen
  (Settings says how on each). It works just as well in a desktop browser.

## Look and feel

Flat and square, in the manner of the Windows "Metro" design language: no rounded corners,
no shadows, planes told apart by tone, one solid accent colour, tiles, and large light type.
Everything moves: screens slide in from the side they were reached from, tiles arrive one
after another, sheets rise and leave, totals swell when they change, the history line draws
itself. People who ask their device for reduced motion get none of it.

`src/styles/style.test.ts` keeps the look honest: a rounded corner, a drop shadow or a round
shape added anywhere fails the tests.

## Develop

Needs Node 24 or newer (CI uses the version in `.nvmrc`).

```sh
npm install
npm run dev            # http://localhost:5173
```

| Command                 | What it does                                              |
| ----------------------- | --------------------------------------------------------- |
| `npm run check`         | Formatting, lint, types and unit tests: run before a push |
| `npm test`              | Unit and component tests (Vitest)                         |
| `npm run test:coverage` | The same, with the coverage gates CI enforces             |
| `npm run e2e`           | Builds the app and tests it in real browsers (Playwright) |
| `npm run build`         | Production build into `dist/`                             |
| `npm run preview`       | Serves `dist/` at http://localhost:4173                   |
| `npm run format`        | Reformats everything with Prettier                        |

The browser tests run in three engines (Chromium, Firefox, WebKit) as computers and as an
Android phone and an iPhone. A machine needs the browsers once: `npx playwright install
--with-deps`. Where WebKit's system libraries are missing, run the others with
`E2E_ENGINES=chromium,firefox npm run e2e`; CI always runs all three.

## Browsers

Chrome, Edge and other Chromium browsers from version 111, Firefox from 114, Safari from
16.4 (iPhone and iPad from iOS 16.4): everything released since early 2023. The build
rewrites newer CSS for the older of these.

## How it is built

React 19, TypeScript and Vite, with no backend.

```
src/
  domain/       Pure logic, no React: denominations, calculations, safe totals, history
  state/        What is stored in the browser, every change the user can make, navigation
  analytics/    Optional, consent-based usage statistics
  components/   Screens and their parts, each with its own stylesheet
  i18n/         English and Spanish
  styles/       Design tokens (colours, sizes) and base styles
e2e/            Browser tests, including offline use, consent and accessibility
```

- Money is added up in whole cents, so totals are exact.
- `src/domain/currency.ts` is the only file that knows about euros. Labels and amounts are
  formatted by the browser's `Intl`, and the pictures of notes and coins are drawn in code.
- The page icons and the offline cache are generated at build time from `public/icon.svg`.
- The footer credits the owner of the repository the app was built from, under the name on
  their GitHub profile, and links to it.

## Release

There is nothing to run by hand.

1. Open a pull request. **CI** checks formatting, lint, types, unit tests with coverage, the
   production build, and the browser tests in three engines at desktop and phone sizes.
2. Merge to `main`. **Deploy** runs the same checks again, builds for GitHub Pages, publishes,
   and then asks the live site for `version.json` until it answers with the new commit.

Protect `main` with a ruleset that requires the two CI checks (`Lint, types, unit tests,
build` and `End-to-end tests`), so a pull request cannot merge while either is failing.
Dependabot opens weekly pull requests for package and action updates.

Open copies of the app notice a new version and offer to reload; they never reload by
themselves in the middle of a count. Settings shows the version and commit that is running.

## Usage statistics (optional)

The app can report visits to Google Analytics 4, but only for people who agree. It is
switched on per build by a measurement id; without one there is no analytics code path, no
question and no setting.

What it sends: the kind of screen opened (tills, a till, a safe, history) and a few fixed
events such as "a count was cleared". Never amounts, names or ids: `src/analytics/analytics.ts`
has no way to pass them, and the tests check it.

How it behaves:

- A first visit shows a question with two equal buttons. Until the answer is yes, nothing is
  loaded from Google and no cookie is set.
- Browsers that send Do Not Track or Global Privacy Control are not asked and not counted.
- The choice can be changed in Settings. Switching off stops reporting and deletes the cookies.
- Advertising features are refused, and cookies are limited to the app's own path and 13 months.

To switch it on:

1. In Google Analytics, create a GA4 property and a **Web** data stream for the live address,
   and copy its measurement id (`G-…`).
2. In that stream, open **Enhanced measurement**, then the settings of **Page views**, and
   untick **Page changes based on browser history events**. The app reports its screens
   itself; with this left on, every screen would be counted twice.
3. Leave **Google signals** off.
4. In the GitHub repository: Settings → Secrets and variables → Actions → **Variables** →
   add `GA_MEASUREMENT_ID` with the id (or `gh variable set GA_MEASUREMENT_ID --body G-…`).
5. Run the **Deploy** workflow again.

To try it locally: `VITE_GA_MEASUREMENT_ID=G-… npm run dev`.

Whoever publishes a copy with analytics is responsible for that data: the in-app privacy
notice names Google Analytics and what is collected, and links to the repository for contact.
