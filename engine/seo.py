#!/usr/bin/env python3
"""SEO Content Writer v1 by Ammar Ashfaq: tool (agents.md workflow). Python 3.9+, standard library only.

Commands:
  brief        related-keyword parts, density targets, internal link candidates
  serp         Google top 10 via serper.dev (needs SERPER_API_KEY; exit code 2 without it)
  competitors  headings, tables, lists and FAQ of each competitor page
  check        run every check and print the report (writes nothing)
  finalize     replace em dashes, run every check, write .md, .html, report and zip

Run `python3 seo.py <command> -h` for options. Check ids are listed in reference.md.
"""
import argparse
import html as htmlmod
import json
import math
import os
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
import zipfile
from difflib import SequenceMatcher
from html.parser import HTMLParser
from pathlib import Path

HERE = Path(__file__).resolve().parent
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"

# --------------------------------------------------------------------------- text basics

TOKEN_RE = re.compile(r"\d+(?:[.,:/]\d+)*%?|[^\W_]+(?:['’\-][^\W_]+)*", re.UNICODE)

STOPWORDS = set("""
a an the and or but nor of to in on at by for from with without into onto over under about above below between
as is are was were be been being am do does did done has have had having it its this that these those there here
your you yours our we us my me i he she they them their his her what which who whom whose when where why how
can could will would shall should may might must not no yes if then than so too very just also more most less
all any each every some such own same other up down out off again once vs versus per via
de la el los las un una y o en con por para del al que se su sus es lo le les des du et ou au aux pour par sur dans
une est da do dos das em um uma no na nos nas e o os as di il lo gli le dei della delle che per con su und der die das
den dem des ein eine einer mit von zu im ist auf w z na do i o a się nie jak co to dla od po przez
""".split())

ABBREVIATIONS = set("""
mr mrs ms dr prof sr jr st vs e.g i.e eg ie approx dept inc ltd corp pty pvt u.s u.k s.a
""".split())
# abbreviations only when a number follows ("No. 5", "Nov. 2026", "p. 12")
NUM_ABBREVIATIONS = set("no nos fig ref vol p pp jan feb mar apr jun jul aug sep sept oct nov dec art sec ch".split())

NAV_HEADING_RE = re.compile(
    r"^(related (posts|articles|services|reading)|recent posts|popular posts|you (may|might) also like|leave a (reply|comment)|"
    r"comments?|share( this)?|follow us|subscribe|newsletter|about (the )?author|author|categories|tags|archives|"
    r"table of contents|contents|in this article|trusted by.*|contact( us)?|search|menu|navigation|footer|sidebar|"
    r"post navigation|more from.*|read (more|next)|latest (news|posts|articles))\s*:?$", re.I)

BOILERPLATE_URL_RE = re.compile(
    r"/(privacy|privacy-policy|terms|terms-and-conditions|terms-of-use|disclaimer|contact|contact-us|about|about-us|"
    r"cookie-policy|sitemap|tag|category|author|feed|cart|checkout|my-account|login|wp-content|page/\d+)(/|$)", re.I)


def norm(s):
    return unicodedata.normalize("NFC", s).replace("’", "'").replace("‘", "'").casefold()


def tokens(s):
    return [norm(t) for t in TOKEN_RE.findall(s)]


def stem(t):
    """Light singular/plural stem, used only for loose matching (related parts, headings, title words)."""
    if len(t) > 4 and t.endswith("ies"):
        return t[:-3] + "y"
    if len(t) > 4 and t.endswith(("ses", "xes", "zes", "ches", "shes")):
        return t[:-2]
    if len(t) > 3 and t.endswith("s") and not t.endswith("ss"):
        return t[:-1]
    return t


def content_words(s):
    return [stem(t) for t in tokens(s) if t not in STOPWORDS]


def slugify(s):
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r"[^\w\s-]", "", s.lower(), flags=re.U)
    return re.sub(r"[\s_-]+", "-", s).strip("-") or "article"


def find_seq(toks, seq, loose=False, prefix=False):
    """Start indexes where token list `seq` occurs in `toks`.
    loose: singular/plural tolerant. prefix: a text word may extend a keyword word of 4+ letters
    (laptop -> laptopa), for inflected languages."""
    if not seq:
        return []
    a = [stem(t) for t in toks] if loose else toks
    b = [stem(t) for t in seq] if loose else seq
    n = len(b)
    if prefix:
        same = lambda x, y: x == y or (len(y) >= 4 and x.startswith(y))
        return [i for i in range(len(a) - n + 1) if all(same(a[i + j], b[j]) for j in range(n))]
    return [i for i in range(len(a) - n + 1) if a[i:i + n] == b]


# --------------------------------------------------------------------------- pixel width (Arial metrics)

_WCHARS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~\xa0¡¢£¤¥¦§¨©ª«¬\xad®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿĀāĂăĄąĆćĈĉĊċČčĎďĐđĒēĔĕĖėĘęĚěĜĝĞğĠġĢģĤĥĦħĨĩĪīĬĭĮįİıĲĳĴĵĶķĸĹĺĻļĽľĿŀŁłŃńŅņŇňŉŊŋŌōŎŏŐőŒœŔŕŖŗŘřŚśŜŝŞşŠšŢţŤťŦŧŨũŪūŬŭŮůŰűŲųŴŵŶŷŸŹźŻżŽž‘’“”–•…€™'
_WVALS = [int(x) for x in "278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,278,333,556,556,556,556,260,556,333,737,370,556,584,0,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500,667,556,667,556,667,556,722,500,722,500,722,500,722,500,722,615,722,556,667,556,667,556,667,556,667,556,667,556,778,556,778,556,778,556,778,556,722,556,722,556,278,278,278,278,278,278,278,222,278,278,735,444,500,222,667,500,500,556,222,556,222,556,292,556,334,556,222,722,556,722,556,722,556,604,723,556,778,556,778,556,778,556,1000,944,722,333,722,333,722,333,667,500,667,500,667,500,667,500,611,278,611,375,611,278,722,556,722,556,722,556,722,556,722,556,722,556,944,722,667,500,667,611,500,611,500,611,500,222,222,333,333,556,350,1000,556,1000".split(",")]
WIDTHS = dict(zip(_WCHARS, _WVALS))
_pil_font = {}


def px_width(text, size):
    total = 0.0
    for ch in text:
        if ch in WIDTHS:
            total += WIDTHS[ch] * size / 1000
            continue
        try:
            from PIL import ImageFont  # optional, only for characters outside the table
            if size not in _pil_font:
                for p in ("Arial.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
                          "/Library/Fonts/Arial.ttf", "C:/Windows/Fonts/arial.ttf"):
                    try:
                        _pil_font[size] = ImageFont.truetype(p, size)
                        break
                    except OSError:
                        continue
            total += _pil_font[size].getlength(ch)
        except Exception:
            total += 556 * size / 1000
    return round(total)


# --------------------------------------------------------------------------- markdown parsing

LINK_RE = re.compile(r'(?<!!)\[([^\]]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)')
IMG_RE = re.compile(r"!\[[^\]]*\]\([^)]*\)")
HEADING_RE = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
ID_RE = re.compile(r"\s*\{#([^}\s]+)\}\s*$")
OL_RE = re.compile(r"^\s*\d+[.)]\s+(.*)$")
UL_RE = re.compile(r"^\s*[-*+]\s+(.*)$")
RAW_HTML_RE = re.compile(r"</?[a-zA-Z][a-zA-Z0-9]*(\s[^<>]*)?/?>")


def strip_inline(s):
    s = IMG_RE.sub("", s)
    s = LINK_RE.sub(lambda m: m.group(1), s)
    s = re.sub(r"<(https?://[^>]+)>", r"\1", s)
    s = RAW_HTML_RE.sub("", s)
    s = re.sub(r"(\*\*|__|\*|`|~~)", "", s)
    s = re.sub(r"(?<!\w)_(?!\s)|(?<!\s)_(?!\w)", "", s)
    return s.replace("\\", "").strip()


def parse_front_matter(md):
    meta, body, offset = {}, md, 0
    if md.startswith("---"):
        m = re.match(r"---\s*\n(.*?)\n---\s*(\n|$)", md, re.S)
        if m:
            for line in m.group(1).splitlines():
                km = re.match(r"\s*([A-Za-z_][\w-]*)\s*:\s*(.*)$", line)
                if km:
                    v = km.group(2).strip()
                    if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
                        v = v[1:-1].replace('\\"', '"') if v[0] == '"' else v[1:-1].replace("''", "'")
                    meta[km.group(1)] = v
            body = md[m.end():]
            offset = md[:m.end()].count("\n")
    return meta, body, offset


def parse_markdown(md):
    """Returns (meta, blocks). Each block: type, line, raw, segments (plain text pieces), plus extras."""
    meta, body, offset = parse_front_matter(md)
    lines = body.split("\n")
    blocks, i, section = [], 0, ""
    in_code = False
    while i < len(lines):
        line = lines[i]
        ln = i + 1 + offset
        if line.strip().startswith("```"):
            in_code = not in_code
            i += 1
            continue
        if in_code or not line.strip():
            i += 1
            continue
        hm = HEADING_RE.match(line)
        if hm:
            level = len(hm.group(1))
            text = hm.group(2)
            idm = ID_RE.search(text)
            hid = idm.group(1) if idm else None
            if idm:
                text = text[:idm.start()]
            plain = strip_inline(text)
            section = plain
            blocks.append(dict(type="h", level=level, line=ln, raw=line, text=plain, id=hid,
                               segments=[plain], section=plain))
            i += 1
            continue
        if line.lstrip().startswith("|"):
            rows, start = [], ln
            while i < len(lines) and lines[i].lstrip().startswith("|"):
                rows.append(lines[i])
                i += 1
            cells = []
            data_rows = 0
            for r in rows:
                parts = [c.strip() for c in r.strip().strip("|").split("|")]
                if all(re.fullmatch(r":?-{2,}:?", c) for c in parts if c):
                    continue
                cells.append(parts)
            data_rows = max(0, len(cells) - 1)
            segs = [strip_inline(c) for row in cells for c in row if c.strip()]
            blocks.append(dict(type="table", line=start, raw="\n".join(rows), rows=cells, data_rows=data_rows,
                               segments=segs, section=section))
            continue
        if OL_RE.match(line) or UL_RE.match(line):
            kind = "ol" if OL_RE.match(line) else "ul"
            items, raws, start = [], [], ln
            while i < len(lines) and lines[i].strip():
                m = OL_RE.match(lines[i]) or UL_RE.match(lines[i])
                if m:
                    items.append(m.group(1))
                    raws.append(lines[i])
                elif items:
                    items[-1] += " " + lines[i].strip()
                    raws.append(lines[i])
                i += 1
            blocks.append(dict(type=kind, line=start, raw="\n".join(raws), items=items,
                               segments=[strip_inline(x) for x in items], section=section))
            continue
        # paragraph (blockquote lines are paragraphs too)
        start, buf = ln, []
        while i < len(lines) and lines[i].strip() and not HEADING_RE.match(lines[i]) \
                and not lines[i].lstrip().startswith("|") and not OL_RE.match(lines[i]) \
                and not UL_RE.match(lines[i]) and not lines[i].strip().startswith("```"):
            buf.append(re.sub(r"^\s*>\s?", "", lines[i]).strip())
            i += 1
        raw = " ".join(buf)
        blocks.append(dict(type="p", line=start, raw=raw, segments=[strip_inline(raw)], section=section))
    return meta, blocks


def split_sentences(text):
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return []
    out, start = [], 0
    for m in re.finditer(r"[.!?]+[\"'”’)\]]*\s+", text):
        end = m.end()
        nxt = text[end:end + 1]
        if not nxt:
            continue
        punct = m.group(0).strip()
        if not (nxt.isupper() or nxt.isdigit() or nxt in "\"'“‘([" or (nxt.isalpha() and not nxt.islower())):
            continue
        if punct.startswith("."):
            wm = re.search(r"(\S+)$", text[start:m.start()])
            word = wm.group(1).lower().rstrip(".") if wm else ""
            word = word.lstrip("(\"'“")
            if word in ABBREVIATIONS or re.fullmatch(r"[a-z]", word) or re.fullmatch(r"([a-z]\.)+[a-z]", word):
                continue
            if word in NUM_ABBREVIATIONS and nxt.isdigit():
                continue
        out.append(text[start:end].strip())
        start = end
    if text[start:].strip():
        out.append(text[start:].strip())
    return out


def quote(s, n=90):
    s = re.sub(r"\s+", " ", s).strip()
    return s if len(s) <= n else s[:n - 3].rstrip() + "..."


def loc(block, text=None):
    return {"line": block["line"], "section": block.get("section") or "(top)", "quote": quote(text or block["raw"])}


# --------------------------------------------------------------------------- analysis helpers

class Article:
    def __init__(self, md):
        self.md = md
        self.meta, self.blocks = parse_markdown(md)
        self.h1_index = next((k for k, b in enumerate(self.blocks) if b["type"] == "h" and b["level"] == 1), -1)
        self.body = self.blocks[self.h1_index + 1:] if self.h1_index >= 0 else self.blocks
        # token stream of all blocks (headings included) with positions
        self.word_count = sum(len(tokens(s)) for b in self.blocks for s in b["segments"])
        # body token positions: list of (block, segment, start_index)
        pos, self.body_spans = 0, []
        for b in self.body:
            for s in b["segments"]:
                t = tokens(s)
                self.body_spans.append((b, s, t, pos))
                pos += len(t)
        self.paragraph1 = next((b for b in self.body if b["type"] == "p"), None)
        self.headings = [b for b in self.blocks if b["type"] == "h"]
        self.links = []
        for k, b in enumerate(self.blocks):
            for m in LINK_RE.finditer(b["raw"]):
                self.links.append(dict(text=strip_inline(m.group(1)), url=m.group(2), block=b, bi=k))

    def sections(self, max_level=6):
        """Yield (heading_block, [blocks]) for each heading; content runs until next heading of same or higher level."""
        out = []
        for k, b in enumerate(self.blocks):
            if b["type"] != "h" or b["level"] > max_level:
                continue
            content = []
            for b2 in self.blocks[k + 1:]:
                if b2["type"] == "h" and b2["level"] <= b["level"]:
                    break
                content.append(b2)
            out.append((b, content))
        return out

    def section_by_id(self, hid):
        for h, content in self.sections():
            if h.get("id") == hid:
                return h, content
        return None, []


def kw_occurrences(art, kw_toks):
    occ = []
    for b in art.blocks:
        for s in b["segments"]:
            for _ in find_seq(tokens(s), kw_toks):
                occ.append(loc(b, s))
    return occ


def related_parts(main_kw, related):
    """Differing parts of each related keyword (maximal runs of words not in the main KW), deduplicated."""
    main = {stem(t) for t in tokens(main_kw)}
    seen, req, opt = {}, [], []
    uniq = []
    for r in related:
        if norm(r) not in [norm(u) for u in uniq]:
            uniq.append(r)
    for idx, r in enumerate(uniq):
        run, parts = [], []
        for t in tokens(r):
            if stem(t) in main:
                if run:
                    parts.append(run)
                run = []
            else:
                run.append(t)
        if run:
            parts.append(run)
        for p in parts:
            key = " ".join(stem(t) for t in p)
            if key in seen:
                seen[key]["from"].append(r)
                if idx < 20 and seen[key] in opt:
                    opt.remove(seen[key])
                    req.append(seen[key])
                continue
            entry = {"part": " ".join(p), "tokens": p, "from": [r]}
            seen[key] = entry
            (req if idx < 20 else opt).append(entry)
    return req, opt


def density_band(words):
    return (0.3, 0.5) if words >= 1000 else (0.2, 0.4)


def uses_range(words):
    lo, hi = density_band(words)
    return math.ceil(lo * words / 100), math.floor(hi * words / 100)


def domain_of(url):
    try:
        h = urllib.parse.urlparse(url if "://" in url else "https://" + url).hostname or ""
    except ValueError:
        return ""
    return h.lower().removeprefix("www.")


def norm_url(u):
    p = urllib.parse.urlparse(u)
    return (domain_of(u) + (p.path.rstrip("/") or "/")).lower()


# --------------------------------------------------------------------------- network (sitemap, serp, pages)

def http_get(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*", "Accept-Encoding": "identity"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read()
        cs = r.headers.get_content_charset() or "utf-8"
        return data.decode(cs, errors="replace"), r.geturl()


def parse_locs(xml):
    return [htmlmod.unescape(x.strip()) for x in re.findall(r"<loc>\s*(.*?)\s*</loc>", xml, re.S | re.I)]


def fetch_sitemap_urls(site=None, sitemap=None, limit_children=60):
    """Returns (urls, source, error). `sitemap` may be a URL or a local file (XML or one URL per line)."""
    if sitemap and os.path.exists(sitemap):
        text = Path(sitemap).read_text(encoding="utf-8", errors="replace")
        urls = parse_locs(text) if "<loc" in text.lower() else [l.strip() for l in text.splitlines() if l.strip().startswith("http")]
        return urls, sitemap, None
    candidates = []
    if sitemap:
        candidates.append(sitemap)
    elif site:
        base = "https://" + domain_of(site)
        try:
            robots, _ = http_get(base + "/robots.txt", timeout=15)
            candidates += re.findall(r"(?im)^\s*sitemap:\s*(\S+)", robots)
        except Exception:
            pass
        candidates += [base + p for p in ("/sitemap_index.xml", "/sitemap.xml", "/wp-sitemap.xml")]
    errors = []
    for c in dict.fromkeys(candidates):
        try:
            xml, _ = http_get(c)
        except Exception as e:
            errors.append(f"{c}: {e}")
            continue
        low = xml[:3000].lower()
        if "<urlset" not in low and "<sitemapindex" not in low:
            errors.append(f"{c}: not a sitemap (returned a web page)")
            continue
        urls = []
        if "<sitemapindex" in low:
            for child in parse_locs(xml)[:limit_children]:
                try:
                    cx, _ = http_get(child)
                    urls += parse_locs(cx)
                except Exception as e:
                    errors.append(f"{child}: {e}")
        else:
            urls = parse_locs(xml)
        if urls:
            return list(dict.fromkeys(urls)), c, None
    return [], None, "; ".join(errors) or "no sitemap found (pass --sitemap)"


def load_env():
    for p in (Path.cwd() / ".env", HERE / ".env", HERE.parent / ".env"):
        if p.exists():
            for line in p.read_text().splitlines():
                m = re.match(r"\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$", line)
                if m and m.group(1) not in os.environ:
                    os.environ[m.group(1)] = m.group(2).strip().strip("\"'")


class PageParser(HTMLParser):
    SKIP = {"script", "style", "noscript", "svg", "template", "form"}
    CHROME = {"nav", "header", "footer", "aside"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0
        self.chrome = 0
        self.main = 0
        self.cur = None
        self.data = {"all": self._empty(), "main": self._empty()}
        self.title = ""
        self._in_title = False

    @staticmethod
    def _empty():
        return {"headings": [], "tables": 0, "orderedLists": 0, "unorderedLists": 0, "words": 0}

    def _targets(self):
        t = [self.data["all"]]
        if self.main:
            t.append(self.data["main"])
        return t

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip += 1
        elif tag in self.CHROME:
            self.chrome += 1
        if tag in ("main", "article"):
            self.main += 1
        if tag == "title":
            self._in_title = True
        if self.skip or self.chrome:
            return
        if tag in ("h2", "h3", "h4"):
            self.cur = [int(tag[1]), ""]
        for d in self._targets():
            if tag == "table":
                d["tables"] += 1
            elif tag == "ol":
                d["orderedLists"] += 1
            elif tag == "ul":
                d["unorderedLists"] += 1

    def handle_endtag(self, tag):
        if tag in self.SKIP:
            self.skip = max(0, self.skip - 1)
        elif tag in self.CHROME:
            self.chrome = max(0, self.chrome - 1)
        if tag == "title":
            self._in_title = False
        if tag in ("h2", "h3", "h4") and self.cur:
            text = re.sub(r"\s+", " ", self.cur[1]).strip()
            if text:
                for d in self._targets():
                    d["headings"].append({"level": self.cur[0], "text": text})
            self.cur = None
        if tag in ("main", "article"):
            self.main = max(0, self.main - 1)

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if self.skip or self.chrome:
            return
        if self.cur is not None:
            self.cur[1] += data
        n = len(TOKEN_RE.findall(data))
        for d in self._targets():
            d["words"] += n


def analyze_page(html_text):
    p = PageParser()
    try:
        p.feed(html_text)
    except Exception:
        pass
    d = p.data["main"] if p.data["main"]["words"] > 150 else p.data["all"]
    faq = bool(re.search(r'"@type"\s*:\s*"FAQPage"', html_text)) or any(
        re.search(r"\bfaqs?\b|frequently asked|people also ask", h["text"], re.I) for h in d["headings"])
    return {"title": re.sub(r"\s+", " ", p.title).strip(), "wordCount": d["words"], "headings": d["headings"],
            "tables": d["tables"], "orderedLists": d["orderedLists"], "unorderedLists": d["unorderedLists"], "faq": faq}


# --------------------------------------------------------------------------- checks

CHECK_RULES = {
    "H1_single": "exactly one H1",
    "C_paragraph_length": "every paragraph has 1-4 sentences",
    "E_density": "main KW density in band (exact phrase, headings included)",
    "D1_first_150": "main KW in the first 150 body words",
    "D2_h2_kw": "an H2 contains the main KW or a clear part of it",
    "D3_title_sentence": "a paragraph after word 150 starts with the main KW",
    "F_related_parts": "every differing part of related KWs 1-20 appears",
    "A_intent_block": "intent format right after paragraph 1",
    "G_internal_links": "1-3 internal links, 2-4 word anchors, not in paragraph 1, not adjacent",
    "ANCHOR_h2_ids": "every H2 has a unique id",
    "ANCHOR_links_resolve": "every #id link resolves",
    "META_title_start": "meta title starts with the main KW",
    "META_title_width": "meta title 580px or less (Arial 20px)",
    "META_title_words": "meta title uses only keyword words (no synonyms)",
    "META_desc_start": "meta description starts with the main KW",
    "META_desc_width": "meta description 680px or less (Arial 14px)",
    "STRUCT_headings": "every merged competitor heading is covered",
    "STRUCT_elements": "every planned/competitor table, list, steps and FAQ is included",
    "B_filler": "no banned filler phrases",
    "B_repetition": "no near-duplicate sentences",
    "HTML_output": "clean semantic HTML",
    "R_fact_sources": "facts have 2+ source domains and an as-of date (evidence)",
    "R_info_gain": "an information-gain point in every H2 (evidence)",
    "B_em_dash": "no em dashes (finalize replaces them)",
}
EVIDENCE = {"R_fact_sources", "R_info_gain", "B_em_dash"}
INTENTS = {"list", "navigational", "small-table", "large-table", "comparison", "how-to", "definition",
           "transactional", "tool"}
INTENT_ALIASES = {"informational": "definition", "quick-answer": "definition", "steps": "how-to", "howto": "how-to",
                  "vs": "comparison", "table": "small-table", "calculator": "tool", "data": "large-table"}


def result(cid, ok, detail="", failures=None, status=None):
    return {"id": cid, "rule": CHECK_RULES[cid], "hard": cid not in EVIDENCE,
            "status": status or ("pass" if ok else ("warn" if cid in EVIDENCE else "fail")),
            "detail": detail, "failures": failures or []}


def load_filler(path=None):
    p = Path(path) if path else HERE / "filler.txt"
    if not p.exists():
        return []
    return [l.strip() for l in p.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]


def check_intent(art, intent):
    if not intent:
        return result("A_intent_block", False, "intent unknown: pass --intent or set intent in front matter",
                      status="skip")
    p1 = art.paragraph1
    if not p1:
        return result("A_intent_block", False, "no paragraph 1 found after the H1")
    k = art.blocks.index(p1)
    nxt = [b for b in art.blocks[k + 1:k + 3]]
    first = nxt[0] if nxt else None
    where = [loc(first)] if first else [loc(p1)]
    hash_links = lambda bs: [m.group(2) for b in bs for m in LINK_RE.finditer(b["raw"]) if m.group(2).startswith("#")]
    page_links = lambda bs: [m.group(2) for b in bs for m in LINK_RE.finditer(b["raw"]) if not m.group(2).startswith("#")]

    def target_has(hid, types):
        _, content = art.section_by_id(hid.lstrip("#"))
        return any(b["type"] in types for b in content)

    if first is None:
        return result("A_intent_block", False, "nothing follows paragraph 1", [loc(p1)])
    if first["type"] == "h":
        return result("A_intent_block", False,
                      f"a heading follows paragraph 1; the {intent} block must come right after it", where)
    if intent == "list":
        if first["type"] in ("ol", "ul"):
            linked = sum(1 for it in first["items"] if re.search(r"\]\(#", it))
            if linked >= max(1, math.ceil(len(first["items"]) / 2)):
                return result("A_intent_block", True, f"list TOC with {linked} id links")
            return result("A_intent_block", False, "the list after paragraph 1 must link each item to its #id", where)
        return result("A_intent_block", False, "list intent needs a numbered TOC of the list items after paragraph 1", where)
    if intent in ("navigational", "transactional"):
        if page_links([first]):
            return result("A_intent_block", True, f"link right after paragraph 1: {page_links([first])[0]}")
        return result("A_intent_block", False, f"{intent} intent needs the actual link right after paragraph 1", where)
    if intent == "tool":
        if page_links([first]) or hash_links([first]):
            return result("A_intent_block", True, "link to the tool right after paragraph 1")
        return result("A_intent_block", False, "tool intent needs a link to the tool (page or #id) right after paragraph 1", where)
    if intent == "small-table":
        if first["type"] == "table":
            if first["data_rows"] > 8:
                return result("A_intent_block", False,
                              f"table has {first['data_rows']} rows; over ~6 rows use the large-table format", where)
            return result("A_intent_block", True, f"table with {first['data_rows']} rows right after paragraph 1")
        return result("A_intent_block", False, "small-table intent needs the table itself right after paragraph 1", where)
    if intent == "large-table":
        hl = hash_links(nxt)
        if hl and any(b["type"] == "p" for b in nxt):
            if any(target_has(h, {"table"}) for h in hl):
                return result("A_intent_block", True, "id link to the table plus an answer paragraph")
            return result("A_intent_block", False, f"{hl[0]} does not point to a section containing a table", where)
        return result("A_intent_block", False, "large-table intent needs a #id link to the table and a short answer paragraph", where)
    if intent == "comparison":
        if first["type"] == "p" and hash_links(nxt):
            return result("A_intent_block", True, "decisive differences paragraph with a link to the full comparison")
        return result("A_intent_block", False,
                      "comparison intent needs a paragraph with the 1-3 decisive differences and a #id link to the full comparison", where)
    if intent == "how-to":
        if first["type"] == "ol" and len(first["items"]) <= 5:
            return result("A_intent_block", True, f"{len(first['items'])} steps right after paragraph 1")
        hl = hash_links(nxt)
        if hl and first["type"] == "p":
            if any(target_has(h, {"ol"}) for h in hl):
                return result("A_intent_block", True, "one-line answer with a link to the steps")
            return result("A_intent_block", False, f"{hl[0]} does not point to a section with numbered steps", where)
        return result("A_intent_block", False, "how-to intent needs the steps (5 or fewer) or a one-line answer plus a #id link to the steps", where)
    if intent == "definition":
        if first["type"] == "p":
            n = len(split_sentences(first["segments"][0]))
            if 1 <= n <= 3:
                return result("A_intent_block", True, f"direct answer in {n} sentence(s)")
            return result("A_intent_block", False, f"answer paragraph has {n} sentences (needs 1-3)", where)
        return result("A_intent_block", False, "definition intent needs a 1-3 sentence direct answer as paragraph 2", where)
    return result("A_intent_block", False, f"unknown intent '{intent}'", status="skip")


def validate(md, kw, related=(), site="", intent=None, research=None, competitors=None, sitemap_urls=None,
             overrides=(), brand=None, filler_path=None, loose=False):
    art = Article(md)
    kw_t = tokens(kw)
    res = []
    W = art.word_count
    meta = art.meta
    intent = intent or meta.get("intent") or (research or {}).get("intent")
    intent = INTENT_ALIASES.get((intent or "").lower(), (intent or "").lower()) or None

    # H1
    h1s = [b for b in art.headings if b["level"] == 1]
    res.append(result("H1_single", len(h1s) == 1, f"{len(h1s)} H1 found", [loc(b) for b in h1s[1:]]))

    # C paragraphs
    bad = []
    for b in art.blocks:
        if b["type"] != "p":
            continue
        n = len(split_sentences(b["segments"][0]))
        if not 1 <= n <= 4:
            bad.append(dict(loc(b), quote=f"{n} sentences: " + quote(b["raw"], 70)))
    res.append(result("C_paragraph_length", not bad, f"{len(bad)} paragraph(s) over 4 sentences" if bad else "all paragraphs 1-4 sentences", bad))

    # E density
    occ = kw_occurrences(art, kw_t)
    lo_u, hi_u = uses_range(W)
    band = density_band(W)
    dens = len(occ) / W * 100 if W else 0
    ok = band[0] <= round(dens, 4) <= band[1]
    allowed_txt = f"{lo_u}-{hi_u} uses" if hi_u >= lo_u else "no whole number of uses fits"
    detail = f"{len(occ)} uses in {W} words = {dens:.2f}%; allowed {band[0]}-{band[1]}% = {allowed_txt}"
    min_needed = 2 + (1 if h1s and find_seq(tokens(h1s[0]["text"]), kw_t) else 0)
    if hi_u < min_needed:
        need_words = math.ceil(min_needed / (band[1] / 100))
        detail += (f". Impossible at this length: Rule D needs at least {min_needed} exact uses, which needs about "
                   f"{need_words}+ words (or override E_density)")
    res.append(result("E_density", ok, detail, occ if not ok and len(occ) > hi_u else []))

    # D1
    d1 = False
    for b, s, t, start in art.body_spans:
        if start >= 150:
            break
        if any(start + i + len(kw_t) <= 150 for i in find_seq(t, kw_t)):
            d1 = True
            break
    res.append(result("D1_first_150", d1, "found in the first 150 body words" if d1 else "main KW not in the first 150 body words",
                      [] if d1 else ([loc(art.paragraph1)] if art.paragraph1 else [])))

    # D2
    n = len(kw_t)
    part_len = max(1, math.ceil(n / 2))
    parts = [kw_t[i:i + part_len] for i in range(n - part_len + 1)]
    parts = [p for p in parts if any(t not in STOPWORDS for t in p)]
    h2s = [b for b in art.headings if b["level"] == 2]
    hit = None
    for h in h2s:
        ht = tokens(h["text"])
        if find_seq(ht, kw_t) or any(find_seq(ht, p, loose=True) for p in parts):
            hit = h
            break
    res.append(result("D2_h2_kw", bool(hit), f'H2 "{hit["text"]}"' if hit else
                      f"no H2 contains the main KW or a part of it ({', '.join(' '.join(p) for p in parts)})"))

    # D3
    d3 = None
    for b, s, t, start in art.body_spans:
        if b["type"] == "p" and start >= 150 and t[:len(kw_t)] == kw_t:
            d3 = b
            break
    res.append(result("D3_title_sentence", bool(d3), f"line {d3['line']}" if d3 else
                      "no paragraph after word 150 starts with the main KW"))

    # F related parts
    req, opt = related_parts(kw, list(related))
    all_t = [tokens(s) for b in art.blocks for s in b["segments"]]
    present = lambda p: any(find_seq(t, p["tokens"], loose=True, prefix=loose) for t in all_t)
    missing = [p["part"] for p in req if not present(p)]
    opt_missing = [p["part"] for p in opt if not present(p)]
    if not related:
        res.append(result("F_related_parts", True, "no related keywords given"))
    else:
        d = f"{len(req) - len(missing)}/{len(req)} required parts present"
        if missing:
            d += "; missing: " + ", ".join(f'"{m}"' for m in missing)
        if opt:
            d += f" (optional parts from KW 21+: {len(opt) - len(opt_missing)}/{len(opt)})"
        res.append(result("F_related_parts", not missing, d))
        res[-1]["parts"] = [{"part": p["part"], "present": present(p), "required": p in req} for p in req + opt]

    # A intent
    res.append(check_intent(art, intent))

    # G internal links
    site_dom = domain_of(site) if site else ""
    internal = []
    for l in art.links:
        u = l["url"]
        if u.startswith("#") or u.startswith("mailto:") or u.startswith("tel:"):
            continue
        if u.startswith("/") or (site_dom and domain_of(u) == site_dom):
            internal.append(l)
    fails = []
    if not site_dom:
        res.append(result("G_internal_links", False, "pass --site to check internal links", status="skip"))
    else:
        if not 1 <= len(internal) <= 3:
            fails.append({"line": 0, "section": "", "quote": f"{len(internal)} internal links (needs 1-3)"})
        content_idx = {id(b): k for k, b in enumerate([b for b in art.blocks if b["type"] != "h"])}
        for l in internal:
            nw = len(tokens(l["text"]))
            if not 2 <= nw <= 4:
                fails.append(loc(l["block"], f'anchor "{l["text"]}" has {nw} words (needs 2-4)'))
            if l["block"] is art.paragraph1:
                fails.append(loc(l["block"], f'link "{l["text"]}" is in paragraph 1'))
            if sitemap_urls is not None and norm_url(l["url"] if "://" in l["url"] else "https://" + site_dom + l["url"]) not in sitemap_urls:
                fails.append(loc(l["block"], f'{l["url"]} is not in the sitemap'))
            slug_t = {stem(t) for t in tokens(urllib.parse.urlparse(l["url"]).path.replace("-", " ").replace("/", " "))}
            kw_c = {stem(t) for t in kw_t if t not in STOPWORDS}
            if kw_c and kw_c <= slug_t:
                fails.append(loc(l["block"], f'{l["url"]} looks like it targets the main KW (would compete)'))
        for a in range(len(internal)):
            for b2 in range(a + 1, len(internal)):
                ia, ib = content_idx.get(id(internal[a]["block"])), content_idx.get(id(internal[b2]["block"]))
                if ia is not None and ib is not None and abs(ia - ib) <= 1:
                    fails.append(loc(internal[b2]["block"],
                                     f'"{internal[a]["text"]}" and "{internal[b2]["text"]}" are in the same or adjacent blocks'))
        d = f"{len(internal)} internal link(s): " + ", ".join(f'"{l["text"]}" -> {l["url"]}' for l in internal)
        if sitemap_urls is None:
            d += " (sitemap not loaded: membership not verified)"
        res.append(result("G_internal_links", not fails, d, fails))
        res[-1]["links"] = [{"anchor": l["text"], "url": l["url"]} for l in internal]

    # ANCHOR ids
    ids = [b.get("id") for b in art.headings if b.get("id")]
    no_id = [loc(b) for b in h2s if not b.get("id")]
    dup = sorted({i for i in ids if ids.count(i) > 1})
    res.append(result("ANCHOR_h2_ids", not no_id and not dup,
                      ("duplicate ids: " + ", ".join(dup) + ". " if dup else "") + (f"{len(no_id)} H2 without {{#id}}" if no_id else f"{len(h2s)} H2 ids"),
                      no_id))
    bad = [loc(l["block"], f'{l["url"]} has no matching heading id') for l in art.links
           if l["url"].startswith("#") and l["url"][1:] not in ids]
    nh = sum(1 for l in art.links if l["url"].startswith("#"))
    res.append(result("ANCHOR_links_resolve", not bad, f"{nh - len(bad)}/{nh} #id links resolve", bad))

    # META
    title, desc = meta.get("meta_title", ""), meta.get("meta_description", "")
    tw, dw = px_width(title, 20), px_width(desc, 14)
    res.append(result("META_title_start", bool(title) and tokens(title)[:len(kw_t)] == kw_t,
                      f'"{title}"' if title else "meta_title missing from front matter"))
    res.append(result("META_title_width", bool(title) and tw <= 580, f"{tw}px (aim 520-580px)"))
    allowed = {stem(t) for t in kw_t} | {stem(t) for r in related for t in tokens(r)}
    title_core = title
    if brand and title.lower().rstrip().endswith(brand.lower()):
        title_core = re.sub(r"\s*[|\-–:]\s*$", "", title[:len(title.rstrip()) - len(brand)])
    extra = [t for t in tokens(title_core) if t not in STOPWORDS and not re.fullmatch(r"\d[\d.,:/%]*", t)
             and stem(t) not in allowed]
    res.append(result("META_title_words", bool(title) and not extra,
                      "only keyword words" if not extra else "words not in any keyword: " + ", ".join(dict.fromkeys(extra))))
    res.append(result("META_desc_start", bool(desc) and tokens(desc)[:len(kw_t)] == kw_t,
                      f'"{quote(desc, 70)}"' if desc else "meta_description missing from front matter"))
    res.append(result("META_desc_width", bool(desc) and dw <= 680, f"{dw}px (aim 620-680px)"))

    # STRUCT headings
    sections = art.sections()
    sec_words = [set(content_words(h["text"] + " " + " ".join(s for b in c for s in b["segments"]))) for h, c in sections]
    head_words = [set(content_words(h["text"])) for h in art.headings]
    comp_heads = list((research or {}).get("competitorHeadings") or [])
    if not comp_heads and competitors:
        for pg in competitors.get("pages", competitors if isinstance(competitors, list) else []):
            for h in pg.get("headings", []) or []:
                comp_heads.append(h["text"] if isinstance(h, dict) else h)
    if not comp_heads:
        res.append(result("STRUCT_headings", False, "needs research.json with competitorHeadings", status="skip"))
    else:
        uncovered, ignored, seen = [], 0, set()
        for ch in comp_heads:
            key = norm(ch).strip()
            if key in seen:
                continue
            seen.add(key)
            base = re.sub(r"\(.*?\)", "", ch)
            if NAV_HEADING_RE.match(base.strip()):
                ignored += 1
                continue
            alts = [a for a in base.split("/") if a.strip()]
            alts += [x for grp in re.findall(r"\((.*?)\)", ch) for x in re.split(r"[;,]", grp) if x.strip()]
            covered = False
            for a in alts:
                cw = set(content_words(a))
                if not cw:
                    continue
                need = math.ceil(0.6 * len(cw))
                if any(len(cw & hw) >= need for hw in head_words) or any(len(cw & sw) >= need for sw in sec_words):
                    covered = True
                    break
            if not covered and any(content_words(a) for a in alts):
                uncovered.append(ch)
        total = len(seen) - ignored
        res.append(result("STRUCT_headings", not uncovered,
                          f"{total - len(uncovered)}/{total} competitor headings covered" + (f" ({ignored} navigation headings ignored)" if ignored else ""),
                          [{"line": 0, "section": "", "quote": f"not covered: {u}"} for u in uncovered]))

    # STRUCT elements
    want = []
    for o in (research or {}).get("outline", []) or []:
        el = o.get("element", "none")
        if el and el != "none":
            want.append(("outline", o, el))
    pages = []
    if competitors:
        pages = [p for p in competitors.get("pages", []) if not p.get("error")]
        if sum(1 for p in pages if p.get("tables")) >= 1:
            want.append(("competitors", None, "table"))
        if sum(1 for p in pages if p.get("orderedLists")) >= 2:
            want.append(("competitors", None, "ol"))
        if sum(1 for p in pages if p.get("faq")) >= 2:
            want.append(("competitors", None, "faq"))
    if not want:
        res.append(result("STRUCT_elements", False, "needs research.json outline elements or competitors.json", status="skip"))
    else:
        def has_el(blocks, heading, el):
            types = [b["type"] for b in blocks]
            if el in ("table", "comparison"):
                return "table" in types
            if el == "ol":
                return "ol" in types
            if el == "ul":
                return "ul" in types or "ol" in types
            if el == "link":
                return any(LINK_RE.search(b["raw"]) for b in blocks)
            if el == "faq":
                q = sum(1 for b in blocks if (b["type"] == "h" and b["text"].rstrip().endswith("?"))
                        or (b["type"] == "p" and re.match(r"^\s*(\*\*|__)?[^.!]{5,200}\?", b["raw"])))
                return q >= 2 or bool(heading and re.search(r"\bfaqs?\b|frequently asked", heading["text"], re.I) and blocks)
            return True
        fails = []
        for src, o, el in want:
            if src == "outline":
                h, content = art.section_by_id(o.get("id", ""))
                if not h:
                    for hh, cc in sections:
                        if norm(hh["text"]) == norm(o.get("text", "")):
                            h, content = hh, cc
                            break
                if not h:
                    fails.append({"line": 0, "section": "", "quote": f'section "{o.get("text") or o.get("id")}" ({el}) not found'})
                elif not has_el(content, h, el):
                    fails.append(dict(loc(h), quote=f'"{h["text"]}" needs a {el}'))
            else:
                if not has_el(art.blocks, None, el) and not any(re.search(r"\bfaqs?\b|frequently asked", h["text"], re.I) for h in art.headings if el == "faq"):
                    fails.append({"line": 0, "section": "", "quote": f"competitors have a {el} but the article has none"})
        res.append(result("STRUCT_elements", not fails, f"{len(want) - len(fails)}/{len(want)} required elements present", fails))

    # B filler
    phrases = load_filler(filler_path)
    fails = []
    for b in art.blocks:
        txt = norm(" ".join(b["segments"]))
        for ph in phrases:
            if re.search(r"(?<!\w)" + re.escape(norm(ph)) + r"(?!\w)", txt):
                fails.append(loc(b, f'"{ph}" in: ' + quote(" ".join(b["segments"]), 60)))
    res.append(result("B_filler", not fails, f"{len(fails)} filler phrase(s)" if fails else f"none of {len(phrases)} banned phrases", fails))

    # B repetition
    sents = []
    for b in art.blocks:
        if b["type"] in ("p", "ul", "ol"):
            for s in b["segments"]:
                for x in split_sentences(s):
                    cw = content_words(x)
                    if len(cw) >= 6:
                        sents.append((b, x, set(cw), " ".join(cw)))
    fails = []
    for a in range(len(sents)):
        for c in range(a + 1, len(sents)):
            A, B = sents[a], sents[c]
            jac = len(A[2] & B[2]) / len(A[2] | B[2])
            if jac >= 0.75 or (jac >= 0.5 and SequenceMatcher(None, A[3], B[3]).ratio() >= 0.85):
                fails.append(loc(B[0], f'near-duplicate of line {A[0]["line"]}: ' + quote(B[1], 70)))
    res.append(result("B_repetition", not fails, f"{len(fails)} near-duplicate sentence(s)" if fails else "no near-duplicates", fails))

    # HTML output
    html_out = render_html(art, site)
    raw_html = [loc(b, RAW_HTML_RE.search(b["raw"]).group(0)) for b in art.blocks if RAW_HTML_RE.search(b["raw"])]
    probs = []
    if html_out.count("<h1") != 1:
        probs.append("rendered HTML does not have exactly one h1")
    if re.search(r"<h2(?![^>]*\bid=)", html_out):
        probs.append("an h2 has no id")
    if re.search(r"\sstyle=|<script", html_out, re.I):
        probs.append("inline style or script")
    res.append(result("HTML_output", not probs and not raw_html,
                      "; ".join(probs + (["raw HTML in the markdown"] if raw_html else [])) or "clean semantic HTML", raw_html))

    # Evidence
    facts = (research or {}).get("facts")
    if facts is None:
        res.append(result("R_fact_sources", False, "needs research.json facts", status="skip"))
    else:
        weak = []
        for f in facts:
            src = f.get("sources") or []
            if src == ["user-notes"]:
                continue
            doms = {domain_of(s) for s in src if s}
            if len(doms) < 2 or not f.get("asOf"):
                weak.append({"line": 0, "section": f.get("heading", ""),
                             "quote": f'{len(doms)} domain(s){"" if f.get("asOf") else ", no asOf"}: {quote(f.get("fact", ""), 60)}'})
        res.append(result("R_fact_sources", not weak, f"{len(facts) - len(weak)}/{len(facts)} facts with 2+ domains and a date", weak))
    ig = (research or {}).get("infoGain")
    if ig is None:
        res.append(result("R_info_gain", False, "needs research.json infoGain", status="skip"))
    else:
        by_id = {}
        for g in ig:
            by_id.setdefault(g.get("h2Id"), []).append(g.get("point", ""))
        weak = []
        for h in h2s:
            pts = by_id.get(h.get("id"))
            if not pts:
                weak.append(dict(loc(h), quote=f'no info-gain point for "{h["text"]}"'))
                continue
            _, content = art.section_by_id(h.get("id"))
            sw = set(content_words(" ".join(s for b in content for s in b["segments"])))
            if not any(len(set(content_words(p)) & sw) >= math.ceil(0.6 * max(1, len(set(content_words(p))))) for p in pts):
                weak.append(dict(loc(h), quote=f'info-gain point not found in "{h["text"]}"'))
        res.append(result("R_info_gain", not weak, f"{len(h2s) - len(weak)}/{len(h2s)} H2 sections with an info-gain point", weak))

    # Em dash (warning; finalize fixes it)
    em = [loc(b, b["raw"]) for b in art.blocks if "—" in b["raw"]]
    if "—" in title or "—" in desc:
        em.insert(0, {"line": 1, "section": "front matter", "quote": "em dash in meta title/description"})
    res.append(result("B_em_dash", not em, f"{len(em)} block(s) with em dashes" if em else "none", em))

    for r in res:
        if r["id"] in overrides and r["status"] in ("fail", "warn", "skip"):
            r["status"] = "overridden"
    hard = [r for r in res if r["hard"]]
    passed = not any(r["status"] == "fail" for r in hard)
    return {
        "mainKw": kw, "passed": passed, "intent": intent,
        "metrics": {"words": W, "kwCount": len(occ), "density": round(dens, 3), "densityBand": list(band),
                    "allowedUses": [lo_u, hi_u], "metaTitle": title, "metaTitlePx": tw,
                    "metaDescription": desc, "metaDescriptionPx": dw},
        "checks": res,
    }


def format_report(r):
    m = r["metrics"]
    lines = [f'SEO check: "{r["mainKw"]}"  |  {m["words"]} words  |  KW {m["kwCount"]}x = {m["density"]}% '
             f'(band {m["densityBand"][0]}-{m["densityBand"][1]}%, {m["allowedUses"][0]}-{m["allowedUses"][1]} uses)  |  intent: {r["intent"] or "?"}',
             f'Meta title {m["metaTitlePx"]}px / 580  |  meta description {m["metaDescriptionPx"]}px / 680', ""]
    tag = {"pass": "PASS", "fail": "FAIL", "warn": "WARN", "skip": "SKIP", "overridden": "OVRD"}
    for c in r["checks"]:
        label = c["id"] + (" (evidence)" if not c["hard"] else "")
        lines.append(f'{tag[c["status"]]}  {label:<32} {c["detail"]}')
        if c["status"] in ("fail", "warn"):
            for f in c["failures"][:25]:
                where = f'at line {f["line"]} ({f["section"]}): ' if f.get("line") else ""
                lines.append(f'        {where}"{f["quote"]}"')
            if len(c["failures"]) > 25:
                lines.append(f'        ... and {len(c["failures"]) - 25} more')
        if c["id"] == "F_related_parts" and c.get("parts"):
            lines.append("        " + "  ".join(f'{"✓" if p["present"] else "✗"} {p["part"]}{"" if p["required"] else " (opt)"}' for p in c["parts"]))
    hard = [c for c in r["checks"] if c["hard"]]
    np = sum(1 for c in hard if c["status"] == "pass")
    no = sum(1 for c in hard if c["status"] == "overridden")
    ns = sum(1 for c in hard if c["status"] == "skip")
    lines += ["", f'Hard checks: {np} pass, {sum(1 for c in hard if c["status"] == "fail")} fail, {no} overridden, {ns} skipped  ->  '
                  f'{"PASSED" if r["passed"] else "FAILED"}']
    return "\n".join(lines)


# --------------------------------------------------------------------------- HTML

def render_inline(text, site_dom):
    out, pos = [], 0

    def fmt(s):
        s = htmlmod.escape(s, quote=False)
        s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
        s = re.sub(r"\*\*(.+?)\*\*|__(.+?)__", lambda m: f"<strong>{m.group(1) or m.group(2)}</strong>", s)
        s = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", s)
        return s

    for m in LINK_RE.finditer(text):
        out.append(fmt(text[pos:m.start()]))
        href, label = m.group(2), m.group(1)
        attrs = ""
        if href.startswith("/") and site_dom:
            href = f"https://{site_dom}{href}"
        elif href.startswith("http") and domain_of(href) != site_dom:
            attrs = ' target="_blank" rel="noopener"'
        out.append(f'<a href="{htmlmod.escape(href)}"{attrs}>{fmt(label)}</a>')
        pos = m.end()
    out.append(fmt(text[pos:]))
    return "".join(out)


def render_html(art, site="", lang="en"):
    sd = domain_of(site) if site else ""
    meta = art.meta
    body = []
    for b in art.blocks:
        t = b["type"]
        if t == "h":
            raw = HEADING_RE.match(b["raw"]).group(2)
            raw = ID_RE.sub("", raw)
            hid = b.get("id") or (slugify(b["text"]) if b["level"] > 1 else None)
            idattr = f' id="{htmlmod.escape(hid)}"' if hid else ""
            body.append(f'<h{b["level"]}{idattr}>{render_inline(raw, sd)}</h{b["level"]}>')
        elif t == "p":
            body.append(f"<p>{render_inline(b['raw'], sd)}</p>")
        elif t in ("ol", "ul"):
            items = "\n".join(f"  <li>{render_inline(x, sd)}</li>" for x in b["items"])
            body.append(f"<{t}>\n{items}\n</{t}>")
        elif t == "table":
            rows = b["rows"]
            if not rows:
                continue
            head = "".join(f"<th>{render_inline(c, sd)}</th>" for c in rows[0])
            trs = "\n".join("    <tr>" + "".join(f"<td>{render_inline(c, sd)}</td>" for c in r) + "</tr>" for r in rows[1:])
            body.append(f"<table>\n  <thead><tr>{head}</tr></thead>\n  <tbody>\n{trs}\n  </tbody>\n</table>")
    title = htmlmod.escape(meta.get("meta_title", ""))
    desc = htmlmod.escape(meta.get("meta_description", ""), quote=True)
    return (f'<!DOCTYPE html>\n<html lang="{lang}">\n<head>\n<meta charset="utf-8">\n'
            f'<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>{title}</title>\n'
            f'<meta name="description" content="{desc}">\n</head>\n<body>\n<article>\n' + "\n".join(body) +
            "\n</article>\n</body>\n</html>\n")


# --------------------------------------------------------------------------- commands

def load_json(path):
    if not path:
        return None
    return json.loads(Path(path).read_text(encoding="utf-8"))


def split_list(s):
    return [x.strip() for x in (s or "").split("|") if x.strip()]


def common_args(p):
    p.add_argument("--kw", required=True, help="main keyword")
    p.add_argument("--related", default="", help='related keywords in order, separated by "|"')
    p.add_argument("--site", default="", help="target site domain")
    p.add_argument("--sitemap", help="sitemap URL or local file (XML, or one URL per line)")
    p.add_argument("--no-sitemap", action="store_true", help="skip loading the sitemap")
    p.add_argument("--research", help="research.json")
    p.add_argument("--competitors", help="competitors.json")
    p.add_argument("--intent", help="override the intent from front matter")
    p.add_argument("--overrides", default="", help="check ids set aside by user notes, comma separated")
    p.add_argument("--brand", help="brand suffix at the end of the meta title, ignored by META_title_words")
    p.add_argument("--filler", help="custom filler phrase file (default tool/filler.txt)")
    p.add_argument("--lang", default="en", help="html lang attribute (finalize)")
    p.add_argument("--loose", action="store_true",
                   help="related parts may match inflected forms (laptop -> laptopa); for inflected languages")
    p.add_argument("--json", action="store_true")


def run_checks(a, md):
    research = load_json(a.research)
    competitors = load_json(a.competitors)
    if isinstance(competitors, list):
        competitors = {"pages": competitors}
    sm, note = None, "Sitemap: skipped"
    if a.site and not a.no_sitemap:
        urls, src, err = fetch_sitemap_urls(a.site, a.sitemap)
        if urls:
            sm = {norm_url(u) for u in urls}
            note = f"Sitemap: {len(urls)} URLs from {src}"
        else:
            note = f"Sitemap: not loaded ({err}); internal link URLs not verified"
    ov = [x.strip() for x in a.overrides.split(",") if x.strip()] or list((research or {}).get("overrides") or [])
    r = validate(md, a.kw, split_list(a.related), a.site, a.intent, research, competitors, sm, ov, a.brand, a.filler, a.loose)
    r["sitemapNote"] = note
    return r


def cmd_check(a):
    md = Path(a.article).read_text(encoding="utf-8")
    r = run_checks(a, md)
    print(json.dumps(r, indent=2, ensure_ascii=False) if a.json else format_report(r) + "\n" + r["sitemapNote"])
    return 0 if r["passed"] else 1


def cmd_finalize(a):
    path = Path(a.article)
    md = path.read_text(encoding="utf-8")
    n_em = md.count("—")
    if n_em:
        md = md.replace("—", "-")
        path.write_text(md, encoding="utf-8")
    r = run_checks(a, md)
    slug = slugify(a.kw)
    out = Path(a.out)
    d = out / slug
    d.mkdir(parents=True, exist_ok=True)
    art = Article(md)
    (d / f"{slug}.md").write_text(md, encoding="utf-8")
    (d / f"{slug}.html").write_text(render_html(art, a.site, a.lang), encoding="utf-8")
    r["emDashesReplaced"] = n_em
    (d / "report.json").write_text(json.dumps(r, indent=2, ensure_ascii=False), encoding="utf-8")
    (d / "report.md").write_text("```\n" + format_report(r) + "\n```\n", encoding="utf-8")
    zp = out / f"{slug}.zip"
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(d / f"{slug}.md", f"{slug}.md")
        z.write(d / f"{slug}.html", f"{slug}.html")
    if a.json:
        print(json.dumps(r, indent=2, ensure_ascii=False))
    else:
        print(format_report(r))
        print(f'\nEm dashes replaced with "-": {n_em}' + (f" (also saved to {path})" if n_em else ""))
        print(r["sitemapNote"])
        print(f"Wrote {d}/ and {zp}")
    return 0 if r["passed"] else 1


def cmd_brief(a):
    req, opt = related_parts(a.kw, split_list(a.related))
    sizes = sorted({800, 1000, 1500, 2000, 2500} | ({int(a.words)} if a.words else set()))
    out = {
        "mainKw": a.kw,
        "relatedParts": {"required": [{"part": p["part"], "from": p["from"]} for p in req],
                         "optional": [{"part": p["part"], "from": p["from"]} for p in opt]},
        "density": [{"words": w, "band": list(density_band(w)), "uses": list(uses_range(w))} for w in sizes],
        "placementMinimum": "Rule D needs at least 2 exact uses (first 150 words + a later paragraph start); "
                            "3 if the H1 also contains the main KW. Under ~750 words that can exceed the density cap.",
    }
    if a.site:
        urls, src, err = fetch_sitemap_urls(a.site, a.sitemap)
        out["sitemap"] = {"source": src, "count": len(urls), "error": err}
        words = {stem(t) for t in tokens(a.kw + " " + " ".join(split_list(a.related))) if t not in STOPWORDS}
        kw_c = {stem(t) for t in tokens(a.kw) if t not in STOPWORDS}
        cands = []
        for u in urls:
            if BOILERPLATE_URL_RE.search(urllib.parse.urlparse(u).path) or urllib.parse.urlparse(u).path in ("", "/"):
                continue
            st = {stem(t) for t in tokens(urllib.parse.urlparse(u).path.replace("-", " ").replace("/", " "))}
            c = {"url": u, "score": len(st & words)}
            if kw_c and kw_c <= st:
                c["note"] = "may target the main KW: do not link"
            cands.append(c)
        cands.sort(key=lambda c: (-c["score"], "note" in c, len(c["url"])))
        out["internalLinkCandidates"] = cands[:25]
    print(json.dumps(out, indent=2, ensure_ascii=False))
    return 0


def cmd_serp(a):
    load_env()
    key = os.environ.get("SERPER_API_KEY")
    if not key:
        print("SERPER_API_KEY is not set. Search Google from the target country yourself and save the top 10 as "
              'work/serp.json: {"results":[{"url":"...","title":"..."}]}', file=sys.stderr)
        return 2
    payload = json.dumps({"q": a.keyword, "gl": a.country.lower(), "hl": a.lang.lower(), "num": 10}).encode()
    req = urllib.request.Request("https://google.serper.dev/search", data=payload,
                                 headers={"X-API-KEY": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.loads(r.read().decode())
    except Exception as e:
        print(f"serper.dev request failed: {e}", file=sys.stderr)
        return 1
    out = {"query": a.keyword, "country": a.country.upper(), "lang": a.lang,
           "results": [{"position": x.get("position"), "url": x.get("link"), "title": x.get("title"),
                        "snippet": x.get("snippet")} for x in data.get("organic", [])[:10]],
           "peopleAlsoAsk": [x.get("question") for x in data.get("peopleAlsoAsk", [])],
           "relatedSearches": [x.get("query") for x in data.get("relatedSearches", [])]}
    print(json.dumps(out, indent=2, ensure_ascii=False))
    return 0


def cmd_competitors(a):
    sources = []
    for s in a.inputs:
        if s.endswith(".json") and os.path.exists(s):
            data = json.loads(Path(s).read_text(encoding="utf-8"))
            sources += [x["url"] for x in data.get("results", []) if x.get("url")]
        else:
            sources.append(s)
    pages = []
    for s in sources[:10]:
        entry = {"url": s}
        try:
            if os.path.exists(s):
                text = Path(s).read_text(encoding="utf-8", errors="replace")
            else:
                text, _ = http_get(s)
            entry.update(analyze_page(text))
        except Exception as e:
            entry["error"] = str(e)
        pages.append(entry)
    print(json.dumps({"pages": pages}, indent=2, ensure_ascii=False))
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(prog="seo.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("check", help="run every check and print the report")
    p.add_argument("article")
    common_args(p)
    p.set_defaults(fn=cmd_check)

    p = sub.add_parser("finalize", help="em dashes, checks, HTML, report, zip")
    p.add_argument("article")
    common_args(p)
    p.add_argument("--out", default="out")
    p.set_defaults(fn=cmd_finalize)

    p = sub.add_parser("brief", help="related parts, density targets, internal link candidates")
    p.add_argument("--kw", required=True)
    p.add_argument("--related", default="")
    p.add_argument("--site")
    p.add_argument("--sitemap")
    p.add_argument("--words")
    p.set_defaults(fn=cmd_brief)

    p = sub.add_parser("serp", help="Google top 10 via serper.dev")
    p.add_argument("keyword")
    p.add_argument("--country", default="us")
    p.add_argument("--lang", default="en")
    p.set_defaults(fn=cmd_serp)

    p = sub.add_parser("competitors", help="headings and elements of each page")
    p.add_argument("inputs", nargs="+", help="serp.json, URLs or saved .html files")
    p.set_defaults(fn=cmd_competitors)

    a = ap.parse_args(argv)
    try:
        return a.fn(a)
    except FileNotFoundError as e:
        print(e, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
