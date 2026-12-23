# CyberFeed

فهرس فرص الأمن السيبراني: كورسات وتدريبات و CTF مفتوحة لطلبة الأمن السيبراني في مصر وأونلاين، كل فرصة متأكد منها من صفحة الجهة نفسها.

A static, phone-first Arabic (RTL) index of cybersecurity opportunities: courses, internships and CTFs. No framework, no build step, no server.

## Files

```
index.html                 the page
assets/styles.css          visual system
assets/app.js              renders the page from the JSON, filters, hero field
assets/fonts/              IBM Plex Sans Arabic + JetBrains Mono (SIL OFL)
assets/favicon.svg
data/opportunities.json    every opportunity — the only file that changes day to day
```

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` from the filesystem will not work: the page fetches `data/opportunities.json`.

## How the data works

- One entry per opportunity. `_fields` at the top of the JSON documents every key, and `refresh_sources` lists where the daily check goes.
- Every entry was opened on the provider's own page; `verified` is the date of that check. No aggregators, nothing copied from a listing site.
- No invented dates, prices or claims. If the provider does not state a deadline or a fee, the field stays empty and the card says so.
- `status` is `open`, `soon` (announced, no date yet) or `closed`.
- Each card carries three lines: `suits` (إيه هي), `fits` (تنفع لمين), `gain` (بتاخد إيه). Plain Egyptian Arabic, technical terms in Latin script.
- `added` is the day an entry first entered this file; it drives the «جديد» badge for 7 days.
- `opened_on` is set when an entry that was `soon` opens: the card then reads «كانت هتفتح قريب · فتحت» for 7 days.

## What's new, without a backend

The bell in the header counts entries added in the last 7 days plus entries that just opened, minus the ones this visitor has already seen. Opening the panel clears the count for that visitor and lists what changed. The seen list lives in `localStorage` under `cyberfeed.seen.v1`; nothing leaves the page and there are no notifications, no service worker and no third-party push.

## How the data actually gets updated

A scheduled refresh agent checks the sources listed in `refresh_sources` once a day, opens each provider's own page, and edits `data/opportunities.json` through the GitHub web UI: it adds new entries with today's `added`, sets `opened_on` when something that was `soon` opens, moves closed entries to `status: closed`, and bumps `site.updated_at` / `updated_label`. Nothing else in the repo changes during a refresh. GitHub Pages redeploys from `main` on its own within a minute or two.

## Deploy

Static site served from the repository root on GitHub Pages: `index.html` at the root, `.nojekyll` present so nothing is preprocessed.

## Licence

Text and data: Mohamed Hany. Fonts: IBM Plex Sans Arabic and JetBrains Mono, SIL Open Font License 1.1.
