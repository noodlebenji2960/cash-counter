# Cash Counter

Count tills and safes by denomination, and see how each till splits into its float and the
amount to bank. A web app that installs on a phone and works without a connection.

**Live:** https://noodlebenji2960.github.io/cash-counter/

## What it does

- **Tills.** Type a quantity, a total or (for coins) a weight for each euro note and coin; the
  other two follow. A weight counts as the nearest whole number of coins. A figure that
  cannot be right (a total that is not a whole number of pieces, a weight between two
  counts) is explained in words once it has been typed.
- **Little scrolling.** A till or a safe is one screen: the totals (and a till's float, which
  a tap changes) stay at the top, the notes and the coins are two views side by side in the
  middle (swipe, or tap their names), and the breakdowns wait at the foot of the screen.
- **Float and banking.** Each till is split into the float it keeps and the amount to bank,
  listing the pieces of each: the bank gets the large pieces, the float keeps the change.
  When the pieces counted cannot make the float exactly, the app says what the nearest
  float is.
- **Safes.** Count coins in bank rolls and loose, notes loose, and add other items by name
  and value.
- **History.** A chart and table with a line for each till (or each safe) from count to count,
  and, for any one of them, its coins and notes with a line for each denomination (and a
  safe's other items). A point is added when something is counted, never when it is cleared.
- **Your setup.** Add, rename and remove tills and safes, and set each till's float; choose
  English or Spanish, a light or dark appearance, and an accent colour.
- **Private, and yours to keep.** Everything you count stays in the browser's storage. There
  is no server and no account. Settings can save all of it to a file, load such a file (on
  another phone, or in the installed app) and delete everything.
- **Made for phones.** Android and iPhone alike: number keypads whose "next" moves down the
  column, large touch targets, nothing hidden behind hover, clear of the notch and home bar,
  and installable on the home screen: the app offers it where it is not installed yet (the
  browser's own prompt on Android and desktop, the steps to follow on iPhone and iPad), at
  most once a month after "Not now", and Settings says how too. It works just as well in
  a desktop browser.

## Look and feel

Flat and square, in the manner of the Windows "Metro" design language: no rounded corners,
no shadows, planes told apart by tone, one solid accent colour (17 to choose from, the
Windows Phone palette fitted so that white text on each stays readable), tiles, pivots, and
large light type. On a phone every dialog is a page of its own, as on a Windows phone. Next
to all that flatness, the notes and coins are real pictures of them.

Everything moves: screens slide in from the side they were reached from, tiles arrive one
after another, dialogs swing in like a turnstile, totals swell when they change, the history
line draws itself. People who ask their device for reduced motion get none of it.

Only what is typed into a field and amounts of money can be selected like text; labels,
buttons and everything else cannot, so a long press on a phone never lights up the screen.
`src/styles/base.css` decides this in one place.

The type is Segoe UI, the Windows Phone type, where the device has it, and Selawik
everywhere else: Microsoft's open-licence font drawn to the same shapes and spacing,
bundled with the app (`src/assets/fonts`, SIL Open Font Licence 1.1, in `OFL.txt` there).

`build/style.test.ts` keeps the look honest: a rounded corner or a drop shadow in any
stylesheet, or a round shape in anything the app draws itself (notes and coins, the chart,
the app icon), fails the tests. So does a duration or a font weight that is not one of the
tokens in `src/styles/tokens.css`. The icons are from the lucide set, drawn with square line
ends, mitred corners and square-cornered rectangles; what stays round in them is what is
round in life (coins, a gear's hub).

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
  domain/       Pure logic, no React: money, denominations, counting a till or a safe,
                the float split, history
  state/        What is stored in the browser, every change the user can make, backups,
                navigation
  analytics/    Optional, consent-based usage statistics
  components/   Screens and their parts, each with its own stylesheet
  i18n/         English and Spanish
  styles/       Design tokens (colours, sizes, timings) and base styles
build/          What the build needs besides the app, and tests that read the source files
e2e/            Browser tests, including offline use, consent and accessibility
```

- Money is whole cents everywhere, so totals are exact; `src/domain/format.ts` is the one
  place that turns cents into text. A till row holds the number of pieces counted, and its
  total, the till's total, the list and the history are all worked out from that number.
- `src/domain/currency.ts` is the only file that knows about euros. Labels and amounts are
  formatted by the browser's `Intl`. The pictures of the notes and coins are in
  `src/assets/denominations`, named after their value in cents (about 50 KB in all, and
  cached for offline use).
- What is stored has a version (`src/state/storageKeys.ts`). A new shape gets new keys and a
  step in `src/state/migrate.ts` that fills them from the old ones, which are left as they
  were. Whatever is read from storage or from a backup file goes through the same repairing
  parsers, so damaged data cannot break the app.
- The page icons and the offline cache are generated at build time from `public/icon.svg`.
- The footer credit is `author` in `package.json`: the name shown and the page it links to.
- `overrides` in `package.json` holds two packages deep in the build tools' dependencies at
  versions without known vulnerabilities (`npm audit`). Drop an entry once the packages
  that pull it in have caught up.

## Release

There is nothing to run by hand.

1. Open a pull request. **CI** checks formatting, lint, types, unit tests with coverage, the
   production build, and the browser tests in three engines at desktop and phone sizes.
2. Merge to `main`. **Deploy** runs the same checks again, builds for GitHub Pages, tries
   that very build in Chromium as a computer and as a phone (the tests tagged `@smoke`),
   publishes it, and then asks the live site for `version.json` until it answers with the
   new commit.

Protect `main` with a ruleset that requires the two CI checks (`Lint, types, unit tests,
build` and `End-to-end tests`), so a pull request cannot merge while either is failing.
Dependabot opens weekly pull requests for package and action updates.

Open copies of the app look for a new version every hour and whenever they come back to the
front, and offer to reload; they never reload by themselves in the middle of a count. If a
screen ever fails, its Reload button fetches the newest version first. Settings shows the
version and commit that is running.

## Usage statistics (optional)

The app can report visits to Google Analytics 4, but only for people who agree. It is
switched on per build by a measurement id; without one there is no analytics code path, no
question and no setting.

What it sends: the kind of screen opened (tills, a till, safes, a safe, history) and a few
fixed events such as "a count was cleared", each with values from a fixed list. Never
amounts, names or ids: `src/analytics/analytics.ts` has no way to pass them, and the tests
check it.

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
   untick **Page changes based on browser history events**. This step is part of the privacy
   promise, not a tidy-up: the app reports its screens itself, by kind. Left on, Google's tag
   would report each screen a second time under its real address, which contains the
   internal id of the till or safe.
3. Leave **Google signals** off.
4. In the GitHub repository: Settings → Secrets and variables → Actions → **Variables** →
   add `GA_MEASUREMENT_ID` with the id (or `gh variable set GA_MEASUREMENT_ID --body G-…`).
5. Run the **Deploy** workflow again.

To try it locally: `VITE_GA_MEASUREMENT_ID=G-… npm run dev`.

Whoever publishes a copy with analytics is responsible for that data: the in-app privacy
notice names Google Analytics and what is collected, and links to the repository for contact.
