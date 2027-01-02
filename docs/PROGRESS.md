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
- Figures can be read before a company is on the watchlist, to look at it first. They appear on "Check figures" like all others, need no price and no EODHD request, and are not offered under "Share figures". "Analyse stocks" says in one sentence what is missing for a company and how to get it.
- The tab "Check figures" (local mode only) shows each figure beside a picture of its place in the company's report. Only figures the owner marks as correct are used. An answer counts only for exactly the figure that was shown.
- Every figure has its document, page, period, date and currency. A figure found only in the press is shown as missing.
- The calculations use the last full year. Newer results are shown beside it for information.
- Earnings per share are used on the same basis for every company: after the part of the profit for employees and the board. If a report prints them before that part, the program deducts the printed amount. Such a figure is marked "calculated", and the printed one stays beside it.
- Equity is used on the same basis for every company: before the profit of the year is paid out. If a report has already deducted the payouts, the program adds the printed amount back. The calculated figure is marked as the one that is used, and the printed one stays beside it. Remarks about the equity, such as a reservation of the auditor, stand beside it on the stock page and in the summary table.
- If a company itself states its profit without a one-off item, the growth score uses that profit. The printed growth stays visible.
- A second P/E covers the last 12 months. It is added up from printed profits only, says its period and that it is before the part for employees and the board, and is never used for scores or the model value. If the periods do not make exactly 12 months, it is not shown.
- Interest received counts once. A report shows it either under investments (then it is added) or already inside the cash from operations (then it is not). The page of the report that proves it is linked on the page of the company.
- One definition of debt for every company: loans and bank credit. Lease obligations stand on their own line. A debt of 0 needs a page and a picture like every other figure.
- A report in another currency can carry the rates it prints itself. Pounds then stand beside the printed figures, only for information: the average rate for the period, the closing rate for one day. A figure without a printed rate gets a dash.
- A gain from selling fixed assets in the newer results: the profit without it, after 22.5% tax, and its growth stand beside the printed ones. It is marked as calculated and never used for a score or the model value.
- New shares after the last report stop P/E and model value however few they are, also before they are checked, until a yearly report includes them. The limit of 5% for other changes stays.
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

## Package 5, second part: three views by fixed rules (local mode only)

- **30 seconds** (News page and first page): index, the three largest price moves of the own companies, unread notices, and up to five headlines of today and yesterday (Cairo time). Without one: "No headline found in the last 2 days".
- **3 minutes:** each company with news of the last seven days: headlines, price move, and profit, earnings per share, dividend and P/E. Only figures the owner has confirmed; otherwise a dash with the reason. Companies without news stand together in one line.
- **All headlines:** every headline with the filters.
- Each view starts with its own content. A sentence below the buttons says what is shown and how much. After a click the page starts at the top.
- Order of headlines: own company in the headline, then market news; then more websites, then newer. One headline that names an own company only in the text follows at the end, if there are fewer than five others. A second headline about the same company is left out of the 30 seconds unless it brings in another company.
- A headline that is a list of active, rising or falling shares never counts as naming a company. It stands under "Also mentioned in", a closed list below the headlines of each company.
- A bank does not count if it is only named as the place where another company's dividend is paid.
- Short names in headlines can be entered for each company. They count only if the full name stands in the text and no company called alike is named in the headline. They are stored in `private/local/short-names.json`.
- Every headline and every price move shows its date. All texts are fixed sentences: no reason for a move, no effect on value, no prediction.

## Package 3, real gain in the own portfolio (local mode only)

- New page "My portfolio": several purchases for each company with date, shares and price, and received dividends. They are stored in `private/local/settings.json` under `trades`. An old entry stays as it was and counts as one purchase with "date missing".
- Price gain, gain with dividends and real gain for each purchase, each company and the whole portfolio. Formula: cost and dividends are multiplied by newest index / index of their month; real gain = worth today + dividends - cost.
- Consumer price index: free data of the International Monetary Fund (Egypt, all items), one request a day (also for the price pressure of the economic cycle). The request says nothing about the owner. Every month can be marked "Correct" or "Wrong"; a wrong month is not used.
- The page says up to which month inflation is included and names the missing months. Missing months are never estimated.
- Confirmed splits and free shares are applied to purchases before that day. While a split is not decided, no gain is shown.
- EGX Desk adds no fees itself: they are included if the entered price contains them. Tax is not included. The page says so.

## "Was it worth it?" on "My portfolio"

- Own purchases beside the same money on the same days in the index and in a bank deposit: gain, gain per year, gain after inflation. The result comes first, in one sentence.
- All four lines are about the same purchases. A purchase without an index value or a deposit rate is left out of all four and named. All purchases together then stand in a second table.
- The index has no dividends. So the gain without dividends is compared with the index, and the gain with dividends with the deposit.
- Index: closing value of the day, or of the last trading day up to five days before. Deposit: rate of the central bank valid on each day, 365 days, interest added at the end of the month. If a decision in between is missing, there is no figure.
- Per year: the one rate that fits to all payments and their days. Only if the money was invested for 365 days or longer on average.
- Older index values and deposit rates can be prepared in private files. They are used only after one click by the owner. No extra request.
- Purchases have an optional field for fees. Empty means: included in the price.
- Gold and silver are not part of it. The iPhone shows the result, but no prepared figures.

## Sales in "My portfolio"

- "Add a sale": company, date, shares, price, and all fees and taxes taken off. Stored in `settings.json` under `trades`, as `sell` of the company. Entries without sales stay as they were.
- The oldest shares count as sold first (`match` in `src/calc/real.ts`). A purchase without a date counts as the oldest. Confirmed splits and free shares are applied to purchases and sales.
- Open gains (shares still owned) and realised gains (sold shares) are two separate parts and are never added. The realised gain is received after fees minus paid, also with dividends and after inflation. It needs no price of today.
- More shares sold than owned on that day are refused, also when a purchase is changed or removed later.
- A dividend that arrives after everything was sold belongs to the shares sold last.

## Own gold and silver: ready-made pieces and dealer prices (every copy)

- Common bars and coins fill in kind, purity and grams. Weights and purity come from the mints; everything can still be entered by hand.
- A hint asks to check the purity if an entry says 24 karat but has the weight of a ducat, a sovereign or a Krugerrand. Nothing is changed.
- “What a dealer would pay” is a second line below the world price. Each price is typed in with its date and source. The difference is shown in money and percent, for each piece and in total.
- A price that is missing or older than 30 days is left out of both sums and named. Nothing is estimated and nothing is loaded from a dealer.
- It is as private as the entries themselves: not on the phone, in notices, in shared figures or in the ZIP. Tests fail otherwise. The demo uses an invented dealer.
- Handbook: part of the topic “My gold and silver”.

## Holidays of the exchange (private copies)

- Under "My prices": day, name and link to the announcement. That day then counts as no trading day: no request, no red bar. It can be removed again.
- Nothing is entered in advance. A day with stored prices, a Friday or a Saturday is refused.
- "What if?": the strategy meeting of the US Fed in October 2027 is marked, and the last meeting of the European Central Bank in 2027 is added.

## What if? (every copy)

- New page: eleven events (interest rates in Egypt and the USA, pound, oil, crises, inflation), and for the index, each company, gold and oil: expected up, down or unclear, how sure, and the range after 1, 5 and 20 trading days beside what is usual. No forecast, no advice, never one exact number.
- The rules are in `src/calc/what-if.ts`, the events in `src/calc/what-if-events.ts`. Studies decide the direction; the stored prices only make it surer or unclear. Each study says whether all of it or only its summary was read, and those that disagree are shown too.
- Under 10 cases the page never says more than "low", and the number of cases stands directly beside the result. A single case has no range.
- Events come from the stored prices, inflation and "Economic cycle". Changes of the US interest rate are entered by hand. The user confirms each new event; headlines are only marked by fixed words.
- Scorecard: each confirmed expectation is saved as it was, counted from the first close after saving, and checked after 20 trading days. Events that were refused or taken back stay counted in sight. It changes no rule.
- The Geopolitical Risk Index (CC BY) is a free file, loaded once a week without a key (`local/risk.ts`). No EODHD request is needed for this page.
- The iPhone only looks. In the demo everything is invented, also the studies. The real ones are in `src/calc/what-if-sources.ts`, which only the private copies use.

## Test signals (only the owner's Mac)

- New page "Test signals": "Check buying", "Check selling" or "Hold" from fixed rules. Every signal is called "Test, not proven". At the top stands the result of the test with past prices, which comes from a private file.
- Each condition has a tick, a cross or a question mark, and says what is missing. An unclear event counts as met, but is marked. A missing figure means "Hold". The rules are in `src/calc/signals.ts` and use the same limits as the rest of the program.
- A signal is calculated once, with the close of the third trading day after a confirmed event, and saved with its day, price and conditions. After 20 trading days it is compared with simply holding, after fees. Several signals of one share within 20 trading days count once.
- Review on 30 June 2027, or after 20 finished checks from at least 5 companies, whichever is later. Nothing changes by itself.
- Only the server on the Mac adds this part to its page. The iPhone, the copy for Windows, notices, shared figures and the demo never get it, and tests fail if they do.

## Technical check (every copy)

- Five facts for each company from the stored closing prices, adjusted for confirmed splits: trend against the average of 200 days (2%), nearest support and resistance (near: 3%), RSI of 14 days (70 and 30), volume of 5 days against the 60 days before, usual daily swing of 14 days. One simple sentence. Too few days: "not enough data".
- Test with the past for five simple rules: the trade is at the next close, the result 20 trading days later, after a fee that the owner can change (0.5% for each purchase and each sale). Only what was known on that day is used, with a test for it. Cases of the same share within the 20 days count once. Fewer than 30 cases prove nothing. The page also says on how many days each rule was true.
- Rules that buy are compared with the average change of the share over 20 trading days. Rules that sell are compared with keeping the share in exactly the same days.
- The page says: first the company figures, then this check, never the only reason. No forecast, no advice, no requests.

## Investment diary (demo and the owner's Mac)

- For each company: a date, why the share was bought, and what would make the owner sell. A change is a new note, and the older ones stay. A note is deleted only after a question.
- The own reason appears again beside the company when the price is at or below the lower limit (the existing signal), or when the newest checked profit is lower than one year before. A loss counts too. Missing figures: no reminder, and the page names what is missing.
- Stored in `private/local/settings.json`, so it is in the encrypted backup. Never on the iPhone, in notices, in "Share figures" or in the copy for another person; a test for each. The privacy guard refuses a commit with words of the diary.
- The demo has invented notes. What a visitor writes stays in the browser. No requests.

## Economic cycle

- A box on "Overview" and the page "Economic cycle": phase, latest growth, price pressure, certainty, the wave with "Today", growth by quarter, the reason, what speaks against it, questions to check for each phase, and sectors. No forecast, no advice, no language model.
- The rule is in `src/calc/cycle.ts` and gets its figures and limits from outside. Now = average growth of the last two quarters, before = the two before, usual = median of up to 20 earlier quarters (at least 8). Above or below usual, rising or falling, gives the phase. A change of less than 0.1 points keeps the phase of the quarter before. Close to both limits, missing or older than 7 months: "unclear".
- Price pressure is a separate line. High: inflation of 20% or more, or 8 points more than a year before. Raised: 10% or 3 points.
- Certainty is low close to a limit (0.3 points), with high price pressure, with missing figures, or if two figures speak against the phase.
- Recession: smaller than one year before, two quarters in a row.
- Private copies load the output of Egypt from the International Monetary Fund, one small request a week, no EODHD request. Newer growth rates, interest rate decisions and unemployment are entered by hand with their source. If entered and loaded growth differ by more than 0.3 points, they are not joined, and the page says so.
- Only on the owner's Mac: below each question the own figure ("2 of 3 companies"), with the companies that are not counted and the reason. Debt, dividend, share of one company, limits and signals use the rules that already exist. New are the cash reserve in months of expenses with an own target, and an own limit for one sector (40% at first, "my own limit, not an official one"). The code is `src/calc/cycle-own.ts` and `src/views/cycle-own.ts`. Nothing of it is sent to the iPhone, to the copy for Windows, to notices or to "Share figures", and the demo does not contain the code.
- A company that reports in another currency, or whose number of shares changed after its last report, still counts where figures of one report are compared: debt with equity, dividend with profit and free cash flow, profit with the year before (`Stock.inside`). The currency and the date stand beside the answer. Nothing of it is used beside a price: P/E, scores and model value stay empty. If a figure is missing, the page names it with the page of the report.
- Profit against inflation: growth of the profit, compared with the average of the Egyptian price index in the same months and one year before. A missing month is never estimated. Profits in another currency are left out and named.
- Profit in the checklist: the newest checked result against the same time one year before, in pounds, not adjusted for inflation.
- Reminders: a quarter that is missing for more than 100 days after its end, and an interest rate older than 60 days.
- Every new result is saved in `private/local/cycle.json` with date and version of the rule, never changed, and compared after two more quarters.
- The page says that the past uses figures corrected later, so the rule would have been worse at the time.
- The demo shows an invented country with invented figures, clearly marked.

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
- **If the own prices of Thursday are late:** two tries on the same Friday or Saturday without anything newer are enough. Then the newest prices that exist are used, each with its date. Requests stay free for loading the own prices once on the same day. On a Saturday the program tries four times: twice in the morning, twice in the evening.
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

## Handbook

- New page "Handbook" in every copy: contents, one page for each topic, search while typing, glossary. Without internet, without new libraries. 21 topics in the demo, 37 on the Mac, 32 in the Windows copy.
- The menu opens the topic about the first page at once, with all topics on the left. On a narrow screen "All topics" opens the list.
- Each copy shows only the topics whose pages it has. The public demo does not contain the private texts.
- A small "?" beside the title of each page and beside important parts opens the topic. "Back" returns to the same place, also with a form that is only half filled in.
- **Videos:** silent, with captions, in the topic itself. They load only after a click, and the steps in the text say the same. 27 videos. While something is explained, the pointer stands beside the caption and covers nothing.
- **Pictures:** 12 topics have one picture with a description instead. "Today's prices" (a table of TradingView) and the glossary have only text.
- **Made by a script** (`recording/`), only at GitHub: public code, invented companies, no internet. The script refuses to record on a computer with private files, and stops at any other company or outside address.
- **Every pull request plays all steps** (workflow "Videos"). A button that has gone stops it. If a page looks different, its video is recorded again and handed over as the file "videos", which belongs into `src/media/`. Try the steps here without recording: `node recording/record.ts check FOLDER`, after building `dist/` and `dist-test/`.
- **Only these files are accepted:** each video and picture must have the checksum written by the recording, at most 10 MB together. The demo contains no video of a private page. The Mac, the Windows copy and the iPhone get videos in parts, as Safari needs it.

## Gold, silver, oil, and today's prices

- New page "Gold, silver, oil" in every copy, also on the iPhone, and one line on the Overview: closing price in dollars, changes over a day, a month and a year, highest and lowest of 12 months, chart. Gold and silver also in euros and Egyptian pounds per gram, with the calculation. World prices only, no shop prices. The demo has invented ones.
- **EODHD** (`local/markets.ts`): gold, silver, dollars in pounds and Brent, one request a day each, never repeated on the same day. They wait while the shares, the index and Hidden gems need the requests, and enough stay free for all tries of the evening. A test runs nine days with 1, 8, 15 and 19 companies: never more than 20 requests a day, and the prices of the shares are exactly the same as without this page.
- **Tested on 1 January 2027: the free plan includes all four.** The first questions are asked on a Friday or Saturday, after the own prices and Hidden gems. What is not included gets a dash with the reason and is never asked for again.
- **Euro:** reference rates of the European Central Bank, without a key. Its terms allow free use if it is named as the source.
- **Brent, if EODHD has none:** the public table of the U.S. Energy Information Administration, without a key or account. It comes once a week.
- A price that moves by more than 20% in a day waits until the next day confirms it. An exchange rate more than five days older than the price is not used.
- **"Today, about 15 minutes delayed"** on the Overview of the private copies: a free TradingView table with EGX30 and the watchlist, only for viewing. It loads only after a click, because TradingView then sees the whole list. Not in the demo.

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

## Gold and silver in "My portfolio"

- Box "My gold" on the Overview beside "Portfolio", only if there are entries: fine grams, value with the day of the price, gain and gain after inflation for each currency, change of the gold price in dollars over a month and a year, and silver in one line. It uses `ownMetals`, the same calculation as this part. Pieces without a purchase price count in grams and value, not in the gain, and are named. "Hide amounts" hides grams and money and is remembered. Not on the iPhone, not in notices, not in "Share figures".
- A part of the page "My portfolio" for coins, bars and jewellery: kind, metal and purity, number of equal pieces, grams, date, total paid, and of this making charges and tax. Every purchase has its currency, euros or Egyptian pounds. Stored in `private/local/settings.json` under `metals`.
- "Value at world price" is grams × purity × world price. A dealer's price is not asked for. The page says that a dealer usually pays less.
- A piece with a purchase price is in the gain, also without a date. Only the gain after inflation needs the date. Both pages say how many pieces are missing there and why. A date is never estimated.
- Gains are in the currency of the purchase. A test shows that the gain in euros stays exactly the same when only the Egyptian pound moves.
- Real gain: purchases in euros use the harmonised consumer price index of Austria (Eurostat, dataset PRC_HICP_MINR, free reuse with the source named, no key), purchases in pounds that of Egypt. They are never mixed, and missing months are never estimated. The file is `private/local/cpi-austria.json`. The official change in a year from the same answer must fit to the index, otherwise nothing is taken over.
- The first Austrian figures are used only after the button "These figures are correct: use them".
- "Total in each currency": shares and purchases in pounds form one total, purchases in euros another one. Pounds and euros are never added or turned into each other, in no copy. What has no price is left out and named.
- The iPhone gets neither the entries nor the part of the page nor the Austrian index. A test compares what it receives with and without entries, letter by letter. Other tests cover the file for another person and the guard.
- The copy for another person starts empty and with Egyptian pounds, and asks Eurostat only after a purchase in euros.
- The public demo now has "My portfolio" too, with invented shares, invented gold in euros and invented price indexes. The simple table "Enter my holdings" stays; a number changed there replaces the single purchases of that company.

## Own companies first (private copies)

- "My own companies, or only watching" on the Watchlist: a company without shares counts as only watching by itself, and each one can be changed by hand. The choice is kept in the private settings. It is not in the demo and not sent to the iPhone.
- Order of loading: own companies, then the index, then the watched ones; in each group the oldest prices, then the most traded. Without any own company all count the same, as before.
- The program waits only until enough requests are left for the own companies and the index. Watched companies use what is left, and a day without requests for them is not a failure.
- A notice about a full-year report that is expected also says to look at the growth rate again, if there is one.

## Backup and start (private copies)

- Page "Backup and start": one encrypted file with the whole private folder, saved at a place of the user's choice. Chrome and Edge ask for the place, other browsers use the folder for downloads.
- Encryption: AES-256-GCM, key from the password with scrypt (N = 131072). Only what Node.js brings along, no library. The password is never stored. A backup is opened once more before it is handed over, and after saving where the browser allows it.
- Not in the file: the EODHD key (a test and a check at every backup), the access of the iPhone, hidden files, and folders named "reports" (large and public).
- Putting back: first only the contents are shown. What is replaced is kept in `local/backup/before-restore-…`. Newer files stay. Requests already used today stay counted. A page that was open before cannot save its old entries over the restored ones.
- The first page reminds after 30 days, or when there is no backup yet.
- Start at sign-in, off by default. Mac: one file in `~/Library/LaunchAgents` that opens `EGX Desk.command`. Windows: one file in the folder "Startup" that opens `EGX Desk.cmd`. Switching off deletes only this file.
- The iPhone does not get this page. The demo has no private data and no backup.

## Topics for the Handbook

The texts are now in the program: `src/handbook/`. They are kept only there, so that there are never two versions.

- `own.ts`: the private copies (Mac and Windows). `demo.ts`: the public demo. `both.ts`: topics for every copy. `words.ts`: the glossary for every copy. `words-own.ts`: words that only the private copies or only the Mac need, so the demo and the copy for Windows never explain a page they do not have.
- **Every new feature is added there in the same pull request:** what it shows, step by step, how to read it, what it does not say. Simple English, invented companies only: Amber Mills (XAAA) and Blue Quay (XBBB).
- A page without a topic, a topic without its page, or the name of a button that does not exist fails a test.
- A part of a page gets its own "?" with `data-help="topic"` at its heading.

## Later

Each of these gets its own plan first.

- **Three more videos for the Handbook** after the Windows test: "Start and key", and the two about the file with company figures.
