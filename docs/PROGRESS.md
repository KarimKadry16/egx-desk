# Progress

| Package                              | Status                                                       |
| ------------------------------------ | ------------------------------------------------------------ |
| 0 Project setup                      | Done                                                         |
| 1 Demo online                        | Done                                                         |
| 2 Clean code with the same behaviour | Done                                                         |
| 3 Data source                        | Local mode with prices done; first company figures in review |
| 4 Daily update                       | Open                                                         |
| 5 News and analyst agent             | Headlines in local mode done; summaries are tested next      |
| 6 Charts and levels                  | Open                                                         |
| 7 Watchlist and analysis on demand   | Open                                                         |
| 8 Whole market, groups and planner   | Open                                                         |
| 9 Quality and launch                 | Basic checks started in package 0                            |

## Package 0

- Project basis: Node.js 24, TypeScript, Vite, Vitest, Playwright.
- Demo with all eight tabs and invented data. TradingView is switched off because invented tickers have no chart there.
- The calculations are the mockup's own code. On the mockup's data they give exactly the same results.
- Privacy guard before every commit and push, and checks on every pull request.

## Package 1

- `publish.yml` runs after every merge into `main`: all checks, publish, test of the live site.
- Only the files that passed the checks are published, and only if they contain the invented demo.
- If the live test fails, the last version that passed it is rebuilt and put back, and an issue is opened.
- Fire drill: on GitHub under Actions, Publish, "Run workflow", tick "Fire drill". It needs one good version first.
- Search engines are asked not to list the site.
- 26 December 2026: online, live test passed. The first fire drill found a fault in the restore step. It was corrected, and a second drill on the same day proved that the last good version comes back.
- The owner opened the site on phone and computer; all eight tabs work.

## Package 2

- The one large program file is divided into small parts with type checks: `src/calc` (calculations), `src/data` (shape of the data), `src/ui` (charts, text), `src/views` (one file per tab), `src/state.ts` (entries saved in the browser), `src/settings.ts` (default settings), `src/events.ts` and `src/page.ts`.
- The data file is chosen in one place, `vite.config.ts`. The program contains no company data.
- No formula or default setting changed. Results equal the mockup and the reference results.
- Old and new version compared in a real browser at 360, 768 and 1300 px: all tabs, all reading lengths and the main operations. With the demo data and, only on the owner's computer, with the mockup's data: no lasting difference in 366 comparisons. Two single pictures differed once under load and were identical when repeated.
- New: outside text is always shown as text, links open only https addresses, and a company with fewer than six trading days shows a dash with the reason.

## Package 3, first part: local mode

- `npm start`, or a double-click on `EGX Desk.command` (Mac) or `EGX Desk.cmd` (Windows), opens the dashboard with the user's own data. Only this computer can reach it.
- Key, watchlist, prices and decisions of each user are in `.env` and `private/`, which Git ignores. `private/local/` holds the prices, the request counter and the decisions about splits.
- Closing prices come from the free EODHD plan. All requests of a day are counted together, and the program stops at 20. If the first up-to-date company has no new price yet, the others are not asked.
- Every delivery is checked before it replaces stored prices. A price counts only after the close in Cairo.
- Support and resistance use the last 60 trading days, as planned in the handoff file. The formula is unchanged.
- Test of the free plan: 242 trading days for every company, equal to independent prices wherever these were available.
- Open: how soon after the close new prices arrive, and the first check for splits of all companies.

## Package 3, second part: settings file and company figures

- Holdings, purchase prices, limits, planner, filters, own figures and ratings are saved in `private/local/settings.json`. Settings from the browser are taken over once. If another browser has different ones, the page asks. `private/local/backup/` keeps one copy a day, 30 in all.
- The tab "Check figures" (local mode only) shows each figure beside a picture of its place in the company's report. Only figures the owner marks as correct are used. An answer counts only for exactly the figure that was shown.
- Every figure has its document, page, period, date and currency. A figure found only in the press is shown as missing.
- The calculations use the last full year. Newer results are shown beside it for information.
- Earnings per share are used on the same basis for every company: after the part of the profit for employees and the board. If a report prints them before that part, the program deducts the printed amount. Such a figure is marked "calculated", and the printed one stays beside it.
- Equity is used on the same basis for every company: before the profit of the year is paid out. If a report has already deducted the payouts, the program adds the printed amount back. The calculated figure is marked as the one that is used, and the printed one stays beside it. Remarks about the equity, such as a reservation of the auditor, stand beside it on the stock page and in the summary table.
- If a company itself states its profit without a one-off item, the growth score uses that profit. The printed growth stays visible.
- A second P/E covers the last 12 months. It is added up from printed profits only, says its period and that it is before the part for employees and the board, and is never used for scores or the model value. If the periods do not make exactly 12 months, it is not shown.
- Differences of up to 1% between dividend and earnings or cash flow count as equal, in local mode and in the demo. If a company pays out all of its profit, the page still says so.
- Return on equity is earnings per share divided by equity per share, as in the mockup.
- Confirmed splits adjust the number of shares, profit, equity and dividend per share. Any other change of the number of shares above 5% stops the valuation.
- No model value is shown before the owner has approved the growth rate of a company.
- Approved growth rates are in `private/local/growth.json`, each with its reason, the main risk and, if there is one, a lower budget of the company with its source.
- The starting figure of the model value is the lower of earnings per share and free cash flow per share. Free cash flow is cash from operations plus interest received minus investments; the part of the profit for employees and the board is deducted from both. The same free cash flow decides where the dividend comes from. The value with the other starting figure always stands beside it.
- Banks: the share of the profit that stays in the bank comes from its last full year, instead of 66% for all. The page says which year. The growth rate is not used in the formula for banks, and the page says so. The public demo keeps the 66% of the mockup.
- Every approved company also shows the values with a rate 5 points lower and higher (banks: return on equity 2.5 points lower and higher). If one of them leads to another signal, the page says so.
- If the last full year is old, a value from the earnings of the last 12 months stands beside it, only for information. If it leads to another signal, or cannot be calculated, the page writes "Uncertain" instead of a signal.
- Inflation (local mode only): the planner shows every end value also in today's money, and the amount that keeps the buying power. The figure is past inflation with month and source, can be changed, is saved as its own setting and is marked when it is older than two months. Approved growth rates are named as "in pounds, including inflation" and marked "below inflation". No model value, signal or case uses it.
- Published analyst ratings can be entered by hand with source, date and link. After three months they are marked as old. Nothing is estimated.
- A figure can carry a remark, such as a one-off gain. It stays visible beside the figure, under P/E and dividend yield, and in the summary table.
- Yearly figures are marked "Old" when their year ended more than 15 months ago. Several newer periods can be shown beside them.
- A company can move the end of its financial year. The change is stored with its days, its official source and the date. The short period in between is never used as a year, no report to the old year-end is expected any more, and the first full year is announced as "expected, exact date not known" when it is due.
- A yearly figure counts only if it covers twelve months, is from the same year as the profit, and is compared with the year directly before it.
- Dividends of all companies are shown before the tax that shareholders pay. If a document is not clear, a note says so.
- Opinions of analysts come from a search on public pages, described in `docs/ANALYST_SEARCH.md`. Only named houses with date and link count. The owner confirms each one under "Check figures"; then it appears in its own box "Opinions of analysts, not facts". No calculation uses them.
- Without an opinion the page says "No analyst coverage found, searched on" with the date, or "Not searched yet".
- "Growth and income", "Compare my stocks" (in the public demo "Find stocks") and the portfolio planner use the owner's own companies in local mode, not the whole exchange:
  - Growth is the rate the owner approved, called that on every page. The yield uses the last dividend.
  - Every company stays visible. Without reliable figures it has dashes and the reason, and cannot be planned.
  - Little trading, reservations of auditors, lower budgets, mixed dividend sources and old figures are marked in the same way on all three pages.
  - The planner says how many companies the rules leave and which rule removed each of the others. "Fill" skips companies marked "Uncertain"; the owner can tick them.
  - The three cases do not contain interest on the money that stays in cash, while the deposit earns interest on the full amount. The page says so and shows a second value for each case: "if the cash also earned the deposit interest". The calculation itself did not change.
  - Warnings, not rules: more than 25% of the amount in one company, and an amount above 5% of a typical day's trading (typical value over 20 trading days, as everywhere).
  - Sectors and reservations with their sources are in `private/local/profiles.json`.
- Company size uses the newest confirmed number of shares. If a report prints only the capital, the number is calculated from it, marked as calculated, and waits for the owner's check like every figure.
- The index and the companies each show their own date. Prices from different days on one page are named.
- Automatic loading while the program runs (`local/auto.ts`), always in Cairo time:
  - First try at 18:00 on a trading day, with one request for the most traded company. Only if the day is there, the rest is loaded. Otherwise again every 90 minutes, at most 4 times an evening and twice the next morning.
  - It looks at the clock every minute, so it catches up after a pause or sleep. It never starts a load that the requests left today could not finish. The limit of 20 a day stays.
  - The time at which the prices of a day are first seen is noted. After ten trading days the first page suggests a better time; the owner decides.
  - If it stops, the first page says why, with the last successful day. While the prices are not from the last trading day, a bar on every page calls them old. An open page also notices if the program has ended.
  - It can be switched off. The button stays.
- Notices in the box "New" on the first page (`local/notices.ts`), each one once:
  - A price move of more than 5% in a day (the owner can change it), a changed signal with its reason (price, or a change of limits or figures), old figures, and reports that are due.
  - A report is expected one year after last year's publication and is marked as expected. The first report for a new quarter without a publication of last year is not known.
  - After an automatic load at most one combined Mac notification, only with the company and what happened. Never holdings or amounts. Each kind and the Mac notification can be switched off. On Windows only on the page.
- TradingView's chart stands directly below the closing price, labelled "Today, about 15 minutes delayed, only for viewing". Nothing is read out of it.
- Loading prices and checking for splits are offered only if the requests left today are enough.

## Package 5, first part: headlines (local mode only)

- The program reads free news feeds about every four hours while it runs. Sources, their rules and the reasons are in `docs/NEWS.md`.
- Each headline shows its source, the date and a link. No text of an article is stored. The same event appears once with all its links.
- Companies are found on this computer by names that the user can change, also in Arabic. No website learns the watchlist.
- Headlines with unnamed sources or rumours are left out and counted. Daily currency and gold price lists are left out.
- A source that fails keeps its older headlines. The page names it, the reason and the last success. A block and `robots.txt` are respected.
- Next: a test of summaries written by a free language model on the owner's computer. Only if it is good enough, the three reading lengths follow.

## Package 3, real gain in the own portfolio (local mode only)

- New page "My portfolio": several purchases for each company with date, shares and price, and received dividends. They are stored in `private/local/settings.json` under `trades`. An old entry stays as it was and counts as one purchase with "date missing".
- Price gain, gain with dividends and real gain for each purchase, each company and the whole portfolio. Formula: cost and dividends are multiplied by newest index / index of their month; real gain = worth today + dividends - cost.
- Consumer price index: free data of the International Monetary Fund (Egypt, all items), one request a day, only after purchases were entered. The request says nothing about the owner. Every month can be marked "Correct" or "Wrong"; a wrong month is not used.
- The page says up to which month inflation is included and names the missing months. Missing months are never estimated.
- Confirmed splits and free shares are applied to purchases before that day. While a split is not decided, no gain is shown.
- Not included: fees, tax and sales. The page says so.

## Decisions of the owner, 27 December 2026

These replace earlier plans, such as a private website with a login.

- **Everything stays free:** no paid plans, paid hosting, pay-per-use services or payment card. If something would cost money, work stops and a free alternative is proposed.
- **Real data stays on the owner's own devices.** First on the computer. As a second step on the phone in the home Wi-Fi, reachable only from own devices and protected by a password. No private website.
- **General local mode:** another person can run a copy with an own free key and watchlist. The setup guide and the exchange of company figures as a file come later.
- **Splits:** prices are adjusted only for real splits that the user has confirmed. A merger or capital increase is never treated as a split, even if a source reports one.
- **Number of shares:** after a change of more than 5% the valuation stops until the company figures include it.
- **Little trading:** a warning below EGP 5 million a day (typical value over 20 trading days), a stronger one below EGP 1 million.
- **Company figures** (profit, cash flow, debt, dividends) come from the companies' own public reports with source and date. The owner checks them before they are used. Missing figures are shown as missing.
- **Basis:** the last full year. Newer results are shown beside it.
- **Press reports** are never the source of a company figure.
- **Charts:** free TradingView widget. Data is never read out of it, and its name and link stay visible.
- **Links from outside data** may only open https addresses.

## Later

Each of these gets its own plan first.

- **"Hidden gems":** a filter in the style of Buffett, run by hand in Claude Code within the existing subscription. A source for every claim, missing data shown as missing, no buy or sell orders, and a history of the results.
- **"Handbook"**, a new tab in the public demo and in local mode, after the local version and the company figures:
  - A list of contents on the left and one card per topic, with a short introduction, numbered steps, a short video and a "Remember" box. It must also work well on a phone.
  - Chapters: EGX Desk in 2 minutes; reading the overview; analysing a stock; support and resistance; watchlist; growth or income; finding stocks; portfolio planner; summary table and scores; entering holdings; loading real prices (also why the page shows two prices: the closing price used for all calculations, and TradingView's delayed price only for viewing; the official Egyptian close is an average price and can differ from the last trade in a broker app, especially for shares that trade little); warnings and missing figures; questions and word list.
  - Videos of 20 to 40 seconds, silent, with captions, recorded automatically with Playwright and only with the invented demo data. Small files that load only on click and play in Safari and Chrome. One command records them all again.
  - Simple English for beginners. Every financial term is explained, with what each figure cannot tell. No advice to buy or sell. Everything free.
