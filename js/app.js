/* Kharcha — app logic. Data lives in this browser's localStorage only. */
(function () {
  'use strict';
  const P = window.KharchaParser;
  const KEY = 'kharcha:v1';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const inr0 = (n) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');
  const todayStr = () => P.ymd(new Date());
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const SWATCHES = ['#E4572E', '#2A9D8F', '#2F3BA8', '#8E5CC8', '#E09A0B', '#5F646C', '#C2417A', '#5C8A2E', '#1F9AA8', '#B07D48', '#4F6D7A', '#D1495B', '#00798C', '#6A4C93', '#9AA0A6'];

  // ---------- storage ----------
  const fresh = () => ({
    entries: [],
    settings: { budget: 25000, cats: P.DEFAULT_CATS.map((c) => ({ ...c })), pays: ['UPI', 'Card', 'Cash'], defaultPay: 'UPI', learned: {}, lastBackup: null }
  });
  let db = fresh();
  let storageOk = true;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        db = { entries: Array.isArray(d.entries) ? d.entries : [], settings: Object.assign(fresh().settings, d.settings || {}) };
      }
    } catch (e) { storageOk = false; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { if (storageOk) toast('Can’t save on this device — back up your data'); storageOk = false; }
  }

  // ---------- small helpers ----------
  const S = () => db.settings;
  const catColor = (name) => (S().cats.find((c) => c.name === name) || { color: '#9AA0A6' }).color;
  function shade(hex, f) { // f<0 darker
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = f < 0 ? 0 : 255, p = Math.abs(f);
    r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  const dark = () => window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
  const tint = (c) => dark() ? shade(c, -0.6) : shade(c, 0.85);
  const tintInk = (c) => dark() ? shade(c, 0.45) : shade(c, -0.35);
  const monthOf = (d) => d.slice(0, 7);
  const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  function dayLabel(s) {
    const t = todayStr(); if (s === t) return 'Today';
    const y = new Date(); y.setDate(y.getDate() - 1); if (s === P.ymd(y)) return 'Yesterday';
    return parseYmd(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
  function dayHeader(s) {
    const d = parseYmd(s), wd = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    const l = dayLabel(s); return (l === 'Today' || l === 'Yesterday') ? l + ' · ' + wd : wd;
  }
  const monthItems = (m) => db.entries.filter((e) => monthOf(e.date) === m);
  const sum = (arr) => arr.reduce((s, e) => s + Number(e.amount || 0), 0);

  // ---------- view state ----------
  let tab = 'home';
  let cur = monthOf(todayStr());
  let chip = 'all';
  let pending = [];
  let quote = '';
  let usedVoice = false;

  function shiftMonth(n) {
    const [y, m] = cur.split('-').map(Number);
    cur = P.ymd(new Date(y, m - 1 + n, 1)).slice(0, 7);
    chip = 'all';
    render();
  }

  function go(t) {
    tab = t;
    for (const v of ['home', 'insights', 'entries', 'settings']) $('v-' + v).hidden = v !== t;
    document.querySelectorAll('.tabs button').forEach((b) => b.toggleAttribute('aria-current', b.dataset.go === t));
    document.querySelectorAll('.tabs button[aria-current]').forEach((b) => b.setAttribute('aria-current', 'page'));
    window.scrollTo(0, 0);
    render();
  }

  // ---------- rendering ----------
  function entryRow(e) {
    const c = catColor(e.cat);
    const tags = (e.tags || []).map((t) => ' #' + t).join('');
    return `<button class="entry" data-id="${esc(e.id)}">
      <span class="av" style="background:${tint(c)};color:${tintInk(c)}">${esc((e.name || e.cat || '?').charAt(0).toUpperCase())}</span>
      <span class="tx"><b>${esc(e.name)}</b><span>${esc(e.cat)} · ${esc(e.pay)} · ${esc(dayLabel(e.date))}${esc(tags)}</span></span>
      <span class="amt num">${inr(e.amount)}</span></button>`;
  }

  function render() {
    const [y, m] = cur.split('-').map(Number);
    const md = new Date(y, m - 1, 1);
    const label = md.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    document.querySelectorAll('.month-label').forEach((el) => { el.textContent = label; });
    if (tab === 'home') renderHome(md);
    if (tab === 'insights') renderInsights(md);
    if (tab === 'entries') renderEntries();
    if (tab === 'settings') renderSettings();
  }

  function monthFacts(md) {
    const items = monthItems(cur), tot = sum(items);
    const isCur = cur === monthOf(todayStr());
    const dim = new Date(md.getFullYear(), md.getMonth() + 1, 0).getDate();
    const dayNum = isCur ? new Date().getDate() : dim;
    return { items, tot, isCur, dim, dayNum };
  }

  function renderHome(md) {
    const { items, tot, isCur, dim, dayNum } = monthFacts(md);
    const budget = Number(S().budget) || 0;
    $('h-lbl').textContent = isCur ? 'Spent this month' : 'Spent in ' + md.toLocaleDateString('en-IN', { month: 'long' });
    $('h-total').textContent = inr0(tot);
    const pct = budget ? Math.min(100, tot / budget * 100) : 0;
    $('h-meter').firstElementChild.style.width = pct + '%';
    $('h-meter').classList.toggle('over', budget > 0 && tot > budget);
    $('h-meter').hidden = !budget;
    if (!budget) $('h-left').textContent = 'No budget set';
    else if (tot > budget) $('h-left').textContent = 'Over budget by ' + inr0(tot - budget);
    else $('h-left').textContent = `${inr0(budget - tot)} left of ${inr0(budget)}`;
    const daysLeft = dim - dayNum + 1;
    $('h-perday').textContent = isCur && budget && tot <= budget ? `${inr0((budget - tot) / daysLeft)}/day for ${daysLeft} day${daysLeft > 1 ? 's' : ''}` : (tot ? `avg ${inr0(tot / dayNum)}/day` : '');
    const recent = items.slice().sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts).slice(0, 6);
    $('h-recent').innerHTML = recent.length ? recent.map(entryRow).join('')
      : `<div class="empty">${isCur ? 'Nothing logged yet this month.<br>Tap the mic and say your first expense.' : 'Nothing logged this month.'}</div>`;
  }

  function renderInsights(md) {
    const { items, tot, isCur, dim, dayNum } = monthFacts(md);
    const body = $('i-body');
    if (!items.length) { body.innerHTML = '<div class="empty">No spending recorded this month yet.</div>'; return; }
    // vs last month (same number of days so far, if current month)
    const prevKey = P.ymd(new Date(md.getFullYear(), md.getMonth() - 1, 1)).slice(0, 7);
    const prevItems = monthItems(prevKey).filter((e) => !isCur || Number(e.date.slice(8)) <= dayNum);
    const prevTot = sum(prevItems);
    let cmp = '';
    if (prevTot) {
      const diff = tot - prevTot, pct = Math.round(Math.abs(diff) / prevTot * 100);
      cmp = `${diff >= 0 ? '▲' : '▼'} ${inr0(Math.abs(diff))} (${pct}%) vs ${isCur ? 'same days last month' : 'last month'}`;
    }
    // categories
    const byCat = {};
    items.forEach((e) => { byCat[e.cat] = (byCat[e.cat] || 0) + Number(e.amount); });
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const C = 2 * Math.PI * 60; let off = 0;
    const arcs = cats.map(([c, v]) => {
      const len = v / tot * C, seg = Math.max(0, len - (cats.length > 1 ? 1.5 : 0));
      const s = `<circle cx="75" cy="75" r="60" fill="none" stroke="${catColor(c)}" stroke-width="20" stroke-dasharray="${seg.toFixed(2)} ${(C - seg).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"/>`;
      off += len; return s;
    }).join('');
    // days
    const daily = Array(dim).fill(0);
    items.forEach((e) => { const d = Number(e.date.slice(8)); if (d >= 1 && d <= dim) daily[d - 1] += Number(e.amount); });
    const max = Math.max(...daily, 1);
    const bars = daily.map((v, i) => `<i class="${isCur && i + 1 === dayNum ? 't' : (!v ? 'z' : '')}" style="height:${Math.max(2, v / max * 94)}px" title="${i + 1}: ${inr0(v)}"></i>`).join('');
    // payments
    const byPay = {};
    items.forEach((e) => { byPay[e.pay] = (byPay[e.pay] || 0) + Number(e.amount); });
    const payCols = ['#2F3BA8', '#E09A0B', '#9AA0A6', '#2A9D8F', '#C2417A', '#5C8A2E'];
    const pays = Object.entries(byPay).sort((a, b) => b[1] - a[1]);
    // places
    const byName = {};
    items.forEach((e) => { const k = (e.name || '').toLowerCase(); (byName[k] = byName[k] || { name: e.name, n: 0, v: 0 }); byName[k].n++; byName[k].v += Number(e.amount); });
    const top = Object.values(byName).sort((a, b) => b.v - a.v).slice(0, 5);
    const biggest = items.reduce((a, e) => (!a || Number(e.amount) > Number(a.amount) ? e : a), null);

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:18px">
        ${cmp ? `<div class="small mut">${esc(cmp)}</div>` : ''}
        <div class="donut-wrap">
          <div class="donut"><svg viewBox="0 0 150 150" role="img" aria-label="Spending by category">${arcs}</svg>
            <div class="c"><b class="num">${inr0(tot)}</b><span class="small mut">spent</span></div></div>
          <div class="legend">${cats.map(([c, v]) => `<div><i style="background:${catColor(c)}"></i><span>${esc(c)}</span><b class="num">${inr0(v)}</b></div>`).join('')}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px">
          <div class="sec"><h2 style="font-size:16px">Day by day</h2><span class="small mut">Avg ${inr0(tot / dayNum)}/day</span></div>
          <div class="bars">${bars}</div>
          <div class="axis"><span>1</span><span>${Math.ceil(dim / 2)}</span><span>${dim}</span></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px">
          <h2 style="font-size:16px;margin:0">How you paid</h2>
          <div class="split">${pays.map(([p, v], i) => `<i style="width:${v / tot * 100}%;background:${payCols[i % payCols.length]}"></i>`).join('')}</div>
          <div class="keyrow">${pays.map(([p, v], i) => `<span><i style="background:${payCols[i % payCols.length]}"></i>${esc(p)} ${Math.round(v / tot * 100)}%</span>`).join('')}</div>
        </div>
        <div>
          <h2 style="font-size:16px;margin:0 0 4px">Top places</h2>
          ${top.map((t) => `<div class="kv"><span>${esc(t.name)} <span class="small mut">· ${t.n}×</span></span><b class="num">${inr0(t.v)}</b></div>`).join('')}
        </div>
        ${biggest ? `<div class="small mut">Biggest single expense: ${esc(biggest.name)}, ${inr0(biggest.amount)} on ${esc(dayLabel(biggest.date))}</div>` : ''}
      </div>`;
  }

  function renderEntries() {
    const items = monthItems(cur);
    const q = $('e-q').value.trim().toLowerCase();
    const catsIn = [...new Set(items.map((e) => e.cat))];
    const paysIn = [...new Set(items.map((e) => e.pay))];
    const tagsIn = [...new Set(items.flatMap((e) => e.tags || []))];
    const chips = [['all', 'All', null]]
      .concat(catsIn.map((c) => ['c:' + c, c, catColor(c)]))
      .concat(paysIn.map((p) => ['p:' + p, p, null]))
      .concat(tagsIn.map((t) => ['t:' + t, '#' + t, null]));
    if (!chips.some((c) => c[0] === chip)) chip = 'all';
    $('e-chips').innerHTML = chips.map(([k, l, col]) => `<button class="chip${k === chip ? ' on' : ''}" data-chip="${esc(k)}">${col ? `<i style="background:${col}"></i>` : ''}${esc(l)}</button>`).join('');
    const list = items.filter((e) => {
      if (chip.startsWith('c:') && e.cat !== chip.slice(2)) return false;
      if (chip.startsWith('p:') && e.pay !== chip.slice(2)) return false;
      if (chip.startsWith('t:') && !(e.tags || []).includes(chip.slice(2))) return false;
      if (q) {
        const hay = [e.name, e.cat, e.pay, String(e.amount), ...(e.tags || []).map((t) => '#' + t)].join(' ').toLowerCase();
        return q.split(/\s+/).every((w) => hay.includes(w));
      }
      return true;
    }).sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
    if (!list.length) { $('e-list').innerHTML = `<div class="empty">${items.length ? 'No matches.' : 'No entries this month.'}</div>`; return; }
    const groups = {};
    list.forEach((e) => { (groups[e.date] = groups[e.date] || []).push(e); });
    $('e-list').innerHTML = `<div class="small mut">${list.length} ${list.length > 1 ? 'entries' : 'entry'} · ${inr(sum(list))}</div>` +
      Object.entries(groups).map(([d, arr]) => `<div class="day-h"><span>${esc(dayHeader(d))}</span><span class="num">${inr(sum(arr))}</span></div><div class="rows">${arr.map(entryRow).join('')}</div>`).join('');
  }

  function renderSettings() {
    const s = S();
    if (document.activeElement !== $('s-budget')) $('s-budget').value = s.budget ? Number(s.budget).toLocaleString('en-IN') : '';
    $('s-cats').innerHTML = s.cats.map((c, i) => `<button class="chip" data-cat="${i}"><i style="background:${c.color}"></i>${esc(c.name)}</button>`).join('');
    $('s-pays').innerHTML = s.pays.map((p, i) => `<button class="chip${p === s.defaultPay ? ' on' : ''}" data-pay="${i}">${esc(p)}${p === s.defaultPay ? ' · default' : ''}</button>`).join('');
    $('s-last-backup').textContent = s.lastBackup ? 'Last backup: ' + new Date(s.lastBackup).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Last backup: never';
    const n = Object.keys(s.learned || {}).length;
    $('s-learned-n').textContent = `${n} word${n === 1 ? '' : 's'} remembered from your corrections`;
    const standalone = window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
    $('s-install').hidden = !!standalone;
    $('s-tip').textContent = storageOk
      ? 'Everything stays on this phone. Back up once a month so clearing Safari data doesn’t lose your entries.'
      : 'This browser is not letting Kharcha save. Your entries will be lost when you close it — back up now.';
  }

  // ---------- sheet + toast ----------
  let sheetClose = null;
  function openSheet(html, bind) {
    $('toast').hidden = true;
    $('sheet-panel').innerHTML = html;
    $('sheet').hidden = false;
    sheetClose = null;
    if (bind) sheetClose = bind($('sheet-panel')) || null;
  }
  function closeSheet() { $('sheet').hidden = true; $('sheet-panel').innerHTML = ''; if (typeof sheetClose === 'function') sheetClose(); sheetClose = null; }
  $('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) closeSheet(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('sheet').hidden) closeSheet();
    else if (!$('review').hidden) closeReview();
    else if (!$('say').hidden) closeSay();
  });

  let toastTimer = null, toastUndo = null;
  function toast(msg, undo) {
    $('toast-msg').textContent = msg;
    toastUndo = undo || null;
    $('toast-undo').hidden = !undo;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; toastUndo = null; }, undo ? 6000 : 2800);
  }
  $('toast-undo').onclick = () => { if (toastUndo) toastUndo(); toastUndo = null; $('toast').hidden = true; };

  function pickSheet(title, options, selected, onPick) {
    openSheet(`<h3>${esc(title)}</h3><div class="opts">${options.map((o, i) =>
      `<button class="opt${o.value === selected ? ' sel' : ''}" data-i="${i}">${o.color ? `<i style="background:${o.color}"></i>` : ''}${esc(o.label)}</button>`).join('')}</div>
      <button class="secondary" data-close>Cancel</button>`, (p) => {
      p.addEventListener('click', (e) => {
        const b = e.target.closest('[data-i]');
        if (b) { const o = options[Number(b.dataset.i)]; closeSheet(); onPick(o.value); }
        if (e.target.closest('[data-close]')) closeSheet();
      });
    });
  }
  function confirmSheet(title, text, yesLabel, onYes, danger) {
    openSheet(`<h3>${esc(title)}</h3><div style="font-size:15px">${esc(text)}</div>
      <div class="btn-row"><button class="secondary" data-no>Cancel</button><button class="primary${danger ? ' danger-bg' : ''}" data-yes style="height:48px;font-size:16px${danger ? ';background:var(--danger);color:#fff' : ''}">${esc(yesLabel)}</button></div>`, (p) => {
      p.querySelector('[data-no]').onclick = closeSheet;
      p.querySelector('[data-yes]').onclick = () => { closeSheet(); onYes(); };
    });
  }

  // ---------- SAY IT ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, listening = false, srBlocked = false, base = '', waveTimer = null;
  $('say-wave').innerHTML = Array.from({ length: 24 }, () => '<i></i>').join('');

  function setListening(on) {
    listening = on;
    $('say').classList.toggle('listening', on);
    $('say-status').textContent = on ? 'Listening' : (SR && !srBlocked ? 'Paused — tap the mic to continue' : 'Type, or use the mic key on your keyboard');
    clearInterval(waveTimer);
    if (on) waveTimer = setInterval(() => { $('say-wave').querySelectorAll('i').forEach((i) => { i.style.height = (8 + Math.random() * 40) + 'px'; }); }, 140);
  }
  function startRec() {
    clearTimeout(autoTimer);
    if (!SR || srBlocked) { $('say-text').focus(); return; }
    try {
      rec = new SR();
      rec.lang = 'en-IN'; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
      base = $('say-text').value.trim(); if (base) base += ', ';
      rec.onresult = (ev) => {
        let fin = '', interim = '';
        for (let i = 0; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) fin += r[0].transcript + ' '; else interim += r[0].transcript;
        }
        $('say-text').value = (base + fin + interim).replace(/\s+/g, ' ').trimStart();
        usedVoice = true;
        preview();
        armAuto();
      };
      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { srBlocked = true; toast('Microphone not allowed — type or use the keyboard mic'); }
        setListening(false);
      };
      rec.onend = () => { setListening(false); rec = null; armAuto(); };
      rec.start();
      setListening(true);
    } catch (e) { srBlocked = true; setListening(false); $('say-text').focus(); }
  }
  function stopRec() { if (rec) { try { rec.stop(); } catch (e) { /* ignore */ } } setListening(false); }

  function openSay() {
    $('say-text').value = '';
    $('say-pv').innerHTML = '';
    usedVoice = false;
    $('say').hidden = false;
    document.body.style.overflow = 'hidden';
    if (SR && !srBlocked) startRec();
    else { setListening(false); $('say-text').focus(); }
  }
  function closeSay() { clearTimeout(autoTimer); if (defHint !== null) $('say-hint').textContent = defHint; stopRec(); $('say').hidden = true; document.body.style.overflow = ''; }

  let pvTimer = null;
  function preview() {
    clearTimeout(pvTimer);
    pvTimer = setTimeout(() => {
      const items = parseText($('say-text').value);
      $('say-pv').innerHTML = items.map((it) => `<span>${esc(inr(it.amount))} · ${esc(it.name)}</span>`).join('');
    }, 200);
  }
  function parseText(t) {
    return P.parse(t, { cats: S().cats, pays: S().pays, defaultPay: S().defaultPay, learned: S().learned });
  }
  // Auto-finish: once you pause, go straight to the review screen (no need to tap Done)
  let autoTimer = null, defHint = null;
  function armAuto() {
    clearTimeout(autoTimer);
    if ($('say').hidden) return;
    if (defHint === null) defHint = $('say-hint').textContent;
    const t = $('say-text').value.trim();
    if (!t || !parseText(t).length) { $('say-hint').textContent = defHint; return; }
    $('say-hint').textContent = 'Got it — opening review…';
    autoTimer = setTimeout(() => { if (!$('say').hidden) sayDone(); }, usedVoice ? 1500 : 2500);
  }
  function sayDone() {
    clearTimeout(autoTimer);
    if ($('say').hidden) return;
    if (defHint !== null) $('say-hint').textContent = defHint;
    stopRec();
    const t = $('say-text').value.trim();
    if (!t) { closeSay(); return; }
    const items = parseText(t);
    if (!items.length) { toast('No amount found — try “200 on lunch”'); return; }
    pending = items;
    quote = t;
    $('say').hidden = true;
    openReview();
  }

  // ---------- REVIEW ----------
  function openReview() {
    $('review').hidden = false;
    document.body.style.overflow = 'hidden';
    $('rv-quote').textContent = quote ? '“' + quote + '”' : '';
    $('rv-quote').hidden = !quote;
    renderReview();
    $('review').scrollTop = 0;
  }
  function closeReview() { $('review').hidden = true; document.body.style.overflow = ''; }
  function reviewTotal() { return pending.reduce((s, p) => s + (Number(p.amount) > 0 ? Number(p.amount) : 0), 0); }
  function updateSaveLabel() {
    const n = pending.filter((p) => Number(p.amount) > 0).length;
    $('rv-save').textContent = n ? `Save ${n} · ${inr(reviewTotal())}` : 'Add an amount to save';
    $('rv-save').disabled = !n;
  }
  function renderReview() {
    $('rv-list').innerHTML = pending.map((p, i) => {
      const c = catColor(p.cat);
      const tags = (p.tags || []).length ? p.tags.map((t) => '#' + t).join(' ') : '+ Tag';
      return `<div class="rv${p.confident === false ? ' warn' : ''}" data-i="${i}">
        <div class="r1">
          <label class="field amt-f">₹<input data-k="amount" inputmode="decimal" value="${esc(p.amount)}" aria-label="Amount"></label>
          <input class="field name-f" data-k="name" value="${esc(p.name)}" placeholder="What was it?" aria-label="Note">
          <button class="x-btn" data-act="rm" aria-label="Remove"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </div>
        <div class="chips">
          <button class="chip cat" data-act="cat" style="background:${tint(c)};color:${tintInk(c)}">${esc(p.cat)}</button>
          <button class="chip" data-act="pay">${esc(p.pay)}</button>
          <label class="chip date-chip">${esc(dayLabel(p.date))}<input type="date" data-k="date" value="${esc(p.date)}" max="${todayStr()}" aria-label="Date"></label>
          <button class="chip" data-act="tag">${esc(tags)}</button>
        </div>
        ${p.confident === false ? '<div class="warn-note">Not sure about the category — tap it to pick one</div>' : ''}
      </div>`;
    }).join('');
    updateSaveLabel();
  }
  $('rv-list').addEventListener('input', (e) => {
    const k = e.target.dataset.k, card = e.target.closest('[data-i]');
    if (!k || !card) return;
    const p = pending[Number(card.dataset.i)];
    if (k === 'amount') p.amount = e.target.value.replace(/[^\d.]/g, '');
    else if (k === 'name') {
      p.name = e.target.value;
      // re-guess the category while the user hasn't picked one by hand
      if (!p.manualCat) {
        const g = P.categorize(p.name.toLowerCase(), S().cats, S().learned);
        if (g.cat !== p.cat || g.confident !== p.confident) { p.cat = g.cat; p.parsedCat = g.cat; p.confident = g.confident; const chipEl = card.querySelector('[data-act="cat"]'); const c = catColor(p.cat); chipEl.textContent = p.cat; chipEl.style.background = tint(c); chipEl.style.color = tintInk(c); card.classList.toggle('warn', !g.confident); }
      }
    }
    updateSaveLabel();
  });
  $('rv-list').addEventListener('change', (e) => {
    if (e.target.dataset.k === 'date') { const card = e.target.closest('[data-i]'); pending[Number(card.dataset.i)].date = e.target.value || todayStr(); renderReview(); }
  });
  $('rv-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const i = Number(b.closest('[data-i]').dataset.i), p = pending[i];
    const act = b.dataset.act;
    if (act === 'rm') { pending.splice(i, 1); if (!pending.length) { closeReview(); toast('Nothing to save'); return; } renderReview(); }
    if (act === 'cat') pickSheet('Category', S().cats.map((c) => ({ value: c.name, label: c.name, color: c.color })), p.cat, (v) => { p.cat = v; p.confident = true; p.manualCat = true; renderReview(); });
    if (act === 'pay') pickSheet('Paid with', S().pays.map((x) => ({ value: x, label: x })), p.pay, (v) => { p.pay = v; renderReview(); });
    if (act === 'tag') tagSheet(p.tags || [], (tags) => { p.tags = tags; renderReview(); });
  });
  function tagSheet(current, onSave) {
    const known = [...new Set(db.entries.flatMap((e) => e.tags || []))].slice(0, 20);
    openSheet(`<h3>Tags</h3>
      <label>Tags, separated by commas<input class="field" id="tg-in" value="${esc(current.join(', '))}" placeholder="office, trip" autocapitalize="off"></label>
      ${known.length ? `<div class="chips wrap">${known.map((t) => `<button class="chip" data-t="${esc(t)}">#${esc(t)}</button>`).join('')}</div>` : ''}
      <div class="btn-row"><button class="secondary" data-no>Cancel</button><button class="primary" data-yes style="height:48px;font-size:16px">Done</button></div>`, (pnl) => {
      const inp = pnl.querySelector('#tg-in');
      pnl.addEventListener('click', (e) => {
        const t = e.target.closest('[data-t]');
        if (t) { const list = inp.value.split(',').map((x) => x.trim()).filter(Boolean); if (!list.includes(t.dataset.t)) list.push(t.dataset.t); inp.value = list.join(', '); }
        if (e.target.closest('[data-no]')) closeSheet();
        if (e.target.closest('[data-yes]')) { const tags = [...new Set(inp.value.split(',').map((x) => x.trim().replace(/^#/, '').toLowerCase().replace(/[^a-z0-9_]/g, '')).filter(Boolean))]; closeSheet(); onSave(tags); }
      });
    });
  }
  $('rv-add').onclick = () => {
    pending.push({ amount: '', name: '', cat: 'Other', pay: S().defaultPay, date: todayStr(), tags: [], confident: true, parsedCat: null });
    renderReview();
    const cards = $('rv-list').querySelectorAll('[data-k="amount"]');
    cards[cards.length - 1].focus();
  };
  $('rv-back').onclick = () => { closeReview(); $('say').hidden = false; $('say-text').value = quote; setListening(false); preview(); };
  $('rv-save').onclick = () => {
    const ok = pending.filter((p) => Number(p.amount) > 0);
    if (!ok.length) return;
    const now = Date.now();
    const added = ok.map((p, k) => ({
      id: uid(), amount: Math.round(Number(p.amount) * 100) / 100, name: (p.name || '').trim() || p.cat, cat: p.cat, pay: p.pay,
      date: p.date || todayStr(), tags: p.tags || [], src: usedVoice ? 'voice' : 'text', ts: now + k
    }));
    db.entries.push(...added);
    ok.forEach((p, k) => P.learn(S().learned, { name: added[k].name, cat: p.cat, parsedCat: p.parsedCat }));
    save();
    closeReview();
    cur = monthOf(added[added.length - 1].date);
    go('home');
    const ids = new Set(added.map((a) => a.id));
    toast(`Saved ${added.length} · ${inr(sum(added))}`, () => { db.entries = db.entries.filter((e) => !ids.has(e.id)); save(); render(); });
  };

  // ---------- EDIT ENTRY ----------
  function editEntry(id) {
    const e = db.entries.find((x) => x.id === id); if (!e) return;
    openSheet(`<h3>Edit entry</h3>
      <label>Amount (₹)<input class="field" id="ed-amt" inputmode="decimal" value="${esc(e.amount)}"></label>
      <label>What<input class="field" id="ed-name" value="${esc(e.name)}"></label>
      <label>Category<select class="field" id="ed-cat">${S().cats.map((c) => `<option${c.name === e.cat ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}${S().cats.some((c) => c.name === e.cat) ? '' : `<option selected>${esc(e.cat)}</option>`}</select></label>
      <label>Paid with<select class="field" id="ed-pay">${S().pays.map((p) => `<option${p === e.pay ? ' selected' : ''}>${esc(p)}</option>`).join('')}${S().pays.includes(e.pay) ? '' : `<option selected>${esc(e.pay)}</option>`}</select></label>
      <label>Date<input class="field" id="ed-date" type="date" value="${esc(e.date)}"></label>
      <label>Tags<input class="field" id="ed-tags" value="${esc((e.tags || []).join(', '))}" placeholder="office, trip" autocapitalize="off"></label>
      <div class="btn-row"><button class="secondary danger" data-del>Delete</button><button class="secondary" data-no>Cancel</button><button class="primary" data-yes style="height:48px;font-size:16px">Save</button></div>`, (p) => {
      p.querySelector('[data-no]').onclick = closeSheet;
      p.querySelector('[data-del]').onclick = () => {
        const copy = { ...e };
        db.entries = db.entries.filter((x) => x.id !== id); save(); closeSheet(); render();
        toast(`Deleted ${e.name} · ${inr(e.amount)}`, () => { db.entries.push(copy); save(); render(); });
      };
      p.querySelector('[data-yes]').onclick = () => {
        const amt = Number(String(p.querySelector('#ed-amt').value).replace(/[^\d.]/g, ''));
        if (!(amt > 0)) { p.querySelector('#ed-amt').focus(); return; }
        const oldCat = e.cat;
        e.amount = Math.round(amt * 100) / 100;
        e.name = p.querySelector('#ed-name').value.trim() || e.cat;
        e.cat = p.querySelector('#ed-cat').value;
        e.pay = p.querySelector('#ed-pay').value;
        e.date = p.querySelector('#ed-date').value || e.date;
        e.tags = [...new Set(p.querySelector('#ed-tags').value.split(',').map((x) => x.trim().replace(/^#/, '').toLowerCase().replace(/[^a-z0-9_]/g, '')).filter(Boolean))];
        if (oldCat !== e.cat) P.learn(S().learned, { name: e.name, cat: e.cat, parsedCat: oldCat });
        save(); closeSheet(); render(); toast('Saved');
      };
    });
  }
  document.addEventListener('click', (ev) => {
    const row = ev.target.closest('.entry'); if (row) editEntry(row.dataset.id);
    const g = ev.target.closest('[data-go]'); if (g) go(g.dataset.go);
    const mo = ev.target.closest('[data-month]'); if (mo) shiftMonth(Number(mo.dataset.month));
    const ch = ev.target.closest('[data-chip]'); if (ch) { chip = ch.dataset.chip; renderEntries(); }
  });
  $('e-q').addEventListener('input', renderEntries);

  // ---------- SETTINGS ----------
  $('s-budget').addEventListener('change', (e) => { S().budget = Number(String(e.target.value).replace(/[^\d]/g, '')) || 0; save(); renderSettings(); toast('Budget saved'); });
  $('s-budget').addEventListener('focus', (e) => { e.target.value = String(S().budget || ''); });

  function catSheet(idx) {
    const isNew = idx == null, c = isNew ? { name: '', color: SWATCHES[S().cats.length % SWATCHES.length] } : S().cats[idx];
    let color = c.color;
    openSheet(`<h3>${isNew ? 'New category' : 'Edit category'}</h3>
      <label>Name<input class="field" id="ct-name" value="${esc(c.name)}" maxlength="24" placeholder="e.g. Pets"></label>
      <div class="chips wrap" id="ct-sw">${SWATCHES.map((s) => `<button class="chip" data-sw="${s}" aria-label="Colour ${s}" style="width:40px;height:40px;padding:0;border-radius:20px;background:${s};border:3px solid ${s === color ? 'var(--ink)' : 'transparent'}"></button>`).join('')}</div>
      <div class="btn-row">${!isNew && c.name !== 'Other' ? '<button class="secondary danger" data-del>Remove</button>' : ''}<button class="secondary" data-no>Cancel</button><button class="primary" data-yes style="height:48px;font-size:16px">Save</button></div>`, (p) => {
      p.querySelector('#ct-sw').onclick = (e) => { const b = e.target.closest('[data-sw]'); if (!b) return; color = b.dataset.sw; p.querySelectorAll('[data-sw]').forEach((x) => { x.style.borderColor = x.dataset.sw === color ? 'var(--ink)' : 'transparent'; }); };
      p.querySelector('[data-no]').onclick = closeSheet;
      const del = p.querySelector('[data-del]');
      if (del) del.onclick = () => {
        const n = db.entries.filter((e) => e.cat === c.name).length;
        closeSheet();
        confirmSheet('Remove ' + c.name + '?', n ? `${n} entr${n > 1 ? 'ies' : 'y'} will move to Other.` : 'No entries use it.', 'Remove', () => {
          db.entries.forEach((e) => { if (e.cat === c.name) e.cat = 'Other'; });
          for (const k of Object.keys(S().learned)) if (S().learned[k] === c.name) delete S().learned[k];
          S().cats.splice(idx, 1); save(); render();
        }, true);
      };
      p.querySelector('[data-yes]').onclick = () => {
        const name = p.querySelector('#ct-name').value.trim().replace(/\s+/g, ' ');
        if (!name) { p.querySelector('#ct-name').focus(); return; }
        const clash = S().cats.findIndex((x) => x.name.toLowerCase() === name.toLowerCase());
        if (clash !== -1 && clash !== idx) { toast('That category already exists'); return; }
        if (isNew) S().cats.splice(Math.max(0, S().cats.length - 1), 0, { name, color });
        else {
          if (c.name !== name) {
            db.entries.forEach((e) => { if (e.cat === c.name) e.cat = name; });
            for (const k of Object.keys(S().learned)) if (S().learned[k] === c.name) S().learned[k] = name;
          }
          c.name = c.name === 'Other' ? 'Other' : name; c.color = color;
        }
        save(); closeSheet(); render();
      };
    });
  }
  $('s-add-cat').onclick = () => catSheet(null);
  $('s-cats').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (b) catSheet(Number(b.dataset.cat)); };

  function paySheet(idx) {
    const isNew = idx == null, name = isNew ? '' : S().pays[idx];
    openSheet(`<h3>${isNew ? 'Add payment method' : esc(name)}</h3>
      <label>Name<input class="field" id="py-name" value="${esc(name)}" maxlength="24" placeholder="e.g. HDFC card, ICICI, Amazon Pay"></label>
      <div class="btn-row">${!isNew && S().pays.length > 1 ? '<button class="secondary danger" data-del>Remove</button>' : ''}${!isNew && S().defaultPay !== name ? '<button class="secondary" data-def>Make default</button>' : ''}<button class="primary" data-yes style="height:48px;font-size:16px">Save</button></div>`, (p) => {
      const del = p.querySelector('[data-del]');
      if (del) del.onclick = () => { S().pays.splice(idx, 1); if (S().defaultPay === name) S().defaultPay = S().pays[0]; save(); closeSheet(); render(); };
      const def = p.querySelector('[data-def]');
      if (def) def.onclick = () => { S().defaultPay = name; save(); closeSheet(); render(); toast(name + ' is now the default'); };
      p.querySelector('[data-yes]').onclick = () => {
        const v = p.querySelector('#py-name').value.trim().replace(/\s+/g, ' ');
        if (!v) { p.querySelector('#py-name').focus(); return; }
        if (S().pays.some((x, i) => x.toLowerCase() === v.toLowerCase() && i !== idx)) { toast('Already added'); return; }
        if (isNew) S().pays.push(v);
        else { db.entries.forEach((e) => { if (e.pay === name) e.pay = v; }); if (S().defaultPay === name) S().defaultPay = v; S().pays[idx] = v; }
        save(); closeSheet(); render();
      };
    });
  }
  $('s-add-pay').onclick = () => paySheet(null);
  $('s-pays').onclick = (e) => { const b = e.target.closest('[data-pay]'); if (b) paySheet(Number(b.dataset.pay)); };

  async function deliverFile(name, text, type) {
    const blob = new Blob([text], { type });
    try {
      const file = new File([blob], name, { type });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
        await navigator.share({ files: [file], title: name });
        return true;
      }
    } catch (e) { if (e && e.name === 'AbortError') return false; }
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      return true;
    } catch (e) {
      toast('This browser blocked the download');
      return false;
    }
  }
  $('s-csv').onclick = async () => {
    if (!db.entries.length) { toast('Nothing to export yet'); return; }
    const q = (s) => '"' + String(s ?? '').replace(/"/g, '""') + '"';
    const rows = db.entries.slice().sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts)
      .map((e) => [e.date, e.amount, q(e.name), q(e.cat), q(e.pay), q((e.tags || []).join(' '))].join(','));
    await deliverFile(`kharcha-${todayStr()}.csv`, 'date,amount,name,category,paid_with,tags\n' + rows.join('\n'), 'text/csv');
  };
  $('s-backup').onclick = async () => {
    const data = JSON.stringify({ app: 'kharcha', version: 1, exported: new Date().toISOString(), entries: db.entries, settings: db.settings }, null, 1);
    const ok = await deliverFile(`kharcha-backup-${todayStr()}.json`, data, 'application/json');
    if (ok) { S().lastBackup = Date.now(); save(); renderSettings(); }
  };
  $('s-restore').addEventListener('change', async (ev) => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    let d;
    try { d = JSON.parse(await f.text()); } catch (e) { toast('That file is not a Kharcha backup'); return; }
    if (!d || d.app !== 'kharcha' || !Array.isArray(d.entries)) { toast('That file is not a Kharcha backup'); return; }
    const valid = d.entries.filter((e) => e && e.id && Number(e.amount) > 0 && /^\d{4}-\d\d-\d\d$/.test(e.date));
    openSheet(`<h3>Restore backup</h3><div style="font-size:15px">${valid.length} entries from ${esc(String(d.exported || '').slice(0, 10))}. Merge keeps what you have now and adds anything missing; Replace wipes this phone’s data first.</div>
      <div class="btn-row"><button class="secondary" data-merge>Merge</button><button class="primary" data-rep style="height:48px;font-size:16px">Replace</button></div>`, (p) => {
      p.querySelector('[data-merge]').onclick = () => {
        const have = new Set(db.entries.map((e) => e.id)); let n = 0;
        valid.forEach((e) => { if (!have.has(e.id)) { db.entries.push(e); n++; } });
        if (d.settings && d.settings.cats) d.settings.cats.forEach((c) => { if (!S().cats.some((x) => x.name === c.name)) S().cats.splice(S().cats.length - 1, 0, c); });
        if (d.settings && d.settings.pays) d.settings.pays.forEach((x) => { if (!S().pays.includes(x)) S().pays.push(x); });
        if (d.settings && d.settings.learned) S().learned = Object.assign({}, d.settings.learned, S().learned);
        save(); closeSheet(); render(); toast(`Added ${n} entries`);
      };
      p.querySelector('[data-rep]').onclick = () => {
        db = { entries: valid, settings: Object.assign(fresh().settings, d.settings || {}) };
        save(); closeSheet(); render(); toast(`Restored ${valid.length} entries`);
      };
    });
  });
  $('s-learned').onclick = () => confirmSheet('Forget learned words?', 'Kharcha will go back to its built-in word list for categories. Your entries stay.', 'Forget', () => { S().learned = {}; save(); renderSettings(); }, true);
  $('s-wipe').onclick = () => confirmSheet('Delete all data?', `This removes all ${db.entries.length} entries and your settings from this phone. Back up first if you might want them.`, 'Delete everything', () => { db = fresh(); save(); render(); toast('All data deleted'); }, true);

  // ---------- wiring ----------
  $('open-say').onclick = openSay;
  $('say-close').onclick = closeSay;
  $('say-cancel').onclick = closeSay;
  $('say-done').onclick = sayDone;
  $('say-mic').onclick = () => { if (listening) stopRec(); else startRec(); };
  $('say-text').addEventListener('input', () => { preview(); armAuto(); });
  $('say-text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sayDone(); } });
  if (!SR) $('say-hint').textContent = 'Tip: tap the mic key on your iPhone keyboard and speak — Kharcha splits it into entries';
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', render);

  load();
  go('home');
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude|claudeusercontent/.test(location.hostname)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
