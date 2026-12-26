# EGX Desk

A website that gives one private investor a daily view of the Egyptian stock market (EGX).

**This is a demo.** All companies, tickers, prices and news in this repository are invented. Nothing here is investment advice.

The demo is at <https://karimkadry16.github.io/egx-desk/>. It is updated after every merge into `main`.

## Use it on your computer

You need [Node.js](https://nodejs.org) 24 or newer.

| Command                                  | What it does                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------- |
| `npm install`                            | Installs the tools and switches on the privacy guard                              |
| `npx playwright install chromium webkit` | Installs the test browsers (once)                                                 |
| `npm run dev`                            | Opens the site for development                                                    |
| `npm run check`                          | Runs all checks                                                                   |
| `npm run test:reference`                 | Compares the calculations with the original mockup (only where `private/` exists) |

## Where things are

| Folder     | Content                                           |
| ---------- | ------------------------------------------------- |
| `src/`     | The page and its calculations                     |
| `demo/`    | Invented data, written by `scripts/make-demo.mjs` |
| `scripts/` | Demo data and the privacy guard                   |
| `tests/`   | Calculation, data, reference and browser tests    |
| `agent/`   | Rules for the later news and analyst agent        |
| `docs/`    | Progress and list of improvements                 |

## Privacy guard

This repository is public. Before every commit and push, `scripts/guard.mjs` looks for keys, personal data and anything copied from the private files, and stops if it finds something. Every pull request runs the basic part again.

## Licence

There is no licence for now. You may read the code, but you have no general right to reuse it. The font Cairo is included under the SIL Open Font License.
