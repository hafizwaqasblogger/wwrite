#!/usr/bin/env python3
"""
Wwrite — Professional SEO Content Studio Backend
Zero-dependency Python HTTP server powered directly by engine/seo.py
"""
import io
import json
import mimetypes
import os
import sys
import traceback
import urllib.parse
import urllib.request
import zipfile
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
ENGINE_DIR = BASE_DIR / "engine"
STATIC_DIR = BASE_DIR / "static"
OUT_DIR = BASE_DIR / "out"
WORKSPACES_DIR = BASE_DIR / "workspaces"

sys.path.insert(0, str(ENGINE_DIR))
import seo  # noqa: E402

OUT_DIR.mkdir(parents=True, exist_ok=True)
WORKSPACES_DIR.mkdir(parents=True, exist_ok=True)


SAMPLE_PROJECT = {
    "id": "standing-desk-demo",
    "name": "Standing Desk Guide (Demo)",
    "kw": "standing desk",
    "related": "\n".join([
        "standing desk for small spaces",
        "electric standing desk with drawers",
        "standing desk frame",
        "dual motor standing desk",
        "standing desk weight capacity",
        "standing desk stability test",
        "standing desk height range",
        "standing desk warranty",
        "standing desk cable management",
        "standing desk assembly time",
    ]),
    "site": "example.com",
    "sitemap": "",
    "country": "us",
    "lang": "en",
    "words": 1000,
    "brand": "Wwrite",
    "intent": "comparison",
    "overrides": [],
    "loose": False,
    "notes": "Demo workspace showcasing Wwrite's live SEO engine and visual diagnostics.",
    "markdown": """---
meta_title: "Standing Desk Comparison: Electric Dual Motor Guide | Wwrite"
meta_description: "Standing desk comparison: electric dual motor frames, weight capacity, height range, warranty, and stability."
intent: comparison
---

# Standing Desk Buying Guide: What Actually Matters

Choosing the right standing desk comes down to frame stability, lifting capacity, and reliable height adjustment rather than flashy desk accessories. In 2026, most quality home-office desks fall between a manual crank frame and a dual motor electric setup designed for daily transitions between sitting and standing.

A dual motor standing desk handles heavier monitor setups smoothly and stays steadier above 110 cm than single-motor alternatives, while a compact standing desk frame works better for tight rooms. [See the full comparison table](#comparison-table) or jump directly to the [assembly steps](#assembly-steps).

## Standing Desk Comparison Table {#comparison-table}

Comparing frame designs, lifting specs, and warranty terms side by side clarifies which build matches your workspace load. Read our [ergonomic workspace guide](https://example.com/ergonomic-workspace-guide/) for chair pairing measurements.

| Feature | Single Motor Electric | Dual Motor Electric | Manual Crank Frame |
| --- | --- | --- | --- |
| Weight capacity | 70-80 kg | 120-160 kg | 60-80 kg |
| Height range | 71-118 cm | 62-127 cm | 70-115 cm |
| Lift speed | 20-25 mm/s | 35-40 mm/s | Manual |
| Assembly time | 45 minutes | 45-60 minutes | 35 minutes |
| Typical warranty | 5 years | 10-15 years | 5 years |

## Stability, Weight Capacity, and Height Range {#stability-specs}

Standing desk stability depends on crossbeam thickness, steel foot length, and leg column overlap when raised past 110 cm. During a real stability test, a three-stage column with tighter glide bushings shows noticeably less front-to-back wobble while typing than a budget two-stage leg.

Weight capacity ratings include the desktop itself, which commonly weighs 18 to 28 kg for solid wood. Always subtract the desktop mass before calculating monitor arms, laptops, and audio gear.

Dual motor standing desk frames lift faster and wear evenly because each leg drives its own load. Pair a wider desk with a standing desk for small spaces layout only if you verify knee clearance and doorway width first.

## Storage, Drawers, and Cable Management {#storage-cables}

An electric standing desk with drawers reduces surface clutter, though integrated drawer boxes add roughly 6 to 8 kg of permanent weight and lower the usable height range slightly for taller users. Measure your seated thigh clearance before choosing an under-desk tray.

Good cable management keeps cords from snagging during height changes. Mount a steel tray under the rear edge, route one surge protector upward, and leave 25 cm of slack behind your monitor arm. Check our [cable tray setup](https://example.com/cable-tray-setup/) checklist before finalizing your routing.

## Assembly Time and Warranty Coverage {#assembly-steps}

Most electric frames require between 40 and 60 minutes to assemble with a partner helping flip the finished desktop upright.

1. Unbox both lifting columns and confirm controller, power brick, and crossbar hardware match the parts sheet.
2. Fasten the side brackets and adjust the extendable frame width to match your desktop overhang.
3. Mount the feet, route the motor cables into the control box, and attach the handset near the front edge.
4. Flip the frame onto its feet with two people and run the full down-and-up reset calibration.

Warranty coverage varies widely between motors, steel frames, and desktops. A ten-year warranty that explicitly covers motors and control boxes protects against the two most expensive failure points. Review our [home office lighting](https://example.com/home-office-lighting/) guide once your desk is leveled.

## Frequently Asked Questions {#faq}

### How much weight capacity does a standing desk need?
Plan for at least 100 kg of total lifting capacity if you use dual monitors, a heavy solid-wood top, and mounted accessories.

### Do dual motor desks wobble less?
Dual motor systems do not eliminate wobble on their own, but they are usually paired with thicker three-stage columns that improve stability at full height.
""",
    "research": {
        "intent": "comparison",
        "competitorHeadings": [
            "Standing desk comparison",
            "Stability and weight capacity",
            "Cable management",
            "Assembly time",
            "Frequently asked questions"
        ],
        "outline": [
            {"level": 2, "text": "Standing Desk Comparison Table", "id": "comparison-table", "element": "comparison"},
            {"level": 2, "text": "Assembly Time and Warranty Coverage", "id": "assembly-steps", "element": "ol"},
            {"level": 2, "text": "Frequently Asked Questions", "id": "faq", "element": "faq"}
        ],
        "facts": [
            {
                "heading": "comparison-table",
                "fact": "Dual motor electric desks commonly support 120-160 kg total load.",
                "sources": ["https://example.org/specs", "https://review.example.net/desks"],
                "asOf": "December 2026"
            }
        ],
        "infoGain": [
            {
                "h2Id": "stability-specs",
                "point": "Subtract the 18-28 kg desktop mass from the rated weight capacity before counting monitors."
            }
        ],
        "overrides": []
    },
    "competitors": {"pages": []},
    "serp": {"results": []}
}


def safe_id(raw: str) -> str:
    return seo.slugify(raw or "project")


def load_workspace(pid: str):
    path = WORKSPACES_DIR / f"{safe_id(pid)}.json"
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def save_workspace(data: dict):
    pid = safe_id(data.get("id") or data.get("kw") or "project")
    data["id"] = pid
    path = WORKSPACES_DIR / f"{pid}.json"
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    return data


def ensure_sample():
    if not any(WORKSPACES_DIR.glob("*.json")):
        save_workspace(dict(SAMPLE_PROJECT))


def split_related(raw):
    if isinstance(raw, list):
        return [str(x).strip() for x in raw if str(x).strip()]
    text = str(raw or "").replace("\r\n", "\n")
    if "\n" in text:
        return [x.strip() for x in text.split("\n") if x.strip()]
    return [x.strip() for x in text.split("|") if x.strip()]


def parse_sitemap_input(site: str, sitemap_raw: str):
    """Support URL, local path, or pasted newline list of URLs."""
    sitemap_raw = (sitemap_raw or "").strip()
    if not sitemap_raw:
        return None, None
    lines = [ln.strip() for ln in sitemap_raw.splitlines() if ln.strip()]
    if len(lines) > 1 or (lines and lines[0].startswith("http") and not lines[0].endswith(".xml") and "\n" in sitemap_raw):
        tmp = WORKSPACES_DIR / "_tmp_sitemap.txt"
        tmp.write_text("\n".join(lines), encoding="utf-8")
        return str(tmp), None
    return sitemap_raw, None


def compute_score(report: dict) -> int:
    checks = report.get("checks", [])
    hard = [c for c in checks if c.get("hard", True) and str(c.get("status", "")).lower() not in ("skip", "overridden")]
    if not hard:
        return 100
    passed = sum(1 for c in hard if str(c.get("status", "")).lower() == "pass")
    return round((passed / len(hard)) * 100)


class WwriteHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def log_message(self, format, *args):
        sys.stderr.write(f"[Wwrite] {format % args}\n")

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data:; "
            "connect-src 'self' https://generativelanguage.googleapis.com https://api.openai.com; "
            "frame-src 'self' about: data: blob:;"
        )
        super().end_headers()

    def _send_json(self, payload, status=HTTPStatus.OK):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_bytes(self, data: bytes, content_type: str, filename: str = None):
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        if filename:
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        if not length:
            return {}
        if length > 5 * 1024 * 1024:
            raise ValueError("Request payload too large (max 5 MB)")
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            return self._send_json({"ok": True, "engine": "seo.py", "name": "Wwrite"})

        if path == "/api/workspaces":
            ensure_sample()
            items = []
            for f in sorted(WORKSPACES_DIR.glob("*.json")):
                try:
                    d = json.loads(f.read_text(encoding="utf-8"))
                    items.append({
                        "id": d.get("id", f.stem),
                        "name": d.get("name") or d.get("kw") or f.stem,
                        "kw": d.get("kw", ""),
                        "site": d.get("site", ""),
                        "intent": d.get("intent", ""),
                    })
                except Exception:
                    continue
            return self._send_json({"workspaces": items})

        if path.startswith("/api/workspaces/"):
            pid = urllib.parse.unquote(path.split("/api/workspaces/", 1)[1])
            d = load_workspace(pid)
            if not d:
                return self._send_json({"error": "Workspace not found"}, HTTPStatus.NOT_FOUND)
            return self._send_json(d)

        if path == "/api/filler":
            filler_path = ENGINE_DIR / "filler.txt"
            phrases = seo.load_filler(str(filler_path)) if filler_path.exists() else []
            return self._send_json({"phrases": sorted(phrases)})

        if path == "/api/downloads/" or path.startswith("/api/download/"):
            slug = safe_id(path.split("/api/download/", 1)[1].replace(".zip", ""))
            zp = OUT_DIR / f"{slug}.zip"
            if not zp.exists():
                return self._send_json({"error": "Export zip not found. Run Finalize first."}, HTTPStatus.NOT_FOUND)
            return self._send_bytes(zp.read_bytes(), "application/zip", f"{slug}.zip")

        # SPA fallback
        if path == "/" or (not (STATIC_DIR / path.lstrip("/")).exists() and not path.startswith("/api/")):
            index_file = STATIC_DIR / "index.html"
            if index_file.exists():
                self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            data = self._read_json()

            if path == "/api/workspaces":
                saved = save_workspace(data)
                return self._send_json({"ok": True, "workspace": saved})

            if path == "/api/pixel-width":
                title = str(data.get("title", ""))
                desc = str(data.get("description", ""))
                return self._send_json({
                    "titlePx": round(seo.px_width(title, 20), 1),
                    "titleMax": 580,
                    "titleChars": len(title),
                    "descPx": round(seo.px_width(desc, 14), 1),
                    "descMax": 680,
                    "descChars": len(desc),
                })

            if path == "/api/brief":
                kw = str(data.get("kw", "")).strip()
                related = split_related(data.get("related", []))
                site = str(data.get("site", "")).strip() or None
                words = int(data.get("words") or 0) or None
                sitemap_arg, _ = parse_sitemap_input(site, data.get("sitemap", ""))

                req, opt = seo.related_parts(kw, related) if kw else ([], [])
                sizes = sorted({800, 1000, 1500, 2000, 2500} | ({words} if words else set()))
                out = {
                    "mainKw": kw,
                    "relatedCount": len(related),
                    "relatedParts": {
                        "required": [{"part": p["part"], "from": p["from"]} for p in req],
                        "optional": [{"part": p["part"], "from": p["from"]} for p in opt],
                    },
                    "density": [
                        {"words": w, "band": list(seo.density_band(w)), "uses": list(seo.uses_range(w))}
                        for w in sizes
                    ],
                    "placementMinimum": (
                        "Rule D needs at least 2 exact uses (first 150 words + a later paragraph start); "
                        "3 if the H1 also contains the main KW. Under ~750 words that can exceed the density cap."
                    ),
                }
                if site and data.get("fetchSitemap", True):
                    urls, src, err = seo.fetch_sitemap_urls(site, sitemap_arg)
                    out["sitemap"] = {"source": src, "count": len(urls), "error": err}
                    tok_words = {
                        seo.stem(t) for t in seo.tokens(kw + " " + " ".join(related)) if t not in seo.STOPWORDS
                    }
                    kw_c = {seo.stem(t) for t in seo.tokens(kw) if t not in seo.STOPWORDS}
                    cands = []
                    for u in urls:
                        u_path = urllib.parse.urlparse(u).path
                        if seo.BOILERPLATE_URL_RE.search(u_path) or u_path in ("", "/"):
                            continue
                        st = {seo.stem(t) for t in seo.tokens(u_path.replace("-", " ").replace("/", " "))}
                        c = {"url": u, "score": len(st & tok_words)}
                        if kw_c and kw_c <= st:
                            c["note"] = "may target the main KW: do not link"
                        cands.append(c)
                    cands.sort(key=lambda c: (-c["score"], "note" in c, len(c["url"])))
                    out["internalLinkCandidates"] = cands[:25]
                return self._send_json(out)

            if path == "/api/serp":
                kw = str(data.get("kw", "")).strip()
                country = str(data.get("country", "us")).lower()
                lang = str(data.get("lang", "en")).lower()
                api_key = str(data.get("apiKey", "")).strip()
                if not api_key:
                    seo.load_env()
                    api_key = os.environ.get("SERPER_API_KEY", "").strip()
                if not api_key:
                    return self._send_json({
                        "error": "NO_SERPER_KEY",
                        "message": "Enter a Serper API key (optional) or paste top 10 competitor URLs manually."
                    }, HTTPStatus.BAD_REQUEST)
                payload = json.dumps({"q": kw, "gl": country, "hl": lang, "num": 10}).encode("utf-8")
                req = urllib.request.Request(
                    "https://google.serper.dev/search",
                    data=payload,
                    headers={"X-API-KEY": api_key, "Content-Type": "application/json"},
                )
                with urllib.request.urlopen(req, timeout=30) as resp:
                    sdata = json.loads(resp.read().decode("utf-8"))
                out = {
                    "query": kw,
                    "country": country.upper(),
                    "lang": lang,
                    "results": [
                        {
                            "position": x.get("position"),
                            "url": x.get("link"),
                            "title": x.get("title"),
                            "snippet": x.get("snippet"),
                        }
                        for x in sdata.get("organic", [])[:10]
                    ],
                    "peopleAlsoAsk": [x.get("question") for x in sdata.get("peopleAlsoAsk", [])],
                    "relatedSearches": [x.get("query") for x in sdata.get("relatedSearches", [])],
                }
                return self._send_json(out)

            if path == "/api/competitors":
                urls = [str(u).strip() for u in (data.get("urls") or []) if str(u).strip()][:10]
                pages = []
                for u in urls:
                    entry = {"url": u}
                    try:
                        html_text, _ = seo.http_get(u, timeout=18)
                        entry.update(seo.analyze_page(html_text))
                    except Exception as e:
                        entry["error"] = str(e)
                    pages.append(entry)
                return self._send_json({"pages": pages})

            if path in ("/api/check", "/api/finalize"):
                md = str(data.get("markdown", ""))
                kw = str(data.get("kw", "")).strip()
                related = split_related(data.get("related", []))
                site = str(data.get("site", "")).strip() or None
                intent = str(data.get("intent", "")).strip() or None
                brand = str(data.get("brand", "")).strip() or None
                lang = str(data.get("lang", "en")).strip() or "en"
                loose = bool(data.get("loose", False))
                overrides = [str(x).strip() for x in (data.get("overrides") or []) if str(x).strip()]
                research = data.get("research") or None
                competitors = data.get("competitors") or None
                if isinstance(competitors, list):
                    competitors = {"pages": competitors}
                no_sitemap = bool(data.get("noSitemap", True))
                sitemap_arg, _ = parse_sitemap_input(site, data.get("sitemap", ""))

                n_em = 0
                if path == "/api/finalize":
                    n_em = md.count("—")
                    if n_em:
                        md = md.replace("—", "-")

                sm, note = None, "Sitemap: skipped"
                if site and not no_sitemap:
                    urls, src, err = seo.fetch_sitemap_urls(site, sitemap_arg)
                    if urls:
                        sm = {seo.norm_url(u) for u in urls}
                        note = f"Sitemap: {len(urls)} URLs from {src}"
                    else:
                        note = f"Sitemap: not loaded ({err}); internal link URLs not verified"

                filler_path = str(ENGINE_DIR / "filler.txt") if (ENGINE_DIR / "filler.txt").exists() else None
                report = seo.validate(
                    md, kw, related, site, intent, research, competitors,
                    sm, overrides, brand, filler_path, loose
                )
                formatted_report = seo.format_report(report)
                # Normalize check status & fields for Wwrite UI
                for c in report.get("checks", []):
                    c["status"] = str(c.get("status", "")).upper()
                    c["kind"] = "hard" if c.get("hard", True) else "evidence"
                    for f in c.get("failures", []):
                        if "section" in f and "heading" not in f:
                            f["heading"] = f["section"]
                report["sitemapNote"] = note
                report["score"] = compute_score(report)
                report["emDashCount"] = md.count("—")
                report["emDashesReplaced"] = n_em

                # Normalize metrics aliases
                m = report.get("metrics") or {}
                m["mainKwCount"] = m.get("kwCount", 0)
                if related and kw:
                    req_parts, _ = seo.related_parts(kw, related)
                    md_lower = md.lower()
                    m["relatedTotal"] = len(req_parts)
                    m["relatedCovered"] = sum(1 for p in req_parts if p["part"].lower() in md_lower)
                else:
                    m["relatedTotal"] = 0
                    m["relatedCovered"] = 0
                report["metrics"] = m

                art = seo.Article(md)
                rendered_html = seo.render_html(art, site or "", lang)
                report["metaTitle"] = art.meta.get("meta_title", "")
                report["metaDescription"] = art.meta.get("meta_description", "")
                report["titlePx"] = round(seo.px_width(report["metaTitle"], 20), 1)
                report["descPx"] = round(seo.px_width(report["metaDescription"], 14), 1)
                report["htmlPreview"] = rendered_html
                report["fixedMarkdown"] = md
                report["formattedReport"] = formatted_report
                report["slug"] = seo.slugify(kw or "article")
                # Include line-level heading outline
                report["headings"] = [
                    {"level": h["level"], "text": h["text"], "id": h.get("id"), "line": h.get("line")}
                    for h in art.headings
                ]

                if path == "/api/finalize":
                    slug = report["slug"]
                    d = OUT_DIR / slug
                    d.mkdir(parents=True, exist_ok=True)
                    (d / f"{slug}.md").write_text(md, encoding="utf-8")
                    (d / f"{slug}.html").write_text(rendered_html, encoding="utf-8")
                    (d / "report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
                    (d / "report.md").write_text("```\n" + report["formattedReport"] + "\n```\n", encoding="utf-8")
                    zp = OUT_DIR / f"{slug}.zip"
                    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
                        z.write(d / f"{slug}.md", f"{slug}.md")
                        z.write(d / f"{slug}.html", f"{slug}.html")
                        z.write(d / "report.md", "report.md")
                    report["downloadUrl"] = f"/api/download/{slug}.zip"

                return self._send_json(report)

            if path == "/api/fix-em-dash":
                md = str(data.get("markdown", ""))
                count = md.count("—")
                return self._send_json({"markdown": md.replace("—", "-"), "replaced": count})

            return self._send_json({"error": f"Unknown API endpoint: {path}"}, HTTPStatus.NOT_FOUND)

        except Exception as e:
            traceback.print_exc()
            return self._send_json({"error": str(e)}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/api/workspaces/"):
            pid = safe_id(urllib.parse.unquote(parsed.path.split("/api/workspaces/", 1)[1]))
            fp = WORKSPACES_DIR / f"{pid}.json"
            if fp.exists():
                fp.unlink()
            return self._send_json({"ok": True})
        return self._send_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)


def main():
    ensure_sample()
    port = int(os.environ.get("PORT", "8765"))
    server = ThreadingHTTPServer(("127.0.0.1", port), WwriteHandler)
    print(f"Wwrite Studio running at http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping Wwrite...")
        server.server_close()


if __name__ == "__main__":
    main()
