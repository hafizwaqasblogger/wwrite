# SEO Content Writer v1 by Ammar Ashfaq: reference

## research.json

Write this after deep research. Every field is optional, but each one you leave out skips the checks that need it.

```json
{
  "intent": "comparison",
  "competitorHeadings": [
    "What is a standing desk",
    "Price / Cost (manual; electric)",
    "How to assemble"
  ],
  "outline": [
    { "level": 2, "text": "Prices and features", "id": "prices-and-features", "element": "table" },
    { "level": 3, "text": "Electric desk prices", "id": "electric-desk-prices", "element": "none" },
    { "level": 2, "text": "How to assemble", "id": "how-to-assemble", "element": "ol" },
    { "level": 2, "text": "Frequently Asked Questions", "id": "faq", "element": "faq" }
  ],
  "facts": [
    { "heading": "prices-and-features", "fact": "Desk X has a 120 kg lifting capacity.", "sources": ["https://official.example/specs", "https://second-site.example/review"], "asOf": "May 2026" }
  ],
  "infoGain": [
    { "h2Id": "prices-and-features", "point": "The 120 kg rating applies only below the desk's maximum height." }
  ],
  "overrides": []
}
```

- `competitorHeadings`: the merged list of every competitor heading (Phase 1 Step 3). Alternatives can be combined with `/` and sub-topics in brackets, separated by `;` or `,`. A heading counts as covered when any part has at least 60% of its content words in one article heading, or in one section's text. Navigation and marketing headings ("Related posts", "Leave a reply", "Trusted by millions") are ignored. If this field is missing, the headings in `competitors.json` are used instead.
- `outline[].element`: `none`, `table`, `comparison`, `ol` (steps), `ul`, `faq` or `link`. The checker confirms the section with that id (or the same heading text) contains it. `faq` passes with 2+ question headings or bold question lines, or an FAQ-titled section with content.
- `facts[].sources`: at least 2 different domains. Facts from the user's notes use `["user-notes"]` and are exempt.
- `infoGain[].h2Id`: the H2 id whose section must contain that point (60%+ of its content words).
- `overrides`: check ids set aside by user notes; used when `--overrides` is not passed.

## competitors.json

Written by `competitors`. When a page can't be fetched, fill its entry by hand from your own browsing:

```json
{ "pages": [
  { "url": "https://...", "title": "...", "wordCount": 1850,
    "headings": [ { "level": 2, "text": "How to apply" } ],
    "tables": 1, "orderedLists": 2, "unorderedLists": 3, "faq": true }
] }
```

STRUCT_elements uses it this way: a table is required if any page has one; numbered steps (`ol`) and an FAQ are required if 2 or more pages have them. Bullet lists are not required from competitors (menus make them too common).

## Check ids

Hard checks (they decide pass/fail):

| Id | Rule |
|----|------|
| `H1_single` | exactly one H1 |
| `C_paragraph_length` | every paragraph has 1-4 sentences (list items, tables and headings are not paragraphs) |
| `E_density` | main KW density 0.3-0.5% for 1000+ words, else 0.2-0.4% (exact phrase, headings included, meta excluded) |
| `D1_first_150` | main KW in the first 150 body words (after the H1) |
| `D2_h2_kw` | an H2 contains the main KW or a clear part of it (at least half its words in a row, not only stopwords) |
| `D3_title_sentence` | a paragraph starting after body word 150 starts with the main KW |
| `F_related_parts` | every differing part of related KWs 1-20 appears |
| `A_intent_block` | the intent format right after paragraph 1 (TOC, link, table, steps, answer) |
| `G_internal_links` | 1-3 internal links from the sitemap, 2-4 word anchors, not in paragraph 1, not in the same or neighbouring blocks, not a page that targets the main KW |
| `ANCHOR_h2_ids` | every H2 has a unique id |
| `ANCHOR_links_resolve` | every `#id` link resolves to a heading id |
| `META_title_start` | meta title starts with the main KW |
| `META_title_width` | meta title 580px or less (Arial 20px) |
| `META_title_words` | meta title uses only keyword words (stopwords, numbers and a `--brand` suffix allowed) |
| `META_desc_start` | meta description starts with the main KW |
| `META_desc_width` | meta description 680px or less (Arial 14px) |
| `STRUCT_headings` | every merged competitor heading is covered (needs research.json or competitors.json) |
| `STRUCT_elements` | every planned/competitor table, list, steps and FAQ is included |
| `B_filler` | no banned filler phrases (list in `tool/filler.txt`, editable) |
| `B_repetition` | no near-duplicate sentences (6+ content words, 75%+ word overlap) |
| `HTML_output` | clean semantic HTML (one h1, ids on h2, no inline styles or scripts, no raw HTML in the markdown) |

Evidence checks (warnings, never failures): `R_fact_sources` (2+ source domains and an "as of" date per fact), `R_info_gain` (an information-gain point in every H2), `B_em_dash` (em dashes present; `finalize` replaces them).

A check shows `SKIP` when the input it needs is missing (for example no `--site`, no intent, or no research.json). Pass ids to `--overrides` when a user note deliberately breaks that rule.

## How matching works

- Words are split on spaces and punctuation; hyphenated words and numbers like `1,500` count as one word. Matching ignores case and treats `’` as `'`.
- Main KW counts (E, D1, D3, meta starts) are **exact**: the keyword's words, in order, inside one paragraph, list item, table cell or heading.
- Related parts (F), title words, heading coverage and D2 parts tolerate singular/plural (`desk` = `desks`). With `--loose`, a text word may also extend a keyword word of 4+ letters (`laptop` -> `laptopa`).
- Differing parts are the runs of words in a related keyword that are not in the main KW: `electric standing desk with drawers` minus `standing desk` gives `electric` and `with drawers`. Duplicate parts are counted once.
- Pixel widths use built-in Arial (Liberation Sans) character widths, so results are the same on every machine.

## Commands

All commands: `python3 tool/seo.py <command>` (use the full path from another directory). `--related` takes keywords separated by `|`.

| Command | What it does | Main options |
|---------|--------------|--------------|
| `brief` | related parts to cover, density targets, internal link candidates (JSON) | `--kw`, `--related`, `--site`, `--sitemap` (URL or file), `--words` |
| `serp "<kw>"` | Google top 10, People Also Ask, related searches (JSON) | `--country` (ISO code, default us), `--lang` (default en). Needs `SERPER_API_KEY`; exit code 2 without it |
| `competitors <serp.json, URLs or .html files>` | headings, tables, lists, FAQ and word count per page (JSON) | up to 10 pages |
| `finalize <article.md>` | em dashes to `-`, all checks, HTML, report, zip | `--kw`, `--related`, `--site`, `--sitemap`, `--no-sitemap`, `--research`, `--competitors`, `--intent`, `--overrides`, `--brand`, `--loose`, `--filler`, `--lang`, `--out` (default `out`), `--json` |
| `check <article.md>` | all checks, printed (no files written) | same as finalize except `--out` |

Sitemap: with `--site` and no `--sitemap`, the tool tries `robots.txt`, `/sitemap_index.xml`, `/sitemap.xml` and `/wp-sitemap.xml`, follows sitemap indexes, and rejects pages that are not real sitemaps. `--sitemap` also accepts a local file (sitemap XML, or one URL per line).

Environment variables: `SERPER_API_KEY` (a `.env` file in the current directory is read too).

Exit codes: `finalize` and `check` return 0 when every hard check passes, 1 otherwise. `serp` returns 2 when no key is set.
