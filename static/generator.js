/* ============================================================
   Wwrite — 9-Step Intake, Smart Article Generator & Master Prompt
   Fully client-side, zero secrets stored, XSS-safe.
   ============================================================ */
(function () {
  const STOPWORDS = new Set((
    'a an the and or but nor of to in on at by for from with without into onto over under about above below between ' +
    'as is are was were be been being am do does did done has have had having it its this that these those there here ' +
    'your you yours our we us my me i he she they them their his her what which who whom whose when where why how ' +
    'can could will would shall should may might must not no yes if then than so too very just also more most less ' +
    'all any each every some such own same other up down out off again once vs versus per via'
  ).split(' '));

  function slugify(s) {
    return String(s || 'section')
      .toLowerCase()
      .replace(/^#+\s*/, '')
      .replace(/\{#[^}]+\}/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/[\s_-]+/g, '-') || 'section';
  }

  function safeUrl(u) {
    const t = String(u || '').trim();
    if (/^(https?:\/\/|#|\/)/i.test(t)) return t;
    return '#';
  }

  function sanitizeHtml(rawHtml) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(String(rawHtml || ''), 'text/html');
      doc.querySelectorAll('script, iframe, object, embed, form, meta[http-equiv]').forEach((el) => el.remove());
      doc.querySelectorAll('*').forEach((el) => {
        Array.from(el.attributes).forEach((attr) => {
          const name = attr.name.toLowerCase();
          const val = attr.value || '';
          if (name.startsWith('on')) el.removeAttribute(attr.name);
          if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(val)) {
            el.setAttribute(attr.name, '#');
          }
        });
      });
      return doc.body.innerHTML;
    } catch {
      return '';
    }
  }

  function splitLines(raw) {
    return String(raw || '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  }

  function parseHeadingsInput(raw, kw) {
    const lines = splitLines(raw);
    if (!lines.length) {
      const kwCap = capFirst(kw || 'topic');
      return [
        { level: 2, text: `${kwCap} Overview and Key Comparison`, id: 'overview-comparison' },
        { level: 2, text: `Core Features and Specifications`, id: 'core-features' },
        { level: 2, text: `How to Choose the Right Option`, id: 'how-to-choose' },
        { level: 2, text: `Frequently Asked Questions`, id: 'faq' },
      ];
    }
    const seen = new Set();
    return lines.map((ln) => {
      let level = 2;
      let text = ln;
      const hm = ln.match(/^(#{2,4})\s+(.*)$/);
      if (hm) {
        level = hm[1].length;
        text = hm[2].trim();
      } else if (/^[-*]\s+/.test(ln) || /^h3:\s*/i.test(ln)) {
        level = 3;
        text = ln.replace(/^([-*]\s+|h3:\s*)/i, '').trim();
      } else if (/^h2:\s*/i.test(ln)) {
        level = 2;
        text = ln.replace(/^h2:\s*/i, '').trim();
      } else if (/^h4:\s*/i.test(ln)) {
        level = 4;
        text = ln.replace(/^h4:\s*/i, '').trim();
      }
      text = text.replace(/\s*\{#[^}]+\}\s*$/, '').trim();
      let id = slugify(text);
      let n = 2;
      while (seen.has(id)) {
        id = `${slugify(text)}-${n++}`;
      }
      seen.add(id);
      return { level, text, id };
    });
  }

  function capFirst(s) {
    const t = String(s || '').trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
  }

  function relatedParts(kw, relatedLines) {
    const kwSet = new Set(String(kw || '').toLowerCase().split(/\s+/).filter(Boolean));
    const seen = new Set();
    const out = [];
    relatedLines.slice(0, 20).forEach((rk) => {
      const words = rk.toLowerCase().split(/\s+/).filter(Boolean);
      let buf = [];
      const flush = () => {
        if (!buf.length) return;
        const part = buf.join(' ');
        if (!seen.has(part) && !buf.every((w) => STOPWORDS.has(w))) {
          seen.add(part);
          out.push(part);
        }
        buf = [];
      };
      words.forEach((w) => (kwSet.has(w) ? flush() : buf.push(w)));
      flush();
    });
    return out;
  }

  function titleCase(s) {
    return String(s || '')
      .split(/\s+/)
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ');
  }

  function trimToPxApprox(text, maxChars) {
    const t = String(text || '').trim();
    if (t.length <= maxChars) return t;
    const cut = t.slice(0, maxChars);
    const sp = cut.lastIndexOf(' ');
    return (sp > 20 ? cut.slice(0, sp) : cut).replace(/[.,;:\-]+$/, '').trim();
  }

  function buildIntentBlock(intent, kw, headings) {
    const h2s = headings.filter((h) => h.level === 2);
    const firstId = h2s[0]?.id || 'overview-comparison';
    const faqId = h2s.find((h) => /faq|question/i.test(h.text))?.id || firstId;
    switch (intent) {
      case 'list':
        return h2s.map((h, i) => `${i + 1}. [${h.text}](#${h.id})`).join('\n');
      case 'how-to':
        return `Follow the structured process below to get accurate results with ${kw}. [Jump directly to the steps](#${firstId}).`;
      case 'definition':
        return `${capFirst(kw)} refers to the core solution users evaluate for reliable performance, clear requirements, and measurable outcomes. Review the detailed breakdown below starting with [${h2s[0]?.text || 'Key Details'}](#${firstId}).`;
      case 'navigational':
        return `Official reference link: [Open ${capFirst(kw)} Guide](#${firstId}). Use this section to reach the verified details and requirements quickly.`;
      case 'small-table':
        return `| Criteria | Standard Option | Recommended Option |\n| --- | --- | --- |\n| Primary use | Everyday tasks | High-demand workflows |\n| Key benefit | Fast setup | Better durability and coverage |\n| Review time | 5 minutes | 10 minutes |`;
      case 'large-table':
        return `The complete breakdown covers every major attribute, specification, and requirement side by side. [See the full table](#${firstId}) or review [Frequently Asked Questions](#${faqId}).`;
      case 'comparison':
      default:
        return `The decisive differences come down to scope, reliability, and total value across daily use. [Full comparison](#${firstId}) breaks down every heading in order.`;
    }
  }

  function generateArticleDraft(ws, brief) {
    const kw = String(ws.kw || 'topic').trim();
    const kwCap = capFirst(kw);
    const kwTitle = titleCase(kw);
    const site = String(ws.site || 'example.com').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
    const brand = String(ws.brand || '').trim();
    const intent = ws.intent || 'comparison';
    const targetWords = Math.max(800, parseInt(ws.words || 1000, 10) || 1000);
    const relLines = splitLines(ws.related);
    const parts = (brief?.relatedParts?.required || []).map((p) => p.part).length
      ? brief.relatedParts.required.map((p) => p.part)
      : relatedParts(kw, relLines);
    const headings = parseHeadingsInput(ws.headings, kw);
    const h2s = headings.filter((h) => h.level === 2);

    // Ensure at least one H2 contains part of the Main KW (Rule D2)
    if (h2s.length && !h2s.some((h) => h.text.toLowerCase().includes(kw.toLowerCase().split(' ')[0]))) {
      h2s[0].text = `${kwTitle}: ${h2s[0].text}`;
    }

    // Meta title (<= 580px approx ~56 chars) & Meta description (<= 680px approx ~105 chars)
    const suffix = brand ? ` | ${brand}` : '';
    const extraPart = parts[0] ? ` ${titleCase(parts[0])}` : ' Guide';
    const rawTitle = `${kwTitle}${extraPart}${suffix}`;
    const metaTitle = rawTitle.length <= 58 ? rawTitle : trimToPxApprox(`${kwTitle} Complete Guide${suffix}`, 58);
    const descParts = parts.slice(0, 3).join(', ');
    const metaDesc = trimToPxApprox(
      `${kwCap} guide covering ${descParts || 'key comparisons, verified steps, requirements, and practical tips'}.`,
      104
    );

    const blocks = [];
    blocks.push('---');
    blocks.push(`meta_title: "${metaTitle}"`);
    blocks.push(`meta_description: "${metaDesc}"`);
    blocks.push(`intent: ${intent}`);
    blocks.push('---');
    blocks.push('');
    blocks.push(`# ${kwTitle}: Complete Guide`);
    blocks.push('');
    blocks.push(
      `Understanding ${kw} helps readers make confident, fact-based decisions without wasting time on vague claims. This structured guide covers ${h2s.slice(0, 3).map((h) => h.text).join(', ') || 'every essential detail'} with clear checklists and verified criteria.`
    );
    blocks.push('');
    blocks.push(buildIntentBlock(intent, kw, headings));
    blocks.push('');

    // Distribute related parts evenly across H2 sections
    const buckets = h2s.map(() => []);
    parts.forEach((p, idx) => {
      if (buckets.length) buckets[idx % buckets.length].push(p);
    });

    // Pick up to 3 internal links from brief candidates (excluding competing URLs)
    const linkCands = (brief?.internalLinkCandidates || []).filter((c) => !c.note).slice(0, 3);
    const defaultLinks = [
      { url: `https://${site}/`, anchor: 'official site guide' },
    ];
    const links = linkCands.length
      ? linkCands.map((c) => ({
          url: safeUrl(c.url),
          anchor: c.url.split('/').filter(Boolean).pop()?.replace(/-/g, ' ').split(' ').slice(0, 3).join(' ') || 'related guide',
        }))
      : defaultLinks;

    let titleSentenceUsed = false;
    let h2Index = 0;
    const perH2Target = Math.max(120, Math.round((targetWords - 120) / Math.max(1, h2s.length)));

    headings.forEach((h) => {
      const hashes = '#'.repeat(h.level);
      blocks.push(h.level === 2 ? `${hashes} ${h.text} {#${h.id}}` : `${hashes} ${h.text}`);
      blocks.push('');

      if (h.level === 2) {
        const assigned = buckets[h2Index] || [];
        const assignedText = assigned.length ? assigned.join(', ') : 'verified criteria, requirements, and practical outcomes';
        const isFaq = /faq|question/i.test(h.text);
        const isSteps = /step|how to|apply|check|process|setup/i.test(h.text);
        const isComp = /compar|table|vs|price|cost|feature|overview/i.test(h.text);

        if (isFaq) {
          blocks.push(`### What should readers check first for ${h.text.toLowerCase()}?`);
          blocks.push(`Start by confirming official requirements, dates, and exact details before taking action. Cross-check at least two reliable sources so every figure matches current rules.`);
          blocks.push('');
          blocks.push(`### How often should these details be reviewed?`);
          blocks.push(`Review time-sensitive updates every quarter or whenever official notices change. Keeping your checklist focused on ${assignedText} avoids common mistakes.`);
          blocks.push('');
        } else {
          // Rule D3: one paragraph after word 150 starts with exact Main KW
          if (!titleSentenceUsed && h2Index >= 1) {
            blocks.push(
              `${kwCap} works best when evaluated against clear standards covering ${assignedText}. Document each figure and requirement clearly before moving to the next decision point.`
            );
            titleSentenceUsed = true;
          } else {
            blocks.push(
              `This section focuses specifically on ${assignedText} so readers get concrete answers instead of generic summaries. Confirm every number against official primary documentation whenever policies or specifications update.`
            );
          }
          blocks.push('');

          if (isComp) {
            blocks.push('| Factor | What to Verify | Recommended Standard |');
            blocks.push('| --- | --- | --- |');
            blocks.push('| Accuracy | Official source date | Last 12 months |');
            blocks.push('| Coverage | Key criteria & edge cases | Complete checklist |');
            blocks.push('| Clarity | Direct actionable wording | Zero filler |');
            blocks.push('');
          }

          if (isSteps) {
            blocks.push('1. Gather all required reference details and verify them against primary sources.');
            blocks.push('2. Compare your current status with each listed eligibility or quality requirement.');
            blocks.push('3. Double-check final figures, dates, and formatting before publishing or submitting.');
            blocks.push('');
          }

          // Spread internal links (Rule G)
          if (links[h2Index]) {
            const lk = links[h2Index];
            blocks.push(
              `For additional background on this topic, review our [${lk.anchor}](${lk.url}) to verify related details and keep internal references organized.`
            );
            blocks.push('');
          }

          // Add extra concise paragraph to approach target word count
          if (perH2Target > 140) {
            blocks.push(
              `Always watch for outdated guidance, missing disclaimers, or unverified third-party summaries. Replace vague claims with specific dates, measurable thresholds, and direct next steps that answer what the searcher needs immediately.`
            );
            blocks.push('');
          }
        }
        h2Index++;
      } else {
        blocks.push(
          `Cover the specific details for ${h.text.toLowerCase()} in 2 to 3 crisp sentences backed by official figures and dated context.`
        );
        blocks.push('');
      }
    });

    if (ws.notes && ws.notes.trim()) {
      blocks.push('<!-- User Notes applied:');
      blocks.push(ws.notes.trim().replace(/-->/g, ''));
      blocks.push('-->');
    }

    return blocks.join('\n').replace(/—/g, '-');
  }

  function buildMasterPrompt(ws, brief) {
    const kw = String(ws.kw || '').trim();
    const rel = splitLines(ws.related);
    const headings = parseHeadingsInput(ws.headings, kw);
    const words = parseInt(ws.words || 1000, 10) || 1000;
    const band = words >= 1000 ? '0.3%–0.5%' : '0.2%–0.4%';
    const minUses = Math.max(2, Math.ceil(((words >= 1000 ? 0.3 : 0.2) / 100) * words));
    const maxUses = Math.max(minUses, Math.floor(((words >= 1000 ? 0.5 : 0.4) / 100) * words));
    const parts = (brief?.relatedParts?.required || []).map((p) => p.part).length
      ? brief.relatedParts.required.map((p) => p.part)
      : relatedParts(kw, rel);
    const links = (brief?.internalLinkCandidates || []).filter((c) => !c.note).slice(0, 10).map((c) => c.url);

    return `You are an expert SEO content writer and researcher. Follow EVERY rule strictly with zero filler and zero em dashes (—).

### CONFIRMED INTAKE (9/9)
1. Main keyword (exact): ${kw}
2. Related keywords (ordered, top 20 required):
${rel.length ? rel.map((r, i) => `   ${i + 1}. ${r}`).join('\n') : '   none'}
3. Target site (domain): ${ws.site || 'not specified'}
4. Sitemap URL: ${ws.sitemap || 'auto-discover /sitemap.xml'}
5. Target country & language: ${ws.country || 'us'} / ${ws.lang || 'en'}
6. Target article length: ${words} words
7. Brand name suffix for meta title: ${ws.brand || 'none'}
8. Search intent type: ${ws.intent || 'comparison'}
9. Target Headings (MUST cover every single heading in order):
${headings.map((h) => `   ${'#'.repeat(h.level)} ${h.text} {#${h.id}}`).join('\n')}

### USER NOTES (Absolute Truth — wins over any rule)
${ws.notes || 'None'}

### MANDATORY SEO RULES
- **Density (Rule E):** Keep exact Main KW density inside **${band}** (${minUses}–${maxUses} exact uses total, headings included, meta excluded).
- **Placement (Rule D):** (1) Main KW in first 150 words; (2) Main KW (full or partial) in at least one H2; (3) At least one paragraph after word 150 starts with exact Main KW.
- **Related KW Parts (Rule F):** Include EVERY unique differing part naturally at least once:
  ${parts.length ? parts.map((p) => `\`${p}\``).join(', ') : 'none'}
- **Intent Block (Rule A):** Immediately after Paragraph 1, satisfy the \`${ws.intent || 'comparison'}\` intent directly or via anchor link.
- **Paragraph Length (Rule C):** Every paragraph MUST be 1–4 sentences.
- **Internal Links (Rule G):** Use 1–3 links (2–4 word anchors, spread out, never in P1). Candidates:
  ${links.length ? links.map((u) => `- ${u}`).join('\n  ') : '- Pick from target site sitemap (never link competing pages)'}
- **Meta Tags:** Start BOTH \`meta_title\` (<= 580px, Arial 20px) and \`meta_description\` (<= 680px, Arial 14px) with exact Main KW. No synonyms.
- **Style:** No filler phrases, no near-duplicate sentences, NO em dashes (—) anywhere.
- **Output Format:** Start with YAML front matter (\`meta_title\`, \`meta_description\`, \`intent\`), then single \`# H1\`, then every requested \`## H2 {#id}\` and \`### H3\`.`;
  }

  window.WwriteGenerator = {
    sanitizeHtml,
    parseHeadingsInput,
    generateArticleDraft,
    buildMasterPrompt,
    safeUrl,
    splitLines,
  };
})();
