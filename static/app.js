/* ============================================================
   Wwrite — SEO Content Intelligence Studio Frontend Engine
   ============================================================ */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const state = {
  workspace: null,
  workspaces: [],
  report: null,
  brief: null,
  auditFilter: 'all',
  checkTimer: null,
  dirty: false,
};

const VIEW_TITLES = {
  dashboard: 'Overview',
  brief: '0 · Brief & Intake',
  serp: '1 · SERP & Competitors',
  write: '2 · Write Studio',
  audit: '3 · SEO Audit',
  export: '4 · Export Pack',
};

const CHECK_CATEGORIES = [
  { name: 'Keyword & Density', ids: ['E_density', 'D1_first_150', 'D2_h2_kw', 'D3_title_sentence', 'F_related_parts'] },
  { name: 'Structure & Intent', ids: ['H1_single', 'C_paragraph_length', 'A_intent_block', 'STRUCT_headings', 'STRUCT_elements'] },
  { name: 'Meta & Pixel Width', ids: ['META_title_start', 'META_title_width', 'META_title_words', 'META_desc_start', 'META_desc_width'] },
  { name: 'Links & Anchors', ids: ['G_internal_links', 'ANCHOR_h2_ids', 'ANCHOR_links_resolve'] },
  { name: 'Quality & HTML', ids: ['B_filler', 'B_repetition', 'HTML_output'] },
];

// ------------------------------------------------------------ Helpers
function toast(msg, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $('#toastContainer').appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function parseJsonSafe(raw, fallback = null) {
  try { return JSON.parse(raw); } catch { return fallback; }
}

function switchView(view) {
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
  $('#pageTitle').textContent = VIEW_TITLES[view] || view;
  if (view === 'write') syncGutter();
}

function markDirty() {
  state.dirty = true;
  $('#saveStatus').textContent = 'Unsaved changes';
  $('#saveStatus').style.color = '#FCD34D';
}

function markSaved() {
  state.dirty = false;
  $('#saveStatus').textContent = 'Saved';
  $('#saveStatus').style.color = '#64748B';
}

// ------------------------------------------------------------ API (with GitHub Pages local fallback)
let LOCAL_MODE = false;
const LS_KEY = 'wwrite_workspaces_v1';

function getLocalWorkspaces() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return window.WWRITE_LOCAL_DEMO ? [window.WWRITE_LOCAL_DEMO] : [];
}

function saveLocalWorkspaces(list) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(list)); } catch {}
}

async function apiGet(url) {
  if (!LOCAL_MODE) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
      if (res.status === 404 && window.WwriteLocalEngine) LOCAL_MODE = true;
      else throw new Error(await res.text());
    } catch {
      if (window.WwriteLocalEngine) LOCAL_MODE = true;
      else throw new Error('Backend unavailable');
    }
  }
  if (url === '/api/workspaces') {
    const list = getLocalWorkspaces();
    return { workspaces: list.map((w) => ({ id: w.id, name: w.name, kw: w.kw, site: w.site, intent: w.intent })) };
  }
  if (url.startsWith('/api/workspaces/')) {
    const id = decodeURIComponent(url.split('/api/workspaces/')[1]);
    return getLocalWorkspaces().find((w) => w.id === id) || getLocalWorkspaces()[0];
  }
  throw new Error('Not available in browser mode');
}

async function apiPost(url, body) {
  if (!LOCAL_MODE) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json') && window.WwriteLocalEngine) {
        LOCAL_MODE = true;
      } else {
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || 'Request failed');
        return data;
      }
    } catch (e) {
      if (window.WwriteLocalEngine) LOCAL_MODE = true;
      else throw e;
    }
  }
  if (url === '/api/workspaces') {
    const list = getLocalWorkspaces();
    const id = (body.id || body.kw || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    body.id = id;
    const idx = list.findIndex((w) => w.id === id);
    if (idx >= 0) list[idx] = body; else list.push(body);
    saveLocalWorkspaces(list);
    return { ok: true, workspace: body };
  }
  if (url === '/api/brief') return window.WwriteLocalEngine.runLocalBrief(body);
  if (url === '/api/check' || url === '/api/finalize') return window.WwriteLocalEngine.runLocalCheck(body);
  if (url === '/api/fix-em-dash') {
    const md = String(body.markdown || '');
    return { markdown: md.replace(/—/g, '-'), replaced: (md.match(/—/g) || []).length };
  }
  throw new Error('This feature requires running Start-Wwrite.bat locally.');
}

// ------------------------------------------------------------ Workspace Sync
function readFormIntoWorkspace() {
  if (!state.workspace) state.workspace = {};
  state.workspace.name = $('#inpName').value.trim() || $('#inpKw').value.trim() || 'Untitled Project';
  state.workspace.kw = $('#inpKw').value.trim();
  state.workspace.related = $('#inpRelated').value;
  state.workspace.site = $('#inpSite').value.trim();
  state.workspace.intent = $('#inpIntent').value;
  state.workspace.country = $('#inpCountry').value.trim() || 'us';
  state.workspace.lang = $('#inpLang').value.trim() || 'en';
  state.workspace.words = parseInt($('#inpWords').value || '1000', 10);
  state.workspace.brand = $('#inpBrand').value.trim();
  state.workspace.sitemap = $('#inpSitemap').value;
  state.workspace.notes = $('#inpNotes').value;
  const hEl = $('#inpHeadings');
  if (hEl) state.workspace.headings = hEl.value;
  state.workspace.loose = $('#inpLoose').checked;
  state.workspace.markdown = $('#articleEditor').value;
  const r = parseJsonSafe($('#researchJsonArea').value, null);
  if (r !== null) state.workspace.research = r;
  $('#topKwText').textContent = state.workspace.kw || 'no keyword';
}

function refreshMasterPrompt() {
  const area = $('#masterPromptArea');
  if (!area || !window.WwriteGenerator) return;
  readFormIntoWorkspace();
  area.value = window.WwriteGenerator.buildMasterPrompt(state.workspace, state.brief);
}

function populateFormFromWorkspace(ws) {
  state.workspace = ws;
  $('#inpName').value = ws.name || '';
  $('#inpKw').value = ws.kw || '';
  $('#inpRelated').value = Array.isArray(ws.related) ? ws.related.join('\n') : (ws.related || '');
  $('#inpSite').value = ws.site || '';
  $('#inpIntent').value = ws.intent || 'comparison';
  $('#inpCountry').value = ws.country || 'us';
  $('#inpLang').value = ws.lang || 'en';
  $('#inpWords').value = ws.words || 1000;
  $('#inpBrand').value = ws.brand || '';
  $('#inpSitemap').value = ws.sitemap || '';
  $('#inpNotes').value = ws.notes || '';
  if ($('#inpHeadings')) {
    $('#inpHeadings').value = ws.headings || (ws.research?.competitorHeadings || []).map((h) => `## ${h}`).join('\n');
  }
  $('#inpLoose').checked = !!ws.loose;
  $('#articleEditor').value = ws.markdown || '';
  $('#researchJsonArea').value = JSON.stringify(ws.research || {}, null, 2);
  $('#topKwText').textContent = ws.kw || 'no keyword';

  const pages = ws.competitors?.pages || [];
  if (pages.length) {
    $('#competitorUrls').value = pages.map((p) => p.url).join('\n');
    renderCompetitors(pages);
  }
  refreshMasterPrompt();
  syncGutter();
  markSaved();
}

async function loadWorkspaces(selectId = null) {
  const data = await apiGet('/api/workspaces');
  state.workspaces = data.workspaces || [];
  const sel = $('#workspaceSelect');
  sel.innerHTML = state.workspaces.map(
    (w) => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)}</option>`
  ).join('');
  const target = selectId || state.workspaces[0]?.id;
  if (target) {
    sel.value = target;
    await openWorkspace(target);
  }
}

async function openWorkspace(id) {
  const ws = await apiGet(`/api/workspaces/${encodeURIComponent(id)}`);
  populateFormFromWorkspace(ws);
  await Promise.all([runBrief(false), runChecks(false)]);
}

async function saveCurrentWorkspace() {
  readFormIntoWorkspace();
  const data = await apiPost('/api/workspaces', state.workspace);
  state.workspace = data.workspace;
  markSaved();
  toast('Workspace saved', 'ok');
  const list = await apiGet('/api/workspaces');
  state.workspaces = list.workspaces || [];
  $('#workspaceSelect').innerHTML = state.workspaces.map(
    (w) => `<option value="${escapeHtml(w.id)}" ${w.id === state.workspace.id ? 'selected' : ''}>${escapeHtml(w.name)}</option>`
  ).join('');
}

// ------------------------------------------------------------ Brief Analyzer
async function runBrief(notify = true) {
  readFormIntoWorkspace();
  if (!state.workspace.kw) return;
  try {
    const b = await apiPost('/api/brief', {
      kw: state.workspace.kw,
      related: state.workspace.related,
      site: state.workspace.site,
      sitemap: state.workspace.sitemap,
      words: state.workspace.words,
      fetchSitemap: !!(state.workspace.sitemap || (notify && state.workspace.site)),
    });
    state.brief = b;
    renderBrief(b);
    if (notify) toast('Brief & density targets updated', 'ok');
  } catch (e) {
    if (notify) toast(e.message, 'err');
  }
}

function renderBrief(b) {
  const req = b.relatedParts?.required || [];
  $('#briefReqCount').textContent = `${req.length} required`;
  const cloud = $('#briefPartsCloud');
  if (!req.length) {
    cloud.innerHTML = '<span class="muted">Add related keywords to extract differing parts.</span>';
  } else {
    const mdLower = ($('#articleEditor').value || '').toLowerCase();
    cloud.innerHTML = req.map((p) => {
      const hit = mdLower.includes(p.part.toLowerCase());
      return `<span class="part-chip ${hit ? 'found' : 'missing'}" title="From: ${escapeHtml(p.from)}">${hit ? '✓ ' : '✗ '}${escapeHtml(p.part)}</span>`;
    }).join('');
  }

  const tbody = $('#briefDensityTable tbody');
  tbody.innerHTML = (b.density || []).map((row) => {
    const isTarget = row.words === state.workspace.words;
    return `<tr style="${isTarget ? 'background:rgba(124,92,252,0.14);font-weight:600;' : ''}">
      <td class="mono">${row.words}${isTarget ? ' ★' : ''}</td>
      <td class="mono">${row.band[0]}% – ${row.band[1]}%</td>
      <td class="mono">${row.uses[0]} – ${row.uses[1]} uses</td>
    </tr>`;
  }).join('');

  if (b.sitemap) {
    $('#briefSitemapStatus').textContent = b.sitemap.count ? `${b.sitemap.count} URLs` : 'Not loaded';
    const cands = b.internalLinkCandidates || [];
    $('#briefCandidates').innerHTML = cands.length
      ? cands.slice(0, 14).map((c) => `
          <div class="cand-item">
            <span class="cand-url" title="${escapeHtml(c.url)}">${escapeHtml(c.url)}</span>
            ${c.note ? `<span class="cand-warn">⚠ competing</span>` : `<span class="badge-mono">score ${c.score}</span>`}
          </div>`).join('')
      : `<span class="muted">${escapeHtml(b.sitemap.error || 'No candidates found.')}</span>`;
  }
}

// ------------------------------------------------------------ Competitors
async function fetchSerp() {
  readFormIntoWorkspace();
  const apiKey = $('#serpApiKey').value.trim();
  try {
    const data = await apiPost('/api/serp', {
      kw: state.workspace.kw,
      country: state.workspace.country,
      lang: state.workspace.lang,
      apiKey,
    });
    const urls = (data.results || []).map((r) => r.url).filter(Boolean);
    $('#competitorUrls').value = urls.join('\n');
    state.workspace.serp = data;
    toast(`Fetched top ${urls.length} SERP results`, 'ok');
  } catch (e) {
    toast(e.message, 'err');
  }
}

async function analyzeCompetitors() {
  const urls = $('#competitorUrls').value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 10);
  if (!urls.length) return toast('Paste at least 1 competitor URL', 'err');
  $('#compStatusText').textContent = `Fetching ${urls.length} page(s)...`;
  try {
    const data = await apiPost('/api/competitors', { urls });
    state.workspace.competitors = data;
    renderCompetitors(data.pages || []);
    $('#compStatusText').textContent = `Analyzed ${data.pages.length} page(s)`;
    markDirty();
    toast('Competitor analysis complete', 'ok');
  } catch (e) {
    $('#compStatusText').textContent = '';
    toast(e.message, 'err');
  }
}

function renderCompetitors(pages) {
  $('#compCountBadge').textContent = `${pages.length} pages`;
  const maxWords = Math.max(1000, ...pages.map((p) => p.wordCount || 0));
  $('#compChartContainer').innerHTML = pages.map((p) => {
    if (p.error) {
      return `<div class="comp-bar-item"><div class="comp-bar-top"><span class="comp-bar-url">${escapeHtml(p.url)}</span><span class="cand-warn">Fetch failed</span></div></div>`;
    }
    const pct = Math.min(100, Math.round(((p.wordCount || 0) / maxWords) * 100));
    return `<div class="comp-bar-item">
      <div class="comp-bar-top">
        <span class="comp-bar-url" title="${escapeHtml(p.url)}">${escapeHtml(p.url.replace(/^https?:\/\//, ''))}</span>
        <span class="mono">${p.wordCount || 0} w</span>
      </div>
      <div class="comp-bar-track"><div class="comp-bar-fill" style="width:${pct}%"></div></div>
      <div class="comp-badges">
        <span>H: ${(p.headings || []).length}</span>
        <span>Tables: ${p.tables || 0}</span>
        <span>OL: ${p.orderedLists || 0}</span>
        <span>UL: ${p.unorderedLists || 0}</span>
        <span>FAQ: ${p.faq ? 'Yes' : 'No'}</span>
      </div>
    </div>`;
  }).join('');

  const seen = new Set();
  const merged = [];
  pages.forEach((p) => {
    (p.headings || []).forEach((h) => {
      const key = h.text.toLowerCase().trim();
      if (!seen.has(key)) { seen.add(key); merged.push(h.text); }
    });
  });
  $('#compHeadingsList').innerHTML = merged.length
    ? merged.map((t) => `<div class="heading-chip">${escapeHtml(t)}</div>`).join('')
    : '<span class="muted">No headings extracted.</span>';
}

// ------------------------------------------------------------ Core SEO Check
function scheduleCheck() {
  clearTimeout(state.checkTimer);
  state.checkTimer = setTimeout(() => runChecks(false), 380);
}

async function runChecks(notify = true, finalize = false) {
  readFormIntoWorkspace();
  const endpoint = finalize ? '/api/finalize' : '/api/check';
  try {
    const r = await apiPost(endpoint, {
      markdown: state.workspace.markdown,
      kw: state.workspace.kw,
      related: state.workspace.related,
      site: state.workspace.site,
      sitemap: state.workspace.sitemap,
      intent: state.workspace.intent,
      brand: state.workspace.brand,
      lang: state.workspace.lang,
      loose: state.workspace.loose,
      overrides: state.workspace.overrides || [],
      research: state.workspace.research,
      competitors: state.workspace.competitors,
      noSitemap: !state.workspace.sitemap,
    });
    state.report = r;
    if (finalize && r.fixedMarkdown !== state.workspace.markdown) {
      $('#articleEditor').value = r.fixedMarkdown;
      state.workspace.markdown = r.fixedMarkdown;
    }
    renderReport(r);
    if (state.brief) renderBrief(state.brief);
    if (finalize) {
      if (r.downloadUrl) {
        toast(`Packaged ${r.slug}.zip!`, 'ok');
        const a = document.createElement('a');
        a.href = r.downloadUrl;
        a.download = `${r.slug}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        // Browser mode fallback: download clean .md & .html directly
        const dl = (name, content, type) => {
          const blob = new Blob([content], { type });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = name;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
        };
        dl(`${r.slug || 'article'}.md`, r.fixedMarkdown || state.workspace.markdown || '', 'text/markdown;charset=utf-8');
        dl(`${r.slug || 'article'}.html`, r.htmlPreview || '', 'text/html;charset=utf-8');
        toast(`Downloaded ${r.slug}.md & ${r.slug}.html (run Start-Wwrite.bat locally for .zip bundle)`, 'ok');
      }
    } else if (notify) {
      toast(`Audit complete — Score ${r.score}/100`, r.passed ? 'ok' : 'info');
    }
  } catch (e) {
    if (notify) toast(e.message, 'err');
  }
}

function renderReport(r) {
  const checks = r.checks || [];
  const counts = { PASS: 0, FAIL: 0, WARN: 0, SKIP: 0, OVERRIDDEN: 0 };
  checks.forEach((c) => { counts[c.status] = (counts[c.status] || 0) + 1; });

  // Radial Ring
  const score = r.score ?? 0;
  const circ = 2 * Math.PI * 66;
  $('#heroRingProgress').style.strokeDashoffset = circ * (1 - score / 100);
  $('#heroScoreNum').textContent = score;
  $('#navScorePill').textContent = `${score}%`;

  const failBadge = $('#navFailBadge');
  failBadge.hidden = counts.FAIL === 0;
  failBadge.textContent = counts.FAIL;

  if (counts.FAIL === 0) {
    $('#heroVerdict').textContent = 'Publish Ready';
    $('#heroVerdict').style.color = '#34D399';
    $('#heroVerdictSub').textContent = 'All hard SEO checks pass! Export your clean .zip package anytime.';
  } else {
    $('#heroVerdict').textContent = `${counts.FAIL} Fix${counts.FAIL > 1 ? 'es' : ''} Required`;
    $('#heroVerdict').style.color = '#FB7185';
    $('#heroVerdictSub').textContent = 'Jump straight to failing lines in Write Studio or inspect details in SEO Audit.';
  }

  $('#heroPassCnt').textContent = counts.PASS;
  $('#heroFailCnt').textContent = counts.FAIL;
  $('#heroWarnCnt').textContent = counts.WARN;
  $('#heroSkipCnt').textContent = counts.SKIP;

  // KPIs
  const m = r.metrics || {};
  const words = m.words || 0;
  const kwCount = m.mainKwCount || 0;
  const density = m.density ?? 0;
  const band = words >= 1000 ? [0.3, 0.5] : [0.2, 0.4];
  const minUses = Math.ceil((band[0] / 100) * words);
  const maxUses = Math.floor((band[1] / 100) * words);

  $('#heroIntentBadge').textContent = state.workspace.intent || 'none';
  $('#kpiWords').textContent = words;
  $('#kpiWordsHint').textContent = `Target: ${state.workspace.words || 1000}`;
  $('#kpiKwCount').textContent = kwCount;
  $('#kpiKwRange').textContent = `Range: ${minUses}-${maxUses}`;
  $('#kpiDensity').textContent = `${density.toFixed(2)}%`;
  $('#kpiDensityBand').textContent = `Band: ${band[0]}-${band[1]}%`;

  const relFound = m.relatedCovered ?? 0;
  const relTotal = m.relatedTotal ?? 0;
  $('#kpiRelated').textContent = `${relFound}/${relTotal}`;

  // Bullet Chart (scale 0.0% to 0.8%)
  $('#bulletReadout').textContent = `${density.toFixed(2)}%`;
  $('#densityTargetZone').style.left = `${(band[0] / 0.8) * 100}%`;
  $('#densityTargetZone').style.width = `${((band[1] - band[0]) / 0.8) * 100}%`;
  $('#densityMarker').style.left = `${Math.min(100, (density / 0.8) * 100)}%`;

  // SERP Preview & Pixel Bars
  const site = state.workspace.site || 'example.com';
  $('#serpPreviewSite').textContent = site;
  $('#serpPreviewUrl').textContent = `https://${site} › ${r.slug || 'article'}`;
  $('#serpPreviewTitle').textContent = r.metaTitle || '(Missing meta_title)';
  $('#serpPreviewDesc').textContent = r.metaDescription || '(Missing meta_description)';

  const tPx = r.titlePx || 0;
  const dPx = r.descPx || 0;
  $('#dashTitlePx').textContent = `${tPx} / 580 px`;
  $('#dashDescPx').textContent = `${dPx} / 680 px`;
  const tBar = $('#dashTitleBar');
  tBar.style.width = `${Math.min(100, (tPx / 580) * 100)}%`;
  tBar.className = `meter-fill ${tPx > 580 ? 'over' : tPx > 520 ? '' : 'warn'}`;
  const dBar = $('#dashDescBar');
  dBar.style.width = `${Math.min(100, (dPx / 680) * 100)}%`;
  dBar.className = `meter-fill ${dPx > 680 ? 'over' : dPx > 580 ? '' : 'warn'}`;

  // Compliance Matrix
  $('#complianceMatrix').innerHTML = CHECK_CATEGORIES.map((cat) => {
    const relevant = checks.filter((c) => cat.ids.includes(c.id) && c.status !== 'SKIP');
    const pass = relevant.filter((c) => c.status === 'PASS' || c.status === 'OVERRIDDEN').length;
    const total = relevant.length || 1;
    const pct = Math.round((pass / total) * 100);
    const cls = pct === 100 ? '' : pct >= 60 ? 'warn' : 'over';
    return `<div class="comp-row">
      <span class="comp-name">${cat.name}</span>
      <div class="meter-track"><div class="meter-fill ${cls}" style="width:${pct}%"></div></div>
      <span class="comp-ratio">${pass}/${relevant.length}</span>
    </div>`;
  }).join('');

  // Outline Tree
  const headings = r.headings || [];
  $('#outlineCountBadge').textContent = `${headings.length} headings`;
  $('#dashOutlineTree').innerHTML = headings.length
    ? headings.map((h) => `
        <div class="outline-item lvl-${h.level}" onclick="jumpToLine(${h.line || 1})">
          <span class="outline-lvl">H${h.level}</span>
          <span>${escapeHtml(h.text)}</span>
          ${h.id ? `<span class="outline-id">#${escapeHtml(h.id)}</span>` : ''}
        </div>`).join('')
    : '<span class="muted">No headings yet.</span>';

  // Priority Fixes
  const failed = checks.filter((c) => c.status === 'FAIL');
  $('#dashIssueFeed').innerHTML = failed.length
    ? failed.slice(0, 6).map((c) => {
        const line = c.failures?.[0]?.line || 1;
        return `<div class="issue-card" onclick="jumpToLine(${line})">
          <div class="issue-head"><span>${escapeHtml(c.id)}</span><span class="mono" style="color:#FDA4AF;">Line ${line} →</span></div>
          <div class="issue-detail">${escapeHtml(c.detail || '')}</div>
        </div>`;
      }).join('')
    : `<div class="issue-card ok"><div class="issue-head" style="color:#6EE7B7;">Zero hard failures!</div><div class="issue-detail">Every enforced rule in seo.py passed.</div></div>`;

  // Write Studio live stats & preview
  $('#emDashCount').textContent = r.emDashCount || 0;
  $('#editorLiveStats').textContent = `${words} words · ${density.toFixed(2)}% density · ${counts.FAIL} fail`;
  $('#previewPxReadout').textContent = `Title: ${tPx}px · Desc: ${dPx}px`;
  if (r.htmlPreview) {
    const bodyMatch = r.htmlPreview.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const rawBody = bodyMatch ? bodyMatch[1] : r.htmlPreview;
    const safeBody = window.WwriteGenerator ? window.WwriteGenerator.sanitizeHtml(rawBody) : rawBody;
    $('#livePreviewBody').innerHTML = safeBody;
    $('#exportHtmlFrame').srcdoc = r.htmlPreview;
  }

  // Export report
  $('#exportReportPre').textContent = r.formattedReport || '';
  $('#exportSlugBadge').textContent = `${r.slug || 'article'}.html`;

  // Audit filter counts & list
  $('#cntAll').textContent = checks.length;
  $('#cntFail').textContent = counts.FAIL;
  $('#cntPass').textContent = counts.PASS;
  $('#cntWarn').textContent = counts.WARN;
  $('#cntSkip').textContent = counts.SKIP;
  $('#auditSitemapNote').textContent = r.sitemapNote || 'Sitemap: skipped';

  renderAuditList();
  syncGutter();
}

function renderAuditList() {
  const checks = state.report?.checks || [];
  const filtered = state.auditFilter === 'all'
    ? checks
    : checks.filter((c) => c.status === state.auditFilter);
  const overrides = new Set(state.workspace?.overrides || []);

  $('#auditChecksList').innerHTML = filtered.map((c) => {
    const isOv = overrides.has(c.id);
    const failures = (c.failures || []).map((f) => `
      <div class="failure-item">
        <span>Line ${f.line || '?'}${f.heading ? ` (${escapeHtml(f.heading)})` : ''}: "${escapeHtml(f.quote || f.message || '')}"</span>
        ${f.line ? `<button class="btn btn-ghost btn-sm" onclick="jumpToLine(${f.line})">Jump</button>` : ''}
      </div>`).join('');

    return `<div class="check-card ${c.status}">
      <div class="check-top">
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="check-id">${escapeHtml(c.id)}</span>
          <span class="status-chip ${c.status}">${c.status}</span>
          ${c.kind === 'evidence' ? '<span class="badge-mono">evidence</span>' : ''}
        </div>
        ${c.kind !== 'evidence' ? `
          <button class="btn btn-ghost btn-sm" onclick="toggleOverride('${escapeHtml(c.id)}')">
            ${isOv ? 'Remove Override' : 'Override'}
          </button>` : ''}
      </div>
      <div class="check-detail">${escapeHtml(c.detail || '')}</div>
      ${failures ? `<div class="failure-list">${failures}</div>` : ''}
    </div>`;
  }).join('');
}

function toggleOverride(cid) {
  const list = new Set(state.workspace.overrides || []);
  if (list.has(cid)) list.delete(cid); else list.add(cid);
  state.workspace.overrides = Array.from(list);
  markDirty();
  runChecks(false);
}

// ------------------------------------------------------------ Editor Utilities
function getFailLines() {
  const s = new Set();
  (state.report?.checks || []).forEach((c) => {
    if (c.status === 'FAIL') {
      (c.failures || []).forEach((f) => { if (f.line) s.add(Number(f.line)); });
    }
  });
  return s;
}

function syncGutter() {
  const ta = $('#articleEditor');
  const gutter = $('#lineGutter');
  if (!ta || !gutter) return;
  const lineCount = ta.value.split('\n').length;
  const fails = getFailLines();
  let html = '';
  for (let i = 1; i <= lineCount; i++) {
    html += `<div class="line-num ${fails.has(i) ? 'error-line' : ''}">${i}</div>`;
  }
  gutter.innerHTML = html;
  gutter.scrollTop = ta.scrollTop;
}

window.jumpToLine = function (line) {
  switchView('write');
  const ta = $('#articleEditor');
  const lines = ta.value.split('\n');
  let pos = 0;
  for (let i = 0; i < Math.min(line - 1, lines.length); i++) pos += lines[i].length + 1;
  ta.focus();
  ta.setSelectionRange(pos, pos + (lines[line - 1]?.length || 0));
  const lineHeight = 21.45;
  ta.scrollTop = Math.max(0, (line - 5) * lineHeight);
  syncGutter();
};

function insertSnippet(type) {
  const ta = $('#articleEditor');
  const snippets = {
    h2: `\n## New Section Heading {#new-section}\n\nWrite 1-4 concise, fact-dense sentences here.\n`,
    table: `\n| Feature | Option A | Option B |\n| --- | --- | --- |\n| Price | $299 | $499 |\n| Warranty | 5 years | 10 years |\n`,
    steps: `\n1. First step description.\n2. Second step description.\n3. Third step description.\n`,
    faq: `\n## Frequently Asked Questions {#faq}\n\n### First common question?\nProvide a direct 1-2 sentence answer.\n\n### Second common question?\nProvide a direct 1-2 sentence answer.\n`,
    link: `[anchor text](https://${state.workspace?.site || 'example.com'}/related-page/)`,
  };
  const text = snippets[type] || '';
  const start = ta.selectionStart;
  ta.value = ta.value.slice(0, start) + text + ta.value.slice(ta.selectionEnd);
  ta.focus();
  markDirty();
  syncGutter();
  scheduleCheck();
}

// ------------------------------------------------------------ Init & Events
function initEvents() {
  $$('.nav-item').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
  $$('[data-jump-view]').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.jumpView)));

  $('#workspaceSelect').addEventListener('change', (e) => openWorkspace(e.target.value));
  $('#newWsBtn').addEventListener('click', () => {
    const kw = prompt('Enter the Main Keyword for your new Wwrite project:');
    if (!kw) return;
    const ws = {
      id: kw.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: kw,
      kw,
      related: '',
      site: '',
      sitemap: '',
      country: 'us',
      lang: 'en',
      words: 1000,
      brand: 'Wwrite',
      intent: 'comparison',
      overrides: [],
      loose: false,
      markdown: `---\nmeta_title: "${kw} Guide"\nmeta_description: "${kw} complete breakdown covering verified facts, comparisons, and practical steps."\nintent: comparison\n---\n\n# ${kw}: Complete Guide\n\nOpening paragraph mentioning ${kw} within the first 150 words.\n`,
      research: {},
      competitors: { pages: [] },
    };
    populateFormFromWorkspace(ws);
    saveCurrentWorkspace();
    runChecks(false);
    switchView('brief');
  });

  $('#saveWsBtn').addEventListener('click', saveCurrentWorkspace);
  $('#runCheckBtn').addEventListener('click', () => runChecks(true, false));
  $('#finalizeBtn').addEventListener('click', () => runChecks(true, true));
  $('#exportFinalizeBtn').addEventListener('click', () => runChecks(true, true));

  $('#generateBriefBtn').addEventListener('click', async () => {
    await runBrief(true);
    refreshMasterPrompt();
  });
  if ($('#refreshPromptBtn')) {
    $('#refreshPromptBtn').addEventListener('click', () => {
      refreshMasterPrompt();
      toast('Master AI Prompt refreshed with all 9 inputs', 'ok');
    });
  }
  if ($('#copyPromptBtn')) {
    $('#copyPromptBtn').addEventListener('click', () => {
      refreshMasterPrompt();
      const txt = $('#masterPromptArea')?.value || '';
      if (!txt) return toast('Enter Main Keyword first', 'err');
      navigator.clipboard.writeText(txt);
      toast('9-Point Master AI Prompt copied — paste into ChatGPT / Claude / Gemini!', 'ok');
    });
  }
  if ($('#generateArticleBtn')) {
    $('#generateArticleBtn').addEventListener('click', async () => {
      readFormIntoWorkspace();
      if (!state.workspace.kw) return toast('Please enter item 1: Main Keyword', 'err');
      if (!window.WwriteGenerator) return toast('Generator module not loaded', 'err');
      const draft = window.WwriteGenerator.generateArticleDraft(state.workspace, state.brief);
      $('#articleEditor').value = draft;
      state.workspace.markdown = draft;
      markDirty();
      refreshMasterPrompt();
      syncGutter();
      await runChecks(false, false);
      switchView('write');
      toast('Structured SEO article generated from your 9-point intake!', 'ok');
    });
  }
  $('#fetchSerpBtn').addEventListener('click', fetchSerp);
  $('#analyzeCompBtn').addEventListener('click', analyzeCompetitors);

  $('#formatResearchBtn').addEventListener('click', () => {
    const parsed = parseJsonSafe($('#researchJsonArea').value, null);
    if (!parsed) return toast('Invalid JSON syntax', 'err');
    $('#researchJsonArea').value = JSON.stringify(parsed, null, 2);
    toast('JSON formatted', 'ok');
  });

  $('#syncHeadingsBtn').addEventListener('click', () => {
    const pages = state.workspace?.competitors?.pages || [];
    const seen = new Set();
    const list = [];
    pages.forEach((p) => (p.headings || []).forEach((h) => {
      const k = h.text.toLowerCase().trim();
      if (!seen.has(k)) { seen.add(k); list.push(h.text); }
    }));
    const current = parseJsonSafe($('#researchJsonArea').value, {}) || {};
    current.competitorHeadings = list;
    $('#researchJsonArea').value = JSON.stringify(current, null, 2);
    markDirty();
    toast(`Synced ${list.length} headings to Research JSON`, 'ok');
  });

  // Live editor events
  const editor = $('#articleEditor');
  editor.addEventListener('input', () => { markDirty(); syncGutter(); scheduleCheck(); });
  editor.addEventListener('scroll', () => { $('#lineGutter').scrollTop = editor.scrollTop; });

  ['inpKw', 'inpRelated', 'inpSite', 'inpSitemap', 'inpCountry', 'inpIntent', 'inpBrand', 'inpWords', 'inpLang', 'inpNotes', 'inpHeadings', 'inpLoose', 'researchJsonArea']
    .forEach((id) => {
      const el = $('#' + id);
      if (el) el.addEventListener('input', () => { markDirty(); refreshMasterPrompt(); scheduleCheck(); });
    });

  // Toolbar inserts
  $$('.tool-btn').forEach((b) => b.addEventListener('click', () => insertSnippet(b.dataset.insert)));

  // Em dash fixer
  $('#fixEmDashBtn').addEventListener('click', async () => {
    const data = await apiPost('/api/fix-em-dash', { markdown: editor.value });
    editor.value = data.markdown;
    markDirty();
    toast(`Replaced ${data.replaced} em dash(es)`, 'ok');
    runChecks(false);
  });

  // Editor modes
  $$('#editorModeToggle .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      $$('#editorModeToggle .seg-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      $('#editorGrid').className = `editor-grid mode-${b.dataset.mode}`;
    });
  });

  // SERP device toggle
  $$('#serpDeviceToggle .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      $$('#serpDeviceToggle .seg-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      $('#dashSerpBox').classList.toggle('mobile', b.dataset.device === 'mobile');
    });
  });

  // Audit filters
  $$('#auditFilters .filter-pill').forEach((b) => {
    b.addEventListener('click', () => {
      $$('#auditFilters .filter-pill').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      state.auditFilter = b.dataset.filter;
      renderAuditList();
    });
  });

  // Copy buttons
  $('#copyHtmlBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(state.report?.htmlPreview || '');
    toast('HTML copied to clipboard', 'ok');
  });
  $('#copyMdBtn').addEventListener('click', () => {
    navigator.clipboard.writeText($('#articleEditor').value);
    toast('Markdown copied to clipboard', 'ok');
  });
  $('#copyReportBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(state.report?.formattedReport || '');
    toast('Report copied to clipboard', 'ok');
  });

  // Ctrl+S shortcut
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveCurrentWorkspace();
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  initEvents();
  try {
    await loadWorkspaces();
  } catch (e) {
    toast('Failed to connect to Wwrite backend: ' + e.message, 'err');
  }
});
