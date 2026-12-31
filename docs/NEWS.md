# News sources

News exists in local mode only. The public demo keeps its invented news.

## Rules

- Only free feeds that the website offers itself, and only if its `robots.txt` allows it. The program reads `robots.txt` before every look. It never works around a block.
- One request after another with a pause, at most every four hours, by hand at most every ten minutes.
- Stored are headline, date, link and the companies found. No text of an article is stored or shown.
- At the first start, after a pause and after a change of names, older pages of the same feeds are read, at most seven days back and 20 pages for each feed. `robots.txt` counts for these pages too. A normal look reads only back to the last one.
- If a feed contains the full text (Amwal Al Ghad, Enterprise), all of it is searched for the companies. Al Borsa and Hapi Journal put only the beginning into the feed, so a company named further down is not found there. Articles themselves are never opened.
- Exchange rates of a bank and lists of risers and fallers, which some articles carry along, do not count as news about a company.
- A bank that is only named as the place where another company's dividend is paid does not count, and neither do courts for commercial arbitration whose name sounds like a bank.
- In a headline that is a list of active, rising or falling shares, a company counts as named only in the text.
- A short name in a headline counts only together with the full name in the text, and not if the headline names another company that is called alike. The owner enters both under "Sources and names".
- After a change of these rules, the last seven days are searched again once.
- While the last seven days are not complete, the page says "News collected only since" with the date.
- An item without source, date or link to the same website is not shown.
- Headlines with unnamed sources or rumours are left out.
- The feeds are the same for every user. Companies are found on the user's computer.
- "No headline found" never means that nothing happened, and the page says so.

## Checked on 28 December 2026

| Source                               | Language | Feed                | Rules                                                               | Used                           |
| ------------------------------------ | -------- | ------------------- | ------------------------------------------------------------------- | ------------------------------ |
| Al Borsa                             | Arabic   | Yes, by section     | Reading allowed, no terms against it found                          | Yes                            |
| Amwal Al Ghad                        | Arabic   | Yes, by section     | Reading allowed, no terms found                                     | Yes                            |
| Hapi Journal                         | Arabic   | Yes, by section     | Reading allowed, no terms against it found                          | Yes                            |
| Enterprise                           | English  | Yes                 | Reading allowed, no terms found                                     | Yes                            |
| Amwal Al Ghad                        | English  | Yes                 | Reading allowed, no terms found                                     | No, rarely about companies     |
| Daily News Egypt                     | English  | Yes                 | Terms forbid reworking the content                                  | No, owner's decision           |
| Al Mal                               | Arabic   | None found          | Reading allowed                                                     | No                             |
| Masrawy                              | Arabic   | Yes, economy        | General news, no terms about content found                          | No                             |
| Youm7                                | Arabic   | Leads to a web page | Reading allowed                                                     | No                             |
| Arab Finance                         | Both     | None found          | Personal use only, no reproduction                                  | Not read, only named or linked |
| Mubasher                             | Both     | Refused             | Refused                                                             | Not read, only named or linked |
| Exchange, central bank, FRA          | Both     | Refused             | Refused automatic requests                                          | Not read, only named or linked |
| Google News, Zawya, Al Masry Al Youm | Both     | Not allowed/refused | `robots.txt` excludes the feed or summaries, or the site refused it | No                             |

"No terms found" is not a permission. If a website publishes rules against this use, it is removed from `SOURCES` in `local/news.ts`. Each user can switch every source off.

## May the introduction of an article be shown?

Checked on 31 December 2026: the website, its privacy page, its page about itself and `robots.txt`.

| Source        | What it says                                                                                 | Clearly allowed |
| ------------- | -------------------------------------------------------------------------------------------- | --------------- |
| Al Borsa      | Only a privacy policy and a copyright sign. Nothing about using the texts                    | No              |
| Amwal Al Ghad | "All Right Reserved". No terms found                                                         | No              |
| Hapi Journal  | "All Rights Reserved". Only a privacy policy, nothing about using the texts                  | No              |
| Enterprise    | The link "Terms of Service" leads to the privacy policy. Nothing there about using the texts | No              |

A feed that may be read is not a permission to show its texts. So the page still shows only headline, date, source and link. If a website gives permission in writing, this can change for that source.
