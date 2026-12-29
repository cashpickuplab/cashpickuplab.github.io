/* 2027 연봉 실수령액·N잡 세금·건보료 1분 시뮬레이터 — app.js (UI state, rendering, paywall) */
(function () {
  'use strict';

  var E = window.SalaryEngine;
  var LS_KEY = 'salary2027.profile.v1';
  var PRODUCT_URL = 'https://www.latpeed.com/products/czmTk'; // 래피드 8호 「2027 연봉 실수령 · N잡 세금 가이드북」
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var won = E.formatWon;
  var comma = E.comma;
  function manWon(v) { return E.formatMan(v); }
  function pct(x, digits) {
    var d = digits === undefined ? 1 : digits;
    var f = Math.pow(10, d);
    return (Math.round(x * 100 * f) / f).toFixed(d) + '%';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeStorage(fn, fallback) { try { return fn(); } catch (e) { return fallback; } }

  var ICON_LOCK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  var ICON_LOCK_LG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

  // ─────────────────────────── 상태 ───────────────────────────
  var state = {
    view: 'landing',
    input: { salary: 45000000, meal: true, dependents: 1, children: 0, sideType: 'none', sideIncome: 0 },
    result: null,
    unlocked: false,
    timers: []
  };

  // ─────────────────────────── toast ───────────────────────────
  var toastTimer = null;
  function showToast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }

  // ─────────────────────────── 화면 전환 ───────────────────────────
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

  // ─────────────────────────── 폼 ───────────────────────────
  var salaryInput = $('#salary');
  var salarySlider = $('#salary-slider');
  var salaryChips = $('#salary-chips');
  var mealCheck = $('#meal');
  var depVal = $('#dep-val');
  var childVal = $('#child-val');
  var sideSeg = $('#side-seg');
  var sidePanel = $('#side-panel');
  var sideIncomeInput = $('#side-income');
  var sideIncomeLabel = $('#side-income-label');
  var sideHint = $('#side-hint');

  function manToWon(v) { return Math.round((Number(v) || 0) * 10000); }
  function wonToMan(v) { return Math.round((Number(v) || 0) / 10000); }

  function parseMan(value) {
    var digits = String(value || '').replace(/[^\d]/g, '');
    var n = parseInt(digits, 10);
    return isFinite(n) && n > 0 ? n : 0;
  }
  function formatInput(el) {
    var digits = el.value.replace(/[^\d]/g, '').slice(0, 7);
    el.value = digits ? comma(parseInt(digits, 10)) : '';
    return digits ? parseInt(digits, 10) : 0;
  }
  function setSliderFill() {
    if (!salarySlider) return;
    var min = Number(salarySlider.min), max = Number(salarySlider.max), v = Number(salarySlider.value);
    var p = max > min ? ((v - min) / (max - min)) * 100 : 0;
    salarySlider.style.setProperty('--fill', Math.max(0, Math.min(100, p)) + '%');
  }
  function syncChips(man) {
    $$('.chip', salaryChips).forEach(function (c) {
      c.classList.toggle('active', parseInt(c.dataset.val, 10) === man);
    });
  }
  function syncSalaryUI(man) {
    if (man >= Number(salarySlider.min) && man <= Number(salarySlider.max)) {
      salarySlider.value = String(man);
    }
    setSliderFill();
    syncChips(man);
  }
  function syncSideUI() {
    $$('.seg__btn', sideSeg).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.type === state.input.sideType));
    });
    var on = state.input.sideType !== 'none';
    sidePanel.hidden = !on;
    if (state.input.sideType === 'business') {
      sideIncomeLabel.textContent = '연간 사업소득 수입 (세전 · 3.3% 원천징수 전)';
      sideHint.textContent = '프리랜서·스마트스토어 등 사업소득은 필요경비 60%를 가정하고, 수입의 3.3%를 원천징수로 미리 낸 것으로 계산합니다. 연 소득금액이 2,000만 원을 넘으면 건강보험료가 추가로 부과됩니다.';
    } else if (state.input.sideType === 'other') {
      sideIncomeLabel.textContent = '연간 기타소득 수입 (세전 · 8.8% 원천징수 전)';
      sideHint.textContent = '강의·원고·자문료 등 기타소득은 필요경비 60%를 가정하고, 수입의 8.8%를 원천징수로 미리 낸 것으로 계산합니다. 연 소득금액이 2,000만 원을 넘으면 건강보험료가 추가로 부과됩니다.';
    }
  }
  function fillFormFromInput() {
    var inp = state.input;
    salaryInput.value = comma(wonToMan(inp.salary));
    salarySlider.value = String(Math.min(Math.max(wonToMan(inp.salary), Number(salarySlider.min)), Number(salarySlider.max)));
    setSliderFill();
    syncChips(wonToMan(inp.salary));
    mealCheck.checked = !!inp.meal;
    depVal.textContent = String(inp.dependents);
    childVal.textContent = String(inp.children);
    sideIncomeInput.value = inp.sideIncome > 0 ? comma(wonToMan(inp.sideIncome)) : '';
    syncSideUI();
  }
  function showFormError(msg) {
    var e = $('#form-error');
    e.textContent = msg;
    e.hidden = false;
    e.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function clearFormError() {
    $('#form-error').hidden = true;
    $('#salary-error').hidden = true;
    $('#block-salary').classList.remove('has-error');
  }

  // ─────────────────────────── 로딩 ───────────────────────────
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

    var marks = [30, 620, 1210, 1790, 2200];
    marks.forEach(function (ms, i) {
      state.timers.push(setTimeout(function () {
        steps.forEach(function (li, j) {
          if (j < i) { li.classList.add('is-done'); li.classList.remove('is-active'); }
          else if (j === i) { li.classList.add('is-active'); }
        });
        if (i >= steps.length) steps.forEach(function (li) { li.classList.add('is-done'); li.classList.remove('is-active'); });
      }, ms));
    });
    state.timers.push(setTimeout(function () { done(); }, 2440));
  }

  // ─────────────────────────── 결과 렌더 ───────────────────────────
  function barRow(label, amount, share, tone) {
    var w = Math.max(2, Math.min(100, share * 100));
    return '<div class="bd-row">' +
      '<div class="bd-row__top"><span class="bd-row__label">' + label + '</span><span class="bd-row__val">' + won(amount) + '<em>' + pct(share, 1) + '</em></span></div>' +
      '<div class="bd-row__track"><span class="bd-row__fill' + (tone ? ' bd-row__fill--' + tone : '') + '" style="width:' + w.toFixed(1) + '%"></span></div>' +
    '</div>';
  }

  function monthCell(m) {
    return '<div class="month-cell">' +
      '<span class="month-cell__m">' + m.month + '월</span>' +
      '<b>' + (Math.round(m.net / 1000) / 10).toFixed(1) + '만</b>' +
      '<small>누적 ' + E.toMan(m.cumulative) + '만</small>' +
    '</div>';
  }

  function renderMonthlyBody(r) {
    var cal = r.report.calendar;
    return '<p class="rep-headline">매월 실수령은 약 ' + won(Math.round(r.salaryNetMonthly)) + '</p>' +
      '<p class="rep-lead">비과세 식대와 상여가 매월 일정하다고 가정한 캘린더입니다. 12개월 누적 ' + won(r.salaryNet) + '.</p>' +
      '<div class="month-grid">' + cal.map(monthCell).join('') + '</div>' +
      '<div class="rep-sub">성과급·상여 100만 원이면</div>' +
      '<div class="callout"><div class="callout__title">세후 약 ' + won(r.report.bonus.net) + ' <span>한계세율 ' + pct(r.report.bonus.marginalRate, 1) + '</span></div><p>현재 소득 구간의 한계세율(소득세+지방소득세)로 추정한 금액입니다. 상여는 지급 월의 4대보험 정산과 연말 근로소득세액공제 한도에 따라 차이가 날 수 있어요.</p></div>' +
      '<div class="rep-sub">비과세 식대 체크</div>' +
      '<ul class="bullet-list">' +
        '<li>' + (r.input.meal ? '<b>현재 적용 중</b> — 월 20만 원(연 ' + won(r.mealFree) + ')을 과세 대상에서 빼고 계산했습니다.' : '<b>현재 미적용</b> — 급여에 식대가 포함돼 있다면 월 20만 원 비과세를 받을 수 있는지 회사에 확인해 보세요.') + '</li>' +
        '<li><b>상여·성과급은 분할 지급보다 연초·연말 시점</b>을 확인하세요. 소득 구간이 바뀌는 해에는 다음 해로 넘기는 것만으로 세율이 달라질 수 있습니다.</li>' +
        '<li><b>연말정산 미리보기</b>에서 카드·의료비·연금 납입을 함께 확인하면 12월 전에 조정할 수 있습니다.</li>' +
      '</ul>';
  }

  function renderNegotiationBody(r) {
    var rev = r.report.reverseTable;
    var raises = r.report.raise;
    var sev = r.report.severance;
    var rows = rev.map(function (x) {
      var diff = x.gapFromNow;
      var diffTxt = diff === 0 ? '현재와 동일' : (diff > 0 ? '+' : '−') + E.comma(Math.abs(E.toMan(diff))) + '만';
      return '<tr><td>' + E.comma(E.toMan(x.targetMonthlyNet)) + '만 원</td><td>' + E.comma(E.toMan(x.requiredSalary)) + '만 원</td><td>' + diffTxt + '</td></tr>';
    }).join('');
    var raiseRows = raises.map(function (x) {
      return '<div class="raise-row">' +
        '<span class="raise-row__rate">+' + Math.round(x.rate * 100) + '%</span>' +
        '<div class="raise-row__main"><b>연봉 ' + E.comma(E.toMan(x.newSalary)) + '만 → 월 실수령 ' + won(Math.round(x.newMonthlyNet)) + '</b>' +
        '<small>월 +' + won(Math.round(x.monthlyDelta)) + ' · 연 +' + won(Math.round(x.annualDelta)) + '</small></div>' +
      '</div>';
    }).join('');
    var sevRows = sev.map(function (x) {
      return '<tr><td>' + x.years + '년 근속</td><td>' + won(x.amount) + '</td></tr>';
    }).join('');
    return '<p class="rep-headline">목표 월 실수령이 정해지면 필요한 연봉이 바로 보입니다</p>' +
      '<p class="rep-lead">같은 조건(비과세 식대·부양가족·자녀 수 유지)에서 월 실수령 기준으로 역산한 표입니다.</p>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>목표 월 실수령</th><th>필요 세전 연봉</th><th>현재 연봉과 차이</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="rep-sub">연봉 인상률 시나리오</div>' +
      '<div class="raise-list">' + raiseRows + '</div>' +
      '<div class="rep-sub">이직·퇴사 때 함께 챙길 돈</div>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>근속 기간</th><th>예상 퇴직금 (참고)</th></tr></thead><tbody>' + sevRows + '</tbody></table></div>' +
      '<div class="callout"><div class="callout__title">연차 5일 남았다면 <span>' + won(r.report.leavePay5) + '</span></div><p>통상임금 1일 = 월 급여 ÷ 209 × 8시간으로 계산한 참고치입니다. 퇴직금은 최근 3개월 평균임금·상여·연차수당 반영 여부에 따라 달라지니 회사 규정과 고용노동부 계산기로 확인하세요.</p></div>' +
      '<ul class="bullet-list">' +
        '<li><b>연봉협상 순서</b> — ① 올해 실수령 확인 → ② 목표 월 실수령 정하기 → ③ 역산표로 필요 연봉 확인 → ④ 인상률 시나리오로 협상 범위 정하기.</li>' +
        '<li><b>이직 시 주의</b> — 퇴직금은 1년 이상 근속분에서 발생하고, 연차수당·미사용 휴가는 정산 기준을 확인하세요.</li>' +
        '<li><b>연봉 인상과 4대보험</b> — 인상분은 국민연금 기준소득월액 상한(659만 원)·건강보험 상한선 안에서 비례 공제되므로 실수령 인상률이 세전 인상률보다 조금 낮습니다.</li>' +
      '</ul>';
  }

  function renderNjobBody(r) {
    var s = r.report.side;
    if (s.exists) {
      var addTxt = s.additionalTax >= 0 ? '추가 납부' : '환급 예정';
      var addAmt = Math.abs(Math.round(s.additionalTax));
      var usePct = Math.min(100, s.thresholdUse * 100);
      var healthLine = s.health.annual > 0
        ? '보수 외 소득 기준을 ' + E.comma(Math.round(s.health.excess / 10000)) + '만 원 초과 → 월 ' + won(s.health.monthly) + ' (연 ' + won(s.health.annual) + ')'
        : '소득금액 ' + won(s.net) + '으로 기준(2,000만 원)의 ' + pct(s.thresholdUse, 0) + ' — 기준까지 ' + E.comma(E.toMan(s.thresholdLeft)) + '만 원 남았습니다.';
      return '<p class="rep-headline">' + esc(s.typeLabel) + ' ' + won(s.gross) + ' 기준</p>' +
        '<p class="rep-lead">필요경비 60% 가정 · 원천징수 ' + won(s.withheld) + '을 미리 낸 것으로 보고, 직장 소득과 합산해 5월 종합소득세를 계산했습니다.</p>' +
        '<div class="summary-list">' +
          '<div class="summary-row"><span>N잡 수입 (세전)</span><b>' + won(s.gross) + '</b></div>' +
          '<div class="summary-row"><span>필요경비 (60% 가정)</span><b>−' + won(s.expense) + '</b></div>' +
          '<div class="summary-row"><span>N잡 소득금액</span><b>' + won(s.net) + '</b></div>' +
          '<div class="summary-row"><span>미리 낸 원천징수</span><b>' + won(s.withheld) + '</b></div>' +
          '<div class="summary-row summary-row--strong"><span>5월 종합소득세 ' + addTxt + '</span><b>' + won(addAmt) + '</b></div>' +
          '<div class="summary-row"><span>N잡 소득 최종 세부담 (지방세 포함)</span><b>' + won(s.finalTax) + ' · 실효 ' + pct(s.effectiveRate, 1) + '</b></div>' +
        '</div>' +
        '<div class="rep-sub">원천징수 유형 비교 (같은 수입 기준)</div>' +
        '<div class="table-wrap"><table class="tool-table"><thead><tr><th>유형</th><th>원천징수</th><th>5월 정산</th></tr></thead><tbody>' +
          '<tr><td>사업소득 3.3%</td><td>' + won(s.compare.businessWithholding) + '</td><td>최종 부담은 동일</td></tr>' +
          '<tr><td>기타소득 8.8%</td><td>' + won(s.compare.otherWithholding) + '</td><td>최종 부담은 동일</td></tr>' +
        '</tbody></table></div>' +
        '<p class="rep-note">원천징수는 "미리 낸 세금"이라, 많이 뗀 기타소득은 5월에 환급되고 적게 뗀 사업소득은 추가 납부로 돌아옵니다. 최종 세부담은 합산 과세로 같아집니다.</p>' +
        '<div class="rep-sub">건강보험료 추가 부담 (보수 외 소득)</div>' +
        '<div class="meter" role="img" aria-label="보수 외 소득 기준 사용률 ' + pct(s.thresholdUse, 0) + '"><span style="width:' + Math.max(2, usePct).toFixed(0) + '%"></span></div>' +
        '<p class="rep-note">' + healthLine + '</p>' +
        renderTimeline(r) + renderSideTips(s);
    }
    return '<p class="rep-headline">N잡이 있다면 세금과 건보료가 이렇게 달라집니다</p>' +
      '<p class="rep-lead">입력 화면에서 N잡 유형과 수입을 넣으면 내 소득 기준으로 다시 계산해 드립니다. 아래는 N잡이 있을 때 확인해야 할 3가지예요.</p>' +
      '<ul class="bullet-list">' +
        '<li><b>5월 종합소득세</b> — 직장 근로소득과 N잡 소득을 합산해 다음 해 5월에 확정신고합니다. 프리랜서는 3.3%, 강의·원고 등 기타소득은 8.8%를 미리 원천징수합니다.</li>' +
        '<li><b>건강보험료 추가 부과</b> — 직장가입자도 N잡 소득금액이 연 2,000만 원을 넘으면 초과분에 건강보험료(7.19%)와 장기요양보험료가 매달 추가됩니다.</li>' +
        '<li><b>필요경비·소득공제</b> — 적격증빙으로 필요경비를 챙기고, 노란우산공제·연금저축으로 과세표준을 낮출 수 있습니다.</li>' +
      '</ul>' +
      renderTimeline(r) +
      '<div class="callout"><div class="callout__title">N잡이 없다면 <span>지금이 점검 시기</span></div><p>연봉 인상·이직으로 소득 구간이 바뀌면 실수령액과 5월 정산 결과가 달라집니다. 위 "다시 입력"에서 N잡을 추가해 미리 계산해 보세요.</p></div>';
  }

  function renderTimeline(r) {
    return '<div class="rep-sub">5월 종합소득세 타임라인</div>' +
      '<div class="timeline">' + r.report.timeline.map(function (t) {
        return '<div class="timeline__row"><span class="timeline__when">' + esc(t.when) + '</span><div><b>' + esc(t.title) + '</b><p>' + esc(t.body) + '</p></div></div>';
      }).join('') + '</div>';
  }
  function renderSideTips(s) {
    return '<div class="rep-sub">N잡러 체크리스트</div>' +
      '<ul class="bullet-list">' + s.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
  }

  function renderSavingBody(r) {
    var sv = r.report.saving;
    var items = sv.items.map(function (it) {
      var amt = it.amount > 0 ? '<span class="saving-row__amt">' + won(it.amount) + '</span>' : '<span class="saving-row__amt saving-row__amt--muted">별도 계산</span>';
      return '<div class="saving-row"><div class="saving-row__main"><b>' + esc(it.title) + '</b><p>' + esc(it.detail) + '</p></div>' + amt + '</div>';
    }).join('');
    return '<p class="rep-headline">내 소득 기준 절세 여력은 최대 ' + won(sv.total) + '</p>' +
      '<p class="rep-lead">세액공제는 내야 할 세금에서 직접 빼 주는 항목이라, 소득 구간이 높을수록 체감 효과가 큽니다.</p>' +
      '<div class="saving-list">' + items + '</div>' +
      '<div class="callout"><div class="callout__title">지금 바로 점검할 3가지</div>' +
      '<p>① 연금저축·IRP 납입액 확인 — <b>연 900만 원</b> 한도, 세액공제율 ' + pct(sv.pensionRate, 1) + '<br>' +
      '② 월세 세액공제 — ' + (sv.rentEligible ? '대상입니다. 무주택 세대주·전입신고 요건과 계약서·이체 내역을 준비하세요.' : '총급여 8,000만 원 초과라 대상이 아닙니다.') + '<br>' +
      '③ 의료비·기부금·보장성보험 — 홈택스 「연말정산 미리보기」에서 빠진 항목이 없는지 확인하세요.</p></div>' +
      '<p class="rep-note">세액공제율과 한도는 2026년 귀속 기준이며, 실제 공제 가능 여부는 소득·요건·납입 증빙에 따라 달라집니다. 세무 상담이 필요하면 세무사·국세청 홈택스를 이용하세요.</p>';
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
    var locked = !state.unlocked;
    var inp = r.input;
    var html = '';

    // ── head
    var sideChip = inp.sideType === 'business' ? '사업소득 ' + E.comma(E.toMan(r.sideGross)) + '만'
      : inp.sideType === 'other' ? '기타소득 ' + E.comma(E.toMan(r.sideGross)) + '만' : 'N잡 없음';
    html += '<div class="result-head">' +
      '<div class="result-head__top"><button type="button" class="back-link" data-edit><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>다시 입력</button>' +
      '<span class="badge-pill">2027 기준</span></div>' +
      '<p class="eyebrow">2027 연봉 실수령 리포트</p>' +
      '<h2 class="result-title">연봉 <em>' + E.comma(E.toMan(inp.salary)) + '만 원</em></h2>' +
      '<div class="meta-chips">' +
        '<span class="meta-chip">' + (inp.meal ? '비과세 식대 ' + E.comma(E.toMan(r.mealFree)) + '만 포함' : '식대 비과세 미적용') + '</span>' +
        '<span class="meta-chip">부양가족 ' + inp.dependents + '명 · 자녀 ' + inp.children + '명</span>' +
        '<span class="meta-chip">' + sideChip + '</span>' +
      '</div>' +
    '</div>';

    // ── FREE 1: 실수령액
    var keepRate = inp.salary > 0 ? r.salaryNet / inp.salary : 0;
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">TAKE-HOME PAY · FREE</p><h3 class="block__title">2027년 예상 실수령액</h3></div><span class="block__aside">실수령률 ' + pct(keepRate, 1) + '</span></div>' +
      '<div class="net-card">' +
        '<div class="net-card__label">연 실수령액</div>' +
        '<div class="net-card__num">' + comma(Math.round(r.salaryNet)) + '<span>원</span></div>' +
        '<div class="net-card__month">매달 약 <b>' + won(Math.round(r.salaryNetMonthly)) + '</b></div>' +
        '<div class="net-card__bar"><span style="width:' + Math.max(2, Math.min(100, keepRate * 100)).toFixed(1) + '%"></span></div>' +
        '<div class="net-card__row"><span>세전 연봉</span><b>' + won(inp.salary) + '</b></div>' +
        '<div class="net-card__row"><span>총 공제 (소득세 + 4대보험)</span><b>−' + won(Math.round(inp.salary - r.salaryNet)) + '</b></div>' +
        '<div class="net-card__row"><span>실효세율 (세금 + 4대보험)</span><b>' + pct(r.effectiveRate, 1) + '</b></div>' +
      '</div>' +
      '<div class="stat-chips">' +
        '<span class="stat-chip">소득세 + 지방세<b>' + won(r.salaryTax) + '</b></span>' +
        '<span class="stat-chip">4대보험<b>' + won(r.ins.total) + '</b></span>' +
        '<span class="stat-chip">월 공제 합계<b>' + won(Math.round((inp.salary - r.salaryNet) / 12)) + '</b></span>' +
      '</div>' +
      (r.report.side.exists
        ? '<div class="combined-card"><span class="combined-card__tag">N잡 반영 합산 실수령</span><div class="combined-card__num">월 <b>' + won(Math.round(r.combinedNetMonthly)) + '</b></div><p>연 ' + won(Math.round(r.combinedNet)) + ' · N잡 수입 ' + won(r.sideGross) + ' − 원천징수 ' + won(r.withheldSide) + (r.sideAdditionalTax >= 0 ? ' − 5월 추가세금 ' : ' + 5월 환급 ') + won(Math.abs(Math.round(r.sideAdditionalTax))) + ' − 건보 추가 ' + won(r.sideHealth.annual) + '</p></div>'
        : '') +
    '</section>';

    // ── FREE 2: 공제 내역
    var maxItem = Math.max(r.determinedSalary, r.localSalary, r.ins.pension, r.ins.health, r.ins.ltc, r.ins.employment, 1);
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">DEDUCTIONS · FREE</p><h3 class="block__title">공제 내역 6줄</h3></div><span class="block__aside">세전 대비 비율</span></div>' +
      '<div class="bd-list">' +
        barRow('소득세', r.determinedSalary, r.determinedSalary / maxItem, 'tax') +
        barRow('지방소득세', r.localSalary, r.localSalary / maxItem, 'tax') +
        barRow('국민연금 (5.0%)', r.ins.pension, r.ins.pension / maxItem, 'ins') +
        barRow('건강보험 (3.595%)', r.ins.health, r.ins.health / maxItem, 'ins') +
        barRow('장기요양', r.ins.ltc, r.ins.ltc / maxItem, 'ins') +
        barRow('고용보험 (0.9%)', r.ins.employment, r.ins.employment / maxItem, 'ins') +
      '</div>' +
      '<p class="rep-note">막대 길이는 공제 항목 중 가장 큰 금액을 기준으로 한 비율입니다. 2027년 국민연금은 10%(근로자 5.0%), 건강보험은 2026년 요율 7.19%(근로자 3.595%)를 잠정 적용했습니다.</p>' +
    '</section>';

    // ── FREE 3: 월 급여명세서
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">MONTHLY PAYCHECK · FREE</p><h3 class="block__title">월 급여명세서 미리보기</h3></div><span class="block__aside">매월 기준</span></div>' +
      '<div class="paycheck">' +
        '<div class="paycheck__row"><span>세전 월급</span><b>' + won(Math.round(inp.salary / 12)) + '</b></div>' +
        '<div class="paycheck__sub">국민연금 <span>−' + won(r.ins.monthly.pension) + '</span></div>' +
        '<div class="paycheck__sub">건강보험 <span>−' + won(r.ins.monthly.health) + '</span></div>' +
        '<div class="paycheck__sub">장기요양 <span>−' + won(r.ins.monthly.ltc) + '</span></div>' +
        '<div class="paycheck__sub">고용보험 <span>−' + won(r.ins.monthly.employment) + '</span></div>' +
        '<div class="paycheck__sub">소득세 <span>−' + won(Math.round(r.determinedSalary / 12)) + '</span></div>' +
        '<div class="paycheck__sub">지방소득세 <span>−' + won(Math.round(r.localSalary / 12)) + '</span></div>' +
        '<div class="paycheck__row paycheck__row--total"><span>실수령액</span><b>' + won(Math.round(r.salaryNetMonthly)) + '</b></div>' +
      '</div>' +
    '</section>';

    // ── FREE 4: N잡
    var s = r.report.side;
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">SIDE JOB · FREE</p><h3 class="block__title">N잡 세금·건보료</h3></div><span class="block__aside">' + (s.exists ? (s.additionalTax >= 0 ? '5월 추가납부' : '5월 환급') : 'N잡 없음') + '</span></div>';
    if (s.exists) {
      html += '<div class="njob-grid">' +
        '<div class="njob-card"><span class="njob-card__tag">5월 종합소득세 ' + (s.additionalTax >= 0 ? '추가납부' : '환급') + '</span><b>' + won(Math.abs(Math.round(s.additionalTax))) + '</b><small>원천징수 ' + won(s.withheld) + ' 별도 기납부</small></div>' +
        '<div class="njob-card"><span class="njob-card__tag">건강보험료 추가 (연)</span><b>' + won(s.health.annual) + '</b><small>' + (s.health.annual > 0 ? '월 ' + won(s.health.monthly) + ' · 보수 외 2,000만 초과' : '소득금액 2,000만 원 이하') + '</small></div>' +
      '</div>' +
      '<p class="rep-note">N잡 소득금액 ' + won(s.net) + ' (수입의 40% 가정) · 기준 2,000만 원의 ' + pct(s.thresholdUse, 0) + ' 사용.</p>';
    } else {
      html += '<p class="njob-none">N잡 소득이 없어 5월 합산 정산과 건보료 추가 부담이 <b>0원</b>으로 계산됐습니다. 프리랜서·강의·스마트스토어 등 부수입이 있다면 입력 화면에서 유형과 수입을 넣어 다시 계산해 보세요.</p>' +
        '<button type="button" class="btn btn-ghost btn--block" data-edit>N잡 넣어 다시 계산하기</button>';
    }
    html += '</section>';

    // ── PREMIUM
    html += '<div class="premium-head" id="premium-head">' +
      '<div class="premium-head__row"><p class="eyebrow">FULL REPORT · 4 CHAPTERS</p>' +
        '<span class="lock-badge" id="lock-badge">' + ICON_LOCK + ' 잠금 상태</span></div>' +
      '<h3 class="section-title">연봉 실수령 리포트</h3>' +
      '<p class="premium-head__sub">아래 4챕터는 입력값으로 계산한 맞춤 분석입니다. 결제 후 받는 PDF 가이드북(8쪽)에는 누구나 자기 숫자로 다시 계산할 수 있는 요율표·역산표·절세표를 담았습니다.</p>' +
    '</div>';

    html += '<div class="premium-list">' +
      reportCard('01', 'monthly', '월별 실수령 캘린더', '12개월 실수령·누적액, 성과급 세후, 비과세 식대', renderMonthlyBody(r), locked) +
      reportCard('02', 'negotiation', '2027 연봉협상 카드', '목표 월 실수령별 필요 연봉 역산표, 인상률 시나리오, 퇴직금', renderNegotiationBody(r), locked) +
      reportCard('03', 'njob', 'N잡 세금 정산', '3.3% vs 8.8% 비교, 5월 종합소득세 타임라인, 건보료 추가 기준', renderNjobBody(r), locked) +
      reportCard('04', 'saving', '절세 체크리스트', '연금저축·IRP, 월세, 자녀세액공제 등 내 소득 기준 절세 여력', renderSavingBody(r), locked) +
    '</div>';

    html += '<footer class="footer">' +
      '<p class="footer__brand">월급줍줍 랩 <span>· 2027 연봉 실수령 리포트</span></p>' +
      '<p class="footer__disc">본 서비스는 2026년 귀속 세법과 2026~2027년 고시 요율을 바탕으로 한 참고용 추정 시뮬레이터이며, 세무·노무 자문이나 신고 대행을 대신하지 않습니다. 실제 급여명세서·국세청·공단 고지액과 차이가 있을 수 있습니다.</p>' +
      '<p class="footer__privacy">입력하신 정보는 브라우저에서만 계산되며 서버로 전송·저장되지 않습니다.</p>' +
    '</footer>';

    $('#result-content').innerHTML = html;
  }

  // ─────────────────────────── 시트 ───────────────────────────
  function openSheet() {
    var bd = $('#sheet-backdrop');
    bd.hidden = false;
    var btn = $('#sheet-close');
    if (btn) btn.focus();
  }
  function closeSheet() { $('#sheet-backdrop').hidden = true; }
  function onSheetPay(e) {
    closeSheet();
    showToast('오픈 특가 1,900원 결제 페이지로 이동합니다.');
    if (!(e && e.target && e.target.closest && e.target.closest('a[href]'))) {
      window.open(PRODUCT_URL, '_blank', 'noopener');
    }
  }

  // ─────────────────────────── 제출 ───────────────────────────
  function collectInput() {
    var man = parseMan(salaryInput.value);
    var inp = {
      salary: manToWon(man),
      meal: !!mealCheck.checked,
      dependents: state.input.dependents,
      children: state.input.children,
      sideType: state.input.sideType,
      sideIncome: state.input.sideType === 'none' ? 0 : manToWon(parseMan(sideIncomeInput.value))
    };
    return inp;
  }

  function handleSubmit(e) {
    e.preventDefault();
    clearFormError();
    var man = parseMan(salaryInput.value);
    if (!man) {
      $('#salary-error').textContent = '연간 연봉을 입력해 주세요. (예: 4,500)';
      $('#salary-error').hidden = false;
      $('#block-salary').classList.add('has-error');
      salaryInput.focus();
      return;
    }
    if (man < 500) return showFormError('연봉은 500만 원 이상 입력해 주세요.');
    if (man > 50000) return showFormError('연봉은 5억 원 이하로 입력해 주세요.');
    if (state.input.sideType !== 'none' && parseMan(sideIncomeInput.value) <= 0) {
      return showFormError('N잡 유형을 선택했다면 연간 N잡 수입을 입력해 주세요. N잡이 없다면 "없어요"를 선택하세요.');
    }
    if (state.input.sideType !== 'none' && parseMan(sideIncomeInput.value) > 30000) {
      return showFormError('N잡 수입은 3억 원 이하로 입력해 주세요.');
    }
    var inp = collectInput();
    state.input = inp;
    var res = E.calculate(inp);
    state.result = res;
    safeStorage(function () { localStorage.setItem(LS_KEY, JSON.stringify(inp)); }, null);
    runLoading(function () {
      renderResult(res);
      showView('result');
    });
  }

  // ─────────────────────────── 이벤트 ───────────────────────────
  function bindEvents() {
    $('#hero-cta').addEventListener('click', function () {
      clearFormError();
      fillFormFromInput();
      showView('form');
    });
    $('#brand-home').addEventListener('click', function (e) {
      e.preventDefault();
      showView(state.result ? 'result' : 'landing');
    });

    salaryInput.addEventListener('input', function () {
      var man = formatInput(this);
      state.input.salary = manToWon(man);
      syncSalaryUI(man);
      clearFormError();
    });
    salaryInput.addEventListener('blur', function () {
      var man = parseMan(this.value);
      if (man) { this.value = comma(man); syncSalaryUI(man); }
    });
    salarySlider.addEventListener('input', function () {
      var man = parseInt(this.value, 10);
      salaryInput.value = comma(man);
      state.input.salary = manToWon(man);
      setSliderFill();
      syncChips(man);
      clearFormError();
    });
    salaryChips.addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      var man = parseInt(chip.dataset.val, 10);
      salaryInput.value = comma(man);
      state.input.salary = manToWon(man);
      syncSalaryUI(man);
      clearFormError();
    });
    mealCheck.addEventListener('change', function () { state.input.meal = this.checked; });

    function step(el, key, min, max, delta) {
      var v = Math.min(max, Math.max(min, state.input[key] + delta));
      state.input[key] = v;
      el.textContent = String(v);
    }
    $('#dep-minus').addEventListener('click', function () { step(depVal, 'dependents', 1, 10, -1); });
    $('#dep-plus').addEventListener('click', function () { step(depVal, 'dependents', 1, 10, 1); });
    $('#child-minus').addEventListener('click', function () { step(childVal, 'children', 0, 5, -1); });
    $('#child-plus').addEventListener('click', function () { step(childVal, 'children', 0, 5, 1); });

    $$('.seg__btn', sideSeg).forEach(function (b) {
      b.addEventListener('click', function () {
        state.input.sideType = b.dataset.type;
        if (b.dataset.type !== 'none' && state.input.sideIncome === 0) {
          // 비워 두었으면 기본 예시값 없이 빈 입력 유지
        }
        syncSideUI();
        clearFormError();
      });
    });
    sideIncomeInput.addEventListener('input', function () {
      var man = formatInput(this);
      state.input.sideIncome = manToWon(man);
      clearFormError();
    });

    $('#salary-form').addEventListener('submit', handleSubmit);

    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-go-landing],[data-edit],[data-open-paywall],#sheet-close,#sheet-pay') : null;
      if (!t) return;
      if (t.hasAttribute('data-go-landing')) { showView('landing'); return; }
      if (t.hasAttribute('data-edit')) { fillFormFromInput(); showView('form'); return; }
      if (t.hasAttribute('data-open-paywall')) { openSheet(); return; }
      if (t.id === 'sheet-close') { closeSheet(); return; }
      if (t.id === 'sheet-pay') { onSheetPay(e); return; }
    });
    $('#sheet-backdrop').addEventListener('click', function (e) { if (e.target === this) closeSheet(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('#sheet-backdrop').hidden) closeSheet();
    });
  }

  // ─────────────────────────── 초기화 ───────────────────────────
  function init() {
    bindEvents();
    // 잠금 해제 경로 없음 (테스트·데모용 해제 버튼 미포함)
    state.unlocked = false;

    var saved = safeStorage(function () { return JSON.parse(localStorage.getItem(LS_KEY) || 'null'); }, null);
    if (saved && typeof saved.salary === 'number' && saved.salary > 0) {
      try {
        var inp = E.normalizeInput(saved);
        state.input = inp;
        fillFormFromInput();
        var res = E.calculate(inp);
        state.result = res;
        renderResult(res);
        showView('result');
        return;
      } catch (e) { /* fall through to landing */ }
    }
    fillFormFromInput();
    showView('landing');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
