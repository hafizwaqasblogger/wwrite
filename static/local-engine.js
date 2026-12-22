/* ============================================================
   Wwrite — Standalone Client-Side Engine (for GitHub Pages)
   Runs automatically when no local Python server is detected.
   ============================================================ */
(function () {
  const STOPWORDS = new Set((
    'a an the and or but nor of to in on at by for from with without into onto over under about above below between ' +
    'as is are was were be been being am do does did done has have had having it its this that these those there here ' +
    'your you yours our we us my me i he she they them their his her what which who whom whose when where why how ' +
    'can could will would shall should may might must not no yes if then than so too very just also more most less ' +
    'all any each every some such own same other up down out off again once vs versus per via'
  ).split(' '));

  const FILLER = [
    "in today's world", "in today's digital age", "in today's fast-paced world", "in the ever-evolving",
    "ever-changing landscape", "it is important to note", "it's important to note", "it is worth noting",
    "it's worth noting", "it should be noted", "it goes without saying", "needless to say",
    "at the end of the day", "in conclusion", "to sum up", "in summary", "all in all",
    "without further ado", "let's dive in", "let's dive into", "dive into", "delve into",
    "look no further", "first and foremost", "when it comes to", "plays a crucial role",
    "plays a vital role", "a testament to", "rest assured", "the world of", "unlock the power",
    "navigating the", "whether you're a", "we hope this", "hope this helps", "feel free to",
    "in this article, we will", "in this guide, we will", "this article will", "read on to",
    "keep reading", "stay tuned", "game-changer"
  ];

  // Approximate Arial advance widths (per 1000 em) for exact-match pixel calculation
  const WCHARS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~';
  const WVALS = [
    278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,
    278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,
    611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,
    556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584
  ];
  const WMAP = {};
  for (let i = 0; i < WCHARS.length; i++) WMAP[WCHARS[i]] = WVALS[i];

  function pxWidth(text, size) {
    let total = 0;
    for (const ch of String(text || '')) {
      total += ((WMAP[ch] || 556) * size) / 1000;
    }
    return Math.round(total);
  }

  function slugify(s) {
    return String(s || 'article').toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/[\s_-]+/g, '-') || 'article';
  }

  function splitRelated(raw) {
    if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
    const t = String(raw || '').replace(/\r\n/g, '\n');
    return (t.includes('\n') ? t.split('\n') : t.split('|')).map((x) => x.trim()).filter(Boolean);
  }

  function relatedParts(kw, relatedList) {
    const kwSet = new Set(kw.toLowerCase().split(/\s+/).filter(Boolean));
    const seen = new Set();
    const req = [];
    relatedList.slice(0, 20).forEach((rk) => {
      const words = rk.toLowerCase().split(/\s+/).filter(Boolean);
      let buf = [];
      const flush = () => {
        if (!buf.length) return;
        const part = buf.join(' ');
        if (!seen.has(part) && !buf.every((w) => STOPWORDS.has(w))) {
          seen.add(part);
          req.push({ part, from: rk });
        }
        buf = [];
      };
      words.forEach((w) => (kwSet.has(w) ? flush() : buf.push(w)));
      flush();
    });
    return req;
  }

  function parseFrontMatter(md) {
    const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
    if (!m) return { meta: {}, body: md, offset: 0 };
    const meta = {};
    m[1].split(/\r?\n/).forEach((ln) => {
      const i = ln.indexOf(':');
      if (i > 0) {
        const k = ln.slice(0, i).trim();
        let v = ln.slice(i + 1).trim();
        v = v.replace(/^["']|["']$/g, '');
        meta[k] = v;
      }
    });
    return { meta, body: md.slice(m[0].length), offset: m[0].split(/\r?\n/).length - 1 };
  }

  function mdToHtml(body, meta) {
    const lines = body.split(/\r?\n/);
    let out = [];
    let inTable = false, inUl = false, inOl = false;
    const closeLists = () => {
      if (inTable) { out.push('</tbody></table>'); inTable = false; }
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (inOl) { out.push('</ol>'); inOl = false; }
    };
    const inline = (s) => s
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, a, u) =>
        u.startsWith('#') ? `<a href="${u}">${a}</a>` : `<a href="${u}" target="_blank" rel="noopener">${a}</a>`)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i].trim();
      if (!ln) { closeLists(); continue; }
      const hm = ln.match(/^(#{1,4})\s+(.+?)(?:\s+\{#([^}]+)\})?$/);
      if (hm) {
        closeLists();
        const lvl = hm[1].length;
        const idAttr = hm[3] ? ` id="${hm[3]}"` : '';
        out.push(`<h${lvl}${idAttr}>${inline(hm[2])}</h${lvl}>`);
        continue;
      }
      if (ln.startsWith('|') && ln.endsWith('|')) {
        const cells = ln.slice(1, -1).split('|').map((c) => c.trim());
        if (cells.every((c) => /^[-:]+$/.test(c))) continue;
        if (!inTable) {
          closeLists();
          out.push('<table><thead><tr>' + cells.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>');
          inTable = true;
        } else {
          out.push('<tr>' + cells.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>');
        }
        continue;
      }
      if (/^[-*]\s+/.test(ln)) {
        if (!inUl) { closeLists(); out.push('<ul>'); inUl = true; }
        out.push(`<li>${inline(ln.replace(/^[-*]\s+/, ''))}</li>`);
        continue;
      }
      if (/^\d+\.\s+/.test(ln)) {
        if (!inOl) { closeLists(); out.push('<ol>'); inOl = true; }
        out.push(`<li>${inline(ln.replace(/^\d+\.\s+/, ''))}</li>`);
        continue;
      }
      closeLists();
      out.push(`<p>${inline(ln)}</p>`);
    }
    closeLists();
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${meta.meta_title || 'Article'}</title><meta name="description" content="${meta.meta_description || ''}"></head><body>${out.join('\n')}</body></html>`;
  }

  function runLocalBrief(payload) {
    const kw = String(payload.kw || '').trim();
    const related = splitRelated(payload.related);
    const req = kw ? relatedParts(kw, related) : [];
    const targetWords = parseInt(payload.words || 1000, 10) || 1000;
    const sizes = Array.from(new Set([800, 1000, 1500, 2000, 2500, targetWords])).sort((a, b) => a - b);
    const density = sizes.map((w) => {
      const band = w >= 1000 ? [0.3, 0.5] : [0.2, 0.4];
      return { words: w, band, uses: [Math.max(1, Math.ceil((band[0] / 100) * w)), Math.max(2, Math.floor((band[1] / 100) * w))] };
    });
    return {
      mainKw: kw,
      relatedCount: related.length,
      relatedParts: { required: req, optional: [] },
      density,
      sitemap: { source: 'local-mode', count: 0, error: 'Live sitemap fetching runs in the local Python server (Start-Wwrite.bat).' },
      internalLinkCandidates: []
    };
  }

  function runLocalCheck(payload) {
    const md = String(payload.markdown || '');
    const kw = String(payload.kw || '').trim();
    const kwLower = kw.toLowerCase();
    const related = splitRelated(payload.related);
    const overrides = new Set(payload.overrides || []);
    const { meta, body, offset } = parseFrontMatter(md);
    const lines = body.split(/\r?\n/);

    const headings = [];
    const h2Ids = new Set();
    let h1Count = 0;
    let dupH2Id = false;
    lines.forEach((ln, idx) => {
      const hm = ln.trim().match(/^(#{1,4})\s+(.+?)(?:\s+\{#([^}]+)\})?$/);
      if (hm) {
        const level = hm[1].length;
        const text = hm[2].trim();
        const id = hm[3] || null;
        if (level === 1) h1Count++;
        if (level === 2 && id) {
          if (h2Ids.has(id)) dupH2Id = true;
          h2Ids.add(id);
        }
        headings.push({ level, text, id, line: idx + 1 + offset });
      }
    });

    const plainBody = body.replace(/[#|`*_]/g, ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    const words = (plainBody.match(/\b[\w'-]+\b/g) || []).length;
    const kwRegex = kw ? new RegExp('\\b' + kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi') : null;
    const kwCount = kwRegex ? (plainBody.match(kwRegex) || []).length : 0;
    const density = words ? (kwCount / words) * 100 : 0;
    const band = words >= 1000 ? [0.3, 0.5] : [0.2, 0.4];
    const minUses = Math.max(1, Math.ceil((band[0] / 100) * words));
    const maxUses = Math.max(2, Math.floor((band[1] / 100) * words));

    const first150 = (plainBody.match(/\b[\w'-]+\b/g) || []).slice(0, 150).join(' ').toLowerCase();
    const d1Ok = !kw || first150.includes(kwLower);
    const d2Ok = !kw || headings.some((h) => h.level === 2 && h.text.toLowerCase().includes(kwLower.split(' ')[0]));
    const d3Ok = !kw || lines.some((ln) => ln.trim().toLowerCase().startsWith(kwLower));

    const reqParts = kw ? relatedParts(kw, related) : [];
    const mdLower = md.toLowerCase();
    const missingParts = reqParts.filter((p) => !mdLower.includes(p.part));

    const metaTitle = meta.meta_title || '';
    const metaDesc = meta.meta_description || '';
    const titlePx = pxWidth(metaTitle, 20);
    const descPx = pxWidth(metaDesc, 14);

    const fillerHits = [];
    lines.forEach((ln, idx) => {
      const low = ln.toLowerCase();
      FILLER.forEach((ph) => {
        if (low.includes(ph)) fillerHits.push({ line: idx + 1 + offset, quote: ph });
      });
    });

    const emCount = (md.match(/—/g) || []).length;
    const checks = [];
    const addCheck = (id, ok, detail, failures = [], hard = true) => {
      let status = ok ? 'PASS' : (hard ? 'FAIL' : 'WARN');
      if (overrides.has(id) && hard) status = 'OVERRIDDEN';
      checks.push({ id, rule: id, hard, kind: hard ? 'hard' : 'evidence', status, detail, failures });
    };

    addCheck('H1_single', h1Count === 1, `${h1Count} H1 found`);
    addCheck('E_density', kwCount >= minUses && kwCount <= maxUses, `${kwCount} uses in ${words} words = ${density.toFixed(2)}% (allowed ${band[0]}-${band[1]}% = ${minUses}-${maxUses} uses)`);
    addCheck('D1_first_150', d1Ok, d1Ok ? 'Main KW found in first 150 words' : 'Main KW missing from first 150 words');
    addCheck('D2_h2_kw', d2Ok, d2Ok ? 'At least one H2 contains Main KW' : 'No H2 contains Main KW');
    addCheck('D3_title_sentence', d3Ok, d3Ok ? 'Found paragraph starting with Main KW' : 'No paragraph starts with Main KW');
    addCheck('F_related_parts', missingParts.length === 0, `${reqParts.length - missingParts.length}/${reqParts.length} related parts covered`);
    addCheck('ANCHOR_h2_ids', !dupH2Id && headings.filter((h) => h.level === 2).every((h) => !!h.id), 'All H2 headings have unique {#id} anchors');
    addCheck('META_title_start', !kw || metaTitle.toLowerCase().startsWith(kwLower), metaTitle ? `Title: "${metaTitle}"` : 'Missing meta_title');
    addCheck('META_title_width', titlePx > 0 && titlePx <= 580, `${titlePx} / 580 px (Arial 20px)`);
    addCheck('META_desc_start', !kw || metaDesc.toLowerCase().startsWith(kwLower), metaDesc ? `Description starts with keyword check` : 'Missing meta_description');
    addCheck('META_desc_width', descPx > 0 && descPx <= 680, `${descPx} / 680 px (Arial 14px)`);
    addCheck('B_filler', fillerHits.length === 0, fillerHits.length ? `${fillerHits.length} filler phrase(s) found` : 'No banned filler phrases found', fillerHits);
    addCheck('B_em_dash', emCount === 0, emCount ? `${emCount} em dash(es) found` : 'No em dashes', [], false);

    const hardChecks = checks.filter((c) => c.hard && c.status !== 'SKIP' && c.status !== 'OVERRIDDEN');
    const score = hardChecks.length ? Math.round((hardChecks.filter((c) => c.status === 'PASS').length / hardChecks.length) * 100) : 100;
    const htmlPreview = mdToHtml(body, meta);

    return {
      passed: checks.every((c) => !c.hard || c.status === 'PASS' || c.status === 'OVERRIDDEN'),
      score,
      checks,
      metrics: {
        words, kwCount, mainKwCount: kwCount, density, densityBand: band, allowedUses: [minUses, maxUses],
        relatedTotal: reqParts.length, relatedCovered: reqParts.length - missingParts.length,
        metaTitle, metaTitlePx: titlePx, metaDescription: metaDesc, metaDescriptionPx: descPx
      },
      metaTitle, metaDescription: metaDesc, titlePx, descPx,
      emDashCount: emCount,
      fixedMarkdown: md.replace(/—/g, '-'),
      htmlPreview,
      slug: slugify(kw),
      headings,
      sitemapNote: 'Browser mode (GitHub Pages) — run Start-Wwrite.bat locally for full seo.py engine & .zip export',
      formattedReport: checks.map((c) => `[${c.status}] ${c.id}: ${c.detail}`).join('\n')
    };
  }

  window.WWRITE_LOCAL_DEMO = {
    id: 'standing-desk-demo',
    name: 'Standing Desk Guide (Demo)',
    kw: 'standing desk',
    related: [
      'standing desk for small spaces',
      'electric standing desk with drawers',
      'standing desk frame',
      'dual motor standing desk',
      'standing desk weight capacity',
      'standing desk stability test',
      'standing desk height range',
      'standing desk warranty',
      'standing desk cable management',
      'standing desk assembly time'
    ].join('\n'),
    site: 'example.com',
    sitemap: '',
    country: 'us',
    lang: 'en',
    words: 1000,
    brand: 'Wwrite',
    intent: 'comparison',
    overrides: [],
    loose: false,
    notes: 'Demo workspace running live in Wwrite browser mode.',
    markdown: `---\nmeta_title: "Standing Desk Comparison: Electric Dual Motor Guide | Wwrite"\nmeta_description: "Standing desk comparison: electric dual motor frames, weight capacity, height range, warranty, and stability."\nintent: comparison\n---\n\n# Standing Desk Buying Guide: What Actually Matters\n\nChoosing the right standing desk comes down to frame stability, lifting capacity, and reliable height adjustment rather than flashy desk accessories. In 2026, most quality home-office desks fall between a manual crank frame and a dual motor electric setup designed for daily transitions between sitting and standing.\n\nA dual motor standing desk handles heavier monitor setups smoothly and stays steadier above 110 cm than single-motor alternatives, while a compact standing desk frame works better for tight rooms. [See the full comparison table](#comparison-table) or jump directly to the [assembly steps](#assembly-steps).\n\n## Standing Desk Comparison Table {#comparison-table}\n\nComparing frame designs, lifting specs, and warranty terms side by side clarifies which build matches your workspace load. Read our [ergonomic workspace guide](https://example.com/ergonomic-workspace-guide/) for chair pairing measurements.\n\n| Feature | Single Motor Electric | Dual Motor Electric | Manual Crank Frame |\n| --- | --- | --- | --- |\n| Weight capacity | 70-80 kg | 120-160 kg | 60-80 kg |\n| Height range | 71-118 cm | 62-127 cm | 70-115 cm |\n| Lift speed | 20-25 mm/s | 35-40 mm/s | Manual |\n| Assembly time | 45 minutes | 45-60 minutes | 35 minutes |\n| Typical warranty | 5 years | 10-15 years | 5 years |\n\n## Stability, Weight Capacity, and Height Range {#stability-specs}\n\nStanding desk stability depends on crossbeam thickness, steel foot length, and leg column overlap when raised past 110 cm. During a real stability test, a three-stage column with tighter glide bushings shows noticeably less front-to-back wobble while typing than a budget two-stage leg.\n\nWeight capacity ratings include the desktop itself, which commonly weighs 18 to 28 kg for solid wood. Always subtract the desktop mass before calculating monitor arms, laptops, and audio gear.\n\nDual motor standing desk frames lift faster and wear evenly because each leg drives its own load. Pair a wider desk with a standing desk for small spaces layout only if you verify knee clearance and doorway width first.\n\n## Storage, Drawers, and Cable Management {#storage-cables}\n\nAn electric standing desk with drawers reduces surface clutter, though integrated drawer boxes add roughly 6 to 8 kg of permanent weight and lower the usable height range slightly for taller users. Measure your seated thigh clearance before choosing an under-desk tray.\n\nGood cable management keeps cords from snagging during height changes. Mount a steel tray under the rear edge, route one surge protector upward, and leave 25 cm of slack behind your monitor arm.\n\n## Assembly Time and Warranty Coverage {#assembly-steps}\n\nMost electric frames require between 40 and 60 minutes to assemble with a partner helping flip the finished desktop upright.\n\n1. Unbox both lifting columns and confirm controller, power brick, and crossbar hardware match the parts sheet.\n2. Fasten the side brackets and adjust the extendable frame width to match your desktop overhang.\n3. Mount the feet, route the motor cables into the control box, and attach the handset near the front edge.\n4. Flip the frame onto its feet with two people and run the full down-and-up reset calibration.\n\nWarranty coverage varies widely between motors, steel frames, and desktops. A ten-year warranty that explicitly covers motors and control boxes protects against the two most expensive failure points.\n\n## Frequently Asked Questions {#faq}\n\n### How much weight capacity does a standing desk need?\nPlan for at least 100 kg of total lifting capacity if you use dual monitors, a heavy solid-wood top, and mounted accessories.\n\n### Do dual motor desks wobble less?\nDual motor systems do not eliminate wobble on their own, but they are usually paired with thicker three-stage columns that improve stability at full height.\n`,
    research: { intent: 'comparison', competitorHeadings: ['Standing desk comparison', 'Stability and weight capacity', 'Cable management', 'Assembly time', 'Frequently asked questions'] },
    competitors: { pages: [] }
  };

  window.WwriteLocalEngine = { runLocalBrief, runLocalCheck };
})();
