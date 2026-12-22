/* ============================================================
   Wwrite Chat — Claude-Style 9-Point Intake & Live Artifact App
   Works 100% standalone on GitHub Pages & with local server.py
   ============================================================ */

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

const INTAKE_STEPS = [
  { key: 'kw', label: 'Main keyword', required: true, prompt: '1. **Main keyword** (exactly as you want it targeted):' },
  { key: 'related', label: 'Related keywords', required: true, prompt: '2. **Related keywords**, most important first (one per line, or type `none`):' },
  { key: 'site', label: 'Target site (domain)', required: true, prompt: '3. **Your site (domain)** — e.g. `example.com`:' },
  { key: 'sitemap', label: 'Sitemap URL', required: false, prompt: '4. **Sitemap URL** (optional — I\'ll try to find it, or click **Skip**):' },
  { key: 'countryLang', label: 'Country & language', required: false, prompt: '5. **Target country and language** (optional — e.g. `us / en`, or click **Skip**):' },
  { key: 'words', label: 'Article length', required: false, prompt: '6. **Article length in words** (optional — e.g. `1200`, default is `1000`):' },
  { key: 'brand', label: 'Brand name', required: false, prompt: '7. **Brand name** to end the meta title with (optional):' },
  { key: 'notes', label: 'Notes & rules', required: false, prompt: '8. **Anything else**: tone, facts to include/avoid, pages not to link, rules to break (optional):' },
  { key: 'headings', label: 'Target headings', required: false, prompt: '9. **Target headings (H2 / H3)** jin par article likhna hai (one per line; prefix with `###` for H3 — ya **Skip** karein auto-outline ke liye):' },
];

const state = {
  step: 0,
  done: false,
  data: {
    kw: '', related: '', site: '', sitemap: '', country: 'us', lang: 'en',
    words: 1000, brand: '', notes: '', headings: '', intent: 'comparison', overrides: []
  },
  markdown: '',
  report: null,
  brief: null,
};

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatSimpleMd(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br>');
}

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('#toastWrap').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function addMsg(role, html, rawText = false) {
  const wrap = document.createElement('div');
  wrap.className = `msg ${role}`;
  if (role === 'assistant') {
    wrap.innerHTML = `<div class="msg-avatar">W</div><div class="msg-bubble">${rawText ? formatSimpleMd(html) : html}</div>`;
  } else {
    wrap.innerHTML = `<div class="msg-bubble">${esc(html)}</div>`;
  }
  $('#messagesList').appendChild(wrap);
  const sc = $('#messagesWrap');
  sc.scrollTop = sc.scrollHeight;
}

function renderChecklist() {
  const completed = state.done ? INTAKE_STEPS.length : state.step;
  $('#intakeStepLabel').textContent = `${completed} / ${INTAKE_STEPS.length}`;
  $('#intakeStepBar').style.width = `${Math.round((completed / INTAKE_STEPS.length) * 100)}%`;

  $('#intakeChecklist').innerHTML = INTAKE_STEPS.map((st, idx) => {
    const isDone = idx < completed;
    const isActive = !state.done && idx === state.step;
    return `<div class="cl-item ${isDone ? 'done' : ''} ${isActive ? 'active' : ''}" data-step="${idx}">
      <span class="cl-dot">${isDone ? '✓' : idx + 1}</span>
      <span>${esc(st.label)}</span>
    </div>`;
  }).join('');

  $$('#intakeChecklist .cl-item').forEach((el) => {
    el.addEventListener('click', () => {
      const idx = Number(el.dataset.step);
      state.step = idx;
      state.done = false;
      renderChecklist();
      updateComposerHints();
      addMsg('assistant', `Okay — let's update step ${idx + 1}.\n${INTAKE_STEPS[idx].prompt}`, true);
      $('#chatInput').focus();
    });
  });
}

function updateComposerHints() {
  const cur = INTAKE_STEPS[state.step];
  $('#skipStepBtn').hidden = state.done || !cur || cur.required;
  $('#quickGenerateBtn').hidden = !state.done;
  if (state.done) {
    $('#chatInput').placeholder = 'Ask a follow-up (e.g., "fix em dashes", "add FAQ", "check SEO score", or "rewrite")...';
  } else if (cur) {
    $('#chatInput').placeholder = `Answer step ${state.step + 1}/9: ${cur.label}...`;
  }
}

function showWelcome() {
  $('#messagesList').innerHTML = '';
  addMsg(
    'assistant',
    `Salam! Main **Wwrite Chat** hoon — aap ka Claude-style SEO Article Assistant.\n\nMain aap se exact **9 cheezein** (plus target headings) loonga, phir strict SEO rules ke mutabiq publish-ready article right side ke **Artifact** panel mein write aur verify karunga.\n\n${INTAKE_STEPS[0].prompt}`,
    true
  );
  renderChecklist();
  updateComposerHints();
}

function buildConfirmationCard() {
  const d = state.data;
  const headingCount = (d.headings || '').split('\n').filter((x) => x.trim()).length;
  return `<div>
    <strong>Shukriya! Saari 9 details confirm ho gayi hain:</strong>
    <div class="summary-card">
      <div class="summary-row"><span class="summary-key">1. Main Keyword</span><span class="summary-val mono">${esc(d.kw)}</span></div>
      <div class="summary-row"><span class="summary-key">2. Related KWs</span><span class="summary-val">${esc((d.related || 'none').split('\n').filter(Boolean).length)} keyword(s)</span></div>
      <div class="summary-row"><span class="summary-key">3. Site Domain</span><span class="summary-val mono">${esc(d.site)}</span></div>
      <div class="summary-row"><span class="summary-key">4. Sitemap URL</span><span class="summary-val mono">${esc(d.sitemap || 'auto-discover')}</span></div>
      <div class="summary-row"><span class="summary-key">5. Country / Lang</span><span class="summary-val mono">${esc(d.country)} / ${esc(d.lang)}</span></div>
      <div class="summary-row"><span class="summary-key">6. Word Length</span><span class="summary-val mono">${esc(d.words)} words</span></div>
      <div class="summary-row"><span class="summary-key">7. Brand Suffix</span><span class="summary-val">${esc(d.brand || 'none')}</span></div>
      <div class="summary-row"><span class="summary-key">8. Notes</span><span class="summary-val">${esc(d.notes || 'none')}</span></div>
      <div class="summary-row"><span class="summary-key">9. Target Headings</span><span class="summary-val">${headingCount ? `${headingCount} custom heading(s)` : 'auto-generated outline'}</span></div>
      <div class="summary-actions">
        <button class="ca-chip accent" onclick="window.wwriteChatGenerate()">✨ Write Article Now</button>
        <button class="ca-chip" onclick="window.wwriteChatCopyPrompt()">Copy Master AI Prompt</button>
      </div>
    </div>
  </div>`;
}

function handleStepAnswer(raw) {
  const val = raw.trim();
  const isSkip = /^(skip|none|no|-|na|n\/a)$/i.test(val);
  const st = INTAKE_STEPS[state.step];
  if (!st) return;

  if (st.key === 'kw') {
    if (!val || isSkip) return addMsg('assistant', 'Main keyword required hai. Please exact keyword enter karein:', true);
    state.data.kw = val;
    $('#chatHeaderTitle').textContent = val;
  } else if (st.key === 'related') {
    state.data.related = isSkip ? '' : val;
  } else if (st.key === 'site') {
    if (!val || isSkip) return addMsg('assistant', 'Target site domain required hai (e.g. `example.com`).', true);
    state.data.site = val.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  } else if (st.key === 'sitemap') {
    state.data.sitemap = isSkip ? '' : val;
  } else if (st.key === 'countryLang') {
    if (!isSkip && val) {
      const parts = val.split(/[\/,\s]+/).filter(Boolean);
      state.data.country = (parts[0] || 'us').toLowerCase();
      state.data.lang = (parts[1] || 'en').toLowerCase();
    }
  } else if (st.key === 'words') {
    const n = parseInt(val.replace(/[^\d]/g, ''), 10);
    if (!isSkip && n >= 300) state.data.words = n;
  } else if (st.key === 'brand') {
    state.data.brand = isSkip ? '' : val;
  } else if (st.key === 'notes') {
    state.data.notes = isSkip ? '' : val;
  } else if (st.key === 'headings') {
    state.data.headings = isSkip ? '' : val;
  }

  state.step++;
  if (state.step >= INTAKE_STEPS.length) {
    state.done = true;
    renderChecklist();
    updateComposerHints();
    refreshPromptTab();
    addMsg('assistant', buildConfirmationCard(), false);
  } else {
    renderChecklist();
    updateComposerHints();
    addMsg('assistant', INTAKE_STEPS[state.step].prompt, true);
  }
}

function refreshPromptTab() {
  if (!window.WwriteGenerator) return;
  const prompt = window.WwriteGenerator.buildMasterPrompt(state.data, state.brief);
  $('#artPromptArea').value = prompt;
}

function runAudit(md) {
  if (!window.WwriteLocalEngine) return;
  state.markdown = md;
  $('#artMarkdownEditor').value = md;
  const r = window.WwriteLocalEngine.runLocalCheck({
    markdown: md,
    kw: state.data.kw,
    related: state.data.related,
    site: state.data.site,
    intent: state.data.intent,
    brand: state.data.brand,
    overrides: state.data.overrides || []
  });
  state.report = r;
  $('#artTitle').textContent = `${r.slug || 'article'}.md`;
  $('#artScorePill').textContent = `Score: ${r.score}% · ${r.metrics.words} words · ${r.metrics.density.toFixed(2)}%`;
  $('#artScorePill').style.color = r.score >= 90 ? '#34D399' : r.score >= 70 ? '#FBBF24' : '#FB7185';

  const bodyMatch = (r.htmlPreview || '').match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const rawBody = bodyMatch ? bodyMatch[1] : r.htmlPreview;
  const safeBody = window.WwriteGenerator ? window.WwriteGenerator.sanitizeHtml(rawBody) : rawBody;
  $('#artPreviewContent').innerHTML = safeBody;

  $('#artAuditContent').innerHTML = (r.checks || []).map((c) => `
    <div class="audit-row ${c.status}">
      <div class="audit-row-top"><span>${esc(c.id)}</span><span>${esc(c.status)}</span></div>
      <div class="audit-row-detail">${esc(c.detail || '')}</div>
    </div>
  `).join('');
  refreshPromptTab();
}

async function generateWithProvider(prompt) {
  const provider = $('#providerSelect').value;
  const key = ($('#apiKeyInput').value || sessionStorage.getItem('wwrite_chat_key') || '').trim();

  if (provider === 'builtin' || !key) {
    return window.WwriteGenerator.generateArticleDraft(state.data, state.brief);
  }

  if (provider === 'gemini') {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt + '\n\nOutput ONLY the finished Markdown article.' }] }] })
    });
    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error(json?.error?.message || 'Gemini API returned no content');
    return text.replace(/^```(?:markdown|md)?\s*/i, '').replace(/```\s*$/, '').trim();
  }

  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt + '\n\nOutput ONLY the finished Markdown article.' }]
      })
    });
    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content;
    if (!text) throw new Error(json?.error?.message || 'OpenAI API returned no content');
    return text.replace(/^```(?:markdown|md)?\s*/i, '').replace(/```\s*$/, '').trim();
  }
  return window.WwriteGenerator.generateArticleDraft(state.data, state.brief);
}

window.wwriteChatGenerate = async function () {
  if (!state.data.kw) return toast('Enter Main Keyword first');
  refreshPromptTab();
  const prompt = $('#artPromptArea').value;
  const provider = $('#providerSelect').value;
  addMsg('assistant', provider === 'builtin' ? 'Article draft generate kar raha hoon aap ki 9 details ke mutabiq...' : `Connected **${provider.toUpperCase()}** API se article write kar raha hoon...`, true);
  try {
    const md = await generateWithProvider(prompt);
    runAudit(md);
    switchTab('preview');
    $('.chat-shell').classList.remove('artifact-hidden');
    addMsg(
      'assistant',
      `Done! Article right side **Artifact** panel mein ready hai.\n- **SEO Score:** \`${state.report.score}%\`\n- **Words:** \`${state.report.metrics.words}\` · **Density:** \`${state.report.metrics.density.toFixed(2)}%\`\n- **Meta Title:** \`${state.report.titlePx} / 580 px\` · **Description:** \`${state.report.descPx} / 680 px\`\n\nAap follow-up likh sakte hain jaise: \`fix em dashes\`, \`add FAQ\`, \`check SEO score\`, ya \`rewrite\`.`,
      true
    );
  } catch (e) {
    addMsg('assistant', `Error: ${e.message}. Built-in engine se fallback try karne ke liye **Write Article Now** dubara dabayein ya provider ko **Wwrite Built-in** set karein.`, true);
  }
};

window.wwriteChatCopyPrompt = function () {
  refreshPromptTab();
  navigator.clipboard.writeText($('#artPromptArea').value || '');
  toast('Master 9-point AI Prompt copied!');
};

function handleFollowUp(text) {
  const low = text.toLowerCase();
  if (/rewrite|regenerate|write again|write article/.test(low)) {
    window.wwriteChatGenerate();
  } else if (/em dash/.test(low)) {
    const fixed = (state.markdown || '').replace(/—/g, '-');
    runAudit(fixed);
    addMsg('assistant', 'Saare em dashes (`—`) replace karke `-` kar diye aur audit refresh ho gaya.', true);
  } else if (/faq/.test(low)) {
    const addition = `\n\n## Frequently Asked Questions {#faq}\n\n### What is the most important factor for ${state.data.kw}?\nAlways verify official requirements, updated dates, and core specifications from primary sources first.\n\n### How often should you review this guide?\nReview key details every few months so every figure stays current.\n`;
    runAudit((state.markdown || '') + addition);
    addMsg('assistant', 'Article mein **Frequently Asked Questions** section add kar diya gaya hai.', true);
  } else if (/score|audit|check/.test(low)) {
    if (!state.markdown) return addMsg('assistant', 'Pehle article generate karein phir main SEO score report dunga.', true);
    runAudit(state.markdown);
    switchTab('audit');
    addMsg('assistant', `Live SEO Score: **${state.report.score}%** — right side ke **SEO Audit** tab mein poori detail open kar di hai.`, true);
  } else if (/prompt/.test(low)) {
    window.wwriteChatCopyPrompt();
    switchTab('prompt');
    addMsg('assistant', 'Master 9-point prompt **AI Prompt** tab mein khol diya hai aur clipboard par copy bhi ho gaya.', true);
  } else {
    state.data.notes = (state.data.notes ? state.data.notes + '\n' : '') + text;
    refreshPromptTab();
    addMsg('assistant', 'Note add kar diya gaya hai! Agar naya draft chahiye to **Write Article Now** button click karein ya `rewrite` likhein.', true);
  }
}

function sendMessage() {
  const input = $('#chatInput');
  const val = input.value.trim();
  if (!val) return;
  input.value = '';
  addMsg('user', val);
  if (!state.done) {
    handleStepAnswer(val);
  } else {
    handleFollowUp(val);
  }
}

function switchTab(tab) {
  $$('#artTabs .art-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  $$('.art-view').forEach((v) => v.classList.toggle('active', v.id === `tab-${tab}`));
}

function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function loadDemo() {
  const demo = window.WWRITE_LOCAL_DEMO;
  if (!demo) return;
  state.data = {
    kw: demo.kw,
    related: demo.related,
    site: demo.site,
    sitemap: demo.sitemap || '',
    country: demo.country || 'us',
    lang: demo.lang || 'en',
    words: demo.words || 1000,
    brand: demo.brand || 'Wwrite',
    notes: demo.notes || '',
    headings: '## Standing Desk Comparison Table\n## Stability, Weight Capacity, and Height Range\n## Storage, Drawers, and Cable Management\n## Assembly Time and Warranty Coverage\n## Frequently Asked Questions',
    intent: demo.intent || 'comparison',
    overrides: []
  };
  state.step = INTAKE_STEPS.length;
  state.done = true;
  $('#chatHeaderTitle').textContent = demo.kw;
  renderChecklist();
  updateComposerHints();
  addMsg('assistant', buildConfirmationCard(), false);
  runAudit(demo.markdown);
  toast('Demo brief & article loaded!');
}

document.addEventListener('DOMContentLoaded', () => {
  showWelcome();

  $('#sendBtn').addEventListener('click', sendMessage);
  $('#chatInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
  $('#skipStepBtn').addEventListener('click', () => {
    addMsg('user', 'skip');
    handleStepAnswer('skip');
  });
  $('#fillDemoBtn').addEventListener('click', loadDemo);
  $('#quickGenerateBtn').addEventListener('click', () => window.wwriteChatGenerate());

  $('#newChatBtn').addEventListener('click', () => {
    state.step = 0;
    state.done = false;
    state.data = { kw: '', related: '', site: '', sitemap: '', country: 'us', lang: 'en', words: 1000, brand: '', notes: '', headings: '', intent: 'comparison', overrides: [] };
    state.markdown = '';
    $('#chatHeaderTitle').textContent = 'New SEO Article';
    $('#artMarkdownEditor').value = '';
    $('#artScorePill').textContent = 'Score: --';
    showWelcome();
  });

  $('#toggleArtifactBtn').addEventListener('click', () => {
    $('.chat-shell').classList.toggle('artifact-hidden');
  });

  $$('#artTabs .art-tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  $('#artMarkdownEditor').addEventListener('input', (e) => {
    if (state.data.kw) runAudit(e.target.value);
  });

  $('#providerSelect').addEventListener('change', (e) => {
    $('#apiKeyWrap').hidden = e.target.value === 'builtin';
  });
  $('#apiKeyInput').addEventListener('input', (e) => {
    sessionStorage.setItem('wwrite_chat_key', e.target.value.trim());
  });

  $('#artCopyBtn').addEventListener('click', () => {
    const active = $('#artTabs .art-tab.active')?.dataset.tab;
    const text = active === 'prompt' ? $('#artPromptArea').value : (active === 'preview' ? (state.report?.htmlPreview || '') : $('#artMarkdownEditor').value);
    navigator.clipboard.writeText(text || '');
    toast('Copied to clipboard!');
  });
  $('#artDlMdBtn').addEventListener('click', () => {
    if (!state.markdown) return toast('Generate an article first');
    downloadFile(`${state.report?.slug || 'article'}.md`, state.markdown, 'text/markdown;charset=utf-8');
  });
  $('#artDlHtmlBtn').addEventListener('click', () => {
    if (!state.report?.htmlPreview) return toast('Generate an article first');
    downloadFile(`${state.report?.slug || 'article'}.html`, state.report.htmlPreview, 'text/html;charset=utf-8');
  });
});
