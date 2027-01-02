/* 2027 실업급여(구직급여) 1분 계산기 — app.js (UI state, rendering, paywall) */
(function () {
  'use strict';

  var E = window.UnemploymentEngine;
  var LS_KEY = 'unemployment2027.profile.v1';
  var PRODUCT_URL = 'https://www.latpeed.com/products/SYzza'; // 래피드 14호 「2027 실업급여·구직급여 실전 가이드북」
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var won = E.formatWon;
  var comma = E.comma;
  function manWon(v) { return E.formatMan(v); }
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
    input: { leaveDate: '2027-01-02', hours: 8, wage3m: 9000000, age: 30, disabled: false, band: 2 },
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
  var dateInput = $('#leave-date');
  var wageInput = $('#wage3m');
  var hoursChips = $('#hours-chips');
  var wageChips = $('#wage-chips');
  var bandSeg = $('#band-seg');
  var ageVal = $('#age-val');
  var disabledInput = $('#disabled');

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
  function syncChips(chipsEl, val) {
    $$('.chip', chipsEl).forEach(function (c) {
      c.classList.toggle('active', parseInt(c.dataset.val, 10) === val);
    });
  }
  function syncBand(band) {
    $$('.seg__btn', bandSeg).forEach(function (b) {
      b.setAttribute('aria-pressed', parseInt(b.dataset.band, 10) === band ? 'true' : 'false');
    });
  }
  function updatePeriodHint() {
    var el = $('#period-hint');
    if (!el) return;
    var r = E.threeMonthsRange(dateInput.value);
    var d = E.threeMonthsDays(dateInput.value);
    if (r && d) el.textContent = '이직일 기준 3개월: ' + r.start + ' ~ ' + r.end + ' (' + d + '일).';
    else el.textContent = '';
  }
  function fillFormFromInput() {
    var inp = state.input;
    dateInput.value = inp.leaveDate;
    syncChips(hoursChips, inp.hours);
    wageInput.value = inp.wage3m > 0 ? comma(wonToMan(inp.wage3m)) : '';
    syncChips(wageChips, wonToMan(inp.wage3m));
    ageVal.textContent = String(inp.age);
    disabledInput.checked = !!inp.disabled;
    syncBand(inp.band);
    updatePeriodHint();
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
  function renderDaysBody(r) {
    var rows = r.schedule.map(function (s) {
      var last = s.round === r.schedule.length;
      return '<tr' + (last ? ' style="font-weight:700"' : '') + '><td>' + s.round + '회차' + (s.round === 1 ? ' (대기 7일 제외)' : '') + '</td><td>' + s.days + '일</td><td>' + comma(s.amount) + '원</td><td>' + comma(s.cumulative) + '원</td></tr>';
    }).join('');
    var bands = ['1년 미만', '1년 이상 3년 미만', '3년 이상 5년 미만', '5년 이상 10년 미만', '10년 이상'];
    var tableRows = bands.map(function (label, i) {
      var under = E.sotdTable[i][0], senior = E.sotdTable[i][1];
      var c1 = (i === r.input.band && !r.senior) ? ' style="color:#F1DFB8;font-weight:700"' : '';
      var c2 = (i === r.input.band && r.senior) ? ' style="color:#F1DFB8;font-weight:700"' : '';
      return '<tr><td>' + label + '</td><td' + c1 + '>' + under + '일' + (i === r.input.band && !r.senior ? ' ← 내 자리' : '') + '</td><td' + c2 + '>' + senior + '일' + (i === r.input.band && r.senior ? ' ← 내 자리' : '') + '</td></tr>';
    }).join('');

    return '<p class="rep-headline">내 소정급여일수는 ' + r.sotd + '일 — 회차별로 이렇게 들어옵니다</p>' +
      '<p class="rep-lead">대기기간 7일이 지나면 1차 실업인정에서 8일분을 받고, 그 뒤로는 4주(28일)마다 실업인정을 받아 남은 일수를 채웁니다. 아래 일정은 대기 7일·28일 주기를 가정한 예시이며, 실제 인정일수는 고용센터가 지정한 실업인정일에 따라 달라집니다.</p>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>회차</th><th>인정일수</th><th>예상 지급액</th><th>누적</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="callout"><div class="callout__title">총 ' + r.sotd + '일 × ' + comma(r.daily) + '원 <span>' + won(r.total) + '</span></div><p>수급기간은 이직일 다음 날(' + r.claimStart + ')부터 12개월 — <b>' + r.deadline + '</b>까지입니다. 이 기간 안에 소정급여일수를 다 쓰지 못하면 남은 일수는 받을 수 없으니, 일한 날·소득이 생기면 실업인정일마다 신고해 일정을 관리하세요.</p></div>' +
      '<div class="rep-sub">소정급여일수 표 — 내 자리 (고용보험법 제50조·별표 1)</div>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>피보험기간</th><th>50세 미만</th><th>50세 이상 · 장애인</th></tr></thead><tbody>' + tableRows + '</tbody></table></div>' +
      '<ul class="bullet-list">' +
        '<li><b>내 기준</b> — 만 ' + r.input.age + '세 · ' + E.constants.bandLabels[r.input.band] + (r.input.disabled ? ' · 장애인' : '') + ' → <b>' + r.sotd + '일</b>' + (r.senior ? ' (50세 이상·장애인 기준)' : ' (50세 미만 기준)') + '</li>' +
        '<li><b>피보험기간 합산</b> — 종전 사업장에서 자격을 상실한 날부터 3년 이내에 다시 취득했다면 종전 피보험기간을 합산합니다(제50조 제4항). 다만 구직급여를 이미 받은 기간은 제외합니다.</li>' +
        '<li><b>수급 요건은 별도</b> — 소정급여일수와 별개로 이직 전 18개월간 피보험 단위기간이 180일 이상이어야 합니다.</li>' +
        '<li><b>2027년 8시간 기준</b> — 1일 구직급여일액 ' + comma(r.daily) + '원 · 30일 환산 ' + comma(r.month30) + '원</li>' +
      '</ul>';
  }

  function renderReasonBody(r) {
    var items = [
      ['1', '근로조건 저하·임금체불·최저임금 미달·연장근로 제한 위반·휴업수당 미달', '이직일 전 1년 이내에 2개월 이상 발생해야 인정'],
      ['2', '종교·성별·신체장애·노조활동 등을 이유로 불합리한 차별대우', '사업장에서 차별대우를 받은 경우'],
      ['3', '성희롱·성폭력, 그 밖의 성적인 괴롭힘', '본인의 의사에 반해 당한 경우'],
      ['4', '직장 내 괴롭힘 (근로기준법 제76조의2)', '괴롭힘을 당한 경우'],
      ['5', '도산·폐업이 확실하거나 대량 감원이 예정된 경우', '회사 사정에 의한 이직'],
      ['6', '사업 양도·합병, 일부 사업 폐지·업종전환, 조직 축소, 기술혁신, 경영악화 등으로 퇴직 권고·희망 모집', '권고사직·명예퇴직 등'],
      ['7', '사업장 이전·전근, 배우자나 부양 친족과 동거를 위한 이사 등으로 통근 곤란', '통상 교통수단으로 왕복 3시간 이상'],
      ['8', '부모·동거 친족의 질병·부상으로 30일 이상 간호 필요, 휴가·휴직 불허', '간호가 필요한 기간 기준'],
      ['9', '중대재해 사업장에서 안전보건 시정명령을 받고도 시정기간까지 시정하지 않은 경우', '산업안전보건법 제2조 중대재해'],
      ['10', '체력 부족·질병·부상 등으로 업무 수행이 곤란하고 업무전환이나 휴직이 허용되지 않은 경우', '의사 소견서 등 객관적으로 인정'],
      ['11', '임신·출산, 8세 이하 또는 초등 2학년 이하 자녀 육아, 병역 의무로 계속 근무가 어려운데 휴가·휴직 불허', '육아·출산·병역 사유'],
      ['12', '법령 제정·개정으로 사업 내용이 위법해지거나 금지된 재화·용역을 취급하게 된 경우', '법령 변경에 따른 이직'],
      ['13', '정년 도래·계약기간 만료 등 그 밖에 통상의 다른 근로자도 이직했을 것이라고 객관적으로 인정되는 사정', '계약 만료·정년 포함']
    ];
    var rows = items.map(function (x) {
      return '<tr><td>' + x[0] + '</td><td>' + esc(x[1]) + '</td><td>' + esc(x[2]) + '</td></tr>';
    }).join('');
    return '<p class="rep-headline">자발적으로 그만뒀어도 인정되는 사유가 있습니다</p>' +
      '<p class="rep-lead">구직급여는 원칙적으로 비자발적 이직(권고사직·계약만료·해고 등)에 지급됩니다. 다만 고용보험법 시행규칙 별표 2가 정한 아래 13가지 정당한 이직 사유에 해당하면 자발적 퇴사라도 수급자격이 제한되지 않습니다. 이직확인서의 이직사유 코드가 실제와 다르면 고용24에서 처리여부를 확인하고 정정을 요청하세요.</p>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>구분</th><th>정당한 이직 사유</th><th>확인 포인트</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="callout"><div class="callout__title">1번 유형은 "기간" 요건을 꼭 확인 <span>1년 이내 2개월 이상</span></div><p>근로조건 저하·임금체불·최저임금 미달·연장근로 제한 위반·휴업수당 미달은 <b>이직일 전 1년 이내에 2개월 이상</b> 발생해야 인정됩니다. 급여명세서·근로계약서·문자·통장 내역처럼 시기를 보여 주는 자료를 모아 두세요.</p></div>' +
      '<ul class="bullet-list">' +
        '<li><b>이직확인서</b> — 사업주는 근로자 요청 시 10일 이내 발급해야 합니다. 고용24의 "이직확인서 처리여부 조회"에서 이직사유·평균임금·피보험단위기간이 맞는지 먼저 확인하세요.</li>' +
        '<li><b>수급자격 제한 사유</b> — 중대한 귀책사유로 해고되거나(제58조 제1호), 정당한 사유 없는 자발적 퇴사(제58조 제2호)는 수급자격이 제한됩니다.</li>' +
        '<li><b>판단은 고용센터</b> — 위 사유에 해당하더라도 증빙과 사실관계에 따라 결정됩니다. 신청 전 관할 고용센터 상담(1350)으로 확인하세요.</li>' +
      '</ul>';
  }

  function renderParttimeBody(r) {
    var d = r.daily;
    var half = Math.floor(r.sotd / 2);
    var earlyAmount = Math.round(half * d * 0.5);
    var work3 = d * 25;
    return '<p class="rep-headline">수급 중 알바도 됩니다 — 대신 신고는 반드시</p>' +
      '<p class="rep-lead">2027년 1월 1일부터 취업으로 보는 기준이 "월 소정근로시간 60시간"에서 <b>"1개월 보수 80만원"</b>으로 바뀝니다. 기준에 못 미치는 짧은 알바라도 일한 날짜와 소득은 실업인정일마다 신고해야 하며, 일한 날은 구직급여에서 빠집니다.</p>' +
      '<div class="rep-sub">2027년 취업 인정 기준 (고용보험법 시행규칙 제92조)</div>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>구분</th><th>취업으로 보는 기준</th></tr></thead><tbody>' +
        '<tr><td>한 달 보수</td><td>1개월 보수를 <b>80만원 이상</b>으로 정하고 근로 (2026년까지는 월 60시간·주 15시간)</td></tr>' +
        '<tr><td>계속 근로</td><td>보수를 적게 정했어도 <b>3개월 이상</b> 계속 근로</td></tr>' +
        '<tr><td>일용근로</td><td>일용근로자로 일한 <b>그날</b> (일하지 않은 날은 실업으로 인정)</td></tr>' +
        '<tr><td>하루 소득</td><td>근로 대가로 <b>구직급여일액(' + comma(d) + '원) 이상</b> 수령</td></tr>' +
        '<tr><td>사업자등록</td><td>사업자등록을 한 경우(휴업신고 등으로 실제 사업을 하지 않음을 증명하면 제외)</td></tr>' +
        '<tr><td>그 밖</td><td>가업 종사·다른 사업 참여·사회통념상 취업으로 인정되는 경우</td></tr>' +
      '</tbody></table></div>' +
      '<div class="callout"><div class="callout__title">예시 — 4주(28일) 중 3일 알바 <span>' + comma(d) + '원 × 25일 = ' + comma(work3) + '원</span></div><p>4주 실업인정 기간에 3일을 일했다면 일한 3일을 뺀 <b>25일분</b>(' + comma(work3) + '원)을 받습니다. 일용근로는 일한 그날만 취업으로 보므로 나머지 날은 그대로 인정됩니다. 현금·3.3% 프리랜서·아직 못 받은 임금도 모두 신고 대상이며, 신고하지 않으면 부정수급이 됩니다.</p></div>' +
      '<div class="rep-sub">조기재취업수당 — 빨리 재취업하면 남은 급여의 절반</div>' +
      '<ul class="bullet-list">' +
        '<li><b>요건</b> — 실업 신고일부터 14일이 지난 뒤 재취업하고, 재취업한 날의 전날 기준으로 소정급여일수를 <b>1/2 이상 남긴</b> 경우. 재취업 후 <b>12개월 이상</b> 계속 고용(65세 이상은 6개월 이상 인정)되어야 합니다.</li>' +
        '<li><b>제외</b> — 최후 이직 사업주(또는 관련 사업주)에 재고용, 실업 신고일 이전에 채용을 약속한 사업주, 공무원 채용, <b>월 300만원 이상</b> 임금을 받는 일자리(고용노동부고시 제2026-71호, 2026.11.1. 이후 수급자격 신청자부터), 조기재취업수당을 받은 날부터 2년 내 다시 받는 경우.</li>' +
        '<li><b>금액</b> — 구직급여일액 × 미지급일수 × 1/2. 내 소정급여일수(' + r.sotd + '일)의 절반인 <b>' + half + '일</b>을 남기고 재취업하면 <b>' + comma(earlyAmount) + '원</b>입니다.</li>' +
        '<li><b>신청</b> — 재취업한 날부터 12개월이 지난 뒤 관할 고용센터에 조기재취업수당청구서와 재직증명서·임금명세서 등을 제출합니다.</li>' +
      '</ul>';
  }

  function renderApplyBody(r) {
    var tl = [
      { when: '퇴사 직후', title: '① 이직확인서 요청 · 처리여부 확인', body: '사업주에게 이직확인서 발급을 요청합니다(요청받은 날부터 10일 이내 발급 의무). 고용24에서 "이직확인서 처리여부 조회"로 이직사유·평균임금·피보험단위기간이 맞는지 확인하세요.' },
      { when: '이직 후 지체없이', title: '② 고용24 구직신청 + 수급자격 신청자 온라인 교육', body: '고용24(고용보험)에서 구직신청(이력서 등록)을 하고 "수급자격 신청자 온라인 교육"을 수강합니다. 수료 후 14일 이내에 관할 고용센터에 방문해야 합니다.' },
      { when: '수급자격 신청일', title: '③ 관할 고용센터 방문 — 수급자격 인정 신청', body: '신분증을 지참하고 수급자격 인정 신청서·재취업활동계획서를 제출합니다. 접수일이 실업 신고일이 되고, 고용센터는 원칙적으로 14일 이내 수급자격 인정 여부를 결정·통지합니다.' },
      { when: '신청일 + 7일', title: '④ 대기기간 7일 → 첫 실업인정(약 8일분)', body: '실업 신고일부터 7일은 대기기간으로 급여가 지급되지 않습니다. 신청일로부터 15일째 되는 날 첫 실업인정을 받으면 대기기간을 뺀 8일분이 지급됩니다.' },
      { when: '이후 4주마다', title: '⑤ 실업인정 신청 → 지급', body: '고용센터가 지정한 실업인정일에 출석하거나 고용24에서 인터넷으로 실업인정을 신청합니다. 재취업활동 내역과 근로·소득 발생 여부를 신고하면 인정된 일수만큼 구직급여가 지급됩니다.' }
    ];
    var tlHtml = tl.map(function (x) {
      return '<div class="timeline__row"><span class="timeline__when">' + esc(x.when) + '</span><div><b>' + esc(x.title) + '</b><p>' + esc(x.body) + '</p></div></div>';
    }).join('');

    var changes = [
      ['1일 하한액', '8시간 기준 66,048원 → <b>68,480원</b> (2027 최저임금 10,700원 × 8시간 × 80%)'],
      ['상한액 최저임금 연동', '기초일액 상한 = 최저임금 × 8시간 × 1.374 = 117,614원 → 1일 <b>70,568원</b> (대통령령 제37052호, 2026.12.31. 공포, 2027.1.1. 시행). 2026.12.31.까지 이직자는 종전 68,100원'],
      ['고용보험 가입 기준', '월 소정근로시간 60시간 → <b>월 보수 80만원 이상</b>(2027.1.1. 시행). 한 사업장 보수가 80만원 미만이어도 여러 곳 합계가 80만원 이상이면 본인 신청으로 가입 가능'],
      ['실업급여 보험료율', '1.8% → <b>2.0%</b> (근로자·사업주 각 1.0%)'],
      ['기초일액 산정 (예고)', '2028.1.1. 이후 이직자부터 이직 전 3개월 평균임금 → 이직 전 1년간 월 보수 기준으로 변경 예정(법률 제21473호 제45조). 2027년 이직자는 현행 3개월 평균임금 그대로']
    ];
    var chRows = changes.map(function (c) { return '<tr><td>' + esc(c[0]) + '</td><td>' + c[1] + '</td></tr>'; }).join('');

    return '<p class="rep-headline">신청은 5단계 — 기한은 이직일 다음 날부터 12개월</p>' +
      '<p class="rep-lead">구직급여는 신청하면 일시불로 나오는 돈이 아니라, 실업을 신고하고 4주마다 실업인정을 받아 인정된 일수만큼 받는 돈입니다. 내 수급기간은 <b>' + r.claimStart + ' ~ ' + r.deadline + '</b>입니다.</p>' +
      '<div class="timeline">' + tlHtml + '</div>' +
      '<div class="rep-sub">2027년 1월 1일부터 달라진 점</div>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>항목</th><th>내용</th></tr></thead><tbody>' + chRows + '</tbody></table></div>' +
      '<div class="callout"><div class="callout__title">이 계산이 기준으로 삼은 것</div><p>2027년 1월 1일 시행 고용보험법·시행령·시행규칙과 고용노동부 고시 제2026-60호(최저임금 10,700원) 기준 · 이직일 ' + r.input.leaveDate + ' · 1일 소정근로시간 ' + r.input.hours + '시간 · 3개월 총급여 ' + comma(r.input.wage3m) + '원(' + r.days3m + '일) · 만 ' + r.input.age + '세 · ' + E.constants.bandLabels[r.input.band] + (r.input.disabled ? ' · 장애인' : '') + '. 일용근로자·예술인·노무제공자·자영업자는 별도 기준이 적용되어 이 계산에 포함되지 않습니다.</p></div>' +
      '<p class="rep-note">위 내용은 고용보험법·시행령·시행규칙과 고용노동부 안내를 토대로 정리한 일반 정보이며 노무·법률 자문이 아닙니다. 실제 수급자격과 지급액은 관할 고용센터의 결정이 기준이니, 신청 전 고용24(1350)나 고용센터에 확인하세요.</p>';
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
    var seniorTxt = r.senior ? '50세 이상·장애인 기준' : '50세 미만 기준';

    // ── head
    html += '<div class="result-head">' +
      '<div class="result-head__top"><button type="button" class="back-link" data-edit><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>다시 입력</button>' +
      '<span class="badge-pill">' + r.rule.year + ' 기준</span></div>' +
      '<p class="eyebrow">2027 실업급여(구직급여) 리포트</p>' +
      '<h2 class="result-title">하루 <em>' + comma(r.daily) + '원</em><br>총 ' + comma(r.total) + '원</h2>' +
      '<div class="meta-chips">' +
        '<span class="meta-chip">이직일 ' + r.input.leaveDate + '</span>' +
        '<span class="meta-chip">만 ' + r.input.age + '세 · ' + E.constants.bandLabels[r.input.band] + '</span>' +
        '<span class="meta-chip">' + r.input.hours + '시간 · ' + seniorTxt + '</span>' +
      '</div>' +
    '</div>';

    // ── FREE 1: 1일 구직급여액 · 예상 총 수급액
    var ratioToCap = r.capDaily > 0 ? Math.min(100, (r.daily / r.capDaily) * 100) : 0;
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">DAILY BENEFIT · FREE</p><h3 class="block__title">내 1일 구직급여액 · 예상 총 수급액</h3></div><span class="block__aside">' + r.rule.year + ' 상·하한 판정</span></div>' +
      '<div class="net-card">' +
        '<div class="net-card__label">구직급여일액 · 하루</div>' +
        '<div class="net-card__num">' + comma(r.daily) + '<span>원</span></div>' +
        '<div class="net-card__month">예상 총 수급액 <b>' + won(r.total) + '</b> (' + r.sotd + '일)</div>' +
        '<div class="net-card__bar"><span style="width:' + Math.max(2, ratioToCap).toFixed(1) + '%"></span></div>' +
        '<div class="net-card__row"><span>기초일액 (3개월 평균임금)</span><b>' + comma(r.avgDailyFloor) + '원</b></div>' +
        '<div class="net-card__row"><span>평균임금의 60%</span><b>' + comma(r.sixty) + '원</b></div>' +
        '<div class="net-card__row"><span>2027 하한액 (' + r.input.hours + '시간)</span><b>' + comma(r.lower) + '원</b></div>' +
        '<div class="net-card__row"><span>2027 상한액</span><b>' + comma(r.capDaily) + '원</b></div>' +
        '<div class="net-card__row"><span>적용 판정</span><b>' + r.basisLabel + '</b></div>' +
      '</div>' +
      '<div class="stat-chips">' +
        '<span class="stat-chip">소정급여일수<b>' + r.sotd + '일</b></span>' +
        '<span class="stat-chip">30일 환산<b>' + comma(r.month30) + '원</b></span>' +
        '<span class="stat-chip">수급기간 만료<b>' + r.deadline + '</b></span>' +
      '</div>' +
      '<p class="rep-note">' + esc(r.basisNote) + ' 상·하한 금액은 ' + r.rule.year + '년 1월 1일 기준(최저임금 ' + comma(r.rule.minWage) + '원)이며, 실제 지급액은 고용센터 결정이 기준입니다.</p>' +
    '</section>';

    // ── FREE 2: 계산 분해
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">BREAKDOWN · FREE</p><h3 class="block__title">기초일액 → 60% → 상·하한 분해</h3></div><span class="block__aside">' + r.range.start + ' ~ ' + r.range.end + '</span></div>' +
      '<div class="njob-grid">' +
        '<div class="njob-card"><span class="njob-card__tag">1일 구직급여액</span><b>' + won(r.daily) + '</b><small>' + r.basisLabel + '</small></div>' +
        '<div class="njob-card"><span class="njob-card__tag">예상 총 수급액</span><b>' + won(r.total) + '</b><small>' + r.sotd + '일 × ' + comma(r.daily) + '원</small></div>' +
      '</div>' +
      '<div class="table-wrap"><table class="tool-table"><thead><tr><th>단계</th><th>계산</th><th>금액</th></tr></thead><tbody>' +
        '<tr><td>① 3개월 총급여</td><td>이직 전 3개월(' + r.days3m + '일) 세전 임금 합계</td><td>' + comma(r.input.wage3m) + '원</td></tr>' +
        '<tr><td>② 기초일액</td><td>' + comma(r.input.wage3m) + ' ÷ ' + r.days3m + '일</td><td>' + comma(r.avgDailyFloor) + '원</td></tr>' +
        '<tr><td>③ 평균임금 60%</td><td>' + comma(r.avgDailyFloor) + ' × 60%</td><td>' + comma(r.sixty) + '원</td></tr>' +
        '<tr><td>④ 하한액</td><td>최저임금 ' + comma(r.rule.minWage) + ' × ' + r.input.hours + '시간 × 80%</td><td>' + comma(r.lower) + '원</td></tr>' +
        '<tr><td>⑤ 상한액</td><td>' + esc(r.rule.capNote) + '</td><td>' + comma(r.capDaily) + '원</td></tr>' +
        '<tr style="font-weight:700"><td>⑥ 적용 구직급여일액</td><td>' + r.basisLabel + '</td><td>' + comma(r.daily) + '원</td></tr>' +
      '</tbody></table></div>' +
      '<p class="rep-note">기초일액이 최저기초일액(최저임금 × 1일 소정근로시간 = ' + comma(r.minBase) + '원)보다 낮거나 60% 금액이 하한보다 적으면 하한액을 지급하고(고용보험법 제46조 제2항), 기초일액이 상한(기초일액 상한 ' + comma(r.capBase) + '원)을 넘으면 상한액을 지급합니다.</p>' +
    '</section>';

    // ── FREE 3: 체크 3줄
    var seniorDelta = (!r.senior ? (E.scheduledBenefitDays(r.input.band, 50, true) - r.sotd) : 0);
    html += '<section class="block">' +
      '<div class="block__head"><div><p class="block__kicker">CHECK · FREE</p><h3 class="block__title">소정급여일수 · 신청 기한 체크</h3></div><span class="block__aside">3가지 확인</span></div>' +
      '<div class="saving-list">' +
        '<div class="saving-row"><div class="saving-row__main"><b>상·하한 판정 — ' + r.basisLabel + '</b><p>' + esc(r.basisNote) + '</p></div></div>' +
        '<div class="saving-row"><div class="saving-row__main"><b>소정급여일수 — ' + r.sotd + '일</b><p>만 ' + r.input.age + '세 · ' + E.constants.bandLabels[r.input.band] + ' → ' + r.sotd + '일' + (r.senior ? ' (50세 이상·장애인 기준)' : (seniorDelta > 0 ? ' · 만 50세 이상이거나 장애인이면 ' + E.scheduledBenefitDays(r.input.band, 50, true) + '일(+' + seniorDelta + '일)' : '')) + '. 이직 전 18개월간 피보험 단위기간 180일 이상이어야 수급 요건이 됩니다.</p></div></div>' +
        '<div class="saving-row"><div class="saving-row__main"><b>신청 기한 — ' + r.deadline + '까지</b><p>수급기간은 이직일 다음 날(' + r.claimStart + ')부터 12개월입니다. 실업 신고일부터 7일은 대기기간으로 급여가 없고, 첫 실업인정(약 8일분)부터 지급됩니다.</p></div></div>' +
      '</div>' +
    '</section>';

    // ── PREMIUM
    html += '<div class="premium-head" id="premium-head">' +
      '<div class="premium-head__row"><p class="eyebrow">FULL REPORT · 4 CHAPTERS</p>' +
        '<span class="lock-badge" id="lock-badge">' + ICON_LOCK + ' 잠금 상태</span></div>' +
      '<h3 class="section-title">2027 실업급여 실전 리포트</h3>' +
      '<p class="premium-head__sub">아래 4챕터는 입력값으로 계산한 맞춤 분석입니다. 결제 후 받는 PDF 가이드북(8쪽)에는 누구나 자기 숫자로 다시 계산할 수 있는 표·체크리스트·절차를 담았습니다.</p>' +
    '</div>';

    html += '<div class="premium-list">' +
      reportCard('01', 'days', '소정급여일수 캘린더 &amp; 회차별 입금 일정', '4주 실업인정 회차별 예상 지급액과 누적액, 연령·가입기간별 소정급여일수 표', renderDaysBody(r), locked) +
      reportCard('02', 'reason', '퇴사 사유 진단 — 자발적 퇴사도 인정되는 13가지', '고용보험법 시행규칙 별표 2 정당한 이직 사유와 이직확인서 확인법', renderReasonBody(r), locked) +
      reportCard('03', 'parttime', '수급 중 알바·소득 · 조기재취업수당', '2027 취업 인정 기준(월 보수 80만원), 신고 의무, 일한 날 차감, 조기재취업수당', renderParttimeBody(r), locked) +
      reportCard('04', 'apply', '신청 5단계 절차 · 서류 · 2027 달라진 점', '이직확인서부터 실업인정까지, 2027 상한 연동·가입기준·보험료율 변경', renderApplyBody(r), locked) +
    '</div>';

    html += '<footer class="footer">' +
      '<p class="footer__brand">월급줍줍 랩 <span>· 2027 실업급여(구직급여) 리포트</span></p>' +
      '<p class="footer__disc">본 서비스는 2027년 1월 1일 시행 고용보험법·시행령·시행규칙과 고용노동부 고시를 바탕으로 한 참고용 추정 시뮬레이터이며, 노무·법률 자문이나 수급자격 대행을 대신하지 않습니다. 실제 지급액과 수급자격은 관할 고용센터의 결정이 기준입니다.</p>' +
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
      leaveDate: dateInput.value,
      hours: state.input.hours,
      wage3m: manToWon(parseMan(wageInput.value)),
      age: state.input.age,
      disabled: !!disabledInput.checked,
      band: state.input.band
    };
  }

  function handleSubmit(e) {
    e.preventDefault();
    clearFormError();
    var d = String(dateInput.value || '');
    if (!E.parseDate(d)) {
      $('#block-date').classList.add('has-error');
      return showFormError('이직일(퇴사일)을 입력해 주세요.', dateInput);
    }
    if (d < E.constants.dateMin || d > E.constants.dateMax) {
      $('#block-date').classList.add('has-error');
      return showFormError('이직일은 2026년 1월 1일 ~ 2027년 12월 31일 사이로 입력해 주세요.', dateInput);
    }
    var wMan = parseMan(wageInput.value);
    if (!wMan) {
      $('#block-wage').classList.add('has-error');
      return showFormError('이직 전 3개월 총급여(세전)를 입력해 주세요. (예: 900)', wageInput);
    }
    if (wMan < 300) return showFormError('3개월 총급여는 300만 원 이상 입력해 주세요. (월 약 100만 원)', wageInput);
    if (wMan > 30000) return showFormError('3개월 총급여는 3억 원 이하로 입력해 주세요.', wageInput);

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

    dateInput.addEventListener('change', function () {
      state.input.leaveDate = this.value;
      updatePeriodHint();
      clearFormError();
    });

    hoursChips.addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      var h = parseInt(chip.dataset.val, 10);
      state.input.hours = h;
      syncChips(hoursChips, h);
      clearFormError();
    });

    wageInput.addEventListener('input', function () {
      var man = formatInput(this, 6);
      state.input.wage3m = manToWon(man);
      syncChips(wageChips, man);
      clearFormError();
    });
    wageInput.addEventListener('blur', function () {
      var man = parseMan(this.value);
      if (man) { this.value = comma(man); syncChips(wageChips, man); }
    });
    wageChips.addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      var man = parseInt(chip.dataset.val, 10);
      wageInput.value = comma(man);
      state.input.wage3m = manToWon(man);
      syncChips(wageChips, man);
      clearFormError();
    });

    $('#age-minus').addEventListener('click', function () {
      state.input.age = Math.max(E.constants.ageMin, state.input.age - 1);
      ageVal.textContent = String(state.input.age);
    });
    $('#age-plus').addEventListener('click', function () {
      state.input.age = Math.min(E.constants.ageMax, state.input.age + 1);
      ageVal.textContent = String(state.input.age);
    });

    disabledInput.addEventListener('change', function () {
      state.input.disabled = !!this.checked;
    });

    bandSeg.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.seg__btn') : null;
      if (!b) return;
      var band = parseInt(b.dataset.band, 10);
      state.input.band = band;
      syncBand(band);
    });

    $('#unemp-form').addEventListener('submit', handleSubmit);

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
    if (saved && saved.leaveDate && saved.wage3m >= 3000000) {
      try {
        var inp = E.normalizeInput(saved);
        state.input = { leaveDate: inp.leaveDate, hours: inp.hours, wage3m: inp.wage3m, age: inp.age, disabled: inp.disabled, band: inp.band };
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
