# Improvements

## Fixed

| Package | Level  | Finding                                                                                                                                               | Test                                |
| ------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 0       | High   | The privacy guard skipped numbers that directly follow a comma or a minus sign                                                                        | `guard.test.ts`                     |
| 0       | High   | The first commit showed a private email address. The commit was replaced, and the guard now checks every commit address                               | `guard.mjs --history`               |
| 0       | Medium | The planner page stayed empty if a saved company had left the list                                                                                    | `site.spec.ts`                      |
| 0       | Medium | Wide tables could not be scrolled with the keyboard                                                                                                   | `site.spec.ts`, accessibility check |
| 0       | Medium | On small screens the current tab could be out of sight in the menu                                                                                    | `site.spec.ts`                      |
| 0       | Low    | The demo notice took two lines on small phones                                                                                                        | `site.spec.ts`                      |
| 0       | Low    | The font was loaded from Google at every visit. It is now part of the site, and outside content is blocked                                            | `site.spec.ts`                      |
| 5       | Medium | The new table of TradingView had a white background with pale names on the dark page                                                                  | Seen with the real table            |
| 5       | Medium | "Fees are not included" was wrong for a purchase price that already contains them                                                                     | `handbook.test.ts`                  |
| 5       | Low    | The first date below a long chart was cut off                                                                                                         | Seen in the pictures                |
| 5       | Medium | A form that was only half filled in would have been empty after a look into the Handbook                                                              | `site.spec.ts`, `handbook.spec.ts`  |
| 5       | Low    | The list of topics said that the Windows copy has no opinions of analysts. They can be entered there by hand, so it has this topic with its own steps | `handbook.test.ts`                  |

| 0 | High | The hook that starts the guard before each commit was not switched on after setup. Noticed by the owner's question before the first commit. The guard now stops if the hook is off | `guard-run.test.ts` |
| 1 | Low | One demo sentence matched the mockup once the page was built. Reworded; the finished page is now compared too | `guard.mjs --dist` |
| 1 | High | The first fire drill showed that the last good version was not put back: GitHub refused the request of the restore script. The script is gone; the official publishing action does it now | `publish.test.ts`, fire drill |
| 1 | Medium | The corrected restore step was proven by the second fire drill | Fire drill, 26 December 2026 |
| 2 | Medium | The privacy guard did not know the private watchlist and did not read commit messages before a commit | `guard.test.ts`, `guard-run.test.ts` |
| 2 | High | Texts from data files were inserted as HTML. Every inserted text is now escaped automatically, and links open only https addresses | `pages.test.ts`, `site.spec.ts` |
| 2 | Medium | Fewer than six trading days stopped the page. It now shows a dash and the reason | `pages.test.ts` |
| 2 | Medium | The program had no type checks. It is divided into parts, all of them checked | Type check |
| 2 | Medium | The price chart assumed the year 2026 for dates without a year. The year now comes from the date of the data | `pages.test.ts` |
| 2 | Medium | Damaged entries in the browser could stop the page. They are replaced by the defaults | `pages.test.ts` |
| 2 | Medium | A share whose price did not move would have given an empty price chart | `pages.test.ts` |
| 3 | High | The price provider shows a running value for the current day and repeats the index on holidays. Both are ignored | `local.test.ts` |
| 3 | High | The TradingView chart covered the text below it, and then lost its height. It now has its own box | `local.spec.ts` |
| 3 | Medium | A company without trading for days would have kept the others from loading | `local.test.ts` |
| 3 | Medium | With more than 24 trading days the dates below the price chart would have overlapped | Screenshots |
| 3 | Medium | The privacy guard did not know the locally stored prices, and the publishing check did not know local mode | `guard.test.ts`, `publish.test.ts` |
| 3 | Low | Texts such as "sample holdings" are replaced in local mode, and its page allows the TradingView chart | `local.spec.ts` |
| 3 | High | Safari can delete holdings, purchase prices and settings saved in the browser. Local mode keeps them in a file with daily copies | `figures.test.ts`, `figures.spec.ts` |
| 3 | High | Figures from before a split would not have fitted today's price, and the split would have stopped the valuation | `figures.test.ts` |
| 3 | Medium | The privacy guard did not know the holdings and report figures of local mode | `guard.test.ts` |
| 3 | Medium | Wide tables opened later, and pictures of reports, could not be scrolled with the keyboard | `figures.spec.ts` |
| 3 | High | A test build replaced the page of the running dashboard, which then stayed empty. Found by the owner. Tests have their own folder and ports, the running program keeps its page in memory, and a page that does not fit says "Please restart EGX Desk" | `local.test.ts`, `local.spec.ts` |
| 3 | Medium | A one-off gain made P/E and profit easy to misread, and old yearly figures were not marked. Both now have a visible note | `figures.test.ts`, `figures.spec.ts` |
| 3 | High | Earnings per share of some companies were before the part for employees and the board, of others after it, so P/E and scores could not be compared | `figures.test.ts`, `figures.spec.ts` |
| 3 | Medium | A one-off gain that the company itself states still raised the growth score | `figures.test.ts` |
| 3 | Medium | A rounding difference between dividend and earnings gave a warning and cost 30 points in the capital return score | `figures.test.ts` |
| 3 | Low | A negative figure of a report was shown without its minus sign | `figures.test.ts` |
| 3 | Low | A public test contained a figure from a real report. Replaced by an invented one | Search by hand |
| 3 | Medium | A report that had already deducted the payouts from the equity made return on equity and the quality score look too good beside other companies | `figures.test.ts` |
| 3 | Medium | On a phone the third column of the new table with model values was cut off | `figures.spec.ts` |
| 3 | Medium | An old full year alone could still give a clear signal although newer results were very different | `figures.test.ts` |
| 3 | Low | The summary table said that growth rates are missing although they were approved | `figures.spec.ts` |
| 3 | Medium | Free cash flow had two meanings on one page: with and without the interest received | `figures.test.ts` |
| 3 | Medium | Without confirmed investments the dividend was called "not covered after investment" | `figures.test.ts` |
| 3 | Low | The text said that growth slows to the long-term rate, also when it rises | `figures.test.ts` |
| 5 | Medium | Daily lists of currency prices name many banks and filled the news of a bank | `news.test.ts` |
| 5 | Medium | The news page offered three reading lengths although headlines have none | `local.spec.ts` |
| 5 | Low | The date of a headline was shown twice in one line | `news.test.ts` |
| 5 | Low | On the first page the reading buttons changed nothing with real data. The first page now always shows the 30 seconds | `briefing.test.ts` |
| 5 | Medium | A headline about another company stood under an own company that is only named in the text. The page now says so | `briefing.test.ts` |
| 5 | Low | The same treasury auction appeared twice from two websites | `news.test.ts` |
| 5 | High | The page said that there was no headline in seven days, but it knew only the newest page of each feed since the first start. Older pages are read now, and an incomplete week is named | `news.test.ts`, `briefing.test.ts` |
| 5 | Medium | Companies named further down in a full text were not found | `news.test.ts` |
| 5 | Medium | Two feed pages with the same oldest time, or an article in two sections, could end the reading too early | `news.test.ts` |
| 5 | Low | Double headlines that were already stored stayed double | `news.test.ts` |
| 5 | Open | Al Borsa and Hapi Journal give only the beginning of an article. Finding companies further down would need opening each article; the owner decides | – |
| 5 | Medium | A bank stood under news of another company because the dividend is paid there | `news.test.ts` |
| 5 | Medium | Articles about commercial arbitration were taken for news about a bank with a similar name | `news.test.ts` |
| 5 | Medium | A headline with only a short name of a company counted as "only in the text" | `news.test.ts` |
| 5 | Low | Articles that name an own company only in passing stood above market news | `briefing.test.ts` |
| 3 | High | Interest received could have been counted twice for companies whose report already has it inside the cash from operations. It is now a figure of its own with the page that proves it | `figures.test.ts` |
| 3 | High | New shares after the last report were below the limit of 5%, so P/E would have used the old number | `figures.test.ts` |
| 3 | Medium | A company without loans had no debt figure, so it was missing in comparisons | `figures.test.ts` |
| iPhone | High | Dates in the first version of the certificate had a form that strict programs refuse | `iphone.test.ts` |
| iPhone | Medium | On small screens the tables of the watchlist and "My portfolio" had to be scrolled sideways | `iphone.spec.ts` |
| iPhone | Low | Every access of the iPhone would have redrawn the page on the Mac | Read through |
| Buttons | High | "Correct" and "Wrong" of the price index in "My portfolio" looked the same after a click, although the answer was saved | `gems.spec.ts` |
| Buttons | High | "Check figures" could jump far away after a click, because the place for the pictures was not kept free | `gems.spec.ts` |
| Gems | Medium | A year in which two companies merged was compared like any other year | `gems.test.ts` |
| Gems | Medium | A button for loading would have stayed grey after a failure | Read through |
| 3 | High | The date above the headline belonged to the companies while the index was already one day newer | `own-pages.test.ts` |
| 3 | Medium | The button suggested loading prices although the requests left today were not enough | `own-pages.test.ts` |
| 3 | Low | The planner asked for 100% and said at the same time that a part stays in cash | `own-pages.test.ts` |
| 3 | Medium | The planner showed end values without saying what the money will buy, and growth rates without saying that they include inflation | `own-pages.test.ts` |
| 3 | Medium | A company without a trade on a day could keep the others from loading their new prices | `auto.test.ts` |
| 3 | Medium | An open page kept showing its prices without a hint when the program had ended | `local.spec.ts` |
| 3 | Medium | The planner compared the shares with the deposit without saying that the cash part earns nothing | `own-pages.test.ts` |
| 3 | Low | "Uncertain" was written twice, and "listed below" stood on pages with nothing below | `own-pages.test.ts` |
| 3 | High | After a changed year-end the program expected a yearly report to a day that no longer exists. Found by the owner | `notices.test.ts` |
| 3 | Medium | Nothing stopped a short financial year from being entered as a full year | `figures.test.ts` |
| 3 | Medium | A change of the browser's old holdings would have been offered although purchases already replace them | `figures.test.ts` |
| 3 | Medium | The real gain of a company did not say when it covers only some of its purchases | `real.test.ts` |
| 3 | Low | An automatic refresh of the page would have emptied a half-filled form | `local.spec.ts` |
| Windows | Low | "Choose what I am told": a number was lost if a tick was saved while it was typed | `figures.spec.ts` |
| Windows | Medium | A figure with an unknown name such as "constructor" passed the check of a figure | `shared.test.ts` |
| Videos | High | The small servers of the private copies sent only whole files. Safari on the iPhone asks for parts of a video | `media.test.ts` |
| Videos | Medium | The list of recordings in the demo also named those of the private pages (invented texts, never published) | `check:publish`, `media.test.ts` |
| Videos | Medium | Safari's engine loaded a video before a click. The page now gives it the address only after the click | `site.spec.ts` |
| Cycle | High | The program did not start: a file for the page was used by the local program, and Node.js cannot read it | `media.test.ts`, `cycle.spec.ts` |
| News | Medium | After another view was chosen, a part that had been opened passed its state on to a different part | `figures.spec.ts` |
| Cycle | Medium | The column with the source was cut off when a source had a long name | looked at in the browser |
| Overview | Medium | At a medium width the table beside the ring ran out of its panel. It now goes below the ring | `site.spec.ts` |
| Cycle | Medium | In the chart the dashed line ran through some numbers. They now stand on the other side of the line | `cycle.spec.ts` |
| Cycle | Medium | With only the interest rate of December 2025, the comparison with one year before would have been wrong from February 2027 on. The decision in between is now prepared too | read in the source |
| Prices | Medium | If the prices of Thursday came late, “Hidden gems” and the first test of the world prices had to wait a whole week. After two tries on the same Friday or Saturday without newer prices they now run with the newest ones that exist | `gems.test.ts`, `markets.test.ts` |
| Prices | Medium | “Hidden gems” would have asked for the same prices again and again if a company had none of the last trading day | `gems.test.ts` |
| Prices | Low | After two tries on a Friday the page named Sunday as the next try, although the program already tried again on Saturday morning | `auto.test.ts` |
| World prices | Medium | It was not known whether the free EODHD plan includes gold, silver, pounds and Brent. Tested on 1 January 2027: all four are included | first real test |
| Gold and silver | Medium | A piece with a purchase price but without a date was left out of the normal gain, although only the gain after inflation needs the date | now counted; both pages say how many pieces are missing after inflation and why |
| Economic cycle | Medium | A company with a report in another currency was left out of all answers, with an unclear reason, although figures of one report can be compared without an exchange rate | now counted, with the currency beside it; missing figures are named |
| Company figures | Medium | If a report had already taken the payments to employees and the board off the cash from operations, the program would have subtracted them a second time from the free cash flow | `figures.test.ts` |

## Open

| Level now | Finding                                                                                                                                                                                     | Planned                                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Low       | Holidays of the exchange are entered by hand from the official announcement. The website of the exchange does not answer the program, and dates that are not announced are left out         | Stays as it is                                                                                            |
| Low       | A small bonus issue of less than 20% is only found by the button "Check for splits", offered every 30 days                                                                                  | Package 3, company figures                                                                                |
| Medium    | The ZIP for Windows is not yet tried on a real Windows computer, and it is not known whether "Unblock" is enough for its warnings                                                           | Test computer of the owner, before publishing                                                             |
| Low       | A file with company figures has a checksum, but no signature: somebody who knows the program could make a false one                                                                         | Only open files directly from the sender. The page and the guide say so                                   |
| Low       | The version of Node.js in the ZIP has to be raised by hand in `windows/node.json` when a new one closes a security gap                                                                      | With the monthly review                                                                                   |
| Low       | The same event appears twice if two websites use very different headlines                                                                                                                   | With the summaries                                                                                        |
| Low       | On a phone the marked place in a report picture must be scrolled into sight                                                                                                                 | With the phone version                                                                                    |
| Low       | The pictures of the reports are made with a Mac program outside the repository                                                                                                              | With the exchange of company figures                                                                      |
| Low       | iPhone at home is not yet tried on a real iPhone, and not from outside the home network                                                                                                     | The owner, with the steps in the pull request                                                             |
| Low       | Hidden gems: prices and trading values are not yet loaded, and a company with several kinds of shares is not known to the program                                                           | First Friday or Saturday                                                                                  |
| Low       | On a phone the wide tables of "Compare my stocks", planner and summary still scroll sideways                                                                                                | After the first use on the iPhone                                                                         |
| Low       | A public holiday in New York or London looks like a missing price: the page then says that no newer one was there                                                                           | With the public holidays                                                                                  |
| Low       | The harmonised index of Austria (HVPI) differs a little from the national one (VPI). The page says which one is used                                                                        | Only if the owner prefers the other one                                                                   |
| Low       | Sold gold or silver has to be removed or its number lowered by hand; there are no sales of metals                                                                                           | Ask the owner                                                                                             |
| Low       | Start at sign-in is tried with the start service of the Mac and on Windows at GitHub, not yet with a real sign-in                                                                           | The owner, once                                                                                           |
| Low       | The topics "Backup" and "Start by itself" had no video                                                                                                                                      | Fixed: both are recorded, without a real password, folder name or file name                               |
| Medium    | Glossary: 47 words of the newer pages were not explained, for example "Dealer price", "Scorecard" and "Required return"                                                                     | Fixed: each copy explains the words of its own pages                                                      |
| Low       | Handbook: the steps for gold began with the wrong field and left out "Add this"; the topic about the first page did not name its newer boxes; the prepared dates on "What if?" were missing | Fixed                                                                                                     |
| Low       | The boxes "Economic cycle" and "My gold" on the first page and the two lists of price indexes had no "?"                                                                                    | Fixed                                                                                                     |
| Low       | Backup: one single file was called "1 files"                                                                                                                                                | Fixed                                                                                                     |
| Low       | The videos are not yet tried on a real iPhone                                                                                                                                               | The owner, once                                                                                           |
| Low       | Figures of a company without a price are shown one by one on "Check figures", but its page with all results needs the price                                                                 | As soon as its price is loaded                                                                            |
| Low       | The diary cannot notice that the owner's own condition for selling has come true: it does not understand texts                                                                              | Stays as it is: no language model in the program                                                          |
| Low       | The past test of the technical check covers about one year, so most rules have too few cases                                                                                                | Grows by itself: older prices are kept                                                                    |
| Medium    | Link to one company: if the font arrived a moment late, the page sometimes stopped at the wrong place, and two videos looked different each time                                            | Fixed: it jumps once more when the font is there                                                          |
| Low       | What if?: one year of prices gives too few cases, and the exact day on which inflation is published is not stored                                                                           | Grows by itself: older prices are kept                                                                    |
| Low       | What if?: the calendars of the central banks end in 2027, and changes of the US interest rate are entered by hand                                                                           | At the end of 2027                                                                                        |
| Low       | Dealer prices for gold and silver are typed in by hand                                                                                                                                      | Stays as it is: two of the three sites looked at forbid automatic use without written permission          |
| Low       | Test signals: if the Mac was off for more than three trading days after the day of a signal, that signal is left out                                                                        | By design: the other conditions are only known as they are today                                          |
| Low       | Test of the copy for Windows: on a very busy computer the program can save new data between making a backup and comparing it, and the test fails                                            | Run it alone. It passes then                                                                              |
| Low       | The videos of the Handbook take 9.7 of at most 10 MB, and three are still missing                                                                                                           | Before the last three: shorten some or record with a smaller size. Ask the owner before raising the limit |
