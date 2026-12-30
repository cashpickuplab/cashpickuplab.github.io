/* 2027 퇴직금 · 미사용 연차수당 · 퇴직소득세 1분 실수령 계산기 — app.js (UI state, rendering, paywall) */
(function () {
  'use strict';

  var E = window.SeveranceEngine;
  var LS_KEY = 'severance2027.profile.v1';
  var PRODUCT_URL = 'https://www.latpeed.com/products/ljcF3'; // 래피드 10호 「2027 퇴직금·연차수당·퇴직소득세 가이드북」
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
    input: { hireDate: '2022-01-01', leaveDate: '2027-01-31', monthlySalary: 4000000, annualBonus: 0, unusedLeave: 5 },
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
  var hireInput = $('#hire-date');
  var leaveInput = $('#leave-date');
  var salaryInput = $('#salary');
  var salaryChips = $('#salary-chips');
  var bonusInput = $('#annual-bonus');
  var leaveVal = $('#leave-val');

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
  function syncChips(man) {
    $$('.chip', salaryChips).forEach(function (c) {
      c.classList.toggle('active', parseInt(c.dataset.val, 10) === man);
    });
  }
  function fillFormFromInput() {
    var inp = state.input;
    hireInput.value = inp.hireDate || '';
    leaveInput.value = inp.leaveDate || '';
    salaryInput.value = inp.monthlySalary > 0 ? comma(wonToMan(inp.monthlySalary)) : '';
    syncChips(wonToMan(inp.monthlySalary));
    bonusInput.value = inp.annualBonus > 0 ? comma(wonToMan(inp.annualBonus)) : '';
    leaveVal.textContent = String(inp.unusedLeave);
  }
  function showFormError(msg, focusEl) {
    var e = $('#form-error');
    e.textContent = msg;
    e.hidden = false;
    e.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (focusEl) focusEl.focus();
  }
  function clearFormError() {
    $('#form-error').hidden = true;
    $$('.field-block.has-error').forEach(function (b) { b.classList.remove('has-error'); });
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
  function serviceYearsText(r) {
    var y = Math.floor(r.serviceFullMonths / 12);
    var m = r.serviceFullMonths % 12;
    var t = (y > 0 ? y + '년 ' : '') + m + '개월';
    if (r.serviceRemainDays > 0) t += ' ' + r.serviceRemainDays + '일';
    return t;
  }

  function renderBreakdownBody(r) {
    var rows = [
      ['3개월 임금총액 (월 급여 × 3)', won(r.monthlySalary * 3)],
      ['연간 상여금 가산 (연 상여 × 3/12)', '+' + won(r.bonusShare)],
      ['평균임금 산정기간', r.periodStart + ' ~ ' + r.periodEnd + ' (' + r.periodDays + '일)'],
      ['1일 평균임금 (임금총액 ÷ ' + r.periodDays + '일)', won(r.dailyAvg)],
      ['1일 통상임금 (월 급여 ÷ 209 × 8)', won(r.dailyOrdinary)],
      ['적용 1일 임금', won(r.dailyWage) + (r.usedOrdinary ? ' (통상임금 적용)' : ' (평균임금)')],
      ['재직일수 (입사일 ~ 퇴사일)', comma(r.serviceDays) + '일 · ' + serviceYearsText(r)],
      ['세법상 근속연수', r.taxYears + '년'],
      ['예상 퇴직금 (세전)', won(r.severanceGross)]
    ];
    var tr = rows.map(function (x) {
      var strong = x[0].indexOf('예상 퇴직금') === 0;
      return '<tr><td>' + x[0] + '</td><td' + (strong ? ' style="font-weight:700;color:#F1DFB8"' : '') + '>' + x[1] + '</td></tr>';
    }).join('');
    var text = r.usedOrdinary
      ? '평균임금 ' + won(r.dailyAvg) + '이 1일 통상임금 ' + won(r.dailyOrdinary) + '보다 낮아, 근로기준법 제2조 제2항에 따라 통상임금을 기준으로 퇴직금을 계산했습니다.'
      : '평균임금 ' + won(r.dailyAvg) + '이 1일 통상임금 ' + won(r.dailyOrdinary) + '보다 커서 평균임금을 기준으로 계산했습니다.';
    return '<p class="rep-headline">1일 ' + won(r.dailyWage) + ' × 30일 × ' + comma(r.serviceDays) + '일 ÷ 365</p>' +
      '<p class="rep-lead">' + text + '</p>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>계산 단계</th><th>금액 · 값</th></tr></thead><tbody>' + tr + '</tbody></table></div>' +
      '<div class="callout"><div class="callout__title">1년 근속당 퇴직금 <span>' + won(r.oneYearSeverance) + '</span></div><p>법정 퇴직금은 1년 이상 계속근로해야 발생합니다. 회사가 DC형(확정기여형) 퇴직연금을 운용한다면 퇴직금 대신 회사가 납입한 적립금과 운용수익을 받으므로, 금액이 달라질 수 있습니다.</p></div>' +
      '<ul class="bullet-list">' +
        '<li><b>산정기간에 빼는 기간</b> — 휴업·육아휴직·업무상 부상 요양·병역 등 근로기준법 시행령 제2조의 기간이 3개월 안에 있으면 그 일수와 임금을 제외하고 다시 계산해야 합니다.</li>' +
        '<li><b>상여금</b> — 지급기준일 전 1년간 지급된 정기 상여금의 3/12을 더합니다. 이 계산기는 연간 상여금 총액의 3/12를 반영했습니다.</li>' +
        '<li><b>미사용 연차수당</b> — 퇴직하며 새로 발생한 연차수당은 평균임금에 넣지 않고 별도로 정산합니다(고용노동부 근로개선정책과-4298).</li>' +
      '</ul>';
  }

  function renderIrpBody(r) {
    var t = r.tax, irp = r.irp;
    var rows = [
      ['일시금으로 바로 수령', pct(0, 0), won(irp.lumpSumTax), won(r.severanceGross - irp.lumpSumTax)],
      ['IRP로 이연 · 연금 10년 이하 수령', pct(irp.upTo10.reduction, 0) + ' 감면', won(irp.upTo10.tax), won(r.severanceGross - irp.upTo10.tax)],
      ['IRP로 이연 · 연금 10~20년 수령', pct(irp.upTo20.reduction, 0) + ' 감면', won(irp.upTo20.tax), won(r.severanceGross - irp.upTo20.tax)],
      ['IRP로 이연 · 연금 20년 초과 수령', pct(irp.over20.reduction, 0) + ' 감면', won(irp.over20.tax), won(r.severanceGross - irp.over20.tax)]
    ];
    var tr = rows.map(function (x) {
      return '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td><td>' + x[2] + '</td><td>' + x[3] + '</td></tr>';
    }).join('');
    var headline = r.eligible && r.severanceGross > 0
      ? 'IRP로 이연하면 퇴직소득세의 최대 ' + pct(irp.upTo10.reduction, 0) + '를 아낄 수 있습니다'
      : '퇴직금이 발생하면 IRP 이연을 먼저 비교해 보세요';
    return '<p class="rep-headline">' + headline + '</p>' +
      '<p class="rep-lead">퇴직금을 연금계좌(IRP)로 옮기면 퇴직소득세를 바로 내지 않고 미룹니다. 이후 55세 이후 연금으로 받으면 수령 기간에 따라 퇴직소득세의 70%·60%·50%를 감면받습니다.</p>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>수령 방식</th><th>감면</th><th>퇴직소득세</th><th>세후 수령액</th></tr></thead><tbody>' + tr + '</tbody></table></div>' +
      '<div class="callout"><div class="callout__title">10년 이하 연금 수령 시 절감액 <span>' + won(irp.upTo10.saving) + '</span></div><p>일시금 수령 세액 ' + won(irp.lumpSumTax) + ' → IRP 이연 후 연금 수령 세액 ' + won(irp.upTo10.tax) + '. 이 계산은 퇴직금 전액을 IRP로 이체하고 원금 손실 없이 연금으로 수령한다고 가정한 추정치입니다.</p></div>' +
      '<div class="rep-sub">IRP 이연 체크리스트</div>' +
      '<ul class="bullet-list">' +
        '<li><b>이체 기한</b> — 퇴직금은 원칙적으로 퇴직일부터 14일 안에 지급합니다. 회사에 IRP 계좌번호를 미리 알려주면 퇴직소득세를 떼지 않고 전액 입금됩니다.</li>' +
        '<li><b>계좌</b> — IRP는 은행·증권사 어디서나 1인 1계좌로 개설할 수 있고, 운용 상품(예금·펀드·ETF 등)을 직접 고를 수 있습니다.</li>' +
        '<li><b>중도인출</b> — 55세 전에는 원칙적으로 인출할 수 없고, 중도인출 사유(무주택자 주택 구입·전세금, 6개월 이상 요양 등)에 해당하면 가능하지만 사유별 한도가 있습니다.</li>' +
        '<li><b>연금 수령 요건</b> — 만 55세 이후, 가입기간 5년 이상, 연간 연금 수령액이 1,200만 원 이하일 때 3.3~5.5%의 연금소득세가 적용됩니다.</li>' +
        '<li><b>CD·DB 퇴직연금</b> — 이미 퇴직연금에 가입돼 있다면 적립금을 IRP로 이체(중도인출 제외)할 수 있고, 이 경우 운용 수익에 과세가 이연됩니다.</li>' +
      '</ul>';
  }

  function renderMoveBody(r) {
    var tl = [
      { when: '퇴사 직후', title: '건강보험 자격 변동 — 지역가입자 전환', body: '직장가입자 자격이 상실되면 다음 달부터 지역가입자로 전환됩니다. 이직이 빠르면 새 직장 취득으로 지역보험료가 0원일 수 있습니다.' },
      { when: '퇴사 후 36개월', title: '임의계속가입 선택 가능', body: '퇴직 전 건강보험료(보수월액 기준)로 최대 36개월을 내고 싶다면 자격 상실 후 2개월 안에 신청해야 합니다. 소득이 없거나 적다면 지역가입자가 유리합니다.' },
      { when: '이직한 해 12월~다음 해 2월', title: '연말정산 합산', body: '같은 해에 전·후 직장이 있으면 새 직장의 연말정산에서 두 직장 근로소득이 합산됩니다. 중도퇴사 정산 후 이직하면 새 직장에 전 직장 소득이 반영되지 않아 5월에 추가납부가 생길 수 있습니다.' },
      { when: '다음 해 5월', title: '종합소득세 확정신고', body: '퇴직 후 다른 소득(사업·기타·금융 등)이 있거나 연말정산이 끝나지 않은 소득이 있으면 5월에 종합소득세 신고 대상이 됩니다.' },
      { when: '퇴사 후 14일 이내', title: '퇴직금·연차수당 지급 확인', body: '회사는 원칙적으로 14일 안에 지급해야 합니다. 지급 내역서(퇴직소득 원천징수영수증)를 받아 세액을 확인하세요.' }
    ];
    var tlHtml = tl.map(function (x) {
      return '<div class="timeline__row"><span class="timeline__when">' + esc(x.when) + '</span><div><b>' + esc(x.title) + '</b><p>' + esc(x.body) + '</p></div></div>';
    }).join('');
    var annualSalary = r.monthlySalary * 12;
    var regionNote = annualSalary <= 36000000
      ? '현재 급여 기준(연 ' + manWon(annualSalary) + ')으로는 퇴직 후 소득이 없으면 지역가입자 보험료가 임의계속가입(퇴직 전 직장 보험료)보다 낮을 가능성이 큽니다. 공단에 두 금액을 비교해 문의하세요.'
      : '현재 급여 기준(연 ' + manWon(annualSalary) + ')으로는 퇴직 전 직장 보험료가 낮을 수도 있습니다. 공단(1577-1000)에 지역가입자·임의계속가입 예상 보험료를 비교해 문의하세요.';
    return '<p class="rep-headline">퇴사 후 5개 구간에서 정산·신고가 달라집니다</p>' +
      '<p class="rep-lead">퇴사 시점에 따라 연말정산, 건강보험, 5월 종합소득세가 따로 움직입니다. 퇴사일을 정하기 전에 아래 일정을 달력에 표시해 두세요.</p>' +
      '<div class="timeline">' + tlHtml + '</div>' +
      '<div class="callout"><div class="callout__title">건강보험 — 임의계속가입 vs 지역가입 <span>2개월 안 신청</span></div><p>' + regionNote + '</p></div>' +
      '<div class="rep-sub">이직·퇴사 체크리스트</div>' +
      '<ul class="bullet-list">' +
        '<li><b>원천징수영수증</b> — 퇴직소득 원천징수영수증, 중도퇴사한 해의 근로소득 원천징수영수증을 받아 두면 5월 신고·이직 시 연말정산에 필요합니다.</li>' +
        '<li><b>이직 시 제출</b> — 새 직장에 전 직장의 중도정산 내역(또는 원천징수영수증)을 제출하면 새 직장 연말정산에서 합산 정산됩니다.</li>' +
        '<li><b>고용보험 실업급여</b> — 비자발적 퇴사(권고사직·계약만료 등)라면 고용24(www.work24.go.kr)에서 이직확인서와 수급자격을 확인하세요. 자발적 퇴사는 원칙적으로 제외됩니다.</li>' +
        '<li><b>퇴직금 중간정산</b> — 주택 구입·전세금, 6개월 이상 요양 등 법정 사유가 아니면 중간정산은 무효일 수 있으니 서류를 남기세요.</li>' +
        '<li><b>4대보험 정산</b> — 퇴사한 해에 급여가 많았다면 새 직장 연말정산에서 건강보험 정산·추가 납부가 생길 수 있습니다.</li>' +
      '</ul>';
  }

  function renderAvgWageBody(r) {
    var items = [
      '퇴사일 확정 전에 급여명세서·연차 사용 기록을 모두 받아 두기 — 평균임금은 입사한 달부터 퇴사일까지의 서류로 다툼이 생깁니다.',
      '최근 3개월에 지급된 수당(직책·직무·위험·교대·특별수당 등)이 모두 포함됐는지 확인 — 급여명세서의 과세 항목과 비교하세요.',
      '상여금은 퇴직 전 1년간 지급액의 3/12이 평균임금에 반영 — 상여 지급 시점을 회사에 확인하고, 연말·연초 지급 계획이 있다면 퇴사일과 비교해 보세요.',
      '연차 사용 계획을 먼저 세우기 — 연차 없이 퇴사하면 통상임금 × 미사용 일수로 연차수당을 받지만, 연차 사용촉진제도가 적용되면 달라질 수 있습니다.',
      '산정기간에 휴업·육아휴직·병역 등 제외 기간이 있어 회사가 평균임금을 낮게 잡았다면, 제외 기간을 주장하지 않도록 계산 근거를 요청하세요.',
      '1년 이상 계속근로와 4주 평균 15시간 이상 근무 요건 — 단시간·계약직도 요건을 채우면 법정 퇴직금 대상입니다.',
      '퇴직연금 DC형이면 매년 납입된 적립금이 퇴직금 — 최근 3개월 평균임금보다 적립금이 적을 수 있어 연금 사업자에 납입 내역을 확인하세요.',
      '회사가 계산한 퇴직금 산정서를 받으면 1일 평균임금·재직일수·상여 가산을 이 계산기로 다시 대조해 보세요.'
    ];
    var lis = items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    return '<p class="rep-headline">합법 범위에서 평균임금을 제대로 받는 8가지</p>' +
      '<p class="rep-lead">평균임금은 회사가 임의로 정하는 것이 아니라 근로기준법 제2조와 같은 법 시행령 제2조에 따라 계산됩니다. 아래 항목은 모두 법에서 정한 절차를 확인하는 방법입니다.</p>' +
      '<ul class="bullet-list">' + lis + '</ul>' +
      '<div class="callout"><div class="callout__title">이 계산이 기준으로 삼은 것</div><p>최근 3개월 월 급여 동일 · 연간 상여금의 3/12 가산 · 미사용 연차수당은 평균임금에서 제외 후 별도 합산 · 평균임금 < 통상임금 시 통상임금 적용. 실제로는 산정기간 중 제외 기간과 수당 항목에 따라 달라질 수 있습니다.</p></div>' +
      '<p class="rep-note">위 내용은 근로기준법·고용노동부 안내를 토대로 정리한 일반 정보이며, 노무·법률 자문이 아닙니다. 분쟁이 있다면 고용노동부 고객상담센터(1350)나 공인노무사에게 확인하세요.</p>';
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
    var html = '';

    // ── head
    html += '<div class="result-head">' +
      '<div class="result-head__top"><button type="button" class="back-link" data-edit><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>다시 입력</button>' +
      '<span class="badge-pill">2027 기준</span></div>' +
      '<p class="eyebrow">2027 퇴직 정산 리포트</p>' +
      '<h2 class="result-title">' + (r.eligible ? '예상 퇴직금 <em>' + won(r.severanceGross) + '</em>' : '근속 1년 미만 <em>퇴직금 0원</em>') + '</h2>' +
      '<div class="meta-chips">' +
        '<span class="meta-chip">' + r.hireDate + ' ~ ' + r.leaveDate + '</span>' +
        '<span class="meta-chip">재직 ' + comma(r.serviceDays) + '일 · ' + serviceYearsText(r) + '</span>' +
        '<span class="meta-chip">월 급여 ' + manWon(r.monthlySalary) + '</span>' +
      '</div>' +
    '</div>';

    if (!r.eligible) {
      html += '<section class="block">' +
        '<div class="callout" style="margin-top:14px"><div class="callout__title">근속 1년 미만 — 법정 퇴직금은 없습니다</div><p>근로자퇴직급여 보장법상 법정 퇴직금은 계속근로기간 1년 이상인 경우에 발생합니다. DC형 퇴직연금에 가입돼 있다면 회사 납입 적립금은 받을 수 있으니 적립 내역을 확인하세요. 퇴사일을 바꿔 다시 계산할 수도 있습니다.</p></div>' +
      '</section>';
    }

    // ── FREE 1: 예상 퇴직금 (세전 / 세후 추정)
    var taxRate = r.severanceGross > 0 ? r.tax.totalTax / r.severanceGross : 0;
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">SEVERANCE PAY · FREE</p><h3 class="block__title">예상 퇴직금 (세전 · 세후 추정)</h3></div><span class="block__aside">퇴직소득세 포함</span></div>' +
      '<div class="net-card">' +
        '<div class="net-card__label">세전 퇴직금</div>' +
        '<div class="net-card__num">' + comma(r.severanceGross) + '<span>원</span></div>' +
        '<div class="net-card__month">세후 추정 <b>' + won(r.netSeverance) + '</b></div>' +
        '<div class="net-card__bar"><span style="width:' + Math.max(2, Math.min(100, (1 - taxRate) * 100)).toFixed(1) + '%"></span></div>' +
        '<div class="net-card__row"><span>1일 평균임금</span><b>' + won(r.dailyAvg) + '</b></div>' +
        '<div class="net-card__row"><span>적용 1일 임금 (' + (r.usedOrdinary ? '통상임금' : '평균임금') + ')</span><b>' + won(r.dailyWage) + '</b></div>' +
        '<div class="net-card__row"><span>퇴직소득세 + 지방소득세</span><b>−' + won(r.tax.totalTax) + ' (' + pct(taxRate, 1) + ')</b></div>' +
        '<div class="net-card__row"><span>세법상 근속연수</span><b>' + r.taxYears + '년</b></div>' +
      '</div>' +
      '<div class="stat-chips">' +
        '<span class="stat-chip">재직일수<b>' + comma(r.serviceDays) + '일</b></span>' +
        '<span class="stat-chip">평균임금 기간<b>' + r.periodStart.slice(5) + '~' + r.periodEnd.slice(5) + '</b></span>' +
        '<span class="stat-chip">1년 근속당<b>' + manWon(r.oneYearSeverance) + '</b></span>' +
      '</div>' +
      '<p class="rep-note">퇴직소득세는 2023년 이후 퇴직자 기준(근속연수공제 → 환산급여 → 환산급여공제 → 기본세율)으로 추정했습니다. 1일 평균임금 ' + won(r.dailyAvg) + '은 퇴사 전 3개월(' + r.periodStart + '~' + r.periodEnd + ', ' + r.periodDays + '일) 임금총액 ' + won(r.wage3m) + ' ÷ ' + r.periodDays + '일입니다.</p>' +
    '</section>';

    // ── FREE 2: 미사용 연차수당
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">UNUSED LEAVE · FREE</p><h3 class="block__title">미사용 연차수당</h3></div><span class="block__aside">' + r.unusedLeave + '일 기준</span></div>' +
      '<div class="njob-grid">' +
        '<div class="njob-card"><span class="njob-card__tag">연차수당 (세전)</span><b>' + won(r.leavePay) + '</b><small>1일 통상임금 ' + won(r.dailyOrdinary) + ' × ' + r.unusedLeave + '일</small></div>' +
        '<div class="njob-card"><span class="njob-card__tag">퇴직금 + 연차수당 합계</span><b>' + won(r.totalPackage) + '</b><small>세후 추정 ' + won(r.netTotal) + '</small></div>' +
      '</div>' +
      '<p class="rep-note">연차수당은 퇴직금과 달리 <b>근로소득</b>으로 과세(다음 연말정산 합산)되므로 위 세후 추정에는 퇴직금의 퇴직소득세만 반영했습니다. 1일 통상임금은 월 급여 ÷ 209시간 × 8시간 기준입니다.</p>' +
    '</section>';

    // ── FREE 3: 퇴사 전 핵심 체크 1~2개
    var checksHtml = r.checks.map(function (c, i) {
      return '<div class="saving-row"><div class="saving-row__main"><b>' + (i + 1) + '. ' + esc(c.title) + '</b><p>' + esc(c.body) + '</p></div></div>';
    }).join('');
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">CHECK BEFORE LEAVING · FREE</p><h3 class="block__title">퇴사 전 핵심 체크</h3></div><span class="block__aside">' + r.checks.length + '가지</span></div>' +
      '<div class="saving-list">' + checksHtml + '</div>' +
    '</section>';

    // ── PREMIUM
    html += '<div class="premium-head" id="premium-head">' +
      '<div class="premium-head__row"><p class="eyebrow">FULL REPORT · 4 CHAPTERS</p>' +
        '<span class="lock-badge" id="lock-badge">' + ICON_LOCK + ' 잠금 상태</span></div>' +
      '<h3 class="section-title">2027 퇴직 정산 리포트</h3>' +
      '<p class="premium-head__sub">아래 4챕터는 입력값으로 계산한 맞춤 분석입니다. 결제 후 받는 PDF 가이드북(8쪽)에는 누구나 자기 숫자로 다시 계산할 수 있는 공제표·세율표·체크리스트를 담았습니다.</p>' +
    '</div>';

    html += '<div class="premium-list">' +
      reportCard('01', 'breakdown', '퇴직금 계산 분해', '평균임금·통상임금 비교, 재직일수, 1년 근속당 퇴직금', renderBreakdownBody(r), locked) +
      reportCard('02', 'irp', '퇴직소득세 절세 — IRP 이연 vs 일시수령', '일시금 세액 vs 연금 수령 감면 70·60·50% 시뮬레이션', renderIrpBody(r), locked) +
      reportCard('03', 'move', '이직 시 연말정산 · 건강보험 정산', '중도정산 합산, 지역가입자·임의계속가입, 5월 종합소득세', renderMoveBody(r), locked) +
      reportCard('04', 'avgwage', '퇴사 직전 3개월 평균임금 합법 체크리스트', '평균임금을 제대로 받기 위한 8가지 확인 항목', renderAvgWageBody(r), locked) +
    '</div>';

    html += '<footer class="footer">' +
      '<p class="footer__brand">월급줍줍 랩 <span>· 2027 퇴직 정산 리포트</span></p>' +
      '<p class="footer__disc">본 서비스는 근로기준법·근로자퇴직급여 보장법과 2023년 이후 퇴직소득세 체계를 바탕으로 한 참고용 추정 시뮬레이터이며, 노무·세무·법률 자문이나 신고 대행을 대신하지 않습니다. 실제 퇴직금·세액은 회사 규정·급여 항목·근속 기간·공단 고지에 따라 달라질 수 있습니다.</p>' +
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
    showToast('오픈 특가 990원 결제 페이지로 이동합니다.');
    if (!(e && e.target && e.target.closest && e.target.closest('a[href]'))) {
      window.open(PRODUCT_URL, '_blank', 'noopener');
    }
  }

  // ─────────────────────────── 제출 ───────────────────────────
  function collectInput() {
    return {
      hireDate: hireInput.value,
      leaveDate: leaveInput.value,
      monthlySalary: manToWon(parseMan(salaryInput.value)),
      annualBonus: manToWon(parseMan(bonusInput.value)),
      unusedLeave: state.input.unusedLeave
    };
  }

  function handleSubmit(e) {
    e.preventDefault();
    clearFormError();
    var hire = hireInput.value, leave = leaveInput.value;
    if (!E.parseDate(hire)) {
      $('#block-date').classList.add('has-error');
      return showFormError('입사일을 입력해 주세요. (예: 2022-01-01)', hireInput);
    }
    if (!E.parseDate(leave)) {
      $('#block-date').classList.add('has-error');
      return showFormError('퇴사일(마지막 근무일)을 입력해 주세요. (예: 2027-01-31)', leaveInput);
    }
    if (E.parseDate(leave) <= E.parseDate(hire)) {
      $('#block-date').classList.add('has-error');
      return showFormError('퇴사일은 입사일보다 뒤여야 합니다.', leaveInput);
    }
    var span = E.serviceSpan(E.parseDate(hire), E.parseDate(leave));
    if (span.days > 365 * 45) {
      $('#block-date').classList.add('has-error');
      return showFormError('근속 기간이 45년을 넘습니다. 입사일과 퇴사일을 다시 확인해 주세요.', hireInput);
    }
    var man = parseMan(salaryInput.value);
    if (!man) {
      $('#block-salary').classList.add('has-error');
      return showFormError('월 급여(세전)를 입력해 주세요. (예: 400)', salaryInput);
    }
    if (man < 100) return showFormError('월 급여는 100만 원 이상 입력해 주세요.', salaryInput);
    if (man > 50000) return showFormError('월 급여는 5억 원 이하로 입력해 주세요.', salaryInput);
    if (parseMan(bonusInput.value) > 10000) return showFormError('연간 상여금은 1억 원 이하로 입력해 주세요.', bonusInput);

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
      state.input.monthlySalary = manToWon(man);
      syncChips(man);
      clearFormError();
    });
    salaryInput.addEventListener('blur', function () {
      var man = parseMan(this.value);
      if (man) { this.value = comma(man); syncChips(man); }
    });
    salaryChips.addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      var man = parseInt(chip.dataset.val, 10);
      salaryInput.value = comma(man);
      state.input.monthlySalary = manToWon(man);
      syncChips(man);
      clearFormError();
    });
    bonusInput.addEventListener('input', function () {
      var man = formatInput(this);
      state.input.annualBonus = manToWon(man);
      clearFormError();
    });
    bonusInput.addEventListener('blur', function () {
      var man = parseMan(this.value);
      if (man) this.value = comma(man);
    });
    hireInput.addEventListener('input', clearFormError);
    leaveInput.addEventListener('input', clearFormError);

    $('#leave-minus').addEventListener('click', function () {
      state.input.unusedLeave = Math.max(0, state.input.unusedLeave - 1);
      leaveVal.textContent = String(state.input.unusedLeave);
    });
    $('#leave-plus').addEventListener('click', function () {
      state.input.unusedLeave = Math.min(60, state.input.unusedLeave + 1);
      leaveVal.textContent = String(state.input.unusedLeave);
    });

    $('#severance-form').addEventListener('submit', handleSubmit);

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
    if (saved && E.parseDate(saved.hireDate) && E.parseDate(saved.leaveDate) && saved.monthlySalary > 0 &&
        E.parseDate(saved.hireDate) < E.parseDate(saved.leaveDate)) {
      try {
        var inp = E.normalizeInput(saved);
        inp._hireMs = E.parseDate(inp.hireDate);
        inp._leaveMs = E.parseDate(inp.leaveDate);
        state.input = {
          hireDate: inp.hireDate, leaveDate: inp.leaveDate, monthlySalary: inp.monthlySalary,
          annualBonus: inp.annualBonus, unusedLeave: inp.unusedLeave
        };
        fillFormFromInput();
        var res = E.calculate(state.input);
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
