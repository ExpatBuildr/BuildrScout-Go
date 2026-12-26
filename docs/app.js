'use strict';
/* ---------- storage ---------- */
const KEY = 'bsg.data', PREF = 'bsg.prefs', DRAFT = 'bsg.draft';
const APP = window.AndroidApp; // present only inside the Android app (android/)
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const now = () => new Date().toISOString();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const fmt = d => new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

function readJSON(key, fallback) {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw) ?? fallback; } catch {
    localStorage.setItem(key + '.damaged', raw); // never silently discard research
    return fallback;
  }
}
function write(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch {
    toast('Could not save: phone storage is full or blocked'); return false;
  }
}
const load = () => { const d = readJSON(KEY, {}); return { leads: d.leads || [], notes: d.notes || [], lastBackup: d.lastBackup || null }; };
let db = load();
// Re-read before every change so two open copies of the app cannot overwrite each other.
function mutate(fn) { db = load(); fn(db); const ok = write(KEY, db); if (!ok) db = load(); return ok; }

let prefs = Object.assign({ city: 'Dallas', category: 'General Contractors', source: '', group: 'all' }, readJSON(PREF, {}));
const setPref = o => { Object.assign(prefs, o); write(PREF, prefs); };
const blank = () => ({ company: '', website: '', city: prefs.city, category: prefs.category, source: prefs.source, issues: [], notes: '', status: 'New Lead' });
const hasContent = l => !!(l.company || l.website || l.notes || l.issues.length);

/* ---------- helpers ---------- */
function safeUrl(s) {
  s = String(s || '').trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[^/:]+\.[^/:]+:\d/.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch { return ''; }
}
const bare = s => safeUrl(s).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
const SHARED_HOSTS = /^(m\.)?(facebook|instagram|linkedin|houzz|buildzoom|thebluebook|bbb|angi|google|yelp|dnb)\.com$|(^|\.)(dallasbuilders|texoassociation|agctx)\.org$|(^|\.)aagdallas\.com$/;
function siteKey(s) { const b = bare(s).toLowerCase(), host = b.split(/[/?#]/)[0]; return SHARED_HOSTS.test(host) ? b : host; }
const findDupe = (site, id) => { const k = siteKey(site); return k ? db.leads.find(l => l.id !== id && siteKey(l.website) === k) : null; };

const URL_RE = /https?:\/\/[^\s<>"]+|(?<![@\w.-])(?:[a-z0-9-]+\.)+(?:com|net|org|biz|info|co|us|build|builders|construction|contractors|homes|io|pro|group|site)\b(?:\/[^\s<>"]*)?/i;
// Pulls the first web address out of pasted text. Text before it is the company, text after it is notes.
function parseQuick(text) {
  const out = { company: '', website: '', notes: '' };
  const m = text.match(URL_RE);
  const tidy = s => s.replace(/^[\s,;:|–—-]+|[\s,;:|–—-]+$/g, '');
  let before = text, after = '';
  if (m) {
    out.website = m[0].replace(/[),.;]+$/, '');
    before = text.slice(0, m.index); after = text.slice(m.index + m[0].length);
  }
  const lines = before.split(/\n/).map(tidy).filter(Boolean);
  const rest = after.split(/\n/).map(tidy).filter(Boolean);
  if (lines.length) out.company = lines.shift();
  else if (m && /^\s*\n/.test(after) && rest.length > 1) out.company = rest.shift(); // address first, then name, then notes
  out.company = out.company.replace(/^(company|name)\s*:\s*/i, '');
  out.notes = [...lines, ...rest].join('\n').replace(/^notes?\s*:\s*/i, '');
  return out;
}
function titleToCompany(t) {
  const parts = String(t || '').split(/\s+[|–—-]\s+|\s*\|\s*/).map(s => s.trim()).filter(Boolean);
  return parts.find(p => !/^(home|homepage|welcome|about( us)?|contact( us)?)$/i.test(p)) || '';
}

async function copy(text, msg) {
  if (!text) return toast('Nothing to copy');
  if (APP) APP.copy(text);
  else try { await navigator.clipboard.writeText(text); } catch {
    const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove();
    if (!ok) return toast('Copy was blocked by the browser');
  }
  toast(msg || 'Copied: ' + text);
}
let toastTimer;
function toast(msg, action, fn) {
  const t = $('#toast'); t.innerHTML = `<span>${h(msg)}</span>${action ? `<button>${h(action)}</button>` : ''}`;
  t.classList.add('on'); clearTimeout(toastTimer);
  if (action) $('button', t).onclick = () => { t.classList.remove('on'); fn(); };
  toastTimer = setTimeout(() => t.classList.remove('on'), action ? 7000 : 2600);
}
const opts = (list, sel, empty) => (empty === undefined ? '' : `<option value="">${h(empty)}</option>`) +
  [...new Set(sel && !list.includes(sel) ? [...list, sel] : list)].map(o => `<option${o === sel ? ' selected' : ''}>${h(o)}</option>`).join('');
const ext = (url, label, cls = 'btn', attrs = '') => `<a class="${cls}" href="${h(url)}" target="_blank" rel="noopener" ${attrs}>${label}</a>`;
const setTop = (title, back) => {
  $('#top').innerHTML = (back ? `<a class="back" href="${back}" aria-label="Back">‹</a>` : '<img src="icons/icon-192.png" alt="">') + `<h1>${h(title)}</h1>`;
};
const WORKED = ['Contacted', 'Responded', 'Interested', 'Proposal Sent', 'Won'];
function setStatus(l, s) {
  l.status = s;
  if (WORKED.includes(s)) l.contactedAt = l.contactedAt || now();
  else if (STATUSES.indexOf(s) < 3) delete l.contactedAt;
}

/* ---------- screens ---------- */
const picker = () => `
  <section class="card" id="picker">
    <div class="two">
      <div><label for="pCity" style="margin-top:0">City</label><select id="pCity">${opts(CITIES, prefs.city)}</select></div>
      <div><label for="pCat" style="margin-top:0">Category</label><select id="pCat">${opts(CATEGORIES, prefs.category)}</select></div>
    </div>
    <p class="mute small" style="margin:14px 0 2px">Search term</p>
    <p class="term">${h(term())}</p>
    <div class="row" style="margin-top:0">
      <button class="btn primary" data-act="copyTerm">Copy Search Terms</button>
      <button class="btn" data-act="copyCity">Copy City</button>
    </div>
    <details><summary>More searches for ${h(prefs.city)}</summary>
      <div class="chips">${EXTRA_TERMS.map(t => `<button class="chip" data-copy="${h(prefs.city + ' ' + t)}">${h(prefs.city + ' ' + t)}</button>`).join('')}</div>
    </details>
  </section>`;
const term = () => prefs.city + ' ' + prefs.category;
function bindPicker(rerender) {
  $('#pCity').onchange = e => { setPref({ city: e.target.value }); rerender(); $('#pCity').focus(); };
  $('#pCat').onchange = e => { setPref({ category: e.target.value }); rerender(); $('#pCat').focus(); };
}

function home() {
  setTop('BuildrScout Go');
  const L = db.leads, opp = L.filter(l => l.issues.length).length, con = L.filter(l => l.contactedAt || WORKED.includes(l.status)).length;
  const stale = (L.length || db.notes.length) && (!db.lastBackup || Date.now() - new Date(db.lastBackup) > 7 * 864e5);
  const sec = (href, t, d) => `<a class="card section" href="${href}"><div><h3>${t}</h3><p class="mute small">${d}</p></div></a>`;
  $('#view').innerHTML = `
    <div class="stats">
      <div><b>${DIRECTORIES.length}</b><span>Directories available</span></div>
      <div><b id="cSaved">${L.length}</b><span>Companies saved</span></div>
      <div><b id="cOpp">${opp}</b><span>Website opportunities</span></div>
      <div><b id="cCon">${con}</b><span>Companies contacted</span></div>
    </div>
    ${sec('#/directories', 'Contractor Directories', 'Pick a city, copy a search, open a directory')}
    ${sec('#/social', 'Social Prospecting', 'Instagram, LinkedIn and Google searches')}
    ${sec('#/leads', 'Saved Website Opportunities', 'Companies whose sites need work')}
    ${sec('#/notes', 'My Research Notes', 'Quick observations and reminders')}
    <a class="btn block" href="#/backup">Backup and Export</a>
    <p class="small mute" style="margin-top:10px">${stale ? (db.lastBackup ? 'Last backup was ' + fmt(db.lastBackup) + '. ' : 'No backup yet. ') + 'Your research lives only on this device, so download a backup regularly.' : 'Everything is stored only on this device.'}</p>`;
}

function directories() {
  setTop('Contractor Directories');
  const show = Object.keys(GROUPS).filter(g => prefs.group === 'all' || prefs.group === g);
  $('#view').innerHTML = picker() + `
    <div class="chips" role="group" aria-label="Directory category">${[['all', 'All'], ['commercial', 'Commercial'], ['residential', 'Residential & Multifamily'], ['more', 'More']].map(([k, t]) =>
      `<button class="chip" data-group="${k}" aria-pressed="${prefs.group === k}">${h(t)}</button>`).join('')}</div>` +
    show.map(g => `<h2>${h(GROUPS[g])}</h2>` + DIRECTORIES.filter(d => d.group === g).map(d => `
      <article class="card">
        <h3>${h(d.name)}</h3>
        <div class="tags"><span class="tag${d.access === 'open' ? '' : ' paid'}">${ACCESS[d.access]}</span></div>
        <p class="small">${h(d.desc)}</p>
        <p class="small mute"><b>How to search:</b> ${h(d.tip)}</p>
        <p class="small mute">${h(bare(d.url).split('/')[0])}</p>
        <div class="row">${ext(d.url, 'Open Directory', 'btn primary', `data-src="${h(d.source)}"`)}${d.extra ? ext(d.extra[1], h(d.extra[0]), 'btn', `data-src="${h(d.source)}"`) : ''}</div>
      </article>`).join('')).join('');
  bindPicker(directories);
  $$('[data-group]').forEach(b => b.onclick = () => { setPref({ group: b.dataset.group }); const y = scrollY; directories(); scrollTo(0, y); });
}

const q = encodeURIComponent;
const LI = (kind, s) => `https://www.linkedin.com/search/results/${kind}/?keywords=${q(s)}`;
function social() {
  setTop('Social Prospecting');
  const t = term();
  $('#view').innerHTML = picker() + `
    <h2>Search “${h(t)}”</h2>
    <div class="row" style="margin-top:0">
      ${ext('https://www.google.com/search?q=' + q(t), 'Google', 'btn', 'data-src="Google"')}
      ${ext('https://www.instagram.com/explore/search/keyword/?q=' + q(t), 'Instagram', 'btn', 'data-src="Instagram"')}
      ${ext(LI('companies', t), 'LinkedIn companies', 'btn', 'data-src="LinkedIn"')}
      ${ext(LI('people', t), 'LinkedIn people', 'btn', 'data-src="LinkedIn"')}
    </div>
    <p class="small mute" style="margin-top:10px">Instagram and LinkedIn usually ask you to sign in before showing results.</p>
    <h2>Instagram hashtags</h2>
    <div class="chips">${HASHTAGS.map(x => ext('https://www.instagram.com/explore/tags/' + x.toLowerCase() + '/', '#' + x, 'chip', 'data-src="Instagram"')).join('')}</div>
    <h2>LinkedIn companies in ${h(prefs.city)}</h2>
    <div class="chips">${LI_COMPANIES.map(x => ext(LI('companies', prefs.city + ' ' + x), x, 'chip', 'data-src="LinkedIn"')).join('')}</div>
    <h2>LinkedIn decision-makers in ${h(prefs.city)}</h2>
    <div class="chips">${LI_PEOPLE.map(x => ext(LI('people', `${x} construction ${prefs.city}`), x, 'chip', 'data-src="LinkedIn"')).join('')}</div>`;
  bindPicker(social);
}

const F = { q: '', city: '', issue: '', source: '', status: '' };
function leads() {
  setTop('Website Opportunities');
  const uniq = f => [...new Set(db.leads.flatMap(f).filter(Boolean))].sort();
  const sel = (k, label, list) => `<select data-f="${k}" aria-label="Filter by ${label}">${opts(list, F[k], 'Any ' + label)}</select>`;
  $('#view').innerHTML = `
    <input id="q" type="search" placeholder="Search saved companies" aria-label="Search saved companies" value="${h(F.q)}">
    <div class="two" style="margin:10px 0">${sel('city', 'city', uniq(l => l.city))}${sel('issue', 'problem', uniq(l => l.issues))}${sel('source', 'source', uniq(l => l.source))}${sel('status', 'status', STATUSES)}</div>
    <div id="list"></div>`;
  $('#q').oninput = e => { F.q = e.target.value; leadList(); };
  $$('[data-f]').forEach(s => s.onchange = () => { F[s.dataset.f] = s.value; leadList(); });
  leadList();
}
function leadList() {
  const words = F.q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = db.leads.filter(l => {
    const hay = [l.company, l.website, l.city, l.category, l.source, l.notes, l.status, ...l.issues].join(' ').toLowerCase();
    return words.every(w => hay.includes(w)) && (!F.city || l.city === F.city) && (!F.issue || l.issues.includes(F.issue)) && (!F.source || l.source === F.source) && (!F.status || l.status === F.status);
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const filtered = words.length || F.city || F.issue || F.source || F.status;
  $('#list').innerHTML = !db.leads.length ? '<p class="empty">No companies saved yet. When you find a weak website, copy its address and tap the Save button.</p>' :
    `<div style="display:flex;justify-content:space-between;align-items:center;min-height:44px"><span class="mute small">${list.length} of ${db.leads.length}</span>${filtered ? '<button class="chip" data-act="clearFilters">Clear filters</button>' : ''}</div>` +
    (list.map(l => {
      const url = safeUrl(l.website), id = h(l.id);
      return `<article class="card" data-id="${id}">
        <a class="open" href="#/lead/${q(l.id)}"><h3>${h(l.company || bare(l.website) || 'Unnamed company')}</h3>
          <p class="small mute" style="margin:0">${h([l.city, l.source && 'via ' + l.source].filter(Boolean).join(', ') || 'No city or source')}<br>${h(bare(l.website) || l.website || 'No website saved')}</p>
          <div class="tags"><span class="tag status">${h(l.status)}</span>${l.issues.map(i => `<span class="tag">${h(i)}</span>`).join('')}</div>
          ${l.notes ? `<p class="small clip">${h(l.notes)}</p>` : ''}
          <p class="small mute" style="margin:6px 0 0">Saved ${fmt(l.createdAt)}. Tap to edit.</p></a>
        <div class="row">
          ${url ? ext(url, 'Open Website') : ''}
          ${l.company ? `<button class="btn" data-copy="${h(l.company)}">Copy Name</button>` : ''}
          ${l.website ? `<button class="btn" data-copy="${h(l.website)}">Copy URL</button>` : ''}
          ${STATUSES.indexOf(l.status) < 3 ? '<button class="btn" data-act="contacted">Mark Contacted</button>' : ''}
          <button class="btn danger" data-act="delLead">Delete</button>
        </div></article>`;
    }).join('') || '<p class="empty">No saved companies match these filters.</p>');
}

function leadForm(id) {
  const existing = id !== 'new';
  const l = existing ? db.leads.find(x => x.id === id) : Object.assign(blank(), readJSON(DRAFT, {}));
  if (!l) { location.replace('#/leads'); return; }
  setTop(existing ? 'Edit Opportunity' : 'Save Opportunity', '#/leads');
  const f = (k, label, control) => `<label for="f-${k}">${label}</label>${control}`;
  $('#view').innerHTML = `<form id="form" data-id="${h(id)}" autocomplete="off">
    ${existing ? `<p class="mute small">Saved ${fmt(l.createdAt)}. Changes save as you type.</p>
      <div class="row" style="margin:0 0 6px">
        <a class="btn" id="openSite" target="_blank" rel="noopener">Open Website</a>
        <button type="button" class="btn" data-act="contacted">Mark Contacted</button>
        <button type="button" class="btn" data-act="copyName">Copy Name</button>
        <button type="button" class="btn" data-act="copyUrl">Copy URL</button>
      </div>` : `
      <label for="quick" style="margin-top:0">Quick paste</label>
      <textarea id="quick" placeholder="Paste a company name, website and notes. The fields below fill in for you."></textarea>
      <button type="button" class="btn block" data-act="paste" style="margin-top:8px">Paste from clipboard</button>`}
    <div id="dupe"></div>
    ${f('company', 'Company name', `<input id="f-company" name="company" value="${h(l.company)}" autocapitalize="words">`)}
    ${f('website', 'Website URL', `<input id="f-website" name="website" value="${h(l.website)}" inputmode="url" autocapitalize="off" spellcheck="false">`)}
    <div class="label" id="iss">What is wrong with their website?</div>
    <div class="chips" role="group" aria-labelledby="iss">${[...new Set([...ISSUES, ...l.issues])].map(i => `<button type="button" class="chip" data-issue="${h(i)}" aria-pressed="${l.issues.includes(i)}">${h(i)}</button>`).join('')}</div>
    ${f('notes', 'Additional notes', `<textarea id="f-notes" name="notes">${h(l.notes)}</textarea>`)}
    <div class="two">
      <div>${f('city', 'City', `<select id="f-city" name="city">${opts([...CITIES, 'Other'], l.city, 'Not set')}</select>`)}</div>
      <div>${f('category', 'Category', `<select id="f-category" name="category">${opts([...CATEGORIES, 'Other'], l.category, 'Not set')}</select>`)}</div>
      <div>${f('source', 'Where I found them', `<select id="f-source" name="source">${opts(SOURCES, l.source, 'Not set')}</select>`)}</div>
      <div>${f('status', 'Follow-up status', `<select id="f-status" name="status">${opts(STATUSES, l.status)}</select>`)}</div>
    </div>
    <div class="row" style="margin-top:20px">${existing
      ? '<button type="button" class="btn danger" data-act="delLead">Delete</button><a class="btn primary" href="#/leads">Done</a>'
      : '<button type="button" class="btn" data-act="clearDraft">Clear</button><button class="btn primary" style="flex-basis:55%">Save</button>'}</div>
  </form>`;
  const form = $('#form');
  const read = () => {
    const o = { issues: $$('[data-issue][aria-pressed=true]', form).map(b => b.dataset.issue) };
    ['company', 'website', 'notes', 'city', 'category', 'source', 'status'].forEach(k => o[k] = form.elements[k].value.trim());
    return o;
  };
  const refresh = () => {
    const site = form.elements.website.value, d = findDupe(site, id);
    $('#dupe').innerHTML = d ? `<p class="card warn small" style="margin-top:12px">Already saved: <a href="#/lead/${q(d.id)}">${h(d.company || bare(d.website))}</a></p>` : '';
    if (existing) { const u = safeUrl(site), a = $('#openSite'); if (u) a.href = u; else a.removeAttribute('href'); a.style.opacity = u ? 1 : .45; }
  };
  const changed = () => {
    const v = read(); refresh();
    if (!existing) return void write(DRAFT, v);
    mutate(d => { const r = d.leads.find(x => x.id === id); if (!r) return; const s = v.status; delete v.status; Object.assign(r, v, { updatedAt: now() }); if (r.status !== s) setStatus(r, s); });
  };
  const applyQuick = text => {
    const p = parseQuick(text), e = form.elements;
    if (p.company && !e.company.value) e.company.value = p.company; else if (p.company && p.company !== e.company.value) p.notes = [p.company, p.notes].filter(Boolean).join('\n');
    if (p.website && !e.website.value) e.website.value = p.website; else if (p.website && p.website !== e.website.value) p.notes = [p.website, p.notes].filter(Boolean).join('\n');
    if (p.notes) e.notes.value = [e.notes.value, p.notes].filter(Boolean).join('\n');
    $('#quick').value = ''; changed(); toast('Filled in from your paste');
  };
  form.oninput = e => { if (e.target.id !== 'quick') changed(); };
  form.onclick = async e => {
    const i = e.target.closest('[data-issue]');
    if (i) { i.setAttribute('aria-pressed', i.getAttribute('aria-pressed') !== 'true'); return changed(); }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'paste') {
      try { const t = APP ? APP.paste() : await navigator.clipboard.readText(); if (t.trim()) applyQuick(t); else toast('Clipboard is empty'); }
      catch { $('#quick').focus(); toast('Press and hold the box, then tap Paste'); }
    }
    if (act === 'clearDraft') { const old = read(); localStorage.removeItem(DRAFT); leadForm('new'); if (hasContent(old)) toast('Form cleared', 'Undo', () => { write(DRAFT, old); location.hash === '#/lead/new' ? leadForm('new') : location.hash = '#/lead/new'; }); }
    if (act === 'copyName') copy(form.elements.company.value.trim());
    if (act === 'copyUrl') copy(form.elements.website.value.trim());
  };
  if (!existing) {
    $('#quick').addEventListener('paste', e => { const t = e.clipboardData?.getData('text'); if (t?.trim()) { e.preventDefault(); applyQuick(t); } });
    $('#quick').addEventListener('change', e => { if (e.target.value.trim()) applyQuick(e.target.value); });
  }
  form.onsubmit = e => {
    e.preventDefault();
    if (existing) return void (location.hash = '#/leads');
    if ($('#quick').value.trim()) applyQuick($('#quick').value);
    const v = read();
    if (!hasContent(v)) return toast('Add a name, website, note or problem first');
    if (!addLead(v)) return;
    Object.assign(F, { q: '', city: '', issue: '', source: '', status: '' });
    location.hash = '#/leads'; toast('Saved ' + (v.company || bare(v.website) || 'opportunity'));
  };
  refresh();
}
function addLead(v) {
  const t = now(), l = { id: uid(), ...v, createdAt: t, updatedAt: t };
  setStatus(l, v.status || 'New Lead');
  const ok = mutate(d => d.leads.push(l));
  if (ok) localStorage.removeItem(DRAFT);
  return ok;
}

let noteQ = '';
function notes() {
  setTop('Research Notes');
  $('#view').innerHTML = `<a class="btn block" href="#/note/new">+ New Note</a>
    <input id="q" type="search" placeholder="Search notes" aria-label="Search notes" value="${h(noteQ)}" style="margin:12px 0"><div id="list"></div>`;
  $('#q').oninput = e => { noteQ = e.target.value; noteList(); };
  noteList();
}
function noteList() {
  const w = noteQ.toLowerCase().split(/\s+/).filter(Boolean);
  const list = db.notes.filter(n => w.every(x => n.text.toLowerCase().includes(x))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  $('#list').innerHTML = list.map(n => `<article class="card" data-id="${h(n.id)}">
      <a class="open" href="#/note/${q(n.id)}"><p class="clip">${h(n.text)}</p><p class="small mute" style="margin:8px 0 0">${fmt(n.createdAt)}. Tap to edit.</p></a>
      <div class="row"><button class="btn" data-act="copyNote">Copy</button><button class="btn danger" data-act="delNote">Delete</button></div>
    </article>`).join('') || `<p class="empty">${db.notes.length ? 'No notes match that search.' : 'No notes yet. Use this for reminders and companies to look into later.'}</p>`;
}
function noteForm(id) {
  let n = db.notes.find(x => x.id === id);
  if (id !== 'new' && !n) { location.replace('#/notes'); return; }
  setTop(n ? 'Edit Note' : 'New Note', '#/notes');
  $('#view').innerHTML = `<p class="mute small">${n ? 'Created ' + fmt(n.createdAt) + '. ' : ''}Saves as you type.</p>
    <textarea id="noteText" aria-label="Note" style="min-height:42vh" placeholder="Type or paste a note">${h(n?.text)}</textarea>
    <a class="btn primary block" href="#/notes" style="margin-top:12px">Done</a>`;
  let nid = n?.id;
  $('#noteText').oninput = e => mutate(d => {
    const text = e.target.value, r = d.notes.find(x => x.id === nid);
    if (r) { if (text.trim() || id !== 'new') Object.assign(r, { text, updatedAt: now() }); else { d.notes = d.notes.filter(x => x !== r); nid = null; } }
    else if (text.trim()) { nid = nid || uid(); d.notes.push({ id: nid, text, createdAt: now(), updatedAt: now() }); }
  });
  if (!n) $('#noteText').focus();
}

/* ---------- backup ---------- */
function backup() {
  setTop('Backup and Export', '#/');
  $('#view').innerHTML = `
    <div class="card"><h3>Full backup</h3><p class="small mute">One file with every company and note. ${db.lastBackup ? 'Last backup: ' + fmt(db.lastBackup) + '.' : 'No backup yet.'}</p>
      <button class="btn primary block" data-act="json">Download Backup (JSON)</button></div>
    <div class="card"><h3>Restore</h3><p class="small mute">Adds the backup to what is already here. If a record exists in both, the newer version is kept.</p>
      <input type="file" id="file" accept=".json,application/json" hidden><button class="btn block" data-act="import">Import Backup</button></div>
    <div class="card"><h3>Export</h3><p class="small mute">${db.leads.length} companies, ${db.notes.length} notes.</p>
      <div class="row"><button class="btn" data-act="csvLeads">Companies CSV</button><button class="btn" data-act="csvNotes">Notes CSV</button><button class="btn" data-act="txtNotes">Notes Text</button></div></div>
    <p class="small mute">Files go to your phone's Downloads folder. ${APP ? 'Clearing app data or uninstalling will erase' : "Clearing Chrome's site data or uninstalling can erase"} your research, so keep a backup somewhere else too.</p>`;
  $('#file').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try { const r = importData(JSON.parse(await file.text())); if (r) { backup(); toast(`Imported: ${r.added} added, ${r.updated} updated`); } }
    catch { toast('That file is not a BuildrScout Go backup'); }
    e.target.value = '';
  };
}
function importData(raw) {
  if (raw?.app !== 'buildrscout-go' || !Array.isArray(raw.leads) || !Array.isArray(raw.notes)) throw new Error('format');
  const str = v => typeof v === 'string' ? v : '', date = v => isNaN(Date.parse(v)) ? now() : new Date(v).toISOString();
  const base = x => ({ id: str(x.id) || uid(), createdAt: date(x.createdAt), updatedAt: date(x.updatedAt || x.createdAt) });
  const obj = x => x && typeof x === 'object';
  const L = raw.leads.filter(obj).map(x => {
    const l = { ...base(x), issues: Array.isArray(x.issues) ? x.issues.filter(i => typeof i === 'string') : [], status: STATUSES.includes(x.status) ? x.status : 'New Lead' };
    ['company', 'website', 'city', 'category', 'source', 'notes'].forEach(k => l[k] = str(x[k]));
    if (x.contactedAt) l.contactedAt = date(x.contactedAt);
    return l;
  });
  const N = raw.notes.filter(obj).map(x => ({ ...base(x), text: str(x.text) }));
  const res = { added: 0, updated: 0 };
  const merge = (cur, inc) => inc.forEach(x => {
    const i = cur.findIndex(y => y.id === x.id);
    if (i < 0) { cur.push(x); res.added++; } else if (x.updatedAt > cur[i].updatedAt) { cur[i] = x; res.updated++; }
  });
  return mutate(d => { merge(d.leads, L); merge(d.notes, N); }) && res;
}
function download(name, type, text) {
  const file = `buildrscout-go-${name.replace('.', `-${new Date().toLocaleDateString('en-CA')}.`)}`;
  if (APP) { const ok = APP.save(file, type, text); toast(ok ? 'Saved to Downloads' : 'Could not save the file'); return ok; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = file;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  toast('Saved to Downloads'); return true;
}
// Leading = + - @ would run as a formula in Excel or Sheets, so those cells get an apostrophe.
const cell = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
const csv = rows => '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');

/* ---------- actions ---------- */
function removeItem(kind, id, back) {
  const item = db[kind].find(x => x.id === id); if (!item) return;
  if (!mutate(d => { d[kind] = d[kind].filter(x => x.id !== id); })) return;
  location.hash === back ? keepScroll() : location.hash = back;
  toast('Deleted', 'Undo', () => { mutate(d => d[kind].push(item)); if (location.hash === back || location.hash === '#/') keepScroll(); });
}
const keepScroll = () => { const y = scrollY; render(); scrollTo(0, y); };

document.addEventListener('click', e => {
  const src = e.target.closest('a[data-src]');
  if (src) setPref({ source: src.dataset.src });
  const c = e.target.closest('[data-copy]');
  if (c) return void copy(c.dataset.copy);
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.closest('[data-id]')?.dataset.id;
  const acts = {
    copyTerm: () => copy(term()),
    copyCity: () => copy(prefs.city),
    clearFilters: () => { Object.keys(F).forEach(k => F[k] = ''); leads(); },
    contacted: () => { if (mutate(d => { const l = d.leads.find(x => x.id === id); setStatus(l, 'Contacted'); l.updatedAt = now(); })) { keepScroll(); toast('Marked as contacted'); } },
    delLead: () => removeItem('leads', id, '#/leads'),
    delNote: () => removeItem('notes', id, '#/notes'),
    copyNote: () => copy(db.notes.find(n => n.id === id).text, 'Note copied'),
    import: () => $('#file').click(),
    json: () => {
      const t = now();
      if (!download('backup.json', 'application/json', JSON.stringify({ app: 'buildrscout-go', version: 1, exportedAt: t, leads: db.leads, notes: db.notes }, null, 2))) return;
      mutate(d => { d.lastBackup = t; }); keepScroll(); toast('Backup downloaded');
    },
    csvLeads: () => download('companies.csv', 'text/csv', csv([['Company', 'Website', 'City', 'Category', 'Source', 'Website issues', 'Notes', 'Status', 'Saved', 'Updated', 'Contacted'],
      ...db.leads.map(l => [l.company, l.website, l.city, l.category, l.source, l.issues.join('; '), l.notes, l.status, l.createdAt, l.updatedAt, l.contactedAt])])),
    csvNotes: () => download('notes.csv', 'text/csv', csv([['Created', 'Updated', 'Note'], ...db.notes.map(n => [n.createdAt, n.updatedAt, n.text])])),
    txtNotes: () => download('notes.txt', 'text/plain', db.notes.map(n => fmt(n.createdAt) + '\n' + n.text).join('\n\n----------\n\n'))
  };
  acts[b.dataset.act]?.();
});

/* ---------- router ---------- */
function render() {
  const [, a = '', id] = location.hash.split('/');
  document.body.classList.toggle('noFab', ['lead', 'note', 'backup'].includes(a));
  const tab = { lead: 'leads', note: 'notes', backup: '' }[a] ?? a;
  $$('#nav a').forEach(n => n.getAttribute('href') === '#/' + tab ? n.setAttribute('aria-current', 'page') : n.removeAttribute('aria-current'));
  const screens = { directories, social, leads, notes, backup, lead: () => leadForm(decodeURIComponent(id || 'new')), note: () => noteForm(decodeURIComponent(id || 'new')) };
  (screens[a] || home)();
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
addEventListener('storage', e => { if (e.key === KEY) { db = load(); if (!/#\/(lead|note)\//.test(location.hash)) render(); } });

// Android "Share" from Chrome lands here as ?title=&text=&url=
(function receiveShare() {
  const p = new URLSearchParams(location.search);
  if (!['title', 'text', 'url'].some(k => p.get(k))) return;
  const got = parseQuick([p.get('text'), p.get('url')].filter(Boolean).join('\n'));
  const name = titleToCompany(p.get('title'));
  if (name) { if (got.company && got.company !== p.get('title')) got.notes = [got.company, got.notes].filter(Boolean).join('\n'); got.company = name; }
  const old = readJSON(DRAFT, null);
  if (old && hasContent(old)) { if (!addLead(Object.assign(blank(), old))) return; setTimeout(() => toast('Your unfinished entry was saved too'), 300); }
  write(DRAFT, Object.assign(blank(), got));
  history.replaceState(null, '', location.pathname + '#/lead/new');
})();
render();
if (!APP && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
navigator.storage?.persist?.();
