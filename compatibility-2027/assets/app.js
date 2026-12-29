/* 2027 정미년 커플·파트너 궁합 진단기 — app.js (UI state, rendering, paywall) */
(function () {
  'use strict';

  var E = window.SajuEngine;
  var C = window.SajuCompat;
  var LS_KEY = 'compat2027.profile.v1';
  var PRODUCT_URL = 'https://www.latpeed.com/products/TSsDf'; // 래피드 7호 「2027 정미년 커플·파트너 오행 궁합 리포트」
  var YEAR_MIN = 1920, YEAR_MAX = 2025;
  var PEOPLE = ['a', 'b'];
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function newPerson() {
    return { name: '', gender: null, cal: 'solar', leap: false, y: 1995, m: 1, d: 1, hourBranch: -1 };
  }
  var state = {
    view: 'landing',
    mode: 'love',
    people: { a: newPerson(), b: newPerson() },
    result: null,
    profile: null,
    unlocked: false,
    timers: []
  };

  // ─────────────────────────── utils ───────────────────────────
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeStorage(fn, fallback) { try { return fn(); } catch (e) { return fallback; } }

  var ICON_LOCK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  var ICON_LOCK_LG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

  // ─────────────────────────── toast ───────────────────────────
  var toastTimer = null;
  function showToast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }

  // ─────────────────────────── view switching ───────────────────────────
  function showView(name) {
    state.view = name;
    ['landing', 'form', 'loading', 'result'].forEach(function (v) {
      var el = document.getElementById('view-' + v);
      if (el) el.hidden = (v !== name);
    });
    window.scrollTo(0, 0);
    updateCta();
  }
  function isLockedResult() {
    return state.view === 'result' && !state.unlocked;
  }
  // 무료 결과를 읽는 동안에는 하단 결제 바를 숨기고, 첫 번째 잠금 챕터가 화면
  // 하단에 다가올 때(is-visible) 부드럽게 나타났다가 위로 다시 스크롤하면 숨긴다.
  var paywallObserver = null;
  function payBarAnchor() {
    return document.querySelector('#result-content .report-card.is-locked') || $('#premium-head');
  }
  function updatePayBar() {
    var bottom = $('#bottom-cta');
    if (!bottom) return;
    if (!isLockedResult()) {
      bottom.hidden = true;
      bottom.classList.remove('is-visible');
      return;
    }
    bottom.hidden = false;
    var anchor = payBarAnchor();
    var show = false;
    if (anchor) show = anchor.getBoundingClientRect().top < window.innerHeight * 0.9;
    bottom.classList.toggle('is-visible', show);
  }
  function watchPaywall() {
    if (paywallObserver) { paywallObserver.disconnect(); paywallObserver = null; }
    var anchor = payBarAnchor();
    if (!anchor || typeof IntersectionObserver === 'undefined') return;
    paywallObserver = new IntersectionObserver(function () {
      updatePayBar();
    }, { root: null, rootMargin: '0px 0px -80px 0px', threshold: 0 });
    paywallObserver.observe(anchor);
  }
  function updateCta() {
    var lockedResult = isLockedResult();
    document.body.classList.toggle('has-bottom-cta', lockedResult);
    if (lockedResult) watchPaywall();
    else if (paywallObserver) { paywallObserver.disconnect(); paywallObserver = null; }
    updatePayBar();
    updateTopCta();
  }
  function updateTopCta() {
    var bottom = $('#bottom-cta');
    var showTop = isLockedResult() && !!(bottom && bottom.classList.contains('is-visible'));
    var top = $('#top-cta');
    if (top) top.hidden = !showTop;
    var bar = $('#topbar');
    if (bar) bar.style.visibility = showTop ? 'hidden' : '';
  }
  window.addEventListener('scroll', function () {
    updatePayBar();
    updateTopCta();
  }, { passive: true });
  window.addEventListener('resize', updatePayBar, { passive: true });

  // ─────────────────────────── form setup ───────────────────────────
  function el(key, suffix) { return document.getElementById(key + '-' + suffix); }

  function buildSelectOptions(key) {
    var ySel = el(key, 'year-select');
    var html = '';
    for (var y = YEAR_MAX; y >= YEAR_MIN; y--) html += '<option value="' + y + '">' + y + '년</option>';
    ySel.innerHTML = html;
    ySel.value = String(state.people[key].y);

    var mSel = el(key, 'month-select');
    html = '';
    for (var m = 1; m <= 12; m++) html += '<option value="' + m + '">' + m + '월</option>';
    mSel.innerHTML = html;
    mSel.value = String(state.people[key].m);

    var hSel = el(key, 'hour-select');
    html = '<option value="-1">시간 모름 (3기둥으로 계산)</option>';
    E.constants.BRANCHES.forEach(function (b, i) {
      html += '<option value="' + i + '">' + b.ko + '시 (' + b.time + ')</option>';
    });
    hSel.innerHTML = html;
    hSel.value = String(state.people[key].hourBranch);
  }

  function updateDays(key) {
    var p = state.people[key];
    var y = parseInt(el(key, 'year-select').value, 10);
    var m = parseInt(el(key, 'month-select').value, 10);
    var daySel = el(key, 'day-select');
    var prev = parseInt(daySel.value || String(p.d || 1), 10);
    var max = 31;
    if (p.cal === 'solar') {
      max = new Date(Date.UTC(y, m, 0)).getUTCDate();
    } else {
      var info = E.lunarMonthInfo(y, m, p.leap);
      max = info.ok ? info.length : 30;
    }
    var html = '';
    for (var d = 1; d <= max; d++) html += '<option value="' + d + '">' + d + '일</option>';
    daySel.innerHTML = html;
    daySel.value = String(Math.min(Math.max(prev, 1), max));
  }

  function updateHint(key) {
    var p = state.people[key];
    var y = parseInt(el(key, 'year-select').value, 10);
    var m = parseInt(el(key, 'month-select').value, 10);
    var d = parseInt(el(key, 'day-select').value, 10);
    var hint = el(key, 'lunar-hint');
    var leapInfo = el(key, 'leap-info');
    if (p.cal === 'lunar') {
      var lm = E.lunarLeapMonth(y);
      leapInfo.textContent = lm ? y + '년은 윤' + lm + '월이 있는 해입니다.' : y + '년은 윤달이 없는 해입니다.';
      var info = E.lunarMonthInfo(y, m, p.leap);
      if (!info.ok) { hint.textContent = info.error; hint.classList.add('is-error'); hint.classList.remove('is-plain'); return; }
      var conv = E.lunarToSolar(y, m, d, p.leap);
      if (!conv.ok) { hint.textContent = conv.error; hint.classList.add('is-error'); hint.classList.remove('is-plain'); return; }
      hint.classList.remove('is-error', 'is-plain');
      hint.textContent = '음력 ' + y + '년 ' + (p.leap ? '윤' : '') + m + '월 ' + d + '일 → 양력 ' + conv.solar.y + '년 ' + conv.solar.m + '월 ' + conv.solar.d + '일로 계산됩니다.';
    } else {
      hint.classList.remove('is-error');
      hint.classList.add('is-plain');
      var wd = ['일', '월', '화', '수', '목', '금', '토'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
      hint.textContent = '양력 ' + y + '년 ' + m + '월 ' + d + '일 · ' + wd + '요일';
    }
  }

  function syncFormUI() {
    $$('#mode-grid .topic-card').forEach(function (c) { c.setAttribute('aria-checked', String(c.dataset.mode === state.mode)); });
    $$('#a-gender-seg .seg__btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.gender === state.people.a.gender)); });
    $$('#b-gender-seg .seg__btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.gender === state.people.b.gender)); });
    $$('#a-cal-seg .seg__btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.cal === state.people.a.cal)); });
    $$('#b-cal-seg .seg__btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.cal === state.people.b.cal)); });

    var aside = $('#b-aside'); if (aside) aside.textContent = state.mode === 'love' ? '연인 · 상대' : '파트너 · 상대';
    var bName = $('#b-name'); if (bName) bName.placeholder = state.mode === 'love' ? "비워 두면 '연인'" : "비워 두면 '파트너'";

    PEOPLE.forEach(function (key) {
      var p = state.people[key];
      el(key, 'leap-row').hidden = p.cal !== 'lunar';
      var y = parseInt(el(key, 'year-select').value, 10);
      var lm = E.lunarLeapMonth(y);
      if (!lm) p.leap = false;
      var lt = el(key, 'leap-toggle');
      lt.disabled = !lm;
      lt.setAttribute('aria-pressed', String(!!p.leap && !!lm));
      lt.textContent = lm ? '윤달 (윤' + lm + '월)' : '윤달 없음';
      updateDays(key);
      updateHint(key);
    });
  }

  function showFormError(msg) {
    var e = $('#form-error');
    e.textContent = msg;
    e.hidden = false;
    e.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function clearFormError() { $('#form-error').hidden = true; }

  function fillForm(profile) {
    if (!profile || !profile.a || !profile.b) return;
    state.mode = profile.mode === 'business' ? 'business' : 'love';
    PEOPLE.forEach(function (key) {
      var src = profile[key], p = state.people[key];
      if (src.name) el(key, 'name').value = src.name;
      if (src.gender === 'male' || src.gender === 'female') p.gender = src.gender;
      p.cal = src.cal === 'lunar' ? 'lunar' : 'solar';
      if (src.y >= YEAR_MIN && src.y <= YEAR_MAX) el(key, 'year-select').value = String(src.y);
      if (src.m >= 1 && src.m <= 12) el(key, 'month-select').value = String(src.m);
      p.leap = p.cal === 'lunar' && !!src.leap;
      var hb = (src.hourBranch === undefined || src.hourBranch === null) ? -1 : parseInt(src.hourBranch, 10);
      el(key, 'hour-select').value = String(hb);
      p.hourBranch = hb;
      p.name = el(key, 'name').value.trim().slice(0, 12);
      p.y = parseInt(el(key, 'year-select').value, 10);
      p.m = parseInt(el(key, 'month-select').value, 10);
      syncPersonSelects(key);
      if (src.d) {
        var daySel = el(key, 'day-select');
        var v = String(src.d);
        if ($$('option', daySel).some(function (o) { return o.value === v; })) daySel.value = v;
        p.d = parseInt(daySel.value, 10);
      }
    });
    syncFormUI();
    PEOPLE.forEach(function (key) { updateHint(key); });
  }

  function syncPersonSelects(key) {
    var p = state.people[key];
    el(key, 'leap-row').hidden = p.cal !== 'lunar';
    var y = parseInt(el(key, 'year-select').value, 10);
    var lm = E.lunarLeapMonth(y);
    if (!lm) p.leap = false;
    var lt = el(key, 'leap-toggle');
    lt.disabled = !lm;
    lt.setAttribute('aria-pressed', String(!!p.leap && !!lm));
    lt.textContent = lm ? '윤달 (윤' + lm + '월)' : '윤달 없음';
    updateDays(key);
    updateHint(key);
  }

  function collectPerson(key) {
    var p = state.people[key];
    return {
      v: 1,
      name: el(key, 'name').value.trim().slice(0, 12),
      gender: p.gender,
      cal: p.cal,
      y: parseInt(el(key, 'year-select').value, 10),
      m: parseInt(el(key, 'month-select').value, 10),
      d: parseInt(el(key, 'day-select').value, 10),
      leap: p.leap,
      hourBranch: parseInt(el(key, 'hour-select').value, 10)
    };
  }

  // ─────────────────────────── loading ───────────────────────────
  function runLoading(done) {
    state.timers.forEach(clearTimeout);
    state.timers = [];
    showView('loading');
    var steps = $$('#loader-steps li');
    steps.forEach(function (li) { li.classList.remove('is-active', 'is-done'); });
    var bar = $('#loader-progress');
    bar.style.transition = 'none';
    bar.style.width = '0%';
    void bar.offsetWidth;
    bar.style.transition = '';
    requestAnimationFrame(function () { bar.style.width = '100%'; });

    var marks = [30, 680, 1330, 1980, 2420];
    marks.forEach(function (ms, i) {
      state.timers.push(setTimeout(function () {
        steps.forEach(function (li, j) {
          if (j < i) { li.classList.add('is-done'); li.classList.remove('is-active'); }
          else if (j === i) { li.classList.add('is-active'); }
        });
        if (i >= steps.length) steps.forEach(function (li) { li.classList.add('is-done'); li.classList.remove('is-active'); });
      }, ms));
    });
    state.timers.push(setTimeout(function () { done(); }, 2680));
  }

  // ─────────────────────────── result rendering ───────────────────────────
  function renderScoreRing(score, gid) {
    var r = 36, Cc = 2 * Math.PI * r;
    return '<svg viewBox="0 0 88 88" aria-hidden="true">' +
      '<defs><linearGradient id="' + (gid || 'ringGrad') + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F7ECD6"/><stop offset="60%" stop-color="#D8B87C"/><stop offset="100%" stop-color="#9E7B45"/></linearGradient></defs>' +
      '<circle cx="44" cy="44" r="' + r + '" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="5"/>' +
      '<circle cx="44" cy="44" r="' + r + '" fill="none" stroke="url(#' + (gid || 'ringGrad') + ')" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + Cc.toFixed(1) + '" stroke-dashoffset="' + (Cc * (1 - score / 100)).toFixed(1) + '"/>' +
    '</svg>';
  }

  function dmMini(p, side) {
    var meta = E.constants.OHAENG_META;
    return '<div class="dm-mini">' +
      '<div class="dm-mini__top"><span class="dm-mini__han">' + p.dmHan + '</span>' +
        '<div><span class="dm-mini__tag">' + side + ' · ' + p.dayOh + ' (' + meta[p.dayOh].han + ') · ' + esc(p.genderKo) + '</span>' +
        '<span class="dm-mini__name">' + esc(p.name) + '</span></div></div>' +
      '<div class="dm-mini__title">' + esc(p.dmTitle) + '</div>' +
      '<div class="dm-mini__meta">가장 강한 기운 <b>' + p.strongest + ' ' + p.percents[p.strongest].toFixed(1) + '%</b><br>가장 약한 기운 <b>' + p.weakest + ' ' + p.percents[p.weakest].toFixed(1) + '%</b><br>용신 <b>' + p.yongsin.primary + '</b> · 보조 <b>' + p.yongsin.secondary + '</b> · ' + p.strength + '</div>' +
    '</div>';
  }

  function renderCmpBars(r) {
    var oh = E.constants.OHAENG;
    var a = r.a.percents, b = r.b.percents;
    var html = '<div class="cmp-legend"><span><i class="lg-a"></i>' + esc(r.a.name) + ' (위)</span><span><i class="lg-b"></i>' + esc(r.b.name) + ' (아래)</span></div><div class="cmp-bars" role="img" aria-label="두 사람의 오행 비율 비교 막대 그래프">';
    oh.forEach(function (k) {
      html += '<div class="cmp-row">' +
        '<span class="cmp-row__name" data-oh="' + k + '">' + k + '</span>' +
        '<div class="cmp-tracks">' +
          '<div class="cmp-track"><span class="cmp-fill cmp-fill--a" data-oh="' + k + '" style="width:' + a[k].toFixed(1) + '%"></span></div>' +
          '<div class="cmp-track"><span class="cmp-fill cmp-fill--b" style="width:' + b[k].toFixed(1) + '%"></span></div>' +
        '</div>' +
        '<span class="cmp-row__vals"><b>' + a[k].toFixed(1) + '%</b><br><span>' + b[k].toFixed(1) + '%</span></span>' +
      '</div>';
    });
    html += '</div>';
    return html;
  }

  function renderMonthBars(months) {
    var scores = months.map(function (m) { return m.score; });
    var max = Math.max.apply(null, scores), min = Math.min.apply(null, scores);
    var sorted = months.slice().sort(function (x, y) { return y.score - x.score || x.month - y.month; });
    var topMonth = sorted[0].month, bottomPair = [sorted[11].month, sorted[10].month];
    return '<div class="month-bars" role="img" aria-label="2027 월별 궁합 지수 막대 그래프">' + months.map(function (m) {
      var v = m.score;
      var h = 8 + (max === min ? 40 : (v - min) / (max - min) * 72);
      var cls = 'mb' + (m.month === topMonth ? ' mb--top' : (bottomPair.indexOf(m.month) >= 0 ? ' mb--low' : ''));
      return '<div class="' + cls + '">' +
        '<span class="mb__val">' + v + '</span>' +
        '<span class="mb__bar" style="height:' + h.toFixed(1) + '%"></span>' +
        '<span class="mb__m">' + m.month + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }

  function monthRepRow(item, low) {
    return '<div class="rep-row">' +
      '<div class="rep-row__month">' + item.month + '<small>월</small></div>' +
      '<div class="rep-row__main">' +
        '<div class="rep-row__title">' + esc(item.pillar) + '월<em>' + esc(item.tag) + '</em></div>' +
        '<div class="rep-row__reason">' + esc(item.line) + '</div>' +
        '<div class="rep-row__reason">' + esc(item.reason) + '</div>' +
      '</div>' +
      '<span class="score-pill' + (low ? ' score-pill--low' : '') + '">' + item.score + '</span>' +
    '</div>';
  }

  // ── chapter bodies ──
  function chapterStyleCard(style, side, mode, isWork) {
    var meta = E.constants.OHAENG_META;
    var text = isWork ? style.text : (mode === 'love' ? style.text : (style.trustText || style.text));
    return '<div class="dm-mini">' +
      '<div class="dm-mini__top"><span class="dm-mini__han">' + side + '</span>' +
        '<div><span class="dm-mini__tag">' + esc(style.name) + ' · ' + style.oh + ' (' + meta[style.oh].han + ')</span>' +
        '<span class="dm-mini__name">' + esc(style.dmTitle) + '</span></div></div>' +
      '<div class="dm-mini__meta">' + esc(text) + '</div>' +
    '</div>';
  }

  function renderHeartBody(r) {
    var h = r.report.heart;
    return '<p class="rep-headline">' + esc(h.headline) + '</p>' +
      '<p class="rep-lead">' + esc(h.lead) + '</p>' +
      '<div class="rep-sub">' + (r.mode === 'love' ? '두 사람의 표현 스타일' : '두 사람의 신뢰 스타일') + '</div>' +
      '<div class="dm-duo">' + chapterStyleCard(h.aStyle, 'A', r.mode, false) + chapterStyleCard(h.bStyle, 'B', r.mode, false) + '</div>' +
      '<div class="rep-sub">서로를 위한 3가지</div>' +
      '<ul class="bullet-list">' + h.tips.map(function (t) { return '<li><b>' + esc(t.t) + '</b> ' + esc(t.b) + '</li>'; }).join('') + '</ul>' +
      '<div class="callout"><div class="callout__title">' + esc(h.scoreLabel) + ' <span>' + h.score + '점</span></div><p>' + esc(h.closing) + '</p></div>';
  }

  function renderWorkBody(r) {
    var w = r.report.work;
    return '<p class="rep-headline">' + esc(w.headline) + '</p>' +
      '<p class="rep-lead">' + esc(w.lead) + '</p>' +
      '<div class="rep-sub">역할 분담</div>' +
      '<div class="role-grid">' +
        '<div class="role-card"><span class="role-card__who">A · ' + esc(w.aWork.name) + ' (' + w.aWork.oh + ')</span><span class="role-card__role">' + esc(w.aWork.role) + '</span><div class="role-card__line">' + esc(w.aWork.roleLine) + '</div></div>' +
        '<div class="role-card"><span class="role-card__who">B · ' + esc(w.bWork.name) + ' (' + w.bWork.oh + ')</span><span class="role-card__role">' + esc(w.bWork.role) + '</span><div class="role-card__line">' + esc(w.bWork.roleLine) + '</div></div>' +
      '</div>' +
      '<div class="rep-sub">두 사람이 함께 일할 때</div>' +
      '<ul class="bullet-list">' + w.bullets.map(function (b) { return '<li><b>' + esc(b.t) + '</b> ' + esc(b.b) + '</li>'; }).join('') + '</ul>' +
      '<div class="rep-sub">각자의 일하는 스타일</div>' +
      '<div class="dm-duo">' + chapterStyleCard(w.aWork, 'A', r.mode, true) + chapterStyleCard(w.bWork, 'B', r.mode, true) + '</div>' +
      '<div class="callout"><div class="callout__title">함께 잘 맞는 분야 <span>' + esc(w.scoreLabel) + ' ' + w.score + '점</span></div><p>' + w.fields.map(esc).join('<br>') + '</p></div>';
  }

  function renderConflictBody(r) {
    var c = r.report.conflict;
    return '<p class="rep-headline">' + esc(c.headline) + '</p>' +
      '<p class="rep-lead">' + esc(c.lead) + '</p>' +
      '<div class="rep-sub">싸움의 씨앗 3가지</div>' +
      '<div class="seed-list">' + c.seeds.map(function (s) { return '<div class="seed-item"><strong>' + esc(s.title) + '</strong><p>' + esc(s.body) + '</p></div>'; }).join('') + '</div>' +
      '<div class="rep-sub">피하는 대화 규칙 4가지</div>' +
      '<ol class="rule-list">' + c.rules.map(function (ru, i) { return '<li><span class="rule-num">' + (i + 1) + '</span><div><strong>' + esc(ru.t) + '</strong><p>' + esc(ru.b) + '</p></div></li>'; }).join('') + '</ol>' +
      '<div class="warn-box"><div class="warn-box__title">특히 조심할 달 · ' + c.cautionMonths.map(function (m) { return m.month + '월 (' + m.tag + ' · ' + m.score + ')'; }).join(' · ') + '</div><p>' + c.cautionMonths.map(function (m) { return esc(m.line); }).join(' ') + '</p></div>' +
      '<div class="callout"><div class="callout__title">오늘의 한 줄</div><p>' + esc(c.script) + '</p></div>';
  }

  function renderMonthsBody(r) {
    var m = r.report.months;
    return '<p class="rep-headline">' + esc(m.headline) + '</p>' +
      '<p class="rep-lead">' + esc(m.lead) + '</p>' +
      renderMonthBars(m.months) +
      '<div class="rep-sub">가장 빛나는 달 3</div>' +
      '<div class="rep-rows">' + m.best.map(function (x) { return monthRepRow(x, false); }).join('') + '</div>' +
      '<div class="rep-sub">조심할 달 2</div>' +
      '<div class="rep-rows">' + m.caution.map(function (x) { return monthRepRow(x, true); }).join('') + '</div>' +
      '<div class="rep-sub">12개월 전체 흐름</div>' +
      '<div class="month-list">' + m.months.map(function (x) {
        return '<div class="month-list__row">' +
          '<span class="month-list__m">' + x.month + '<small>월</small></span>' +
          '<div class="month-list__body"><div class="month-list__pillar">' + esc(x.pillar) + '월<em>' + esc(x.tag) + '</em></div><div class="month-list__line">' + esc(x.line) + '</div></div>' +
          '<span class="month-list__score">' + x.score + '</span>' +
        '</div>';
      }).join('') + '</div>';
  }

  function reportCard(num, id, title, teaser, bodyHtml, locked) {
    return '<article class="report-card' + (locked ? ' is-locked' : '') + '" data-report="' + id + '">' +
      '<div class="report-card__head">' +
        '<span class="report-card__num">' + num + '</span>' +
        '<div class="report-card__titles"><h3>' + title + '</h3><p class="report-card__teaser">' + teaser + '</p></div>' +
        '<span class="lock-pill' + (locked ? '' : ' is-open') + '">' + (locked ? ICON_LOCK + ' 잠금' : '열림') + '</span>' +
      '</div>' +
      '<div class="report-card__body"' + (locked ? ' aria-hidden="true" inert' : '') + '>' + bodyHtml + '</div>' +
      (locked ? '<button type="button" class="report-card__veil" data-open-paywall aria-label="' + title + ' 가이드북에서 보기"><span class="veil-lock">' + ICON_LOCK_LG + '</span><span>가이드북에서 보기</span></button>' : '') +
    '</article>';
  }

  function renderResult(r) {
    var a = r.a, b = r.b, oc = r.ohaengCompare, meta = E.constants.OHAENG_META;
    var locked = !state.unlocked;
    var modeEmoji = r.mode === 'love' ? '💞' : '🤝';
    var html = '';

    // ── head
    html += '<div class="result-head">' +
      '<div class="result-head__top"><button type="button" class="back-link" data-edit><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>다시 입력</button>' +
      '<span class="badge-pill">' + modeEmoji + ' ' + esc(r.modeLabel) + '</span></div>' +
      '<p class="eyebrow">2027 丁未年 · 정미년 궁합 리포트</p>' +
      '<h2 class="result-title">' + esc(a.name) + ' <em>×</em> ' + esc(b.name) + '<br>2027 <em>' + (r.mode === 'love' ? '연인' : '파트너') + ' 궁합</em></h2>' +
      '<div class="meta-chips">' +
        '<span class="meta-chip">A · ' + esc(a.name) + ' · ' + a.solarText + ' · ' + a.genderKo + ' · ' + esc(a.hourLabel) + '</span>' +
        '<span class="meta-chip">B · ' + esc(b.name) + ' · ' + b.solarText + ' · ' + b.genderKo + ' · ' + esc(b.hourLabel) + '</span>' +
      '</div>' +
    '</div>';

    // ── FREE 1: 궁합 점수
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">合 궁합 SCORE · FREE</p><h3 class="block__title">두 사람의 궁합 점수</h3></div><span class="block__aside">' + esc(r.grade.label) + '</span></div>' +
      '<div class="score-card">' +
        '<div class="score-ring">' + renderScoreRing(r.score, 'ringGrad1') + '<div class="score-ring__num">' + r.score + '<small>/ 100</small></div></div>' +
        '<div class="score-card__txt">' +
          '<div class="score-card__grade">' + esc(r.grade.label) + '<span>' + esc(r.grade.desc) + '</span></div>' +
          '<p class="score-card__desc">' + esc(r.relation.headline) + '</p>' +
          '<p class="score-card__sub">' + esc(r.relation.label) + ' · 일지 ' + esc(r.branchRel.label) + (r.stemRel.label ? ' · ' + esc(r.stemRel.label.split(' — ')[0]) : '') + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="keywords" aria-label="두 사람의 핵심 키워드">' + r.keywords.map(function (k) { return '<span class="keyword">' + esc(k) + '</span>'; }).join('') + '</div>' +
      '<div class="summary">' + r.summary.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>' +
    '</section>';

    // ── FREE 2: 두 사람의 일간
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">日干 DAY MASTER · FREE</p><h3 class="block__title">두 사람의 일간</h3></div><span class="block__aside">' + esc(r.relation.label.split(' · ')[0]) + '</span></div>' +
      '<div class="dm-duo">' + dmMini(a, 'A') + dmMini(b, 'B') + '</div>' +
      '<div class="callout"><div class="callout__title">일간 관계 <span>' + esc(r.relation.label.split(' · ')[0]) + '</span></div><p>' + esc(r.relation.desc) + '</p></div>' +
      '<div class="callout callout--plain"><div class="callout__title">일지 관계 <span>' + esc(r.branchRel.label) + '</span></div><p>' + esc(r.branchRel.desc) + '</p></div>' +
    '</section>';

    // ── FREE 3: 오행 비교
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">五氣 COMPARE · FREE</p><h3 class="block__title">두 사람의 오행 비교</h3></div><span class="block__aside">' + esc(oc.simType) + '</span></div>' +
      renderCmpBars(r) +
      '<div class="stat-chips">' +
        '<span class="stat-chip">A 최강<b>' + a.strongest + ' ' + a.percents[a.strongest].toFixed(1) + '%</b></span>' +
        '<span class="stat-chip">A 최약<b>' + a.weakest + ' ' + a.percents[a.weakest].toFixed(1) + '%</b></span>' +
        '<span class="stat-chip">B 최강<b>' + b.strongest + ' ' + b.percents[b.strongest].toFixed(1) + '%</b></span>' +
        '<span class="stat-chip">B 최약<b>' + b.weakest + ' ' + b.percents[b.weakest].toFixed(1) + '%</b></span>' +
        '<span class="stat-chip">합계 최강<b>' + oc.combinedMax + ' ' + oc.combinedMaxPct.toFixed(1) + '%</b></span>' +
        '<span class="stat-chip">합계 최약<b>' + oc.combinedMin + ' ' + oc.combinedMinPct.toFixed(1) + '%</b></span>' +
      '</div>' +
      '<p class="ohaeng-line"><b>' + esc(oc.simType) + '</b> — ' + esc(oc.simDesc) + '</p>' +
      '<ul class="bullet-list" style="margin-top:10px">' + oc.fills.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' +
    '</section>';

    // ── FREE 4: 2027 함께하는 해
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">2027 丁未年 · FREE</p><h3 class="block__title">2027 정미년, 함께하는 해</h3></div><span class="block__aside">' + esc(r.grade2027.label) + '</span></div>' +
      '<div class="score-card">' +
        '<div class="score-ring">' + renderScoreRing(r.pair2027, 'ringGrad2') + '<div class="score-ring__num">' + r.pair2027 + '<small>/ 100</small></div></div>' +
        '<div class="score-card__txt">' +
          '<div class="score-card__grade">' + esc(r.grade2027.label) + '<span>' + esc(r.grade2027.desc) + '</span></div>' +
          '<p class="score-card__desc">丁火 · 未土가 들어오는 2027년, 두 사람이 함께 만드는 흐름</p>' +
          '<p class="score-card__sub">' + esc(a.name) + ' 2027 ' + a.yearScore + '점(' + esc(a.yearGrade.label) + ') · ' + esc(b.name) + ' 2027 ' + b.yearScore + '점(' + esc(b.yearGrade.label) + ')</p>' +
        '</div>' +
      '</div>' +
      '<div class="duo" style="margin-top:10px">' +
        '<div class="mini-card"><span class="mini-card__tag">' + esc(a.name) + ' · 2027 키워드</span><div class="mini-card__reason">' + a.yearKeywords.map(esc).join(' · ') + '</div><div class="mini-card__score">' + a.yearScore + '점 · ' + esc(a.yearGrade.label) + '</div></div>' +
        '<div class="mini-card"><span class="mini-card__tag">' + esc(b.name) + ' · 2027 키워드</span><div class="mini-card__reason">' + b.yearKeywords.map(esc).join(' · ') + '</div><div class="mini-card__score">' + b.yearScore + '점 · ' + esc(b.yearGrade.label) + '</div></div>' +
      '</div>' +
      (r.seasonNote ? '<div class="callout callout--plain"><div class="callout__title">계절의 온도</div><p>' + esc(r.seasonNote) + '</p></div>' : '') +
    '</section>';

    // ── PREMIUM
    html += '<div class="premium-head" id="premium-head">' +
      '<div class="premium-head__row"><p class="eyebrow">FULL REPORT · 4 CHAPTERS</p>' +
        '<span class="lock-badge" id="lock-badge">' + ICON_LOCK + ' 잠금 상태</span></div>' +
      '<h3 class="section-title">상세 궁합 리포트</h3>' +
      '<p class="premium-head__sub">아래 4챕터는 두 사람의 입력값으로 계산한 상세 해석입니다. 결제 후 받는 가이드북 PDF(8쪽)에는 같은 기준을 스스로 적용할 수 있는 일간 10종 궁합표·오행 상생상극표·12개월 캘린더·대화 워크시트를 담았습니다.</p>' +
    '</div>';

    var rep = r.report;
    html += '<div class="premium-list">' +
      reportCard('01', 'heart', esc(rep.heart.title), esc(rep.heart.teaser), renderHeartBody(r), locked) +
      reportCard('02', 'work', esc(rep.work.title), esc(rep.work.teaser), renderWorkBody(r), locked) +
      reportCard('03', 'conflict', esc(rep.conflict.title), esc(rep.conflict.teaser), renderConflictBody(r), locked) +
      reportCard('04', 'months', esc(rep.months.title), esc(rep.months.teaser), renderMonthsBody(r), locked) +
    '</div>';

    html += '<footer class="footer">' +
      '<p class="footer__home"><a href="https://cashpickuplab.github.io/saju/">← 백안의 사주 홈</a></p>' +
      '<p class="footer__brand">백안의 사주 <span>· 2027 커플·파트너 궁합 리포트</span></p>' +
      '<p class="footer__disc">본 서비스는 전통 명리학 기반의 엔터테인먼트·참고용 콘텐츠이며, 관계에 대한 전문 상담이나 의료·법률·투자 등 전문적 판단을 대신하지 않습니다.</p>' +
      '<p class="footer__privacy">입력하신 정보는 브라우저에서만 계산되며 서버로 전송·저장되지 않습니다.</p>' +
    '</footer>';

    $('#result-content').innerHTML = html;
  }

  // ─────────────────────────── sheet → store ───────────────────────────
  function openSheet() {
    var bd = $('#sheet-backdrop');
    bd.hidden = false;
    var btn = $('#sheet-close');
    if (btn) btn.focus();
  }
  function closeSheet() { $('#sheet-backdrop').hidden = true; }
  function onSheetPay(e) {
    closeSheet();
    showToast('오픈 특가 2,900원 결제 페이지로 이동합니다.');
    if (!(e && e.target && e.target.closest && e.target.closest('a[href]'))) {
      window.open(PRODUCT_URL, '_blank', 'noopener');
    }
  }

  // ─────────────────────────── form submit ───────────────────────────
  function handleSubmit(e) {
    e.preventDefault();
    clearFormError();
    if (!state.people.a.gender) return showFormError('첫 번째 사람의 성별을 선택해 주세요.');
    if (!state.people.b.gender) return showFormError('두 번째 사람의 성별을 선택해 주세요.');
    var pa = collectPerson('a'), pb = collectPerson('b');
    var err = null;
    [pa, pb].forEach(function (p) {
      if (p.cal === 'lunar') {
        var info = E.lunarMonthInfo(p.y, p.m, p.leap);
        if (!info.ok && !err) err = info.error;
      }
    });
    if (err) return showFormError(err);
    var result;
    try {
      result = C.computeCompat({
        mode: state.mode,
        a: { name: pa.name, gender: pa.gender, calendar: pa.cal, year: pa.y, month: pa.m, day: pa.d, leap: pa.leap, hourBranch: pa.hourBranch },
        b: { name: pb.name, gender: pb.gender, calendar: pb.cal, year: pb.y, month: pb.m, day: pb.d, leap: pb.leap, hourBranch: pb.hourBranch }
      });
    } catch (err2) {
      return showFormError(err2.message || '입력값을 확인해 주세요.');
    }
    var profile = { v: 1, mode: state.mode, a: pa, b: pb };
    state.profile = profile;
    state.result = result;
    safeStorage(function () { localStorage.setItem(LS_KEY, JSON.stringify(profile)); }, null);
    runLoading(function () {
      renderResult(result);
      showView('result');
    });
  }

  // ─────────────────────────── events ───────────────────────────
  function bindEvents() {
    $('#hero-cta').addEventListener('click', function () { clearFormError(); showView('form'); });
    $('#brand-home').addEventListener('click', function (e) { e.preventDefault(); showView(state.result ? 'result' : 'landing'); });

    $$('#mode-grid .topic-card').forEach(function (c) {
      c.addEventListener('click', function () { state.mode = c.dataset.mode === 'business' ? 'business' : 'love'; clearFormError(); syncFormUI(); });
    });

    PEOPLE.forEach(function (key) {
      var p = state.people[key];
      el(key, 'name').addEventListener('input', function () { p.name = this.value.trim().slice(0, 12); clearFormError(); });
      $$('#' + key + '-gender-seg .seg__btn').forEach(function (b) {
        b.addEventListener('click', function () { p.gender = b.dataset.gender; clearFormError(); syncFormUI(); });
      });
      $$('#' + key + '-cal-seg .seg__btn').forEach(function (b) {
        b.addEventListener('click', function () {
          if (p.cal === b.dataset.cal) return;
          p.cal = b.dataset.cal;
          if (p.cal === 'solar') p.leap = false;
          clearFormError();
          syncFormUI();
        });
      });
      el(key, 'leap-toggle').addEventListener('click', function () {
        if (this.disabled) return;
        p.leap = !p.leap;
        syncFormUI();
      });
      el(key, 'year-select').addEventListener('change', function () { p.y = parseInt(this.value, 10); p.leap = false; clearFormError(); syncFormUI(); });
      el(key, 'month-select').addEventListener('change', function () { p.m = parseInt(this.value, 10); clearFormError(); updateDays(key); updateHint(key); });
      el(key, 'day-select').addEventListener('change', function () { p.d = parseInt(this.value, 10); updateHint(key); });
      el(key, 'hour-select').addEventListener('change', function () { p.hourBranch = parseInt(this.value, 10); });
    });

    $('#compat-form').addEventListener('submit', handleSubmit);

    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-go-landing],[data-edit],[data-open-paywall],#sheet-close,#sheet-pay') : null;
      if (!t) return;
      if (t.hasAttribute('data-go-landing')) { showView('landing'); return; }
      if (t.hasAttribute('data-edit')) { syncFormUI(); showView('form'); return; }
      if (t.hasAttribute('data-open-paywall')) { openSheet(); return; }
      if (t.id === 'sheet-close') { closeSheet(); return; }
      if (t.id === 'sheet-pay') { onSheetPay(e); return; }
    });
    $('#sheet-backdrop').addEventListener('click', function (e) { if (e.target === this) closeSheet(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('#sheet-backdrop').hidden) closeSheet();
    });
  }

  // ─────────────────────────── init ───────────────────────────
  function init() {
    PEOPLE.forEach(function (key) { buildSelectOptions(key); });
    syncFormUI();
    bindEvents();

    // 유료 4챕터 잠금은 항상 유지 (테스트용 잠금 해제 경로 없음)
    state.unlocked = false;

    // restore saved profile → straight to result
    var saved = safeStorage(function () { return JSON.parse(localStorage.getItem(LS_KEY) || 'null'); }, null);
    if (saved && saved.a && saved.b && saved.a.y && saved.a.gender && saved.b.y && saved.b.gender) {
      try {
        fillForm(saved);
        var res = C.computeCompat({
          mode: saved.mode === 'business' ? 'business' : 'love',
          a: { name: saved.a.name, gender: saved.a.gender, calendar: saved.a.cal === 'lunar' ? 'lunar' : 'solar', year: saved.a.y, month: saved.a.m, day: saved.a.d, leap: !!saved.a.leap, hourBranch: typeof saved.a.hourBranch === 'number' ? saved.a.hourBranch : -1 },
          b: { name: saved.b.name, gender: saved.b.gender, calendar: saved.b.cal === 'lunar' ? 'lunar' : 'solar', year: saved.b.y, month: saved.b.m, day: saved.b.d, leap: !!saved.b.leap, hourBranch: typeof saved.b.hourBranch === 'number' ? saved.b.hourBranch : -1 }
        });
        state.profile = saved;
        state.result = res;
        state.mode = res.mode;
        renderResult(res);
        showView('result');
        return;
      } catch (e) { /* fall through to landing */ }
    }
    showView('landing');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
