# Progress

| Package                              | Status                               |
| ------------------------------------ | ------------------------------------ |
| 0 Project setup                      | In review                            |
| 1 Demo online                        | Next                                 |
| 2 Clean code with the same behaviour | Open                                 |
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
- `src/app.js` is still one large file without type checks. Package 2 divides it.
