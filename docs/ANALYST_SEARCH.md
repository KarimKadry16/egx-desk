# Search for opinions of analysts

The same search for every company on the watchlist: when the owner adds one, or asks for a refresh. The result goes into `private/local/analysts.json` only. No real rating, target or link belongs in the repository.

## What counts

- Only a rating or fair value published by a named bank, broker or research house, with a date and a link. If one of these is missing, it is left out.
- Not allowed: forums, social media, Telegram or WhatsApp groups, YouTube, "trading ideas", rumours, forecasts by algorithms or AI, technical price predictions, averages from data sites without names, and "analysts expect" without a name.
- Also left out: a value that a house only calls possible under a condition, a house's page without the date of the rating, and anything older than twelve months.
- Nothing is estimated, translated into another rating or combined. If the text gives no rating word, `rating` is "No rating given, named as a preferred share", never a translation that looks like a rating.
- It is better to show nothing than something doubtful.

## Steps for each company

1. Search in English and in Arabic with the name and the ticker, each with: target price, fair value, rating, recommendation, research ("السعر المستهدف", "القيمة العادلة", "توصية", "بحوث").
2. Repeat with the names of the houses that cover Egypt: EFG Hermes, CI Capital, Al Ahly Pharos, Naeem, Beltone, Prime, HC, Arqaam, FAB Securities, Arabia Online.
3. Look for the original report on the public pages of the house first, then for a news article about it.
4. Read the rules of the website (`robots.txt`). If it blocks or needs a login, do not work around it. Open pages slowly, one after another.
5. Read the page itself. A summary of a search engine is never enough.
6. Keep only the newest opinion of each house. Search again for newer reports of every house found, also in yearly strategies.

## What to write down

`searched` is the day of the search, also if nothing was found. For each opinion:

| Field                      | Meaning                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------- |
| `house`, `rating`          | Who, and the opinion as published                                                       |
| `kind`                     | "Price target" or "Fair value", as the house calls it                                   |
| `target`, `to`, `currency` | Value as published, never adjusted by hand. `to` only for a range                       |
| `date`                     | Day of the report. If it is not known, day of the earliest article that names the value |
| `basis`                    | Day of the prices in the report, if it differs. It decides whether a split came later   |
| `link`, `saw`              | Address, and `original` or `article`                                                    |
| `note`                     | What the reader must know, for example that the article contains no rating word         |

The owner then confirms each one under "Check figures". The program adjusts targets for confirmed splits only, marks those from before a merger and those older than three months, and refuses sources that are not allowed. Opinions never enter a calculation.
