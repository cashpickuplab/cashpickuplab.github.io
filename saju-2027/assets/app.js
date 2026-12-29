/* 2027 신년운세 · 정미년 정밀 사주 — app.js (UI state, rendering, paywall) */
(function () {
  'use strict';

  var E = window.SajuEngine;
  var LS_KEY = 'saju2027.profile.v1';
  var STORE_URL = 'https://www.latpeed.com/stores/XiasP';
  var PRODUCT_URL = 'https://www.latpeed.com/products/FKHBS';
  var YEAR_MIN = 1920, YEAR_MAX = 2025;
  var PAD = function (n) { return String(n).padStart(2, '0'); };
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var state = {
    view: 'landing',
    gender: null,
    cal: 'solar',
    leap: false,
    topic: 'total',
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
  function buildSelectOptions() {
    var ySel = $('#year-select');
    var html = '';
    for (var y = YEAR_MAX; y >= YEAR_MIN; y--) html += '<option value="' + y + '">' + y + '년</option>';
    ySel.innerHTML = html;
    ySel.value = '1995';

    var mSel = $('#month-select');
    html = '';
    for (var m = 1; m <= 12; m++) html += '<option value="' + m + '">' + m + '월</option>';
    mSel.innerHTML = html;
    mSel.value = '1';

    var hSel = $('#hour-select');
    html = '<option value="-1">시간 모름 (3기둥으로 계산)</option>';
    E.constants.BRANCHES.forEach(function (b, i) {
      html += '<option value="' + i + '">' + b.ko + '시 (' + b.time + ')</option>';
    });
    hSel.innerHTML = html;
    hSel.value = '-1';
  }

  function updateDays() {
    var y = parseInt($('#year-select').value, 10);
    var m = parseInt($('#month-select').value, 10);
    var daySel = $('#day-select');
    var prev = parseInt(daySel.value || '1', 10);
    var max = 31;
    if (state.cal === 'solar') {
      max = new Date(Date.UTC(y, m, 0)).getUTCDate();
    } else {
      var info = E.lunarMonthInfo(y, m, state.leap);
      max = info.ok ? info.length : 30;
    }
    var html = '';
    for (var d = 1; d <= max; d++) html += '<option value="' + d + '">' + d + '일</option>';
    daySel.innerHTML = html;
    daySel.value = String(Math.min(Math.max(prev, 1), max));
  }

  function updateHint() {
    var y = parseInt($('#year-select').value, 10);
    var m = parseInt($('#month-select').value, 10);
    var d = parseInt($('#day-select').value, 10);
    var hint = $('#lunar-hint');
    var leapInfo = $('#leap-info');
    if (state.cal === 'lunar') {
      var lm = E.lunarLeapMonth(y);
      leapInfo.textContent = lm ? y + '년은 윤' + lm + '월이 있는 해입니다.' : y + '년은 윤달이 없는 해입니다.';
      var info = E.lunarMonthInfo(y, m, state.leap);
      if (!info.ok) { hint.textContent = info.error; hint.classList.add('is-error'); hint.classList.remove('is-plain'); return; }
      var conv = E.lunarToSolar(y, m, d, state.leap);
      if (!conv.ok) { hint.textContent = conv.error; hint.classList.add('is-error'); hint.classList.remove('is-plain'); return; }
      hint.classList.remove('is-error', 'is-plain');
      hint.textContent = '음력 ' + y + '년 ' + (state.leap ? '윤' : '') + m + '월 ' + d + '일 → 양력 ' + conv.solar.y + '년 ' + conv.solar.m + '월 ' + conv.solar.d + '일로 계산됩니다.';
    } else {
      hint.classList.remove('is-error');
      hint.classList.add('is-plain');
      var wd = ['일', '월', '화', '수', '목', '금', '토'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
      hint.textContent = '양력 ' + y + '년 ' + m + '월 ' + d + '일 · ' + wd + '요일';
    }
  }

  function syncFormUI() {
    $$('#gender-seg .seg__btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.gender === state.gender)); });
    $$('#cal-seg .seg__btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.cal === state.cal)); });
    $$('#topic-grid .topic-card').forEach(function (c) { c.setAttribute('aria-checked', String(c.dataset.topic === state.topic)); });
    $('#leap-row').hidden = state.cal !== 'lunar';

    var y = parseInt($('#year-select').value, 10);
    var lm = E.lunarLeapMonth(y);
    if (!lm) state.leap = false;
    var lt = $('#leap-toggle');
    lt.disabled = !lm;
    lt.setAttribute('aria-pressed', String(!!state.leap && !!lm));
    lt.textContent = lm ? '윤달 (윤' + lm + '월)' : '윤달 없음';

    updateDays();
    updateHint();
  }

  function showFormError(msg) {
    var el = $('#form-error');
    el.textContent = msg;
    el.hidden = false;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function clearFormError() { $('#form-error').hidden = true; }

  function fillForm(p) {
    if (!p) return;
    if (p.name) $('#name-input').value = p.name;
    if (p.gender === 'male' || p.gender === 'female') state.gender = p.gender;
    state.cal = p.cal === 'lunar' ? 'lunar' : 'solar';
    if (p.y >= YEAR_MIN && p.y <= YEAR_MAX) $('#year-select').value = String(p.y);
    if (p.m >= 1 && p.m <= 12) $('#month-select').value = String(p.m);
    state.leap = state.cal === 'lunar' && !!p.leap;
    if (p.hourBranch === undefined || p.hourBranch === null) $('#hour-select').value = '-1';
    else $('#hour-select').value = String(p.hourBranch);
    state.topic = ['wealth', 'career', 'love', 'total'].indexOf(p.topic) >= 0 ? p.topic : 'total';
    syncFormUI();
    if (p.d) {
      var daySel = $('#day-select');
      var v = String(p.d);
      if ($$('option', daySel).some(function (o) { return o.value === v; })) daySel.value = v;
      updateHint();
    }
  }

  function collectProfile() {
    return {
      v: 1,
      name: $('#name-input').value.trim().slice(0, 12),
      gender: state.gender,
      cal: state.cal,
      y: parseInt($('#year-select').value, 10),
      m: parseInt($('#month-select').value, 10),
      d: parseInt($('#day-select').value, 10),
      leap: state.leap,
      hourBranch: parseInt($('#hour-select').value, 10),
      topic: state.topic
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
  function ohaengDot(oh) { return '<span class="oh-dot" data-oh="' + oh + '"></span>'; }

  function renderPillars(r) {
    var html = '<div class="pillars">';
    r.pillars.forEach(function (p) {
      html += '<div class="pillar' + (p.isDay ? ' pillar--day' : '') + '">' +
        (p.isDay ? '<span class="pillar__me">나 · 일간</span>' : '') +
        '<div class="pillar__label">' + p.label + '</div>' +
        '<div class="pillar__cell">' +
          '<span class="pillar__han">' + p.stemHan + '</span>' +
          '<span class="pillar__ko">' + ohaengDot(p.stemOh) + p.stemKo + ' · ' + p.stemOh + '</span>' +
          '<span class="pillar__god">' + (p.isDay ? '일간' : p.stemGod) + '</span>' +
        '</div>' +
        '<div class="pillar__div"></div>' +
        '<div class="pillar__cell">' +
          '<span class="pillar__han">' + p.branchHan + '</span>' +
          '<span class="pillar__ko">' + ohaengDot(p.branchOh) + p.branchKo + ' · ' + p.branchOh + '</span>' +
          '<span class="pillar__god">' + p.branchGod + '</span>' +
        '</div>' +
      '</div>';
    });
    if (r.pillars.length === 3) {
      html += '<div class="pillar pillar--unknown"><div class="pillar__label">시주</div><div class="pillar__dash">—</div><span class="pillar__ko">시간 모름</span></div>';
    }
    html += '</div>';
    return html;
  }

  function renderRadar(pct) {
    var keys = E.constants.OHAENG;
    var c = 80, R = 48;
    var maxPct = Math.max.apply(null, keys.map(function (k) { return pct[k]; }));
    var axisMax = Math.max(30, Math.ceil(maxPct / 10) * 10);
    function ang(i) { return (-90 + i * 72) * Math.PI / 180; }
    function pt(i, val, radius) {
      var rr = radius * Math.max(0, Math.min(1, val / axisMax));
      return [c + rr * Math.cos(ang(i)), c + rr * Math.sin(ang(i))];
    }
    function poly(vals, radius) {
      return keys.map(function (k, i) { var p = pt(i, vals[i], radius); return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    }
    var s = '<svg viewBox="0 0 160 160" role="img" aria-label="오행 밸런스 레이더 차트">';
    // grid rings
    [0.25, 0.5, 0.75, 1].forEach(function (f) {
      var pts = keys.map(function (_, i) { var p = pt(i, axisMax * f, R); return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
      s += '<polygon points="' + pts + '" fill="none" stroke="rgba(216,184,124,.17)" stroke-width="0.6"/>';
    });
    keys.forEach(function (_, i) {
      var p = pt(i, axisMax, R);
      s += '<line x1="' + c + '" y1="' + c + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '" stroke="rgba(216,184,124,.15)" stroke-width="0.6"/>';
    });
    var vals = keys.map(function (k) { return pct[k]; });
    s += '<polygon points="' + poly(vals, R) + '" fill="rgba(216,184,124,.24)" stroke="#F1DFB8" stroke-width="1.4" stroke-linejoin="round"/>';
    keys.forEach(function (k, i) {
      var p = pt(i, pct[k], R);
      s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.3" fill="#F7ECD6"/>';
      var lx = c + (R + 12) * Math.cos(ang(i));
      var ly = c + (R + 12) * Math.sin(ang(i));
      var vx = c + (R + 27) * Math.cos(ang(i));
      var vy = c + (R + 27) * Math.sin(ang(i));
      s += '<text x="' + lx.toFixed(1) + '" y="' + (ly + 3).toFixed(1) + '" text-anchor="middle" class="radar__label">' + k + '</text>';
      s += '<text x="' + vx.toFixed(1) + '" y="' + (vy + 3).toFixed(1) + '" text-anchor="middle" class="radar__val">' + pct[k].toFixed(0) + '%</text>';
    });
    s += '</svg>';
    return s;
  }

  function renderBars(pct) {
    return E.constants.OHAENG.map(function (k) {
      return '<div class="bar-row">' +
        '<span class="bar-row__name" data-oh="' + k + '">' + k + '</span>' +
        '<div class="bar-track"><span class="bar-fill" data-oh="' + k + '" style="width:' + pct[k] + '%"></span></div>' +
        '<span class="bar-row__val">' + pct[k].toFixed(1) + '%</span>' +
      '</div>';
    }).join('');
  }

  function renderScoreRing(score) {
    var r = 36, C = 2 * Math.PI * r;
    return '<svg viewBox="0 0 88 88" aria-hidden="true">' +
      '<defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F7ECD6"/><stop offset="60%" stop-color="#D8B87C"/><stop offset="100%" stop-color="#9E7B45"/></linearGradient></defs>' +
      '<circle cx="44" cy="44" r="' + r + '" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="5"/>' +
      '<circle cx="44" cy="44" r="' + r + '" fill="none" stroke="url(#ringGrad)" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - score / 100)).toFixed(1) + '"/>' +
    '</svg>';
  }

  function renderMonthBars(months, key) {
    var scores = months.map(function (m) { return m[key]; });
    var max = Math.max.apply(null, scores), min = Math.min.apply(null, scores);
    var sorted = months.slice().sort(function (a, b) { return b[key] - a[key] || a.month - b.month; });
    var topMonth = sorted[0].month, bottomPair = [sorted[11].month, sorted[10].month];
    return '<div class="month-bars" role="img" aria-label="2027 월별 지수 막대 그래프">' + months.map(function (m) {
      var v = m[key];
      var h = 8 + (max === min ? 40 : (v - min) / (max - min) * 72);
      var cls = 'mb' + (m.month === topMonth ? ' mb--top' : (bottomPair.indexOf(m.month) >= 0 ? ' mb--low' : ''));
      return '<div class="' + cls + '">' +
        '<span class="mb__val">' + v + '</span>' +
        '<span class="mb__bar" style="height:' + h.toFixed(1) + '%"></span>' +
        '<span class="mb__m">' + m.month + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }

  function repRow(item, low) {
    return '<div class="rep-row">' +
      '<div class="rep-row__month">' + item.month + '<small>월</small></div>' +
      '<div class="rep-row__main">' +
        '<div class="rep-row__title">' + esc(item.reason.split(' · ')[0]) + '<em>' + esc(item.tag) + '</em></div>' +
        '<div class="rep-row__reason">' + esc(item.reason.split(' · ').slice(1).join(' · ') || item.reason) + '</div>' +
      '</div>' +
      '<span class="score-pill' + (low ? ' score-pill--low' : '') + '">' + item.score + '</span>' +
    '</div>';
  }

  function miniCard(item) {
    return '<div class="mini-card">' +
      '<div class="mini-card__month">' + item.month + '<small>월</small></div>' +
      '<span class="mini-card__tag">' + esc(item.tag) + '</span>' +
      '<div class="mini-card__reason">' + esc(item.reason) + '</div>' +
      '<div class="mini-card__score">지수 ' + item.score + '</div>' +
    '</div>';
  }

  function renderWealthBody(w) {
    return '<h4 class="rep-headline">' + esc(w.headline) + '</h4>' +
      '<p class="rep-lead">' + esc(w.lead) + '</p>' +
      '<p class="rep-sub">2027 월별 재물 지수</p>' +
      renderMonthBars(w.months, 'wealth') +
      '<p class="rep-sub">재물이 트이는 달 TOP 3</p>' +
      '<div class="rep-rows">' + w.best.map(function (x) { return repRow(x, false); }).join('') + '</div>' +
      '<p class="rep-sub">지갑을 닫을 달</p>' +
      '<div class="rep-rows">' + w.caution.map(function (x) { return repRow(x, true); }).join('') + '</div>' +
      '<p class="rep-sub">투자 타이밍 메모</p>' +
      '<ul class="bullet-list">' + w.bullets.map(function (b) { return '<li><span><b>' + esc(b.label) + '</b> ' + esc(b.text) + '</span></li>'; }).join('') + '</ul>' +
      '<div class="callout"><div class="callout__title">2027 투자 스타일 <span>' + esc(w.style.title) + '</span></div><p>' + esc(w.style.body) + '</p></div>' +
      '<p class="fine">' + esc(w.note) + '</p>';
  }

  function renderCareerBody(c) {
    return '<h4 class="rep-headline">' + esc(c.headline) + '</h4>' +
      '<p class="rep-lead">' + esc(c.lead) + '</p>' +
      '<p class="rep-sub">이직·이동 타이밍</p>' +
      '<div class="duo">' + c.move.map(miniCard).join('') + '</div>' +
      '<p class="rep-sub">사업·부업 승부수</p>' +
      '<div class="duo">' + c.biz.map(miniCard).join('') + '</div>' +
      '<div class="warn-box"><div class="warn-box__title">피해야 할 달 · ' + c.caution.month + '월</div><p>' + esc(c.caution.reason) + ' — 이 달에는 충동적인 사직·계약 변경을 미루세요.</p></div>' +
      '<div class="callout"><div class="callout__title">올해의 무기 <span>' + esc(c.weapon.title) + '</span></div><p>' + esc(c.weapon.body) + '</p></div>' +
      '<div class="callout callout--plain"><div class="callout__title">주목할 분야 <span>' + esc(c.field.element) + '</span></div><p>' + esc(c.field.text) + '. ' + esc(c.field.direction) + ' 방면이 기운을 보태줍니다.</p></div>' +
      '<p class="rep-lead" style="margin-top:12px">' + esc(c.tip) + '</p>' +
      '<p class="rep-sub">2027 월별 직장 지수</p>' +
      renderMonthBars(c.months, 'career');
  }

  function renderLoveBody(l) {
    return '<h4 class="rep-headline">' + esc(l.headline) + '</h4>' +
      '<p class="rep-lead">' + esc(l.lead) + '</p>' +
      '<p class="rep-sub">연애운이 달아오르는 달</p>' +
      '<div class="duo">' + l.best.map(miniCard).join('') + '</div>' +
      '<p class="rep-sub">마음이 흔들리기 쉬운 달</p>' +
      '<div class="rep-rows">' + l.caution.map(function (x) { return repRow(x, true); }).join('') + '</div>' +
      '<div class="gyein-card">' +
        '<div class="gyein-card__top"><span class="gyein-card__el">' + esc(l.gyein.element) + '</span><div><strong>나의 귀인 · ' + esc(l.gyein.animals) + '</strong><span>' + esc(l.gyein.element) + ' 기운의 사람</span></div></div>' +
        '<dl><dt>성향</dt><dd>' + esc(l.gyein.traits) + '</dd><dt>만나는 곳</dt><dd>' + esc(l.gyein.place) + '</dd><dt>행운 컬러</dt><dd>' + esc(l.gyein.color) + '</dd></dl>' +
      '</div>' +
      '<div class="callout"><div class="callout__title">2027 연애 조언</div><p>' + esc(l.advice) + '</p></div>' +
      '<div class="callout callout--plain"><div class="callout__title">나의 연애 스타일</div><p>' + esc(l.style) + '</p></div>' +
      '<p class="rep-sub">2027 월별 연애 지수</p>' +
      renderMonthBars(l.months, 'love');
  }

  function renderRoutineBody(rt) {
    var c0 = rt.colors[0], c1 = rt.colors[1];
    return '<h4 class="rep-headline">' + esc(rt.headline) + '</h4>' +
      '<p class="rep-lead">' + esc(rt.lead) + '</p>' +
      '<div class="lucky-grid">' +
        '<div class="lucky"><div class="lucky__label">행운 숫자</div><div class="lucky__value">' + rt.numbers.join(' · ') + '</div><div class="lucky__sub">균형의 열쇠인 기운의 수</div></div>' +
        '<div class="lucky"><div class="lucky__label">행운 컬러</div><div class="lucky__value lucky__value--text"><span class="swatch" style="background:' + c0.hex + '"></span><span class="swatch" style="background:' + c1.hex + '"></span>' + esc(c0.name) + '</div><div class="lucky__sub">메인 · 서브 ' + esc(c1.name) + '</div></div>' +
        '<div class="lucky"><div class="lucky__label">행운 방향</div><div class="lucky__value lucky__value--text">' + esc(rt.direction) + '</div><div class="lucky__sub">책상·침대 머리를 이쪽으로</div></div>' +
        '<div class="lucky lucky--wide"><div class="lucky__label">행운 아이템</div><div class="lucky__value lucky__value--text">' + esc(rt.item) + '</div><div class="lucky__sub">가방이나 책상 위에 하나 두기</div></div>' +
      '</div>' +
      '<p class="rep-sub">개운 루틴</p>' +
      '<ol class="routine">' + rt.routine.map(function (x) {
        return '<li><span class="routine__when">' + esc(x.when) + '</span><div class="routine__body"><strong>' + esc(x.title) + '</strong><p>' + esc(x.body) + '</p></div></li>';
      }).join('') + '</ol>' +
      '<div class="warn-box"><div class="warn-box__title">' + esc(rt.avoid.title) + '</div><p>' + esc(rt.avoid.body) + '</p></div>' +
      '<p class="quote">“' + esc(rt.closing) + '”</p>' +
      '<p class="fine">' + esc(rt.note) + '</p>';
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
    var inp = r.input, y = r.year2027, oh = r.ohaeng, dm = r.dayMaster, yong = oh.yongsin;
    var locked = !state.unlocked;
    var genderKo = inp.gender === 'male' ? '남성' : '여성';
    var title = inp.name === '당신' ? '2027 정미년,<br><em>나의 운</em>' : esc(inp.name) + '님의<br>2027 <em>정미년</em>';
    var lunarChip = inp.lunar
      ? '<span class="meta-chip">음력 ' + inp.lunar.y + '.' + PAD(inp.lunar.m) + '.' + PAD(inp.lunar.d) + (inp.lunar.leap ? ' (윤달)' : '') + ' → 양력 ' + inp.solarText + '</span>'
      : '';
    var dmMeta = E.constants.OHAENG_META[dm.oh];
    var pctText = function (k) { return oh.percents[k].toFixed(1) + '%'; };
    var summaryMain = y.summary.slice(0, y.summary.length - 1);
    var summaryTopic = y.summary[y.summary.length - 1];
    var rep = r.report;
    var html = '';

    // ── head
    html += '<div class="result-head">' +
      '<div class="result-head__top"><button type="button" class="back-link" data-edit><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>다시 입력</button><span class="badge-pill">2027 정밀 사주 리포트</span></div>' +
      '<p class="eyebrow">2027 丁未年 · 정미년</p>' +
      '<h2 class="result-title">' + title + '</h2>' +
      '<div class="meta-chips">' +
        '<span class="meta-chip">양력 ' + inp.solarText + '</span>' +
        lunarChip +
        '<span class="meta-chip">' + genderKo + '</span>' +
        '<span class="meta-chip">' + esc(inp.hourLabel) + '</span>' +
        '<span class="meta-chip">관심사 · ' + esc(inp.topicLabel) + '</span>' +
      '</div>' +
    '</div>';

    // ── FREE 1: 원국
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">四柱原局 · FREE</p><h3 class="block__title">사주 원국</h3></div><span class="block__aside">' + (inp.timeKnown ? '4기둥' : '3기둥 · 시간 모름') + '</span></div>' +
      renderPillars(r) +
      '<p class="pillar-legend"><b>일간</b>은 나를 뜻하는 기준이고, 각 글자 아래 <b>십신</b>은 일간과의 관계를 나타냅니다.' + (inp.timeKnown ? '' : ' 태어난 시간을 모르면 연·월·일 세 기둥만으로 계산합니다.') + '</p>' +
    '</section>';

    // ── FREE 2: 오행
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">五氣 BALANCE · FREE</p><h3 class="block__title">오행 밸런스</h3></div><span class="block__aside">합계 100%</span></div>' +
      '<div class="ohaeng-grid"><div class="radar">' + renderRadar(oh.percents) + '</div><div class="bars">' + renderBars(oh.percents) + '</div></div>' +
      '<div class="stat-chips">' +
        '<span class="stat-chip">일간<b>' + dm.han + dmMeta.han + ' ' + dm.ko + dm.oh + '</b></span>' +
        '<span class="stat-chip">사주 강약<b>' + oh.strength + '</b></span>' +
        '<span class="stat-chip">용신<b>' + yong.primary + '</b></span>' +
        '<span class="stat-chip">보조<b>' + yong.secondary + '</b></span>' +
      '</div>' +
      '<p class="ohaeng-line">가장 강한 기운은 <b>' + oh.strongest + ' ' + pctText(oh.strongest) + '</b>, 가장 약한 기운은 <b>' + oh.weakest + ' ' + pctText(oh.weakest) + '</b>. ' + esc(yong.reason) + '</p>' +
    '</section>';

    // ── FREE 3: 2027 총운
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">2027 丁未年 · FREE</p><h3 class="block__title">2027 정미년 총운</h3></div><span class="block__aside">' + esc(y.grade.label) + '</span></div>' +
      '<div class="score-card">' +
        '<div class="score-ring">' + renderScoreRing(y.score) + '<div class="score-ring__num">' + y.score + '<small>/ 100</small></div></div>' +
        '<div class="score-card__txt">' +
          '<div class="score-card__grade">' + esc(y.grade.label) + '<span>' + esc(y.grade.desc) + '</span></div>' +
          '<p class="score-card__desc">丁火 <b>' + y.stemGod + '</b> · 未土 <b>' + y.branchGod + '</b>이 들어온 해</p>' +
          '<p class="score-card__sub">일간 ' + dm.han + dmMeta.han + ' ' + dm.ko + dm.oh + ' · ' + oh.strength + ' · 용신 ' + yong.primary + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="keywords" aria-label="2027 핵심 키워드">' + y.keywords.map(function (k) { return '<span class="keyword">' + esc(k) + '</span>'; }).join('') + '</div>' +
      '<div class="summary">' + summaryMain.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>' +
      '<div class="dm-card">' +
        '<div class="dm-card__top"><span class="dm-card__han">' + dm.han + '</span><div><strong>' + esc(dm.title) + '</strong><span>일간 성향 · ' + dm.ko + dm.oh + '(' + dm.han + dmMeta.han + ') · ' + dm.yinYang + dm.oh + '</span></div></div>' +
        '<p>' + esc(dm.essence) + '</p>' +
        '<div class="stat-chips"><span class="stat-chip">강점<b>' + esc(dm.strengthWord) + '</b></span><span class="stat-chip">주의<b>' + esc(dm.caution) + '</b></span></div>' +
      '</div>' +
      '<div class="topic-note"><span class="topic-note__label">관심사 맞춤 노트 · ' + esc(inp.topicLabel) + '</span><p>' + esc(summaryTopic) + '</p></div>' +
    '</section>';

    // ── PREMIUM
    html += '<div class="premium-head" id="premium-head">' +
      '<div class="premium-head__row"><p class="eyebrow">FULL REPORT · 4 CHAPTERS</p>' +
        (locked ? '<span class="lock-badge" id="lock-badge">' + ICON_LOCK + ' 잠금 상태</span>' : '<span class="lock-badge" id="lock-badge">전체 열람 중</span>') +
      '</div>' +
      '<h3 class="section-title">정밀 리포트</h3>' +
      '<p class="premium-head__sub">' + esc(inp.topicLabel) + ' 궁금증에 맞춰 네 챕터를 정리했습니다. ' + (locked ? '2027년 오행별 흐름과 12개월 체크리스트는 오픈 특가 3,900원 가이드북 PDF에서도 정리해 볼 수 있습니다.' : '네 챕터와 12개월 캘린더가 모두 열려 있습니다.') + '</p>' +
    '</div>';

    html += '<div class="premium-list">' +
      reportCard('01', 'wealth', '2027 월별 재물·투자 타이밍', '재물이 트이는 달, 지갑을 닫을 달, 올해의 투자 스타일', renderWealthBody(rep.wealth), locked) +
      reportCard('02', 'career', '이직·사업 승부수 달', '이동의 창과 사업을 본격화할 달, 피해야 할 달', renderCareerBody(rep.career), locked) +
      reportCard('03', 'love', '연애·귀인·주의할 달', '인연이 밝아지는 달, 나의 귀인 띠와 성향', renderLoveBody(rep.love), locked) +
      reportCard('04', 'routine', '개운 루틴 & 행운 숫자·색상', '용신에 맞춘 아침·낮·밤 루틴과 행운 처방', renderRoutineBody(rep.routine), locked) +
    '</div>';

    html += '<footer class="footer">' +
      '<p class="footer__home"><a href="https://cashpickuplab.github.io/saju/">← 백안의 사주 홈</a></p>' +
      '<p class="footer__brand">백안의 사주 <span>· 2027 신년운세 리포트</span></p>' +
      '<p class="footer__disc">본 서비스는 전통 명리학 기반의 엔터테인먼트·참고용 콘텐츠입니다. 의료·법률·투자 등 전문적 판단을 대신하지 않습니다.</p>' +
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
  function closeSheet() {
    $('#sheet-backdrop').hidden = true;
  }
  function onSheetPay(e) {
    closeSheet();
    showToast('오픈 특가 3,900원 결제 페이지로 이동합니다.');
    if (!(e && e.target && e.target.closest && e.target.closest('a[href]'))) {
      window.open(PRODUCT_URL, '_blank', 'noopener');
    }
  }

  // ─────────────────────────── form submit ───────────────────────────
  function handleSubmit(e) {
    e.preventDefault();
    clearFormError();
    if (!state.gender) return showFormError('성별을 선택해 주세요.');
    var profile = collectProfile();
    if (profile.cal === 'lunar') {
      var info = E.lunarMonthInfo(profile.y, profile.m, profile.leap);
      if (!info.ok) return showFormError(info.error);
    }
    var result;
    try {
      result = E.computeSaju({
        name: profile.name, gender: profile.gender, calendar: profile.cal,
        year: profile.y, month: profile.m, day: profile.d, leap: profile.leap,
        hourBranch: profile.hourBranch, topic: profile.topic
      });
    } catch (err) {
      return showFormError(err.message || '입력값을 확인해 주세요.');
    }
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

    $$('#gender-seg .seg__btn').forEach(function (b) {
      b.addEventListener('click', function () { state.gender = b.dataset.gender; clearFormError(); syncFormUI(); });
    });
    $$('#cal-seg .seg__btn').forEach(function (b) {
      b.addEventListener('click', function () {
        if (state.cal === b.dataset.cal) return;
        state.cal = b.dataset.cal;
        if (state.cal === 'solar') state.leap = false;
        clearFormError();
        syncFormUI();
      });
    });
    $('#leap-toggle').addEventListener('click', function () {
      if (this.disabled) return;
      state.leap = !state.leap;
      syncFormUI();
    });
    $('#year-select').addEventListener('change', function () { state.leap = false; clearFormError(); syncFormUI(); });
    $('#month-select').addEventListener('change', function () { clearFormError(); updateDays(); updateHint(); });
    $('#day-select').addEventListener('change', updateHint);
    $$('#topic-grid .topic-card').forEach(function (c) {
      c.addEventListener('click', function () { state.topic = c.dataset.topic; syncFormUI(); });
    });
    $('#saju-form').addEventListener('submit', handleSubmit);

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
    buildSelectOptions();
    syncFormUI();
    bindEvents();

    // 유료 리포트 잠금은 항상 유지 (테스트용 잠금 해제 경로 없음)
    state.unlocked = false;

    // restore saved profile → straight to result
    var saved = safeStorage(function () { return JSON.parse(localStorage.getItem(LS_KEY) || 'null'); }, null);
    if (saved && saved.y && saved.m && saved.d && saved.gender) {
      fillForm(saved);
      try {
        var res = E.computeSaju({
          name: saved.name || '', gender: saved.gender, calendar: saved.cal === 'lunar' ? 'lunar' : 'solar',
          year: saved.y, month: saved.m, day: saved.d, leap: !!saved.leap,
          hourBranch: typeof saved.hourBranch === 'number' ? saved.hourBranch : -1,
          topic: saved.topic || 'total'
        });
        state.profile = saved;
        state.profile.leap = state.leap;
        state.result = res;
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
