# Progress

| Package                              | Status                               |
| ------------------------------------ | ------------------------------------ |
| 0 Project setup                      | Done                                 |
| 1 Demo online                        | Done                                 |
| 2 Clean code with the same behaviour | In review                            |
| 3 Data source                        | Open, needs decisions from the owner |
| 4 Daily update                       | Open                                 |
| 5 News and analyst agent             | Open                                 |
| 6 Charts and levels                  | Open                                 |
| 7 Watchlist and analysis on demand   | Open                                 |
| 8 Whole market, groups and planner   | Open                                 |
| 9 Quality and launch                 | Basic checks started in package 0    |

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

## Decisions of the owner, 27 December 2026

Not built yet. They apply to the packages after package 2.

- **Two versions from the same code.** The public site keeps invented figures. A private version gets real data and the owner's watchlist, in a separate private repository behind a login (for example Cloudflare). Code and data therefore stay separate.
- **Charts:** TradingView widget. A test on the owner's computer showed that the free widget displays EGX shares and the EGX30 index, 15 minutes delayed. Data is never read out of it, and its TradingView name and link stay visible.
- **Daily closing prices:** test the EODHD free plan first. Mubasher and egx.com.eg are only linked; their data is not copied.
- **Links from outside data** may only open https addresses.
- **Later: a new tab "Hidden gems".** A weekly filter in the style of Buffett, then an agent that reads the reports of the best five companies. A source for every claim, missing data shown as missing, no buy or sell orders, and a history of the results. Limits, data source and cost are proposed to the owner first, who decides.
