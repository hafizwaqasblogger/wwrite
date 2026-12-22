# Wwrite — SEO Content Intelligence Studio

**Wwrite** is a high-craft, zero-dependency SEO content writing and auditing studio powered by the `seo-content-writer-v1` Python engine (`engine/seo.py`).

## Live Browser Demo (GitHub Pages)
Open the live client-side studio directly in your browser:
- **Live URL:** `https://hafizwaqasblogger.github.io/wwrite/`

> Running Wwrite **locally** unlocks the full Python `seo.py` engine: live sitemap crawling, top-10 competitor scraping, Serper API integration, all 24 strict checks, workspace file persistence, and one-click `.zip` packaging.

## Key Features
- **Overview Dashboard**: Radial SEO Score Ring, Keyword Density Bullet Gauge (`0.3–0.5%` / `0.2–0.4%`), Live Google SERP Preview (Desktop/Mobile) with exact Arial `580px` / `680px` pixel-width bars, Rule Compliance Matrix, Document Outline Tree, and Priority Fixes.
- **0 · Brief & Intake**: Main keyword, top 20 related keywords differing-parts extractor (**Rule F**), density target table (**Rule E**), and sitemap internal link candidates (**Rule G**).
- **1 · SERP & Rivals**: Optional Serper API search or manual Top-10 URL analyzer with word-count/elements bar chart and Research JSON editor.
- **2 · Write Studio**: Split-screen Markdown editor with error-highlighting line gutter, quick-insert snippets (`H2 {#id}`, Table, Steps, FAQ, Link), one-click **Em-Dash Fixer**, and live rendered HTML preview.
- **3 · SEO Audit**: Filterable checks list with line-level quotes, **Jump** to line, and per-rule **Override** toggles.
- **4 · Export Pack**: One-click clean Markdown, standalone semantic HTML, formatted audit report, and `.zip` download.

## Run Locally (Full Engine)
Requires **Python 3.9+** (standard library only — no `pip install` needed).

```bash
git clone https://github.com/hafizwaqasblogger/wwrite.git
cd wwrite
python server.py
```

Or on Windows, double-click **`Start-Wwrite.bat`**. Then open `http://127.0.0.1:8765`.
