/*!
 * 월급줍줍 랩 — 2026 연말정산·N잡러 1분 환급 진단 (UI)
 * 외부 전송 없음: 모든 계산은 브라우저 안에서만 이루어집니다.
 */
(function () {
  'use strict';

  var E = window.TaxRefundEngine;
  if (!E) {
    if (window.console) console.error('TaxRefundEngine을 불러오지 못했어요.');
    return;
  }

  var $ = function (id) { return document.getElementById(id); };
  var won = E.formatWon;
  var toMan = E.formatMan;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function comma(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function parseMan(value) {
    var digits = String(value || '').replace(/[^\d]/g, '');
    var n = parseInt(digits, 10);
    return isFinite(n) && n > 0 ? n : 0;
  }

  // ---------------------------------------------------------------------
  // 상태
  // ---------------------------------------------------------------------
  var state = {
    view: 'landing',
    result: null,
    unlocked: false,
    rentEnabled: false,
    hasSideJob: false,
    dependents: 1
  };

  // ---------------------------------------------------------------------
  // DOM 참조
  // ---------------------------------------------------------------------
  var views = {
    landing: $('view-landing'),
    form: $('view-form'),
    result: $('view-result')
  };

  var grossInput = $('gross');
  var grossSlider = $('gross-slider');
  var grossChips = $('gross-chips');
  var grossError = $('gross-error');
  var cardGross = $('card-gross');

  var prepaidInput = $('prepaid');
  var prepaidField = $('prepaid-field');
  var prepaidAuto = $('prepaid-auto');
  var prepaidHint = $('prepaid-hint');

  var cardInput = $('card');
  var debitInput = $('debit');
  var rentSegment = $('rent-segment');
  var rentPanel = $('rent-panel');
  var rentInput = $('rent');
  var noHomeCheck = $('nohome');
  var rentWarn = $('rent-warn');
  var pensionInput = $('pension');
  var pensionChips = $('pension-chips');
  var sidejobSegment = $('sidejob-segment');
  var depMinus = $('dep-minus');
  var depPlus = $('dep-plus');
  var depVal = $('dependents-val');

  var resultHero = $('result-hero');
  var resultBadges = $('result-badges');
  var resultBreakdown = $('result-breakdown');
  var lockedStage = $('locked-stage');
  var lockedList = $('locked-list');
  var unlockedContent = $('unlocked-content');
  var lockPill = $('lock-pill');
  var paywallSub = $('paywall-sub');
  var bottomPayBar = $('bottom-pay-bar');
  var paywallSection = $('paywall');

  // ---------------------------------------------------------------------
  // 화면 전환
  // ---------------------------------------------------------------------
  function showView(name) {
    state.view = name;
    Object.keys(views).forEach(function (key) {
      views[key].classList.toggle('hidden', key !== name);
    });
    window.scrollTo(0, 0);
    syncBottomPayBar();
  }

  // ---------------------------------------------------------------------
  // 하단 고정 결제 바 — 무료 결과를 읽는 동안에는 숨기고, 첫 번째 잠금
  // 미리보기가 화면 하단에 다가올 때(is-visible) 부드럽게 나타났다가, 위로
  // 다시 스크롤하면 다시 숨긴다.
  // ---------------------------------------------------------------------
  var paywallObserver = null;

  function isLockedResult() {
    return state.view === 'result' && !state.unlocked;
  }

  function payBarAnchor() {
    return document.querySelector('#locked-stage .preview-row') || lockedStage || paywallSection;
  }

  function updateBottomPayBar() {
    if (!bottomPayBar) return;
    var show = false;
    if (isLockedResult()) {
      document.body.classList.add('has-bottom-pay-bar');
      bottomPayBar.hidden = false;
      var anchor = payBarAnchor();
      if (anchor) show = anchor.getBoundingClientRect().top < window.innerHeight * 0.9;
    } else {
      document.body.classList.remove('has-bottom-pay-bar');
      bottomPayBar.hidden = true;
    }
    bottomPayBar.classList.toggle('is-visible', show);
  }

  function watchPaywall() {
    if (paywallObserver) { paywallObserver.disconnect(); paywallObserver = null; }
    if (!isLockedResult()) return;
    var anchor = payBarAnchor();
    if (!anchor || typeof IntersectionObserver === 'undefined') return;
    paywallObserver = new IntersectionObserver(function () {
      updateBottomPayBar();
    }, { root: null, rootMargin: '0px 0px -80px 0px', threshold: 0 });
    paywallObserver.observe(anchor);
  }

  function syncBottomPayBar() {
    if (isLockedResult()) watchPaywall();
    else if (paywallObserver) { paywallObserver.disconnect(); paywallObserver = null; }
    updateBottomPayBar();
  }

  window.addEventListener('scroll', updateBottomPayBar, { passive: true });
  window.addEventListener('resize', updateBottomPayBar, { passive: true });

  // ---------------------------------------------------------------------
  // 입력 보조
  // ---------------------------------------------------------------------
  function formatNumericInput(el) {
    var digits = el.value.replace(/[^\d]/g, '').slice(0, 9);
    el.value = digits ? comma(parseInt(digits, 10)) : '';
    return digits ? parseInt(digits, 10) : 0;
  }

  function setSliderFill() {
    if (!grossSlider) return;
    var min = Number(grossSlider.min);
    var max = Number(grossSlider.max);
    var v = Number(grossSlider.value);
    var pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
    grossSlider.style.setProperty('--fill', Math.max(0, Math.min(100, pct)) + '%');
  }

  function syncGrossChips(val) {
    if (!grossChips) return;
    Array.prototype.forEach.call(grossChips.querySelectorAll('.chip'), function (chip) {
      chip.classList.toggle('active', Number(chip.getAttribute('data-val')) === val);
    });
  }

  function syncPensionChips(val) {
    if (!pensionChips) return;
    Array.prototype.forEach.call(pensionChips.querySelectorAll('.chip'), function (chip) {
      chip.classList.toggle('active', Number(chip.getAttribute('data-val')) === val);
    });
  }

  function updatePrepaidUI() {
    var grossMan = parseMan(grossInput.value);
    var auto = prepaidAuto.checked;
    var est = grossMan > 0 ? E.estimatePrepaid(grossMan * 10000) : 0;

    prepaidField.classList.toggle('disabled', auto);
    prepaidInput.disabled = auto;

    if (auto) {
      prepaidInput.value = '';
      prepaidInput.placeholder = grossMan > 0 ? '약 ' + comma(Math.round(est / 10000)) : '자동 추정 중';
      prepaidHint.textContent = grossMan > 0
        ? '연봉 기준 자동 추정: 약 ' + won(est) + ' (' + toMan(est) + '만 원) · 본인 1인·추가 공제 없음 가정'
        : '연봉을 입력하면 자동 추정 금액을 보여드려요.';
    } else {
      prepaidInput.placeholder = '예: ' + (grossMan > 0 ? comma(Math.round(est / 10000)) : '96');
      prepaidHint.textContent = '급여명세서의 누적 소득세 또는 홈택스 지급명세서 금액을 만 원 단위로 입력하세요.';
    }
  }

  function setSegment(container, value) {
    if (!container) return;
    Array.prototype.forEach.call(container.querySelectorAll('button'), function (btn) {
      var on = btn.getAttribute('data-val') === value;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function updateDependentsUI() {
    depVal.textContent = String(state.dependents);
    depMinus.disabled = state.dependents <= 1;
    depPlus.disabled = state.dependents >= 10;
  }

  function collectInput() {
    var grossMan = parseMan(grossInput.value);
    var auto = prepaidAuto.checked;
    var prepaidMan = auto ? 0 : parseMan(prepaidInput.value);
    return {
      gross: grossMan * 10000,
      dependents: state.dependents,
      prepaidMode: auto ? 'auto' : 'manual',
      prepaid: prepaidMan * 10000,
      card: parseMan(cardInput.value) * 10000,
      debit: parseMan(debitInput.value) * 10000,
      rentEnabled: state.rentEnabled,
      noHome: state.rentEnabled && noHomeCheck.checked,
      rent: state.rentEnabled ? parseMan(rentInput.value) * 10000 : 0,
      pension: parseMan(pensionInput.value) * 10000,
      hasSideJob: state.hasSideJob
    };
  }

  // ---------------------------------------------------------------------
  // 결과 렌더링 — 상단 히어로
  // ---------------------------------------------------------------------
  function renderHero(res) {
    var core = res.core;
    var refund = res.refund;
    var type = res.refundType;
    var cls = type === 'due' ? ' due' : (type === 'zero' ? ' zero' : '');
    var label = type === 'due' ? '예상 추가 납부액' : '예상 환급액';
    var tag = type === 'refund' ? '환급 예상' : (type === 'due' ? '추가 납부 예상' : '환급·납부 없음');
    var sign = type === 'refund' ? '+' : (type === 'due' ? '−' : '');
    var absRefund = Math.abs(refund);

    var barHtml = '';
    var legendHtml = '';
    var totalBar = type === 'due' ? Math.max(core.decisionTax, 1) : Math.max(res.prepaid, 1);

    if (type === 'refund') {
      var decPct = Math.max(0, Math.min(100, Math.round((core.decisionTax / totalBar) * 100)));
      barHtml = '<div class="seg-decision" style="width:' + decPct + '%"></div>' +
        '<div class="seg-refund" style="width:' + (100 - decPct) + '%"></div>';
      legendHtml = '<span>결정세액 <b class="num">' + won(core.decisionTax) + '</b></span>' +
        '<span>환급 <b class="num">+' + won(refund) + '</b></span>';
    } else if (type === 'due') {
      var paidPct = Math.max(0, Math.min(100, Math.round((res.prepaid / totalBar) * 100)));
      barHtml = '<div class="seg-decision" style="width:' + paidPct + '%"></div>' +
        '<div class="seg-due" style="width:' + (100 - paidPct) + '%"></div>';
      legendHtml = '<span>기납부 <b class="num">' + won(res.prepaid) + '</b></span>' +
        '<span>추가 납부 <b class="num">' + won(absRefund) + '</b></span>';
    } else {
      barHtml = '<div class="seg-refund" style="width:100%"></div>';
      legendHtml = '<span>기납부·결정세액 <b class="num">' + won(res.prepaid) + '</b></span><span>차액 없음</span>';
    }

    var html = '' +
      '<div class="result-hero-card' + cls + '">' +
        '<div class="res-top">' +
          '<span class="res-eyebrow">2026년 귀속 연말정산 진단</span>' +
          '<span class="res-tag">' + tag + '</span>' +
        '</div>' +
        '<div class="res-label">' + label + '</div>' +
        '<div class="res-amount num">' + sign + '<span>' + comma(absRefund) + '</span><small>원</small></div>' +
        '<div class="res-sub">기납부세액 ' + won(res.prepaid) + ' − 결정세액 ' + won(core.decisionTax) + '</div>' +
        '<div class="res-bar" role="img" aria-label="기납부세액과 결정세액 비교">' + barHtml + '</div>' +
        '<div class="res-bar-legend">' + legendHtml + '</div>' +
        '<div class="res-chips">' +
          '<span class="res-chip">총급여 ' + comma(Math.round(res.input.gross / 10000)) + '만 원</span>' +
          '<span class="res-chip">기납부세액 ' + (res.prepaidSource === 'estimated' ? '자동 추정' : '직접 입력') + '</span>' +
          '<span class="res-chip">과세표준 ' + won(core.taxableIncome) + '</span>' +
          '<span class="res-chip">산출세액 ' + won(core.outputTax) + '</span>' +
        '</div>' +
      '</div>';

    if (res.prepaidSource === 'estimated') {
      html += '<div class="est-note"><span aria-hidden="true">ℹ️</span><span>기납부세액은 연봉 기준 자동 추정값(본인 1인·추가 공제 없음 가정)이에요. 실제 급여명세서·홈택스 금액과 다를 수 있어요.</span></div>';
    } else {
      html += '<div class="est-note"><span aria-hidden="true">ℹ️</span><span>직접 입력하신 기납부세액 기준이에요. 급여명세서의 누적 소득세와 대조해 보세요.</span></div>';
    }

    if (res.input.hasSideJob) {
      html += '<div class="note-banner"><span aria-hidden="true">💼</span><div><b>N잡 사업소득이 있어요.</b> 이 결과는 근로소득분만 반영했으며, 내년 5월 종합소득세에서 사업소득이 합산 과세돼요.</div></div>';
    }

    resultHero.innerHTML = html;
  }

  // ---------------------------------------------------------------------
  // 결과 렌더링 — 배지·인사이트·유의사항
  // ---------------------------------------------------------------------
  function renderBadges(res) {
    var missed = res.missed;
    var itemsTitle = missed.items.map(function (it) { return it.title; }).join(', ');
    var html = '' +
      '<div class="diagnosis-row">' +
        '<div class="diag-tile">' +
          '<div class="t-label">놓치고 있는 공제 항목</div>' +
          '<div class="t-value ' + (missed.count > 0 ? 'amber' : 'green') + '">' + missed.count + '개</div>' +
          '<div class="t-sub">' + (missed.count > 0 ? esc(itemsTitle) : '현재 입력 기준 없음') + '</div>' +
        '</div>' +
        '<div class="diag-tile">' +
          '<div class="t-label">12/31 전 최대 절세</div>' +
          '<div class="t-value ' + (missed.maxSaving > 0 ? 'green' : '') + '">' + (missed.maxSaving > 0 ? '+' + won(missed.maxSaving) : '0원') + '</div>' +
          '<div class="t-sub">놓친 공제 모두 실행 시 절세 합계</div>' +
        '</div>' +
      '</div>' +
      '<div style="margin-top:8px">' +
        (missed.count > 0
          ? '<div class="badge-missed"><span aria-hidden="true">⚠️</span><span>내가 놓치고 있는 공제 항목</span><span class="count">' + missed.count + '개</span></div>'
          : '<div class="badge-missed none"><span aria-hidden="true">✅</span><span>놓친 공제 없음 — 지금 공제는 알차게 챙겼어요</span></div>') +
      '</div>' +
      '<div class="insight-banner"><span class="spark" aria-hidden="true">✨</span><span>' + esc(res.insight) + '</span></div>';

    (missed.notes || []).forEach(function (note) {
      html += '<div class="note-banner"><span aria-hidden="true">ℹ️</span><div><b>' + esc(note.title) + '</b> · ' + esc(note.text) + '</div></div>';
    });

    resultBadges.innerHTML = html;
  }

  // ---------------------------------------------------------------------
  // 결과 렌더링 — 계산 내역
  // ---------------------------------------------------------------------
  function renderBreakdown(res) {
    var c = res.core;
    var cd = c.cardDeduction;
    var refundLabel = res.refundType === 'due' ? '예상 추가 납부액' : (res.refundType === 'zero' ? '환급·납부 차액' : '예상 환급액');
    var refundSign = res.refundType === 'due' ? '−' : (res.refundType === 'refund' ? '+' : '');

    var html = '' +
      '<div class="card breakdown">' +
        '<h3>계산 내역</h3>' +
        '<div class="bd-group">' +
          '<div class="bd-row"><span>총급여</span><span class="num">' + won(res.input.gross) + '</span></div>' +
          '<div class="bd-row"><span>− 근로소득공제</span><span class="num">' + won(c.earnedDeduction) + '</span></div>' +
          '<div class="bd-row"><span>− 4대보험 근사 공제 (9.717%)</span><span class="num">' + won(c.socialInsurance) + '</span></div>' +
          '<div class="bd-row"><span>− 기본 인적공제 (' + res.input.dependents + '명 × 150만 원)</span><span class="num">' + won(c.basicPersonal) + '</span></div>' +
          '<div class="bd-row"><span>− 신용카드 등 소득공제 (한도 ' + toMan(cd.cap) + '만)</span><span class="num">' + won(cd.deduction) + '</span></div>' +
          '<div class="bd-row total"><span>과세표준</span><span class="num">' + won(c.taxableIncome) + '</span></div>' +
        '</div>' +
        '<div class="bd-group">' +
          '<div class="bd-row"><span>산출세액 (' + Math.round(c.bracketRate * 100) + '% 구간)</span><span class="num">' + won(c.outputTax) + '</span></div>' +
          '<div class="bd-row"><span>− 근로소득세액공제</span><span class="num">' + won(c.earnedTaxCredit) + '</span></div>' +
          '<div class="bd-row"><span>− 연금계좌 세액공제 (한도 900만)</span><span class="num">' + won(c.pensionCredit.credit) + '</span></div>' +
          '<div class="bd-row"><span>− 월세 세액공제 (한도 1,000만)</span><span class="num">' + won(c.rentCredit.credit) + '</span></div>' +
          '<div class="bd-row total"><span>결정세액</span><span class="num">' + won(c.decisionTax) + '</span></div>' +
        '</div>' +
        '<div class="bd-group" style="margin-bottom:0">' +
          '<div class="bd-row result-row"><span>기납부세액 ' + (res.prepaidSource === 'estimated' ? '(자동 추정)' : '(직접 입력)') + '</span><span class="num">' + won(res.prepaid) + '</span></div>' +
          '<div class="bd-row total"><span>' + refundLabel + '</span><span class="num">' + refundSign + won(Math.abs(res.refund)) + '</span></div>' +
        '</div>' +
        '<p class="assumption">2026년 귀속 세법 기준 · 4대보험은 2026년 근로자 부담률 9.717% 근사치 · 연금계좌 세액공제율은 지방소득세 포함 안내 기준(16.5%/13.2%) · 자녀 수에 따른 카드 한도 상향과 의료비·교육비·자녀세액공제·표준세액공제 등 입력 항목 외 공제는 제외 · 지방소득세(소득세의 10%)는 별도</p>' +
      '</div>';

    resultBreakdown.innerHTML = html;
  }

  // ---------------------------------------------------------------------
  // 결과 렌더링 — 페이월 & 맞춤 처방전
  // ---------------------------------------------------------------------
  function tagClass(tag) {
    if (tag === '필수' || tag === '해당' || tag === '검토') return tag;
    if (tag === '요건 확인') return '요건-확인';
    return '';
  }

  function buildLockedPreview(res) {
    var deltas = res.sims.filter(function (s) { return s.delta && s.delta > 0; }).map(function (s) {
      return s.title.split(' ')[0] + ' +' + won(s.delta);
    });
    var simPreview = deltas.length ? deltas.slice(0, 3).join(' · ') : '내 입력값 기준 추가 절세 시나리오';
    var docCount = res.docs.reduce(function (n, g) { return n + g.items.length; }, 0);
    var njobPreview = '한계세율 ' + Math.round(res.marginalRate * 100) + '% · 경비율 · 노란우산 · 건강보험료 6가지';

    var rows = [
      { no: '①', title: '항목별 정확히 얼마 더 돌려받는가', desc: simPreview },
      { no: '②', title: '회사/홈택스 제출 필수 서류 체크리스트 3종', desc: '총 ' + docCount + '개 항목 · 회사 제출 / 홈택스 간소화 / N잡 5월 신고' },
      { no: '③', title: 'N잡러 5월 종합소득세 합산 주의사항 & 경비 전략', desc: njobPreview }
    ];

    lockedList.innerHTML = rows.map(function (r) {
      return '' +
        '<div class="preview-row">' +
          '<span class="pr-no">' + r.no + '</span>' +
          '<div class="pr-body">' +
            '<div class="pr-title">' + esc(r.title) + '</div>' +
            '<div class="pr-desc blur-text">' + esc(r.desc) + '</div>' +
            '<div class="blur-bars" aria-hidden="true"><span></span><span></span></div>' +
          '</div>' +
        '</div>';
    }).join('');
  }

  function buildSims(res) {
    var maxDelta = res.sims.reduce(function (m, s) { return Math.max(m, s.delta || 0); }, 0);
    return res.sims.map(function (s) {
      var isTop = s.delta != null && s.delta > 0 && s.delta === maxDelta;
      var deltaText;
      if (s.delta == null) deltaText = '<span class="sim-delta zero">참고</span>';
      else if (s.delta > 0) deltaText = '<span class="sim-delta">+' + won(s.delta) + '</span>';
      else deltaText = '<span class="sim-delta zero">변화 없음</span>';

      var arrow = '';
      if (s.before != null && s.after != null) {
        arrow = '<div class="sim-arrow"><span>결정세액</span><b class="num">' + won(s.before) + '</b><span>→</span><b class="num">' + won(s.after) + '</b></div>';
      }

      return '' +
        '<div class="sim-item' + (isTop ? ' highlight' : '') + '">' +
          '<div class="sim-top">' +
            '<div class="sim-title">' + esc(s.title) + '</div>' +
            deltaText +
          '</div>' +
          '<div class="sim-desc">' + esc(s.desc) + '</div>' +
          arrow +
          (s.note ? '<div class="sim-note">' + esc(s.note) + '</div>' : '') +
        '</div>';
    }).join('');
  }

  function buildDocs(res) {
    return res.docs.map(function (g) {
      var items = g.items.map(function (it) {
        var tc = tagClass(it.tag);
        return '' +
          '<label class="doc-item">' +
            '<input type="checkbox">' +
            '<span>' + esc(it.text) + '</span>' +
            '<span class="tag ' + tc + '">' + esc(it.tag) + '</span>' +
          '</label>';
      }).join('');
      return '' +
        '<div class="doc-group">' +
          '<div class="doc-group-head">' +
            '<span class="doc-group-title">' + esc(g.title) + '</span>' +
            '<span class="doc-group-badge">' + esc(g.badge) + '</span>' +
          '</div>' +
          items +
        '</div>';
    }).join('');
  }

  function buildNjob(res) {
    var n = res.njob;
    var points = n.points.map(function (p) {
      return '<div class="njob-point"><b>' + esc(p.title) + '</b><p>' + esc(p.body) + '</p></div>';
    }).join('');
    return '<div class="njob-headline">' + esc(n.headline) + '</div>' + points;
  }

  function buildUnlocked(res) {
    var docsCount = res.docs.reduce(function (n, g) { return n + g.items.length; }, 0);
    return '' +
      '<div class="unlocked-banner"><span aria-hidden="true">🔓</span><span>맞춤 처방전 3종 전체가 열렸어요. 아래 금액과 서류를 순서대로 확인해 보세요.</span></div>' +

      '<article class="rx-card" id="rx-1">' +
        '<div class="rx-head"><span class="rx-no">1</span><span class="rx-title">항목별 정확히 얼마 더 돌려받는가</span></div>' +
        '<p class="rx-sub">내 입력값 기준으로 시나리오를 실제 계산식으로 다시 돌려본 금액이에요. 초록색이 가장 효과가 큰 항목이에요.</p>' +
        '<div class="sim-list">' + buildSims(res) + '</div>' +
        '<div class="rx-note">즉시 실행 가능한 절세 합계 <b>최대 +' + won(res.missed.maxSaving) + '</b> (12월 31일 전 연금·카드·월세 요건 기준). 실제 환급액은 회사 연말정산 결과에 따라 달라질 수 있어요.</div>' +
      '</article>' +

      '<article class="rx-card" id="rx-2">' +
        '<div class="rx-head"><span class="rx-no">2</span><span class="rx-title">회사/홈택스 제출 필수 서류 체크리스트 3종</span></div>' +
        '<p class="rx-sub">내 입력값에 맞는 해당 여부를 표시했어요. 총 ' + docsCount + '개 항목을 확인하면서 준비하세요.</p>' +
        buildDocs(res) +
        '<div class="rx-note">2027년 1월 15일 홈택스 간소화 서비스 개통 예정 · 월세는 간소화 자료로 제공되지 않을 수 있어 계좌이체 입금내역과 임대차계약서 사본을 꼭 보관하세요.</div>' +
      '</article>' +

      '<article class="rx-card" id="rx-3">' +
        '<div class="rx-head"><span class="rx-no">3</span><span class="rx-title">N잡러 5월 종합소득세 합산 주의사항 & 경비 전략</span></div>' +
        '<p class="rx-sub">근로소득과 사업소득을 함께 가진 경우 꼭 확인해야 할 6가지예요.</p>' +
        buildNjob(res) +
        '<div class="rx-note">일반 안내이며 개별 사업 형태·소득 규모에 따라 달라질 수 있어요. 실제 신고 전에는 세무 전문가 확인을 권장해요.</div>' +
      '</article>';
  }

  function renderPaywall(res) {
    buildLockedPreview(res);
    unlockedContent.innerHTML = buildUnlocked(res);
    applyLockState();
  }

  function applyLockState() {
    var unlocked = !!state.unlocked;
    lockedStage.classList.toggle('hidden', unlocked);
    unlockedContent.classList.toggle('hidden', !unlocked);
    lockPill.textContent = unlocked ? '🔓 잠금 해제됨' : '🔒 잠금';
    lockPill.classList.toggle('unlocked', unlocked);
    paywallSub.textContent = unlocked
      ? '맞춤 처방전 3종 전체가 열렸어요. 실제 서비스에서는 래피드 5호 결제 후 잠금이 해제돼요.'
      : '무료 진단에서 찾은 절세 여력을 금액 시뮬레이션·제출 서류·N잡 전략까지 구체적으로 풀어드려요.';
    syncBottomPayBar();
  }

  function renderResult(res) {
    renderHero(res);
    renderBadges(res);
    renderBreakdown(res);
    renderPaywall(res);
  }

  // ---------------------------------------------------------------------
  // 이벤트
  // ---------------------------------------------------------------------
  $('btn-start').addEventListener('click', function () {
    showView('form');
    updatePrepaidUI();
  });

  $('btn-form-back').addEventListener('click', function () { showView('landing'); });
  $('btn-result-back').addEventListener('click', function () { showView('form'); });

  grossInput.addEventListener('input', function () {
    var v = formatNumericInput(grossInput);
    if (v > 0) {
      grossError.classList.add('hidden');
      var clamped = Math.max(Number(grossSlider.min), Math.min(Number(grossSlider.max), v));
      grossSlider.value = String(clamped);
      setSliderFill();
    }
    syncGrossChips(v);
    updatePrepaidUI();
  });

  grossSlider.addEventListener('input', function () {
    var v = Number(grossSlider.value);
    grossInput.value = comma(v);
    grossError.classList.add('hidden');
    setSliderFill();
    syncGrossChips(v);
    updatePrepaidUI();
  });

  grossChips.addEventListener('click', function (ev) {
    var chip = ev.target.closest('.chip');
    if (!chip) return;
    var v = Number(chip.getAttribute('data-val'));
    grossInput.value = comma(v);
    grossSlider.value = String(Math.max(Number(grossSlider.min), Math.min(Number(grossSlider.max), v)));
    setSliderFill();
    syncGrossChips(v);
    grossError.classList.add('hidden');
    updatePrepaidUI();
  });

  prepaidAuto.addEventListener('change', function () {
    updatePrepaidUI();
    if (!prepaidAuto.checked) prepaidInput.focus();
  });

  prepaidInput.addEventListener('input', function () { formatNumericInput(prepaidInput); });

  [cardInput, debitInput, rentInput, pensionInput].forEach(function (el) {
    el.addEventListener('input', function () { formatNumericInput(el); });
  });

  pensionChips.addEventListener('click', function (ev) {
    var chip = ev.target.closest('.chip');
    if (!chip) return;
    var v = Number(chip.getAttribute('data-val'));
    pensionInput.value = v > 0 ? comma(v) : '';
    syncPensionChips(v);
  });

  pensionInput.addEventListener('input', function () {
    syncPensionChips(parseMan(pensionInput.value));
  });

  rentSegment.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button');
    if (!btn) return;
    var val = btn.getAttribute('data-val');
    state.rentEnabled = val === 'yes';
    setSegment(rentSegment, val);
    rentPanel.classList.toggle('hidden', !state.rentEnabled);
    rentWarn.classList.toggle('hidden', !state.rentEnabled || noHomeCheck.checked);
  });

  noHomeCheck.addEventListener('change', function () {
    rentWarn.classList.toggle('hidden', !state.rentEnabled || noHomeCheck.checked);
  });

  sidejobSegment.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button');
    if (!btn) return;
    var val = btn.getAttribute('data-val');
    state.hasSideJob = val === 'yes';
    setSegment(sidejobSegment, val);
  });

  depMinus.addEventListener('click', function () {
    if (state.dependents > 1) {
      state.dependents -= 1;
      updateDependentsUI();
    }
  });

  depPlus.addEventListener('click', function () {
    if (state.dependents < 10) {
      state.dependents += 1;
      updateDependentsUI();
    }
  });

  $('tax-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var input = collectInput();
    if (!input.gross) {
      grossError.classList.remove('hidden');
      cardGross.scrollIntoView({ block: 'center', behavior: 'smooth' });
      grossInput.focus();
      return;
    }
    grossError.classList.add('hidden');
    state.result = E.calculate(input);
    renderResult(state.result);
    showView('result');
  });

  // ---------------------------------------------------------------------
  // 초기화
  // ---------------------------------------------------------------------
  setSliderFill();
  updateDependentsUI();
  updatePrepaidUI();
  applyLockState();
})();
