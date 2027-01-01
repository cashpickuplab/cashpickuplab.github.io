/* 2027 정미년 내 띠 월별 운세·이직·조심할 달 캘린더 — app.js */
(function () {
  'use strict';
  var E = window.SajuEngine;
  var C = window.CalendarCore;
  var PRODUCT_URL = 'https://www.latpeed.com/products/43dIh';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var BR = E.constants.BRANCHES;

  var state = { view: 'landing', cal: 'solar', leap: false, gender: 'female', result: null, calendar: null };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function bLabel(i) { return BR[i].animal + ' ' + BR[i].han; }

  // ── views ────────────────────────────────────────────────
  function showView(name) {
    state.view = name;
    ['landing', 'form', 'loading', 'result'].forEach(function (v) {
      var el = document.getElementById('view-' + v);
      if (el) el.hidden = (v !== name);
    });
    window.scrollTo(0, 0);
    updateCta();
  }
  function isLockedResult() { return state.view === 'result'; }

  var paywallObserver = null;
  function payBarAnchor() { return document.querySelector('#result-content .report-card.is-locked') || $('#premium-head'); }
  function updatePayBar() {
    var bottom = $('#bottom-cta');
    if (!bottom) return;
    if (!isLockedResult()) { bottom.hidden = true; bottom.classList.remove('is-visible'); return; }
    bottom.hidden = false;
    var anchor = payBarAnchor();
    var show = false;
    if (anchor) show = anchor.getBoundingClientRect().top < window.innerHeight * 0.9;
    bottom.classList.toggle('is-visible', show);
    bottom.setAttribute('aria-hidden', show ? 'false' : 'true');
  }
  function watchPaywall() {
    if (paywallObserver) { paywallObserver.disconnect(); paywallObserver = null; }
    var anchor = payBarAnchor();
    if (!anchor || typeof IntersectionObserver === 'undefined') return;
    paywallObserver = new IntersectionObserver(function () { updatePayBar(); }, { root: null, rootMargin: '0px 0px -80px 0px', threshold: 0 });
    paywallObserver.observe(anchor);
  }
  function updateCta() {
    var locked = isLockedResult();
    document.body.classList.toggle('has-bottom-cta', locked);
    if (locked) watchPaywall(); else if (paywallObserver) { paywallObserver.disconnect(); paywallObserver = null; }
    updatePayBar();
    updateTopCta();
  }
  function updateTopCta() {
    var bottom = $('#bottom-cta');
    var showTop = isLockedResult() && !!(bottom && bottom.classList.contains('is-visible'));
    var top = $('#top-cta');
    if (top) top.hidden = !showTop;
  }
  window.addEventListener('scroll', function () { updatePayBar(); updateTopCta(); }, { passive: true });
  window.addEventListener('resize', updatePayBar, { passive: true });

  var toastTimer = null;
  function showToast(msg) {
    var t = $('#toast'); t.textContent = msg; t.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }

  // ── form ────────────────────────────────────────────────
  function buildSelects() {
    var ySel = $('#sel-year'), mSel = $('#sel-month'), dSel = $('#sel-day');
    var html = '';
    for (var y = 2026; y >= 1940; y--) html += '<option value="' + y + '">' + y + '년</option>';
    ySel.innerHTML = html; ySel.value = '1993';
    html = '';
    for (var m = 1; m <= 12; m++) html += '<option value="' + m + '">' + m + '월</option>';
    mSel.innerHTML = html; mSel.value = '10';
    updateDays(); dSel.value = '13';
  }
  function updateDays() {
    var y = parseInt($('#sel-year').value, 10), m = parseInt($('#sel-month').value, 10);
    var dSel = $('#sel-day');
    var prev = parseInt(dSel.value || '1', 10);
    var max = state.cal === 'lunar' ? 30 : new Date(y, m, 0).getDate();
    var html = '';
    for (var d = 1; d <= max; d++) html += '<option value="' + d + '">' + d + '일</option>';
    dSel.innerHTML = html;
    dSel.value = String(Math.min(prev, max));
  }

  // ── result rendering ───────────────────────────────────
  function reportCard(num, title, teaser, bodyHtml) {
    return '<article class="report-card is-locked" data-report="' + num + '">' +
      '<div class="report-card__head"><span class="num">' + num + '</span><h4>' + title + '</h4><span class="lock-pill">🔒 잠금</span></div>' +
      '<p class="teaser-line">' + teaser + '</p>' +
      '<div class="report-card__body" aria-hidden="true" inert>' + bodyHtml + '</div>' +
      '<button type="button" class="report-card__veil" data-open-paywall aria-label="' + title + ' 990원 리포트에서 보기">' +
      '<span class="lk"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>' +
      '<b>990원 리포트에서 보기</b><small>PDF 8쪽 · 바로 다운로드</small></button>' +
      '</article>';
  }

  function scoreBars(r) {
    return '<div class="score-bars">' +
      '<span class="sbar">재물 ' + r.wealth + '<i style="--w:' + r.wealth + '%"></i></span>' +
      '<span class="sbar">커리어 ' + r.career + '<i style="--w:' + r.career + '%"></i></span>' +
      '<span class="sbar">인연 ' + r.love + '<i style="--w:' + r.love + '%"></i></span>' +
      '</div>';
  }

  function renderResult(rep, cal) {
    var bY = (rep.sajuYear - 4) % 12; if (bY < 0) bY += 12;
    var bM = rep.pillars[1].branch;
    var y = rep.year2027;
    var best = cal.bestMonth, worst = cal.worstMonth;
    var bestCareer = cal.bestCareer, bestWealth = cal.bestWealth;
    var tone = y.score >= 70 ? 'good' : 'plain';
    var genderKo = rep.input.gender === 'male' ? '남성' : '여성';

    var headline = best.month + '월이 가장 트이는 달 — ' + best.keyword + '. ' + worst.month + '월은 지출·결정을 눌러야 하는 달.';

    var h = '';
    h += '<div class="result-head">' +
      '<div class="who">' + esc(rep.input.solarText) + ' · ' + (rep.input.calendar === 'lunar' ? '음력 ' : '양력 ') + '기준 · ' + genderKo + '</div>' +
      '<div class="animal">' + BR[bY].animal + '띠<em>' + BR[bY].han + '</em></div>' +
      '<span class="rel-badge ' + tone + '">2027 정미년 · ' + esc(y.grade.label) + '</span>' +
      '<p class="headline">' + esc(headline) + '</p>' +
      '</div>';

    h += '<div class="duo">' +
      '<div class="box keep"><small>가장 트이는 달</small><b>' + best.month + '월 ' + best.pillar + ' · ' + best.overall + '점 · ' + best.careerTag + '</b></div>' +
      '<div class="box leak"><small>가장 조심할 달</small><b>' + worst.month + '월 ' + worst.pillar + ' · ' + worst.overall + '점 · ' + worst.careerTag + '</b></div>' +
      '</div>';

    h += '<div class="score-row">' +
      '<div class="score-ring"><b>' + y.score + '</b><small>점</small></div>' +
      '<div class="score-txt"><b>2027 종합 운세 · ' + esc(y.grade.label) + '</b><small>' + esc(y.grade.desc) + ' — 일간 ' + rep.dayMaster.han + ' ' + rep.dayMaster.ko + ' · ' + esc(rep.dayMaster.title) + '</small></div>' +
      '</div>';

    h += '<div class="kw-row" aria-label="2027 키워드">' + y.keywords.map(function (k) { return '<span class="kw">' + esc(k) + '</span>'; }).join('') + '</div>';

    h += '<div class="mini-section"><h3>내 띠와 2027 정미년</h3><div class="oh-card">' +
      '<div class="dm">일간 <span>' + rep.dayMaster.han + ' ' + rep.dayMaster.ko + ' · ' + rep.dayMaster.oh + '</span> — ' + esc(rep.dayMaster.title) + '</div>' +
      '<p>' + esc(rep.year2027.summary[0]) + '</p>' +
      '<div class="pos-row">' +
      '<span class="pos-pill on">띠 ' + bLabel(bY) + '</span>' +
      '<span class="pos-pill">태어난 달 ' + BR[bM].animal + ' ' + BR[bM].han + '달</span>' +
      '<span class="pos-pill">' + esc(y.stemHan + ' ' + y.stemGod + ' · ' + y.branchHan + ' ' + y.branchGod) + '</span>' +
      '</div>' +
      '<p style="margin-top:8px">오행은 <b style="color:var(--gold-2)">' + rep.ohaeng.strongest + '(' + rep.ohaeng.percents[rep.ohaeng.strongest] + '%)</b>가 가장 강하고 <b style="color:var(--gold-2)">' + rep.ohaeng.weakest + '(' + rep.ohaeng.percents[rep.ohaeng.weakest] + '%)</b>가 가장 약합니다. 올해는 <b style="color:var(--gold-2)">' + rep.ohaeng.yongsin.primary + ' 기운</b>을 보충할 때 흐름이 부드러워집니다.</p>' +
      '</div></div>';

    h += '<div class="mini-section"><h3>감질맛 미리보기</h3><div class="teaser">' +
      '<div class="row"><span>🚀 이직·도전에 좋은 달</span><b>' + bestCareer.month + '월 · ' + bestCareer.pillar + '</b></div>' +
      '<div class="row"><span>💰 재물이 트이는 달</span><b>' + bestWealth.month + '월 · ' + bestWealth.pillar + '</b></div>' +
      '<div class="row"><span>⚠️ 가장 조심할 달</span><b class="red">' + worst.month + '월 (' + worst.pillar + ')</b></div>' +
      '<p style="margin:10px 0 0;font-size:13px;color:var(--ink)">' + bestCareer.month + '월 ' + bestCareer.pillar + '월 — 커리어 ' + bestCareer.career + '점 · ' + bestCareer.line + '.</p>' +
      '<p class="blur-line" style="margin:8px 0 0">' + cal.careerTop3[1].month + '월 ' + cal.careerTop3[1].pillar + '월 — ' + cal.careerTop3[1].line + '. 세 번째 달과 조심할 달 대비표는 아래 전체 리포트에 정리했습니다.</p>' +
      '</div></div>';

    h += '<div id="premium-head"><h2>전체 리포트 · 4개 챕터</h2><p>무료 결과는 큰 흐름까지입니다.<br>12개월 달력과 이직·계약 승부수 달, 조심할 달 대비표는 990원 리포트(PDF 8쪽)에 담았습니다.</p></div>';

    // ch1 — 12개월 캘린더
    var ch1 = '<h5>2027 정미년 12개월 월별 운세</h5><div class="cal-list">';
    cal.rows.forEach(function (r) {
      var cls = '';
      if (r.month === best.month) cls = ' hot';
      else if (r.month === worst.month) cls = ' risk';
      ch1 += '<div class="cal-item' + cls + '">' +
        '<div class="cal-item__top"><b>' + r.month + '월 · ' + r.pillar + '</b><span class="cal-item__meta">종합 ' + r.overall + ' · ' + r.keyword + ' · ' + r.range + '</span></div>' +
        scoreBars(r) +
        '<p>' + r.line + ' · 월간 ' + r.stemGod + ' / 월지 ' + r.branchGod + (r.relNote ? ' · ' + r.relNote : '') + '</p>' +
        '</div>';
    });
    ch1 += '</div>';
    h += reportCard('01', '2027 12개월 월별 운세 캘린더', '1월부터 12월까지 — 재물·커리어·인연 점수와 달별 키워드', ch1);

    // ch2 — 이직·이사·계약 승부수 달
    var cw = rep.report.career;
    var ch2 = '<h5>' + esc(cw.headline) + '</h5><p>' + esc(cw.lead) + '</p>' +
      '<h5>면접·이직 서류 — 이 달에</h5><ul>' +
      cw.move.map(function (m) { return '<li>' + m.month + '월 (' + cal.rows[m.month - 1].pillar + ') — 커리어 ' + m.score + '점 · ' + esc(m.reason) + '</li>'; }).join('') + '</ul>' +
      '<h5>사업·부업 승부수 — 이 달에</h5><ul>' +
      cw.biz.map(function (m) { return '<li>' + m.month + '월 (' + cal.rows[m.month - 1].pillar + ') — ' + m.score + '점 · ' + esc(m.reason) + '</li>'; }).join('') + '</ul>' +
      '<h5>피해야 할 달</h5><ul><li>' + cw.caution.month + '월 (' + cal.rows[cw.caution.month - 1].pillar + ') — ' + cw.caution.score + '점 · ' + esc(cw.caution.reason) + ' — 충동적인 사직·계약 변경은 피하세요.</li></ul>' +
      '<h5>올해의 무기 — ' + esc(cw.weapon.title) + '</h5><p>' + esc(cw.weapon.body) + '</p>' +
      '<h5>잘 맞는 분야</h5><p>' + esc(cw.field.element) + ' 기운 — ' + esc(cw.field.text) + ' · 방향 ' + esc(cw.field.direction) + '</p>' +
      '<p>' + esc(cw.tip) + '</p>';
    h += reportCard('02', '이직 · 이사 · 계약 승부수 달', '면접·제안에 좋은 달과 피할 달 — 커리어 12개월 흐름', ch2);

    // ch3 — 조심할 달 대비표
    var wl = rep.report.wealth, lv = rep.report.love;
    var ch3 = '<h5>종합 조심할 달 셋</h5><ul>' +
      cal.overallLow3.map(function (r) {
        return '<li><b>' + r.month + '월 (' + r.pillar + ')</b> — 종합 ' + r.overall + '점 · ' + r.keyword + ' · ' + r.line + (r.relNote ? ' · ' + r.relNote : '') + '</li>';
      }).join('') + '</ul>' +
      '<h5>재물 — 지갑을 닫을 달</h5><ul>' +
      wl.caution.map(function (m) { return '<li>' + m.month + '월 (' + cal.rows[m.month - 1].pillar + ') — 재물 ' + m.score + '점 · ' + esc(m.reason) + '</li>'; }).join('') + '</ul>' +
      '<h5>인연 — 말을 아낄 달</h5><ul>' +
      lv.caution.map(function (m) { return '<li>' + m.month + '월 (' + cal.rows[m.month - 1].pillar + ') — 인연 ' + m.score + '점 · ' + esc(m.reason) + '</li>'; }).join('') + '</ul>' +
      '<h5>조심할 달 체크리스트</h5><ul>' +
      cal.overallLow3.map(function (r) {
        return '<li>' + r.month + '월 — 돈: ' + r.moneyAction + ' · 일: ' + r.action + ' · 인연: ' + r.loveAction + '</li>';
      }).join('') + '</ul>' +
      '<p>조심할 달은 나쁜 달이 아니라 <b>속도를 줄여야 하는 달</b>입니다. 큰 계약·큰 지출·큰 결정은 하루 두고, 현금을 남겨 두면 흐름이 흔들리지 않습니다.</p>';
    h += reportCard('03', '조심할 달 대비표', '종합·재물·인연 기준 조심할 달과 12개월 대비 체크리스트', ch3);

    // ch4 — 월별 행동 캘린더 + 개운 루틴
    var rt = rep.report.routine;
    var ch4 = '<h5>2027 월별 행동 캘린더</h5><ul>' +
      cal.rows.map(function (r) {
        return '<li><b>' + r.month + '월 (' + r.pillar + ')</b> — ' + r.action + ' / 돈: ' + r.moneyAction + ' / 인연: ' + r.loveAction + '</li>';
      }).join('') + '</ul>' +
      '<h5>행운의 처방</h5><ul>' +
      '<li>색: ' + rt.colors.map(function (c) { return c.name; }).join(' · ') + '</li>' +
      '<li>숫자: ' + rt.numbers.join(' · ') + ' · 방향: ' + rt.direction + '</li>' +
      '<li>아이템: ' + rt.item + '</li></ul>' +
      '<h5>아침 · 낮 · 밤 루틴</h5><ul>' +
      rt.routine.map(function (r) { return '<li>' + r.when + ' · ' + r.title + ' — ' + r.body + '</li>'; }).join('') + '</ul>' +
      '<p>' + rt.avoid.title + ' — ' + rt.avoid.body + '</p><p>' + rt.closing + '</p>';
    h += reportCard('04', '2027 월별 행동 캘린더 · 개운 루틴', '12개월 한 줄 실천과 행운 숫자·색·방향, 아침·낮·밤 루틴', ch4);

    h += '<p class="disclaimer" style="margin-top:26px">※ 이 결과는 전통 명리학 기반의 오락·참고용 콘텐츠이며, 의료·법률·투자·재무 등 전문적 판단을 대신하지 않습니다. 중요한 결정은 전문가와 상의하세요.<br>입력하신 정보는 브라우저에서만 계산되며 서버로 전송·저장되지 않습니다.</p>';

    $('#result-content').innerHTML = h;
    $('#sheet-pay').href = PRODUCT_URL;
    showView('result');
  }

  function submit() {
    var y = parseInt($('#sel-year').value, 10), m = parseInt($('#sel-month').value, 10), d = parseInt($('#sel-day').value, 10);
    showView('loading');
    setTimeout(function () {
      try {
        var rep = E.computeSaju({ year: y, month: m, day: d, hourBranch: -1, gender: state.gender, calendar: state.cal, leap: state.leap, topic: 'total' });
        var cal = C.buildCalendar(rep);
        state.result = rep; state.calendar = cal;
        renderResult(rep, cal);
      } catch (err) {
        showView('form');
        showToast(err && err.message ? err.message : '계산 중 문제가 생겼습니다. 다시 시도해 주세요.');
      }
    }, 420);
  }

  // ── sheet ────────────────────────────────────────────────
  function openSheet() { $('#sheet-backdrop').hidden = false; }
  function closeSheet() { $('#sheet-backdrop').hidden = true; }

  // ── wiring ───────────────────────────────────────────────
  buildSelects();
  $('#start-btn').addEventListener('click', function () { showView('form'); });
  $('#form-back').addEventListener('click', function () { showView('landing'); });
  $('#submit-btn').addEventListener('click', submit);
  $('#sel-year').addEventListener('change', updateDays);
  $('#sel-month').addEventListener('change', updateDays);
  $$('.cal-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      $$('.cal-btn').forEach(function (b) { b.classList.remove('on'); });
      btn.classList.add('on');
      state.cal = btn.dataset.cal;
      state.leap = false;
      $('#chk-leap').checked = false;
      $('#leap-row').hidden = (state.cal !== 'lunar');
      updateDays();
    });
  });
  $$('.gender-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      $$('.gender-btn').forEach(function (b) { b.classList.remove('on'); });
      btn.classList.add('on');
      state.gender = btn.dataset.gender;
    });
  });
  $('#chk-leap').addEventListener('change', function () { state.leap = this.checked; });
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-open-paywall]') : null;
    if (t) { e.preventDefault(); openSheet(); }
  });
  $('#sheet-close').addEventListener('click', closeSheet);
  $('#sheet-backdrop').addEventListener('click', function (e) { if (e.target === this) closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
})();
