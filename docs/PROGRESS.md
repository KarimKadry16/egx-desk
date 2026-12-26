# Progress

| Package                              | Status                                                                              |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| 0 Project setup                      | Done                                                                                |
| 1 Demo online                        | Online. Open: second fire drill, and the owner opens the site on phone and computer |
| 2 Clean code with the same behaviour | Open                                                                                |
| 3 Data source                        | Open, needs decisions from the owner                                                |
| 4 Daily update                       | Open                                                                                |
| 5 News and analyst agent             | Open                                                                                |
| 6 Charts and levels                  | Open                                                                                |
| 7 Watchlist and analysis on demand   | Open                                                                                |
| 8 Whole market, groups and planner   | Open                                                                                |
| 9 Quality and launch                 | Basic checks started in package 0                                                   |

## Package 0

- Project basis: Node.js 24, TypeScript, Vite, Vitest, Playwright.
- Demo with all eight tabs and invented data. TradingView is switched off because invented tickers have no chart there.
- The calculations are the mockup's own code. On the mockup's data they give exactly the same results.
- Privacy guard before every commit and push, and checks on every pull request.
- `src/app.js` is still one large file without type checks. Package 2 divides it.

## Package 1

- `publish.yml` runs after every merge into `main`: all checks, publish, test of the live site.
- Only the files that passed the checks are published, and only if they contain the invented demo.
- If the live test fails, the last version that passed it is rebuilt and put back, and an issue is opened.
- Fire drill: on GitHub under Actions, Publish, "Run workflow", tick "Fire drill". It needs one good version first.
- Search engines are asked not to list the site.
- 26 December 2026: online, live test passed. The first fire drill found a fault in the restore step. It is corrected, and a second drill has to prove it.
