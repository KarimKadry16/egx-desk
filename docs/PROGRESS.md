# Progress

| Package                              | Status                                                       |
| ------------------------------------ | ------------------------------------------------------------ |
| 0 Project setup                      | Done                                                         |
| 1 Demo online                        | Done                                                         |
| 2 Clean code with the same behaviour | Done                                                         |
| 3 Data source                        | Local mode with prices done; first company figures in review |
| 4 Daily update                       | Open                                                         |
| 5 News and analyst agent             | Headlines and reading lengths in local mode done             |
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
- A free language model was tested with 20 articles and failed: wrong names, wrong amounts. Decision of the owner: no language model.

## Package 5, second part: three reading lengths by fixed rules (local mode only)

- **30 seconds** (News page and first page): index, the three largest price moves of the own companies, unread notices, and up to five headlines of today and yesterday (Cairo time). Without one: "No headline found in the last 2 days".
- **3 minutes:** the same, and each company with news of the last seven days: headlines, price move, and profit, earnings per share, dividend and P/E. Only figures the owner has confirmed; otherwise a dash with the reason.
- **Full article:** the same, and all headlines with the filters.
- Order of headlines: own company in the headline, then market news; then more websites, then newer. One headline that names an own company only in the text follows at the end, if there are fewer than five others. A second headline about the same company is left out of the 30 seconds unless it brings in another company.
- A headline that is a list of active, rising or falling shares never counts as naming a company. It stands under "Also mentioned in", a closed list below the headlines of each company.
- A bank does not count if it is only named as the place where another company's dividend is paid.
- Short names in headlines can be entered for each company. They count only if the full name stands in the text and no company called alike is named in the headline. They are stored in `private/local/short-names.json`.
- Every headline and every price move shows its date. All texts are fixed sentences: no reason for a move, no effect on value, no prediction.

## Package 3, real gain in the own portfolio (local mode only)

- New page "My portfolio": several purchases for each company with date, shares and price, and received dividends. They are stored in `private/local/settings.json` under `trades`. An old entry stays as it was and counts as one purchase with "date missing".
- Price gain, gain with dividends and real gain for each purchase, each company and the whole portfolio. Formula: cost and dividends are multiplied by newest index / index of their month; real gain = worth today + dividends - cost.
- Consumer price index: free data of the International Monetary Fund (Egypt, all items), one request a day, only after purchases were entered. The request says nothing about the owner. Every month can be marked "Correct" or "Wrong"; a wrong month is not used.
- The page says up to which month inflation is included and names the missing months. Missing months are never estimated.
- Confirmed splits and free shares are applied to purchases before that day. While a split is not decided, no gain is shown.
- Not included: fees, tax and sales. The page says so.

## iPhone at home (local mode on a Mac only)

- New page "iPhone at home", off by default. While it is on, a line on every page of the Mac says so, with the time of the last access. If the Mac is not at home, it says that the access is closed and why.
- `local/iphone.ts` is a second, separate server on port 4181. It answers only on the Mac's address in the home network, only to devices in that network, and only while the router has the hardware address stored when it was switched on. This is checked every ten seconds and before each answer after a pause. The page on the Mac itself stays on `localhost`, as before.
- **Looking only:** this server knows no change at all. It accepts signing in and out, and reading. Buttons and forms are hidden on the iPhone.
- **Certificate** (`local/certificate.ts`): the signing key exists only in memory while the certificate is made, and is never stored. The certificate also names the one address it is valid for, marked as mandatory, and excludes IP addresses. It is valid for 800 days. The server's own key stays in `private/local/iphone/`.
- **Password:** at least 12 characters, stored only as a fingerprint. Five wrong passwords cause a pause of 15 minutes, doubled each time. Signed out after 30 days, after a new password and after switching off.
- On small screens the table of "My portfolio" and the figures in the watchlist are cards, and the other tables of these two pages fit without scrolling sideways. Only in local mode; the public demo is unchanged.
- Tested with Chromium and WebKit, the engine of Safari, on the Mac. Not tested: a real iPhone, and an access from outside the home. A router address can be imitated; then the password and the certificate still protect.

## Hidden gems (local mode only)

- New page "Hidden gems": companies outside the watchlist, sorted by fixed rules into six groups. Each rule shows its result with the figures and the limit. No language model, no advice to buy or sell, no model value.
- **Rules** (`local/gems.ts`), approved by the owner: a profit in each of the last five years; the newest profit higher than five years ago after inflation; return on equity at least 20% on average and 15% in the weakest year; loans at most half of the equity; free cash flow positive in four of five years and at least 70% of the profits; one-off gains at most half of the profit before tax; no reservation of the auditor; trading of at least EGP 1 million on a typical day; a price of at most 10 times profit and 10 times free cash flow. All limits can be changed on the page and set back.
- **Groups:** meets all rules, possible, price too high, misses only one rule, figures missing, does not meet. A company "meets all rules" only after every page of its reports was checked by the owner. A missing year or a year that cannot be compared means "Figures missing", also if one rule is missed.
- **Checking:** one click for each page of a report, with all used figures framed in the picture. A figure called wrong or uncertain is not used. The program compares the printed with the used figures by itself.
- **Prices** only on Friday and Saturday, by a button, after the owner's own prices, one request for each company that is still in question. A price jump after the day of the number of shares stops the price.
- Figures are read from the companies' own reports outside the program and stored in `private/local/gems.json`. Limits, checks and the history of the groups are saved on the computer too. Without this file the page does not appear. The iPhone shows it for looking only.
- Tested with invented companies, one for each group. Not tested with real prices before the first Friday.

## A copy for another person on Windows, first part

- **ZIP:** `scripts/windows-package.mjs` puts together the program, the finished page, the official Node.js and the guide. It runs only on GitHub and takes only files that Git knows. The checksum of Node.js must fit the published list and the one in `windows/node.json`; its signature is checked too.
- **What may be in the ZIP** is a fixed list (`scripts/package-rules.mjs`). The finished ZIP is unpacked again and compared with it and with the public code. On GitHub invented private files lie beside the program during the build, and nothing of them may get in.
- **Start** (`local/windows.ts`): no installation. The data of this person is in `%LOCALAPPDATA%\EGX Desk`, outside the program folder, so an update cannot delete it.
- **Page "Start and key"**, only in this copy: enter, replace or remove the key; add companies by name; load the first prices; version number. The key goes into one file, is sent only to EODHD and never back to the page.
- **Updates by hand.** Once a day the program asks GitHub for the number of the newest version. It loads and installs nothing by itself.
- **Not in this copy:** Mac notifications, "iPhone at home", "Hidden gems".
- The copy on the Mac is started as before and does not have the new page. Both share `local/run.ts`.
- **Guide:** `windows/guide.html` becomes a PDF in the ZIP. Its pictures are taken from invented companies on each build.
- **Publishing** is a separate workflow that only the owner can start by hand, on `main`. It builds and tests again, and shows the checksum on the download page. An existing version is never replaced.
- **File with company figures**, second part:
  - On the Mac, the page "Share figures": choose companies, read the whole file, save it in `private/share/`. Only companies whose figures are all marked "Correct" can be chosen, and only what was shown is saved.
  - `local/shared.ts` holds the fixed list of fields. Number of shares owned, purchases, dividends received, gains, key, prices, settings, growth rates, opinions of analysts and Hidden gems have no field, so they cannot get in. A test stores something of each kind and searches the file for it.
  - In the other copy, the page "Company figures": open a file, see every figure with its source, enter own growth rates. It says "Checked by the sender, not by you".
  - A file is taken completely or not at all: checksum, known fields only, right kind of each value, parts that fit together. Its figures are stored in a file of their own (`shared.json`), so own entries cannot be overwritten. The checksum finds damage and simple changes. It cannot prove who made the file.
  - The guard, `.gitignore` and the check of the ZIP stop such a file.
- Tested on Windows at GitHub from the unpacked ZIP: first start, wrong and right key, prices, all pages, folder names with Arabic letters, an update. Not tested: a real Windows computer with its warnings.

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

## Topics for the Handbook

The Handbook is not built yet. This list collects its content. Every new feature is added here in the same pull request. Simple English, invented companies only: Amber Mills (XAAA) and Blue Quay (XBBB). All amounts are invented.

"Local" means: only in the private version on the own computer, not in the public demo.

### 1. Start and first page

- **What it shows:** the index, new notices, the state of the prices, the largest price moves, the most important headlines, the portfolio and a chart of the index.
- **Step by step:** 1. Open "EGX Desk.command". 2. Keep the small black window open, because closing it stops the program. 3. Read the first page from top to bottom. 4. Click a company for its own page.
- **How to read it:** look at the dates first. The index and the companies can be from different days; the page then says so.
- **What it does not say:** why a price moved, or what will happen next.

### 2. Automatic loading, the red bar and the free requests (local)

- **What it shows:** the panel "My prices" says up to which day prices are stored, how many of the 20 free requests are used, and when the next try is.
- **Step by step:** 1. Leave the program running in the evening. It looks for new prices by itself, from 18:00 Cairo time on. 2. If something is missing, press "Load new prices". 3. If the page says that no requests are left, wait until the time shown. 4. "Switch automatic loading off" stops it.
- **How to read it:** the red bar "Old prices" means that newer prices should exist, but are not stored. It gives the day of your prices and the reason: loading has stopped, the prices are late, or the exchange was closed. One request loads one company or the index. The count starts again at midnight in Greenwich, which is at night in Cairo.
- **What it does not say:** a red bar does not mean that the stored prices are wrong. They are only from an earlier day.

### 3. Two prices on one page (local)

- **What it shows:** the closing price, used for all calculations, and a chart from TradingView, about 15 minutes delayed, only for viewing.
- **Step by step:** 1. Use the closing price with its date for every comparison. 2. Use the chart only to see the day.
- **How to read it:** the official Egyptian closing price is an average price. It can differ from the last trade in a broker app, above all for shares that trade little.
- **What it does not say:** neither price promises that you can buy or sell at it.

### 4. The box "New" and Mac notifications (local)

- **What it shows:** large price moves, changed signals, old figures and reports that should come soon.
- **Step by step:** 1. Read the box at the top of the first page. 2. Press "Mark all as read"; the notices stay under "Earlier notices". 3. Open "Choose what I am told" to choose the kinds and the size of a move. 4. Press "Show a test notification". 5. If nothing appears, open System Settings, Notifications, "Script Editor", and allow notifications. The Mac shows them under this name, because the program uses this part of the Mac to send them. Also check that no Focus is on.
- **How to read it:** each notice appears once and has a date. A changed signal says whether the price or your own limits were the reason.
- **What it does not say:** a notice is no advice to buy or sell. A date for a report is only expected, from last year's date. A notification never contains holdings or amounts.

### 5. News in three lengths (local)

- **What it shows:** At the top it says which length is chosen. All lengths begin with "The most important first". _30 seconds:_ index, three largest price moves, new notices, up to five headlines of today and yesterday. _3 minutes:_ also each company with news in the last seven days and its confirmed figures. _Full article:_ also all headlines, with filters.
- **Step by step:** 1. Choose a length. 2. Read headline, date and source. 3. Click the source to read the article there. 4. "Look for news now" looks again. 5. To correct a company name, open "Sources and names", change the names, also in Arabic, and separate them with commas. 6. If headlines use only a part of a name, open "Short names in headlines" and enter it. Enter other companies that are called alike with their full names. Example: short name "Amber" for Amber Mills, other company "Amber Shipping".
- **How to read it:** headlines come from the free news feeds of the websites named beside them. First come headlines that name your company, then market news. At most one article that names your company only in the text follows, if there is room. In "3 minutes", such articles are in the closed list "Also mentioned in" below each company: they may be mainly about another company, or only a list of active shares.
  "News collected only since" with a date means that the program has not yet read all of the last seven days. At the first start this takes about two minutes.
- **What it does not say:** "No headline found" does not mean "nothing happened". Some websites give the program only the beginning of an article, so a company named further down is not found. A source may have failed, may use another name, or may not report it. The program does not check the articles. A price move beside a headline does not mean that the news caused it.

### 6. Watchlist and analysing a stock

- **What it shows:** one page for each company: price, figures, scores, model value, dividend, levels and the main risk.
- **Step by step:** 1. Add a ticker, for example XAAA, on "Watchlist". 2. Click the company. 3. Choose 30 seconds, 3 minutes or the full length. 4. For a company without data, enter figures yourself.
- **How to read it:** a dash means that a figure is missing, with the reason beside it. P/E is the price divided by the earnings per share: a P/E of 8 means that you pay eight years of today's earnings.
- **What it does not say:** a low P/E alone does not make a share cheap. Earnings can fall or contain a one-off gain.

### 7. Check figures (local)

- **What it shows:** each figure from a company report beside a picture of its place in the report.
- **Step by step:** 1. Compare the figure with the marked place. 2. Check the unit and the period. 3. Press "Correct", "Wrong" or "Not sure".
- **How to read it:** only figures marked "Correct" are used. If a figure changes later, it has to be checked again.
- **What it does not say:** "Correct" means that the figure was copied correctly, not that the report is right or the company is good.

### 8. A changed financial year (local)

- **What it shows:** a warning when a company moves the end of its year.
- **Step by step:** 1. Read the period beside each figure. 2. Read the warning "Old figures". 3. Wait for the first full new year; a notice tells you when it is expected.
- **How to read it:** example: Amber Mills ended its year in June and now ends it in December. In between there is a period of only six months. It is never used as a year, because half a year of profit would make the P/E look twice as high. The last full year stays in use and is marked as old.
- **What it does not say:** how the business did since then. For that, look at the newer results and the last 12 months, which are only for information.

### 9. Splits and free shares (local)

- **What it shows:** a question when a price jumps or a split is reported.
- **Step by step:** 1. Read the question under "My prices". 2. Check the announcement of the company. 3. Answer whether it was a real split.
- **How to read it:** at a split of 2 for 1 you have twice as many shares at half the price. Your wealth is the same. After your answer, older prices are adjusted.
- **What it does not say:** until you decide, there are no levels, no price move and no gain for this company. A merger is not a split.

### 10. Model value and my signal

- **What it shows:** an estimate of what a share is worth under your assumptions, and whether the price is below, between or above your limits.
- **Step by step:** 1. Open a company. 2. Read the starting figure, the growth rate and its reason. 3. Look at the table with lower and higher growth. 4. Change your limits with the sliders if you want.
- **How to read it:** example: model value EGP 100, limits 25% below and above. At a price of EGP 75 or less the signal is "At or below my lower limit", at EGP 125 or more "At or above my upper limit", else "Between my limits". "Uncertain" means that older and newer figures lead to different signals. Banks have their own formula.
- **What it does not say:** the model value is not a price target. A small change of growth can change it a lot. The signal only compares two numbers and is no advice.

### 11. Opinions of analysts

- **What it shows:** published ratings and price targets with house, date and link.
- **Step by step (local):** 1. Open "Check figures". 2. Open the link and compare. 3. Mark the opinion "Correct". Then it appears on the page of the company.
- **How to read it:** look at the date. Opinions older than three months are marked "Old". A target from before a split is marked or adjusted.
- **What it does not say:** they are opinions, not facts. They never change the model value, the scores or your signal. "No opinion found" is neither good nor bad.

### 12. Support and resistance

- **What it shows:** prices where the share has turned before, and levels for the next trading day.
- **Step by step:** 1. Open a company. 2. Read the nearest support below and the nearest resistance above. 3. See how many days touched the level.
- **How to read it:** support is a price where falls have stopped, resistance a price where rises have stopped. More touches make a level more noticeable. If a share trades little, levels are less reliable.
- **What it does not say:** what the company is worth, or that a level will hold. Levels often break after news.

### 13. Summary table and scores

- **What it shows:** all companies in one table: scores, signals, opinions, levels, value and dividend.
- **Step by step:** 1. Read the total score. 2. Look at the five parts: value, growth, quality, safety and capital return. 3. Open the company behind an unusual number.
- **How to read it:** scores run from 0 to 100. The total is the average of the known parts and needs at least three of them. A star means that only three were known.
- **What it does not say:** a high score is no advice to buy. It is a sorting aid with simple formulas.

### 14. Growth and income

- **What it shows:** companies in groups: growth, income, both, or not divided.
- **Step by step:** 1. Set the two lines with the sliders. 2. Read the chart: growth in one direction, dividend yield in the other. 3. Read the lists and the warnings.
- **How to read it:** growth means that the return should come mainly from rising profits, income mainly from dividends. "Leans to" means that a company is below both lines but closer to one.
- **What it does not say:** the yield uses the last dividend, not the next one. In the local version the growth rate is your approved assumption, not a forecast of the company.

### 15. Compare my stocks (local) and Find stocks (demo)

- **What it shows:** which companies meet your filters for P/E, return on equity, dividend yield and debt.
- **Step by step:** 1. Move the sliders. 2. Read "Filters met". 3. Look at each tick, cross and dash.
- **How to read it:** "3 of 3 known" means that one figure is missing and three filters are met. A dash counts neither for nor against a company.
- **What it does not say:** meeting more filters does not make a share a good investment. The debt of banks cannot be compared.

### 16. Portfolio planner

- **What it shows:** how an amount could be divided, and three examples of its value after one year beside a bank deposit.
- **Step by step:** 1. Enter the amount and the mix of growth and income. 2. Set your rules. 3. Tick companies yourself or press "Fill with the top matches". 4. Change the share of each company. 5. Read the warnings, then the three cases.
- **How to read it:** weak: no growth, falling price, half the dividend. Middle: half of the growth. Strong: the full growth, counted up to 40%. Only whole shares are counted; the rest stays in cash. If cash is left, a second value shows the result with interest on it (local).
- **What it does not say:** the cases are examples, not limits; a loss can be larger than in the weak case. Fees, tax and changes of the pound are not included. The planner buys nothing.

### 17. Inflation and "In today's money" (local)

- **What it shows:** what a later amount could buy at today's prices, and which growth rates are below inflation.
- **Step by step:** 1. Open "Portfolio planner" and read "In today's money" under each case. 2. Once a month, look up the new annual urban inflation of CAPMAS. 3. Enter the figure, its month and its source under "Worth in today's money". The page reminds you when the figure is older than two months.
- **How to read it:** example with 10% inflation: EGP 1,000 become EGP 1,080. That looks like a gain of 8%. But what cost EGP 1,000 now costs EGP 1,100. In today's money you have about EGP 982. So a gain below inflation is a loss in buying power. "Below inflation" beside a growth rate means the same for a company: its profit grows in pounds, but buys less each year.
- **What it does not say:** the figure is past inflation, not a forecast. It changes no model value and no signal.

### 18. My portfolio (local)

- **What it shows:** for each purchase, each company and all together: price gain, gain with dividends, and real gain after inflation.
- **Step by step:** 1. Under "Add a purchase", enter company, date, number of shares and price as they were on that day. 2. Under "Add a dividend", enter the whole amount you received and the date. 3. If you sold shares, lower the number of that purchase. 4. Under "Price index to check", compare "in a year" of each month with the annual urban inflation of CAPMAS for the same month. 5. Press "Correct" or "Wrong". A difference of 0.1 comes from rounding.
- **How to read it:** example: 100 shares of Blue Quay for EGP 1,000, worth EGP 1,250 today. The price gain is 25%. You received a dividend of EGP 50 just now, so the gain with dividends is 30%. Prices rose by 20% since the purchase, so the EGP 1,000 you paid are EGP 1,200 in today's money. The dividend is already in today's money, because it was received just now, and needs no adjustment. (1,250 + 50) / 1,200 is 1.083, so the real gain is only about 8%. An older dividend would also be turned into today's money. "Date missing" means that the program cannot know how much inflation to count, so it shows no real gain for that purchase.
- **What it does not say:** the newest months of inflation are missing, because the price index is published some weeks later. They are never estimated. Until they arrive, the real gain looks a little too high. Fees, tax and sales are not included, and gains are not per year.

### 19. Privacy and the public demo

- **What it shows:** a green bar "Private: real data, only on this computer", or "Demo data" on the public website.
- **Step by step:** 1. Look at the bar at the top. 2. Enter holdings only in your own version. 3. Never send anybody the folder "private" or the file ".env".
- **How to read it:** the demo has the same design, but invented companies and figures.
- **What it does not say:** nothing in the demo is about a real company.

### 20. When something does not work (local)

- **What it shows:** the most common problems and what to do. Your data is safe in all these cases, because it stays in the files on your computer.
- **Step by step, by problem:**
  - **The page does not open.** Double-click "EGX Desk.command" in the folder and wait until the small window says "EGX Desk is running". The page then opens by itself. If the window says that Node.js is missing, install it from the address shown.
  - **The small black window was closed.** The program has stopped. Open "EGX Desk.command" again, then reload the page. While it is closed, no prices, news or notifications arrive. The same is true while the Mac sleeps.
  - **"Your last change is not saved yet."** The program is not running or was restarted. Open it if needed, reload the page and check your last entry.
  - **"Please restart EGX Desk".** The page and the program are from different versions, or the page could not be shown. Close the small window, open EGX Desk again, then reload the page.
  - **The red bar "Old prices".** Read the reason in the bar and under "My prices". Late prices: wait for the next try. No key or no free requests left: follow the text there. On a holiday of the exchange nothing is wrong.
  - **No internet.** Stored prices and figures still work. The program tries again by itself when the connection is back. The TradingView chart stays empty until then.
  - **No notification.** Press "Show a test notification" in the box "New". If nothing appears, open System Settings, Notifications, "Script Editor", and allow notifications. Check that no Focus is on, and that "Mac notification after automatic loading" is ticked. A real notification comes only if automatic loading found something new.
  - **Start at login.** Open System Settings, General, "Login Items & Extensions". Under "Open at Login" press "+" and choose "EGX Desk.command" in the folder. From then on, the small window and the page open after every login.
  - **Switch start at login off again.** Go to the same place, choose "EGX Desk.command" and press "−". This removes only the automatic start, not the program and not your data.
- **How to read it:** if a message names a next try, you can simply wait. If it names no next try, follow its text.
- **What it does not say:** if a problem comes back after a restart, note the exact words of the message. Do not delete files in the folder "private" to repair something.

### 21. iPhone at home (local, only on a Mac)

- **What it shows:** the same pages on your iPhone, in your own Wi-Fi, only for looking.
- **Step by step:** 1. On the Mac open "iPhone at home", choose a password with at least 12 characters and press "Switch on". 2. If the Mac asks whether incoming connections are allowed, allow them. 3. Click "Save the certificate on this Mac" and send the file to the iPhone with AirDrop. 4. iPhone: Settings, General, VPN & Device Management, install the certificate. 5. iPhone: Settings, General, About, Certificate Trust Settings, switch it on. 6. Open the address in Safari and enter the password. 7. Tap Share, "Add to Home Screen". The icon asks for the password once more.
- **How to read it:** the line on top of the Mac page says that it is on, and when an iPhone was last here. "Closed" means that the Mac is not in your home network.
- **If the page does not load:** is the Mac awake and the program running? Are both in the same Wi-Fi? Is a VPN on? To keep the Mac awake, look in System Settings, Battery, Options (on a desktop Mac: Energy) for "Prevent automatic sleeping on power adapter when the display is off". It helps only with the power adapter connected and the lid open, and uses a little more electricity.
- **What it does not say:** the iPhone cannot change anything. Whoever holds your unlocked iPhone can see your holdings.

### 22. Hidden gems (local)

- **What it shows:** companies outside your watchlist, sorted by strict rules about profit, debt, cash, auditor and price. Each company shows which rules it meets and misses.
- **Step by step:** 1. Open "Hidden gems" and read the groups from the top. 2. Open "All rules and figures" of a company. 3. Open "Check the figures" and compare every framed figure with the list above the picture. 4. Press "Correct" only if all figures of the page are right. 5. On Friday or Saturday press "Load prices", after your own prices are complete.
- **How to read it:** "Misses only one rule" names the rule. "Figures missing" means that nothing can be decided. The earnings yield is the profit divided by the price: Amber Mills costs EGP 40 and earns EGP 8 a share, so it is 20%. Compare it with the interest for a deposit beside it.
- **Change the limits:** under "Change the limits". "What changed" shows when a company moved to another group, and why.
- **What it does not say:** good companies without complete reports on their own website are missing. The figures describe the past. Whether the managers are good, and whether people will still need the products, no rule can tell. It is not advice to buy or sell.

### 23. EGX Desk on Windows for another person (local)

- **What it shows:** how somebody else uses EGX Desk on an own Windows computer, with an own free key, own companies and own purchases.
- **Step by step:** 1. Right-click the ZIP file, "Properties", tick "Unblock". 2. Right-click it again, "Extract All". 3. Open "EGX Desk" in the new folder. 4. Paste your own key on "Start and key". 5. Add companies and press "Load prices".
- **How to read it:** a dash means that checked company figures are missing. The version number is under the menu. When a new version is ready, it is shown there.
- **Safety:** the key is only for its owner. Prices must not be passed on, also not as a picture. The protection of Windows is never switched off. If a warning comes again after "Unblock": stop and ask.
- **What it does not say:** nothing of the person who gives EGX Desk away is in the copy, and nobody else can see what is entered.

### 24. A file with company figures (local)

- **What it shows:** the owner can give checked figures from company reports to another person.
- **Step by step, on the Mac:** 1. Open "Share figures". 2. Tick the companies. 3. Press "Show the contents" and read them. 4. Press "Save the file". 5. Take the file from "private", "share" and give it to the other person yourself.
- **Step by step, for the other person:** 1. Open "Company figures". 2. Choose the file and press "Use these figures". 3. Press "Check for splits" on the overview. 4. Enter an own growth rate for each company.
- **How to read it:** "Checked by the sender, not by you" means that another person compared the figures with the reports. Each figure links to its report.
- **What it does not contain:** anything about the owner's shares, purchases, gains, key, prices, settings, growth rates, opinions of analysts or Hidden gems.

### 25. Glossary

- **What it shows:** the most important words in one or two simple sentences.
- **Step by step:** 1. Look up the word. 2. Read the example. All companies and amounts are invented.
- **The words:**
  - **P/E:** the price of a share divided by the earnings per share. Amber Mills costs EGP 40 and earns EGP 5 a share, so the P/E is 8.
  - **Earnings per share:** the profit of one year divided by the number of shares. A profit of EGP 5 million and 1 million shares give EGP 5 a share.
  - **Dividend yield:** the dividend of one year as a part of the price. A dividend of EGP 2 at a price of EGP 40 is a yield of 5%.
  - **Free cash flow:** the money that the business brought in, minus what it spent on machines and buildings. EGP 6 million came in and EGP 2 million were spent, so EGP 4 million are free.
  - **Return on equity:** the profit of one year as a part of the equity. A profit of EGP 5 million on equity of EGP 25 million is 20%.
  - **Equity:** what would be left for the owners if the company paid all its debts, by the figures in its report. Blue Quay has EGP 60 million and owes EGP 35 million, so its equity is EGP 25 million.
  - **Split:** one share becomes several, and the price falls in step. 100 shares at EGP 40 become 200 shares at EGP 20. You own as much as before.
  - **Free shares:** the company gives new shares to its owners without payment, usually from its reserves. The price normally falls in step, so you are not richer. With one free share for four, 100 shares become 125.
  - **Support:** a price at which falls have stopped before. It can break.
  - **Resistance:** a price at which rises have stopped before. It can break too.
  - **Inflation:** how much prices rose, usually within a year. At 10%, what cost EGP 100 now costs EGP 110.
  - **Real gain:** the gain after inflation. If EGP 100 become EGP 121 while prices rise by 10%, the real gain is 10%, because 121 / 1.10 is 110.
- **How to read it:** every other topic uses the words in this meaning.
- **What it does not say:** no single figure shows whether a share is a good investment.

## Later

Each of these gets its own plan first.

- **"Handbook"**, a new tab in the public demo and in local mode, after the local version and the company figures:
  - A list of contents on the left and one card per topic, with a short introduction, numbered steps, a short video and a "Remember" box. It must also work well on a phone.
  - Chapters: EGX Desk in 2 minutes; reading the overview; analysing a stock; support and resistance; watchlist; growth or income; finding stocks; portfolio planner; summary table and scores; entering holdings; loading real prices (also why the page shows two prices: the closing price used for all calculations, and TradingView's delayed price only for viewing; the official Egyptian close is an average price and can differ from the last trade in a broker app, especially for shares that trade little); warnings and missing figures; questions and word list.
  - Videos of 20 to 40 seconds, silent, with captions, recorded automatically with Playwright and only with the invented demo data. Small files that load only on click and play in Safari and Chrome. One command records them all again.
  - Simple English for beginners. Every financial term is explained, with what each figure cannot tell. No advice to buy or sell. Everything free.
