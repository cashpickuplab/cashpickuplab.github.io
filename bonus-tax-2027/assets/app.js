/* 2027 성과급 · 상여금 · 인센티브 실수령액 & 절세 계산기 — app.js (UI state, rendering, paywall) */
(function () {
  'use strict';

  var E = window.BonusEngine;
  var LS_KEY = 'bonus2027.profile.v1';
  var PRODUCT_URL = 'https://www.latpeed.com/products/mP6KV'; // 래피드 12호 「2027 성과급·상여금 실수령 & 절세 가이드북」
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
    input: { salary: 50000000, bonus: 10000000, dependents: 1, children: 0, meal: true },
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
  var bonusInput = $('#bonus');
  var salaryChips = $('#salary-chips');
  var bonusChips = $('#bonus-chips');
  var depVal = $('#dep-val');
  var childVal = $('#child-val');
  var mealInput = $('#meal');

  function manToWon(v) { return Math.round((Number(v) || 0) * 10000); }
  function wonToMan(v) { return Math.round((Number(v) || 0) / 10000); }
  function parseMan(value) {
    var digits = String(value || '').replace(/[^\d]/g, '');
    var n = parseInt(digits, 10);
    return isFinite(n) && n > 0 ? n : 0;
  }
  function formatInput(el, maxDigits) {
    var digits = el.value.replace(/[^\d]/g, '').slice(0, maxDigits || 7);
    el.value = digits ? comma(parseInt(digits, 10)) : '';
    return digits ? parseInt(digits, 10) : 0;
  }
  function syncChips(chipsEl, man) {
    $$('.chip', chipsEl).forEach(function (c) {
      c.classList.toggle('active', parseInt(c.dataset.val, 10) === man);
    });
  }
  function fillFormFromInput() {
    var inp = state.input;
    salaryInput.value = inp.salary > 0 ? comma(wonToMan(inp.salary)) : '';
    syncChips(salaryChips, wonToMan(inp.salary));
    bonusInput.value = inp.bonus > 0 ? comma(wonToMan(inp.bonus)) : '';
    syncChips(bonusChips, wonToMan(inp.bonus));
    depVal.textContent = String(inp.dependents);
    childVal.textContent = String(inp.children);
    mealInput.checked = inp.meal !== false;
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
  function renderBreakdownBody(r) {
    var b = r.base, w = r.withBonus;
    var rows = [
      ['총급여 (비과세 제외)', b.taxableSalary, w.taxableSalary],
      ['근로소득공제', b.earnedDed, w.earnedDed],
      ['근로소득금액', b.earnedIncome, w.earnedIncome],
      ['연금보험료공제 (국민연금)', b.pensionDed, w.pensionDed],
      ['기본공제 (부양가족 ' + r.input.dependents + '명)', b.basicDed, w.basicDed],
      ['과세표준', b.taxBase, w.taxBase],
      ['산출세액 (기본세율)', b.outTax, w.outTax],
      ['근로소득세액공제', b.earnedCr, w.earnedCr],
      ['자녀세액공제', b.childCr, w.childCr],
      ['표준세액공제', b.stdCr, w.stdCr],
      ['결정세액', b.determined, w.determined],
      ['지방소득세 (10%)', b.local, w.local],
      ['연간 소득세 합계', b.totalTax, w.totalTax]
    ];
    var tr = rows.map(function (x) {
      var diff = x[2] - x[1];
      var strong = (x[0] === '결정세액' || x[0] === '연간 소득세 합계');
      var diffTxt = diff === 0 ? '0원' : (diff > 0 ? '+' : '−') + comma(Math.abs(diff)) + '원';
      return '<tr' + (strong ? ' style="font-weight:700"' : '') + '><td>' + x[0] + '</td><td>' + comma(x[1]) + '</td><td>' + comma(x[2]) + '</td><td>' + diffTxt + '</td></tr>';
    }).join('');

    var insRows = [
      ['국민연금 (근로자 5%)', b.ins.pension, w.ins.pension],
      ['건강보험 (근로자 3.595%)', b.ins.health, w.ins.health],
      ['장기요양보험', b.ins.ltc, w.ins.ltc],
      ['고용보험 (0.9%)', b.ins.employment, w.ins.employment],
      ['4대보험 합계', b.ins.total, w.ins.total]
    ];
    var trIns = insRows.map(function (x) {
      var diff = x[2] - x[1];
      var strong = x[0] === '4대보험 합계';
      return '<tr' + (strong ? ' style="font-weight:700"' : '') + '><td>' + x[0] + '</td><td>' + comma(x[1]) + '</td><td>' + comma(x[2]) + '</td><td>+' + comma(diff) + '원</td></tr>';
    }).join('');

    return '<p class="rep-headline">성과급 ' + won(r.input.bonus) + '이 만든 세금 차이</p>' +
      '<p class="rep-lead">성과급이 없을 때와 있을 때의 1년 세금을 각각 계산해 차이를 냈습니다. 성과급은 월급과 같은 근로소득이라 별도 세율 없이 총급여에 합산됩니다. 적용 세율 구간은 ' + pct(b.bracketRate, 0) + ' → ' + pct(w.bracketRate, 0) + '으로 바뀝니다.</p>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>항목</th><th>성과급 없음</th><th>성과급 포함</th><th>차이</th></tr></thead><tbody>' + tr + '</tbody></table></div>' +
      '<div class="rep-sub">4대보험 추가분 — 보수총액에 성과급이 포함됩니다</div>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>보험</th><th>성과급 없음</th><th>성과급 포함</th><th>추가</th></tr></thead><tbody>' + trIns + '</tbody></table></div>' +
      '<div class="callout"><div class="callout__title">성과급 부담률 ' + pct(r.delta.effectiveRate, 1) + ' <span>' + won(r.delta.burden) + '</span></div><p>성과급 ' + won(r.input.bonus) + ' 중 소득세(지방세 포함) ' + won(r.delta.tax) + '과 4대보험 ' + won(r.delta.insurance) + '을 빼면 <b>' + won(r.delta.net) + '</b>이 남습니다.</p></div>' +
      '<ul class="bullet-list">' +
        '<li><b>성과급 전용 세율은 없습니다</b> — 1년 총급여에 합산해 근로소득공제·소득공제를 뺀 과세표준에 기본세율(6~45%)을 적용합니다(소득세법 제55조).</li>' +
        '<li><b>근로소득세액공제 한도</b> — 총급여 3,300만·7,000만·1억 2,000만 원을 넘을 때마다 한도가 74만 → 66만 → 50만 → 30만 원으로 줄어듭니다.</li>' +
        '<li><b>국민연금 상한</b> — 기준소득월액 상한(월 659만 원)을 넘는 소득은 연금 보험료가 더 늘지 않습니다. 이번 계산의 국민연금 추가분은 ' + won(r.delta.pension) + '입니다.</li>' +
        '<li><b>건강보험</b> — 성과급도 보수총액에 들어가 매월 보수월액·다음 해 정산에 반영됩니다. 회사·공단 고지 금액이 우선입니다.</li>' +
      '</ul>';
  }

  function renderWithholdingBody(r) {
    var wd = r.withholding;
    var d = r.delta;
    var tl = [
      { when: '2027.1 ~ 12', title: '성과급 지급 때 간이세액표로 원천징수', body: '회사는 상여금을 지급대상기간의 월수로 나눠 월평균 급여에 더한 금액으로 근로소득 간이세액표를 찾아 미리 소득세를 뗍니다(소득세법 제136조).' },
      { when: '2027.12 ~ 2028.1', title: '소득·세액공제 신고서와 영수증 제출', body: '연금저축·월세·의료비·기부금·보험료 같은 공제는 회사에 신고해야 연말정산에 반영됩니다. 놓치면 그만큼 돌려받지 못합니다.' },
      { when: '2028.2 (2월분 급여)', title: '연말정산 — 1년 총급여로 다시 계산해 정산', body: '확정 세액과 그동안 원천징수한 세액을 비교해 차액을 환급하거나 더 냅니다. 추가 납부액이 10만 원을 넘으면 2~4월분 급여에서 나눠 떼기도 합니다(제137조).' },
      { when: '2028.5', title: 'N잡·사업소득이 있으면 종합소득세 확정신고', body: '성과급으로 총급여가 커지면 N잡 소득과 합산한 세율이 올라가 5월에 더 낼 수 있습니다.' }
    ];
    var tlHtml = tl.map(function (x) {
      return '<div class="timeline__row"><span class="timeline__when">' + esc(x.when) + '</span><div><b>' + esc(x.title) + '</b><p>' + esc(x.body) + '</p></div></div>';
    }).join('');

    return '<p class="rep-headline">지급 때 뗀 세금은 "미리 낸 세금"입니다</p>' +
      '<p class="rep-lead">성과급에 따로 정해진 세율은 없습니다. 받을 때는 회사가 간이세액표로 미리 떼고, 다음 해 2월 연말정산에서 1년 총급여로 확정 세금을 다시 계산해 차액을 환급하거나 더 냅니다.</p>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>단계</th><th>내 숫자로 보기</th></tr></thead><tbody>' +
        '<tr><td>① 지급대상기간</td><td>규정이 없으면 1월 1일 ~ 지급한 달 · 연 성과급이면 12개월로 가정</td></tr>' +
        '<tr><td>② 간이세액표에 넣는 월 금액</td><td>월평균 급여 ' + comma(wd.monthlyAvg) + '원 + 성과급 ÷ 12 (' + comma(wd.bonusMonthly) + '원) = <b>' + comma(wd.monthlyWithBonus) + '원</b></td></tr>' +
        '<tr><td>③ 간이세액표 세액</td><td>홈택스 → 세금신고 → 원천세 신고 → 근로소득 간이세액표에서 "월 ' + comma(wd.monthlyWithBonus) + '원 · 가족 ' + r.input.dependents + '명" 칸 확인</td></tr>' +
        '<tr><td>④ 원천징수 소득세</td><td>③의 월 세액 × 12 − 그동안 이미 뗀 세액</td></tr>' +
        '<tr><td>⑤ 확정 세액 (성과급분)</td><td><b>' + won(d.tax) + '</b> — 소득세 ' + won(d.incomeTax) + ' + 지방소득세 ' + won(d.localTax) + '</td></tr>' +
      '</tbody></table></div>' +
      '<div class="callout"><div class="callout__title">핵심 — 지급 때 뗀 금액과 ⑤가 다르면 정산 <span>환급 또는 추가납부</span></div><p>간이세액표는 기본공제·연금보험료·건강보험료·근로소득세액공제 일부만 반영해 만든 표입니다. 연금저축·월세·의료비·기부금 같은 공제를 신고하면 그만큼 확정 세액이 줄어 <b>환급</b>이 커지고, 공제가 적거나 원천징수 비율을 80%로 낮췄다면 <b>추가납부</b>가 생깁니다.</p></div>' +
      '<div class="rep-sub">연말정산 정산에서 갈리는 5가지</div>' +
      '<ul class="bullet-list">' +
        '<li><b>연금저축 · IRP 납입</b> — 총급여 5,500만 원 이하 16.5%, 초과 13.2% 세액공제(연 900만 원 한도). 간이세액표에는 반영되지 않아 환급 요인이 됩니다.</li>' +
        '<li><b>월세 세액공제</b> — 총급여 8,000만 원 이하 무주택 세대주, 연 월세 1,000만 원 한도 × 17%/15%. 월세 계약서·이체 내역을 준비하세요.</li>' +
        '<li><b>의료비 · 기부금 · 교육비 · 보장성보험</b> — 총급여 3%를 넘는 의료비 15%, 기부금 15%, 보장성보험 연 100만 원 한도 12%, 교육비 15%.</li>' +
        '<li><b>부양가족 · 자녀 공제</b> — 회사에 인적공제 신고를 해야 기본공제(1명당 150만 원)와 자녀세액공제가 반영됩니다. 맞벌이는 한쪽만 받을 수 있습니다.</li>' +
        '<li><b>원천징수 비율 · 중도입사 · N잡</b> — 80%/120% 조정신청은 미리 떼는 비율만 바꿀 뿐 1년 세금은 그대로입니다. 중도입사·퇴사, N잡이 있으면 5월에 정산됩니다.</li>' +
      '</ul>' +
      '<div class="rep-sub">연말정산 일정</div>' +
      '<div class="timeline">' + tlHtml + '</div>' +
      '<div class="rep-sub">2026년 귀속부터 적용된 개정 — 2027년 귀속에도 이어지는 기준</div>' +
      '<ul class="bullet-list">' +
        '<li><b>월세 세액공제 확대</b> — 주소지가 다른 무주택 주말부부·별거 맞벌이는 세대주·배우자 각각 공제(합산 연 1,000만 원 한도), 다자녀 가구는 대상주택 100㎡ 이하까지 확대.</li>' +
        '<li><b>자녀세액공제 나이 요건</b> — 2026년 9세 이상 → 2027년 10세 이상으로 상향(2017년생은 예외). 금액은 1명 25만·2명 55만·3명 이상 55만+1명당 40만 원.</li>' +
        '<li><b>보육수당 비과세</b> — 6세 이하 자녀 1인당 월 20만 원까지 비과세(자녀 수만큼 확대).</li>' +
        '<li><b>신용카드 소득공제 한도</b> — 기본 한도가 자녀 수에 따라 늘어 총급여 7,000만 원 이하 최대 400만 원·초과 최대 300만 원.</li>' +
        '<li><b>초등 저학년 예체능 교육비</b> — 9세 미만 또는 초등 2학년 이하 자녀의 예능학원·체육시설 교육비도 15% 세액공제.</li>' +
      '</ul>';
  }

  function renderSavingBody(r) {
    var g = r.withGross;
    var rate = r.pensionMax.rate;
    var rows = r.pensionTable.map(function (x) {
      return '<tr><td>' + comma(x.contribution) + '원</td><td>' + pct(x.rate, 1) + '</td><td>' + comma(x.credit) + '원</td><td>' + comma(x.afterTax) + '원</td></tr>';
    }).join('');

    var boundary = r.thresholds.filter(function (t) { return !t.already && !t.crossed; });
    var boundTxt = boundary.length
      ? boundary.map(function (t) { return '<li>총급여 ' + comma(t.limit) + '원 경계 — ' + esc(t.label) + ' (남은 여유 ' + comma(t.gap) + '원)</li>'; }).join('')
      : '<li>이미 모든 총급여 경계를 넘었습니다 — 소득공제·세액공제를 최대한 챙기는 쪽이 유리합니다.</li>';
    var crossedTxt = r.crossed.length
      ? r.crossed.map(function (t) { return '<li><b>넘음</b> — 총급여 ' + comma(t.limit) + '원 경계: ' + esc(t.label) + '</li>'; }).join('')
      : '';

    var rentTxt = r.rent.eligible
      ? '월세 세액공제 대상입니다 — 총급여 8,000만 원 이하, 연 월세 1,000만 원 한도 × ' + pct(r.rent.rate, 0) + ' → 최대 ' + won(r.rent.credit) + '. (실제 공제는 낸 월세액 기준)'
      : '총급여 ' + manWon(g) + '로 월세 세액공제 대상(총급여 8,000만 원 이하)이 아닙니다.';

    return '<p class="rep-headline">연금저축·IRP ' + manWon(r.pensionMax.cap) + ' 넣으면 세액공제 ' + won(r.pensionMax.credit) + '</p>' +
      '<p class="rep-lead">총급여 ' + manWon(g) + ' 기준 세액공제율은 ' + pct(rate, 1) + '입니다(5,500만 원 이하 16.5% · 초과 13.2%). 연금계좌에 넣은 금액의 ' + pct(rate, 1) + '를 결정세액에서 바로 빼줍니다.</p>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>납입액</th><th>공제율</th><th>세액공제</th><th>반영 후 결정세액</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="callout"><div class="callout__title">성과급에 세액공제를 겹치면 <span>' + won(r.pensionMax.credit) + ' 절세</span></div><p>성과급으로 늘어난 세금 ' + won(r.delta.tax) + ' 중 상당 부분을 연금계좌 납입으로 되돌릴 수 있습니다. 다만 연금계좌는 만 55세 전에는 원칙적으로 인출할 수 없으니, 당장 쓸 돈은 남겨 두고 넣으세요.</p></div>' +
      '<div class="rep-sub">월세 세액공제</div>' +
      '<div class="callout"><div class="callout__title">' + (r.rent.eligible ? '대상' : '대상 아님') + ' <span>' + (r.rent.eligible ? '최대 ' + won(r.rent.credit) : '총급여 8,000만 원 초과') + '</span></div><p>' + esc(rentTxt) + '</p></div>' +
      '<div class="rep-sub">총급여 구간 경계 — 성과급이 선을 넘으면 공제가 줄어듭니다</div>' +
      '<ul class="bullet-list">' + crossedTxt + boundTxt + '</ul>' +
      '<div class="rep-sub">성과급과 함께 챙기면 좋은 공제</div>' +
      '<ul class="bullet-list">' +
        '<li><b>의료비 세액공제</b> — 총급여의 3%를 넘는 의료비 × 15% (난임시술 30%, 미숙아·선천성이상아 20%).</li>' +
        '<li><b>기부금 세액공제</b> — 기부금 × 15%, 1,000만 원 초과분은 30%.</li>' +
        '<li><b>보장성보험료</b> — 연 100만 원 한도 × 12%.</li>' +
        '<li><b>교육비</b> — 초·중·고 300만 원, 대학생 900만 원 한도 × 15% (본인은 한도 없음).</li>' +
        '<li><b>신용카드 등 소득공제</b> — 총급여 25% 초과 사용분의 카드 15% · 체크·현금영수증 30% · 전통시장·대중교통 40%.</li>' +
        '<li><b>주택청약종합저축</b> — 총급여 7,000만 원 이하 무주택 세대주, 연 300만 원 한도 40% 소득공제(2028년 12월 31일까지).</li>' +
      '</ul>';
  }

  function renderTimingBody(r) {
    var items = [
      '성과급은 실제로 지급받는 연도의 근로소득으로 잡힙니다 — 12월에 받으면 그해 총급여, 1월로 넘어가면 다음 해 총급여로 이동합니다. 지급일 한 달 차이로 세율 구간·공제 경계가 달라질 수 있습니다.',
      '퇴사 후에 지급되는 성과급도 실제 지급받는 연도에 근로소득으로 과세됩니다 — 퇴직 여부와 상관없이 받은 연도 기준입니다(지급 시 원천징수).',
      '그해에 퇴사하면 퇴직하는 달에 연말정산이 끝납니다 — 그 뒤에 성과급이 나오면 별도 정산 대상이 되어 5월 종합소득세 신고를 해야 할 수 있습니다.',
      '이직하면 같은 해 전·후 직장의 근로소득이 새 직장의 연말정산에서 합산됩니다 — 전 직장 원천징수영수증을 새 직장에 제출하세요.',
      '건강보험은 성과급을 포함한 보수총액으로 매월 부과되고 다음 해 정산됩니다 — 성과급이 크면 다음 해 보험료·정산액이 오를 수 있습니다.',
      '국민연금은 기준소득월액 상한(월 659만 원)이 있어, 상한을 넘는 고소득자는 성과급이 커도 연금 보험료가 더 늘지 않습니다.',
      '원천징수 비율 80%·120% 조정신청 — 미리 떼는 금액만 바꿀 뿐 1년 세금은 연말정산에서 똑같이 정해지므로, 80%를 택하면 그만큼 2월에 더 낼 수 있습니다.',
      'N잡 소득이 있으면 성과급으로 총급여가 커진 만큼 합산 세율이 올라 5월 종합소득세 추가 납부 가능성이 커집니다 — 분기별로 미리 계산해 두세요.'
    ];
    var lis = items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    return '<p class="rep-headline">성과급, 언제 받느냐로 세금이 달라집니다</p>' +
      '<p class="rep-lead">성과급의 귀속 연도·지급 시점·퇴사 시점을 확인하는 8가지 체크리스트입니다. 세법상 성과급은 귀속 시점이 까다로워 회사·국세청 해석에 따라 연도가 갈릴 수 있습니다.</p>' +
      '<ul class="bullet-list">' + lis + '</ul>' +
      '<div class="callout"><div class="callout__title">이 계산이 기준으로 삼은 것</div><p>2027년 귀속 세법 기준 · 총급여는 성과급 포함(비과세 식대 제외) · 부양가족 ' + r.input.dependents + '명·자녀 ' + r.input.children + '명 · 국민연금 2027년 10%(근로자 5%) · 건강보험 2026년 요율 잠정 적용 · 연금보험료공제·기본공제·근로소득세액공제·자녀세액공제·표준세액공제 반영.</p></div>' +
      '<p class="rep-note">위 내용은 소득세법·국세청 안내를 토대로 정리한 일반 정보이며 세무·노무 자문이 아닙니다. 실제 세액은 회사 급여규정과 공제 내역에 따라 달라질 수 있으니, 확정 신고 전에는 국세청 홈택스(126)나 세무 전문가에게 확인하세요.</p>';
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
    var d = r.delta;

    // ── head
    html += '<div class="result-head">' +
      '<div class="result-head__top"><button type="button" class="back-link" data-edit><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>다시 입력</button>' +
      '<span class="badge-pill">2027 기준</span></div>' +
      '<p class="eyebrow">2027 성과급 정산 리포트</p>' +
      '<h2 class="result-title">성과급 <em>' + won(d.net) + '</em><br>남습니다</h2>' +
      '<div class="meta-chips">' +
        '<span class="meta-chip">연봉 ' + manWon(r.input.salary) + ' · 성과급 ' + manWon(r.input.bonus) + '</span>' +
        '<span class="meta-chip">부양가족 ' + r.input.dependents + '명 · 자녀 ' + r.input.children + '명</span>' +
        '<span class="meta-chip">총급여 ' + manWon(r.withGross) + '</span>' +
      '</div>' +
    '</div>';

    // ── FREE 1: 성과급 세후 실수령액
    var keepRate = r.input.bonus > 0 ? d.net / r.input.bonus : 0;
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">BONUS TAKE-HOME · FREE</p><h3 class="block__title">성과급 세후 실수령액</h3></div><span class="block__aside">소득세 + 4대보험</span></div>' +
      '<div class="net-card">' +
        '<div class="net-card__label">성과급 세전</div>' +
        '<div class="net-card__num">' + comma(r.input.bonus) + '<span>원</span></div>' +
        '<div class="net-card__month">손에 남는 돈 <b>' + won(d.net) + '</b></div>' +
        '<div class="net-card__bar"><span style="width:' + Math.max(2, Math.min(100, keepRate * 100)).toFixed(1) + '%"></span></div>' +
        '<div class="net-card__row"><span>소득세 + 지방소득세</span><b>−' + won(d.tax) + ' (' + pct(d.taxRate, 1) + ')</b></div>' +
        '<div class="net-card__row"><span>4대보험 추가분</span><b>−' + won(d.insurance) + ' (' + pct(d.insuranceRate, 1) + ')</b></div>' +
        '<div class="net-card__row"><span>합계 부담률</span><b>' + pct(d.effectiveRate, 1) + '</b></div>' +
      '</div>' +
      '<div class="stat-chips">' +
        '<span class="stat-chip">총급여<b>' + manWon(r.withGross) + '</b></span>' +
        '<span class="stat-chip">적용 세율<b>' + pct(r.withBonus.bracketRate, 0) + '</b></span>' +
        '<span class="stat-chip">성과급 1만 원당<b>' + comma(Math.round(d.net / (r.input.bonus / 10000))) + '원</b></span>' +
      '</div>' +
      '<p class="rep-note">성과급을 넣기 전 연봉만의 연간 소득세는 ' + won(r.base.totalTax) + ', 성과급을 넣으면 ' + won(r.withBonus.totalTax) + '입니다. 이 차이 ' + won(d.tax) + '에 4대보험 추가분 ' + won(d.insurance) + '을 더한 금액이 성과급에서 빠집니다.</p>' +
    '</section>';

    // ── FREE 2: 세금 · 4대보험 분해
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">BREAKDOWN · FREE</p><h3 class="block__title">세금 · 4대보험 분해</h3></div><span class="block__aside">성과급으로 늘어난 만큼</span></div>' +
      '<div class="njob-grid">' +
        '<div class="njob-card"><span class="njob-card__tag">소득세 (지방세 포함)</span><b>' + won(d.tax) + '</b><small>소득세 ' + comma(d.incomeTax) + ' + 지방소득세 ' + comma(d.localTax) + '</small></div>' +
        '<div class="njob-card"><span class="njob-card__tag">4대보험 추가분</span><b>' + won(d.insurance) + '</b><small>국민연금 ' + comma(d.pension) + ' · 건강 ' + comma(d.health) + ' · 요양 ' + comma(d.ltc) + ' · 고용 ' + comma(d.employment) + '</small></div>' +
      '</div>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>항목</th><th>추가 금액</th><th>성과급 비중</th></tr></thead><tbody>' +
        '<tr><td>소득세</td><td>' + comma(d.incomeTax) + '원</td><td>' + pct(r.input.bonus ? d.incomeTax / r.input.bonus : 0, 2) + '</td></tr>' +
        '<tr><td>지방소득세 (10%)</td><td>' + comma(d.localTax) + '원</td><td>' + pct(r.input.bonus ? d.localTax / r.input.bonus : 0, 2) + '</td></tr>' +
        '<tr><td>국민연금</td><td>' + comma(d.pension) + '원</td><td>' + pct(r.input.bonus ? d.pension / r.input.bonus : 0, 2) + '</td></tr>' +
        '<tr><td>건강보험</td><td>' + comma(d.health) + '원</td><td>' + pct(r.input.bonus ? d.health / r.input.bonus : 0, 2) + '</td></tr>' +
        '<tr><td>장기요양보험</td><td>' + comma(d.ltc) + '원</td><td>' + pct(r.input.bonus ? d.ltc / r.input.bonus : 0, 2) + '</td></tr>' +
        '<tr><td>고용보험</td><td>' + comma(d.employment) + '원</td><td>' + pct(r.input.bonus ? d.employment / r.input.bonus : 0, 2) + '</td></tr>' +
        '<tr style="font-weight:700"><td>합계</td><td>' + comma(d.burden) + '원</td><td>' + pct(d.effectiveRate, 1) + '</td></tr>' +
      '</tbody></table></div>' +
      '<p class="rep-note">국민연금은 2027년 10%(근로자 5%), 건강보험은 2026년 7.19%(근로자 3.595%) 요율을 잠정 적용했습니다. 실제 공제액은 회사 급여명세서와 공단 고지가 기준입니다.</p>' +
    '</section>';

    // ── FREE 3: 총급여 구간 · 절세 한 줄
    var crossedHtml = r.crossed.length
      ? r.crossed.map(function (t) { return '<li><b>총급여 ' + comma(t.limit) + '원 경계를 넘습니다</b> — ' + esc(t.label) + '</li>'; }).join('')
      : '<li>이번 성과급으로 새로 넘는 총급여 경계는 없습니다.</li>';
    var nextBoundary = r.thresholds.filter(function (t) { return !t.already && !t.crossed; })[0];
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">WATCH &amp; SAVE · FREE</p><h3 class="block__title">총급여 구간 주의 · 절세 한 줄</h3></div><span class="block__aside">' + (r.crossed.length ? r.crossed.length + '개 경계' : '경계 없음') + '</span></div>' +
      '<div class="saving-list">' +
        '<div class="saving-row"><div class="saving-row__main"><b>총급여 경계 체크</b><ul class="bullet-list" style="margin:6px 0 0">' + crossedHtml +
          (nextBoundary ? '<li>다음 경계는 총급여 ' + comma(nextBoundary.limit) + '원(여유 ' + comma(nextBoundary.gap) + '원) — ' + esc(nextBoundary.label) + '</li>' : '') +
        '</ul></div></div>' +
        '<div class="saving-row"><div class="saving-row__main"><b>연금저축 · IRP 세액공제</b><p>총급여 ' + manWon(r.withGross) + ' 기준 세액공제율 ' + pct(r.pensionMax.rate, 1) + ' — 900만 원 넣으면 최대 <b>' + won(r.pensionMax.credit) + '</b>을 결정세액에서 뺍니다.</p></div></div>' +
        '<div class="saving-row"><div class="saving-row__main"><b>월세 세액공제</b><p>' + (r.rent.eligible ? '총급여 8,000만 원 이하 — 대상입니다. 연 월세 1,000만 원 한도 × ' + pct(r.rent.rate, 0) + ' (최대 ' + won(r.rent.credit) + ').' : '총급여 ' + manWon(r.withGross) + ' — 8,000만 원을 넘어 월세 세액공제 대상이 아닙니다.') + '</p></div></div>' +
      '</div>' +
    '</section>';

    // ── PREMIUM
    html += '<div class="premium-head" id="premium-head">' +
      '<div class="premium-head__row"><p class="eyebrow">FULL REPORT · 4 CHAPTERS</p>' +
        '<span class="lock-badge" id="lock-badge">' + ICON_LOCK + ' 잠금 상태</span></div>' +
      '<h3 class="section-title">2027 성과급 정산 리포트</h3>' +
      '<p class="premium-head__sub">아래 4챕터는 입력값으로 계산한 맞춤 분석입니다. 결제 후 받는 PDF 가이드북(8쪽)에는 누구나 자기 숫자로 다시 계산할 수 있는 공제표·세율표·체크리스트를 담았습니다.</p>' +
    '</div>';

    html += '<div class="premium-list">' +
      reportCard('01', 'breakdown', '성과급 세금 구조 분해', '총급여부터 결정세액까지 한 줄씩, 성과급 전후 비교와 4대보험 추가분', renderBreakdownBody(r), locked) +
      reportCard('02', 'withholding', '원천징수 vs 연말정산 — 지급 때와 확정 세금', '간이세액표 계산법, 정산에서 갈리는 5가지, 연말정산 일정과 개정세법', renderWithholdingBody(r), locked) +
      reportCard('03', 'saving', '성과급 절세 시뮬레이션', '연금저축·IRP 300·600·900만 원 세액공제, 월세 세액공제, 총급여 경계', renderSavingBody(r), locked) +
      reportCard('04', 'timing', '성과급 시점 · 퇴사 · 이직 체크리스트', '귀속 연도, 퇴사 후 성과급, 건강보험 정산, 원천징수 80%·120%', renderTimingBody(r), locked) +
    '</div>';

    html += '<footer class="footer">' +
      '<p class="footer__brand">월급줍줍 랩 <span>· 2027 성과급 정산 리포트</span></p>' +
      '<p class="footer__disc">본 서비스는 소득세법·지방세법 등 현행 세법을 바탕으로 한 참고용 추정 시뮬레이터이며, 세무·노무·법률 자문이나 신고 대행을 대신하지 않습니다. 실제 세액·보험료는 회사 급여규정, 공제 항목, 공단 고지에 따라 달라질 수 있습니다.</p>' +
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
      salary: manToWon(parseMan(salaryInput.value)),
      bonus: manToWon(parseMan(bonusInput.value)),
      dependents: state.input.dependents,
      children: state.input.children,
      meal: !!mealInput.checked
    };
  }

  function handleSubmit(e) {
    e.preventDefault();
    clearFormError();
    var sMan = parseMan(salaryInput.value);
    if (!sMan) {
      $('#block-salary').classList.add('has-error');
      return showFormError('연봉(세전)을 입력해 주세요. (예: 5,000)', salaryInput);
    }
    if (sMan < 1200) return showFormError('연봉은 1,200만 원 이상 입력해 주세요.', salaryInput);
    if (sMan > 50000) return showFormError('연봉은 5억 원 이하로 입력해 주세요.', salaryInput);
    var bMan = parseMan(bonusInput.value);
    if (!bMan) {
      $('#block-bonus').classList.add('has-error');
      return showFormError('성과급(세전)을 입력해 주세요. (예: 1,000)', bonusInput);
    }
    if (bMan < 10) return showFormError('성과급은 10만 원 이상 입력해 주세요.', bonusInput);
    if (bMan > 30000) return showFormError('성과급은 3억 원 이하로 입력해 주세요.', bonusInput);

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
      var man = formatInput(this, 6);
      state.input.salary = manToWon(man);
      syncChips(salaryChips, man);
      clearFormError();
    });
    salaryInput.addEventListener('blur', function () {
      var man = parseMan(this.value);
      if (man) { this.value = comma(man); syncChips(salaryChips, man); }
    });
    salaryChips.addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      var man = parseInt(chip.dataset.val, 10);
      salaryInput.value = comma(man);
      state.input.salary = manToWon(man);
      syncChips(salaryChips, man);
      clearFormError();
    });
    bonusInput.addEventListener('input', function () {
      var man = formatInput(this, 6);
      state.input.bonus = manToWon(man);
      syncChips(bonusChips, man);
      clearFormError();
    });
    bonusInput.addEventListener('blur', function () {
      var man = parseMan(this.value);
      if (man) { this.value = comma(man); syncChips(bonusChips, man); }
    });
    bonusChips.addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      var man = parseInt(chip.dataset.val, 10);
      bonusInput.value = comma(man);
      state.input.bonus = manToWon(man);
      syncChips(bonusChips, man);
      clearFormError();
    });

    $('#dep-minus').addEventListener('click', function () {
      state.input.dependents = Math.max(1, state.input.dependents - 1);
      depVal.textContent = String(state.input.dependents);
    });
    $('#dep-plus').addEventListener('click', function () {
      state.input.dependents = Math.min(10, state.input.dependents + 1);
      depVal.textContent = String(state.input.dependents);
    });
    $('#child-minus').addEventListener('click', function () {
      state.input.children = Math.max(0, state.input.children - 1);
      childVal.textContent = String(state.input.children);
    });
    $('#child-plus').addEventListener('click', function () {
      state.input.children = Math.min(5, state.input.children + 1);
      childVal.textContent = String(state.input.children);
    });

    $('#bonus-form').addEventListener('submit', handleSubmit);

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
    if (saved && saved.salary >= 12000000 && saved.bonus >= 100000) {
      try {
        var inp = E.normalizeInput(saved);
        state.input = { salary: inp.salary, bonus: inp.bonus, dependents: inp.dependents, children: inp.children, meal: inp.meal };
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
