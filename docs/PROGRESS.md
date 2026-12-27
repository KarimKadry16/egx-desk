# Progress

| Package                              | Status                                                       |
| ------------------------------------ | ------------------------------------------------------------ |
| 0 Project setup                      | Done                                                         |
| 1 Demo online                        | Done                                                         |
| 2 Clean code with the same behaviour | Done                                                         |
| 3 Data source                        | Local mode with prices done; first company figures in review |
| 4 Daily update                       | Open                                                         |
| 5 News and analyst agent             | Open                                                         |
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
- Published analyst ratings can be entered by hand with source, date and link. After three months they are marked as old. Nothing is estimated.
- A figure can carry a remark, such as a one-off gain. It stays visible beside the figure, under P/E and dividend yield, and in the summary table.
- Yearly figures are marked "Old" when their year ended more than 15 months ago. Several newer periods can be shown beside them.
- Dividends of all companies are shown before the tax that shareholders pay. If a document is not clear, a note says so.
- Open: the figures of the other companies, their growth rates and main risks.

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
