/* 2027 정미년 내 띠 재물 구멍 진단 — app.js */
(function () {
  'use strict';
  var E = window.SajuEngine;
  var PRODUCT_URL = 'https://www.latpeed.com/products/8GuhY';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var BR = E.constants.BRANCHES;

  var state = { view: 'landing', cal: 'solar', leap: false, result: null };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ── 띠별 2027 정미년(未) 관계 ─────────────────────────────
  var REL_BY_BRANCH = { 1: 'chung', 0: 'hai', 10: 'hyeong', 11: 'samhap', 3: 'samhap', 7: 'samhap', 6: 'yukhap', 2: 'none', 4: 'none', 5: 'none', 8: 'none', 9: 'none' };

  var REL = {
    chung: {
      badge: '충 沖', tone: 'danger', sub: '정면으로 부딪히는 해',
      headline: '돈이 들어와도, 나가는 속도가 더 빠릅니다.',
      leak: '고정지출 · 보증 · 동업 · 급한 투자', keep: '지출의 문을 닫으면 오히려 모입니다',
      detail: [
        '소띠의 자리는 축토(丑土). 2027 정미년의 미토(未土)와 정면으로 부딪히는 충(沖)입니다. 미토는 나무를 담아 두는 창고인데, 충은 그 창고 문이 정통으로 열리는 자리입니다.',
        '소띠는 올해 돈이 들어오지 않는 게 아닙니다. 들어오면 나가는 속도가 더 빠릅니다. 특히 고정지출과 보증, 동업, 급하게 뛰어드는 투자에서 구멍이 납니다.',
        '충은 잃는다는 뜻이 아니라 부딪히는 힘입니다. 새로 벌이는 것보다 이미 나가는 돈을 하나씩 줄이면, 부딪히는 자리를 피하는 만큼 돈이 모입니다.'
      ],
      points: ['자동이체·구독료를 세고 하나씩 정리한다', '보증과 동업은 올해 하지 않는다', '큰 결정은 하루 두고 결정한다']
    },
    hai: {
      badge: '해 害', tone: 'danger', sub: '조용히 새어 나가는 해',
      headline: '돈보다 사람에서 먼저 샙니다.',
      leak: '지인의 부탁 · 구두 약속 · 대여금', keep: '말로 넘기지 않고 글로 남기면 지킵니다',
      detail: [
        '쥐띠의 자리는 자수(子水). 2027 정미년의 미토(未土)와 해(害)입니다. 해는 충처럼 대놓고 부딪히지 않고, 사람과 서류, 말에서 조용히 새어 나갑니다.',
        '괜찮은 사람 같아서 시작한 일, 말로만 정리된 계약, 부탁을 들어주고 나중에 돌려받지 못하는 돈. 올해 쥐띠의 지갑은 이 안에서 먼저 샙니다.',
        '쥐띠는 머리가 좋아서 말로 넘깁니다. 그 점이 올해는 독이 됩니다. 대여금엔 날짜와 금액, 부탁엔 한 번 더 확인, 계약은 서면으로 남기세요.'
      ],
      points: ['대여금은 날짜·금액을 문자로 남긴다', '지인의 부탁은 한 번 더 확인한다', '구두 약속은 서면·문자로 바꾼다']
    },
    hyeong: {
      badge: '형·파 刑破', tone: 'danger', sub: '안에서 틀어지는 해',
      headline: '돈이 새는 게 아니라, 묶입니다.',
      leak: '가족 · 집과 문서 · 미뤄 둔 매듭', keep: '매듭을 풀면 묶여 있던 돈이 풀립니다',
      detail: [
        '개띠의 자리는 술토(戌土). 2027 정미년의 미토와 형(刑)이고 파(破)입니다. 같은 흙끼리 부딪히니 시끄럽지 않고, 대신 안에서 틀어집니다.',
        '가족 문제, 집과 문서, 건강과 소송, 이런 곳에 돈이 붙어 있습니다. 미뤄 둔 서류와 계약 갱신, 복잡한 권리관계가 대표적입니다.',
        '방치하면 돈이 안 나오는 게 아니라 나갈 때 크게 나갑니다. 미뤄 둔 것을 올해 안에 매듭짓고, 원본으로 확인하고, 법적인 일은 전문가에게 먼저 물어보세요.'
      ],
      points: ['미뤄 둔 서류·계약 갱신을 먼저 끝낸다', '가족 간 돈 거래는 숫자로 남긴다', '원본 확인, 법적 일은 전문가에게 먼저']
    },
    samhap: {
      badge: '삼합 三合', tone: 'good', sub: '창고가 잠기는 해',
      headline: '미토 창고가 잠깁니다. 사람이 통로입니다.',
      leak: '함께 벌기 전 지출 기준을 안 정하면 샙니다', keep: '사람을 고르는 데 시간을 쓰면 고입니다',
      detail: [
        '돼지(亥)·토끼(卯)·양(未)은 2027 정미년의 미토와 삼합(三合)을 이룹니다. 미토는 나무를 담는 창고이니, 이 띠들에게 2027년은 창고가 잠기는 해입니다.',
        '돈이 들어오는 통로는 주로 사람입니다. 삼합은 혼자서 완성되지 않습니다. 돼지는 시작, 토끼는 넓히기, 양은 마무리 — 이 순서로 사람을 고르면 창고가 열리지 않고 잠깁니다.',
        '다만 합에도 조건이 있습니다. 같이 벌기로 한 일에서 지출의 기준을 정하지 않으면, 고이는 돈도 사람 사이에서 샙니다.'
      ],
      points: ['함께 벌기 전 수익 배분·지출 기준을 글로 남긴다', '시작·확장·마무리 역할이 맞는 사람과 손잡는다', '숫자를 키우기보다 실질을 남긴다']
    },
    yukhap: {
      badge: '육합 六合', tone: 'good', sub: '미토와 합하는 해',
      headline: '미토와 합해 창고가 잠깁니다. 인연이 통로입니다.',
      leak: '같이 쓰는 돈의 기준이 없으면 샙니다', keep: '내 편을 만들면 창고가 잠깁니다',
      detail: [
        '말띠의 자리는 오화(午火). 2027 정미년의 미토(未土)와 육합(六合)입니다. 미토는 나무를 담는 창고이고, 합은 창고가 잠기는 자리입니다.',
        '올해 말띠의 돈은 사람을 통해 들어옵니다. 내 편을 만들고, 같이 일할 사람을 고르는 데 시간을 쓰는 쪽이 이깁니다.',
        '다만 합에도 조건이 있습니다. 같이 쓰는 돈의 기준을 정하지 않으면 고이는 돈도 사람 사이에서 샙니다. 지출의 기준을 먼저 글로 남기세요.'
      ],
      points: ['같이 쓰는 돈의 기준을 먼저 정한다', '내 편이 될 사람을 천천히 고른다', '숫자보다 실질을 남긴다']
    },
    none: {
      badge: '무특 無特', tone: 'plain', sub: '직접 부딪힘도 합도 없는 해',
      headline: '새는 곳도 없지만, 고이는 통로도 좁습니다.',
      leak: '기대지 않은 지출과 애매한 투자', keep: '통로는 내 일간과 용신에서 찾습니다',
      detail: [
        '2027 정미년의 미토와 내 띠 사이에는 충·해·형파도, 삼합·육합도 없습니다. 직접 부딪히는 힘이 없어 큰 사고는 덜하지만, 창고가 활짝 열리지도 않습니다.',
        '그래서 이 띠들은 띠보다 내 일간과 용신, 그리고 12개월의 흐름이 더 중요합니다. 기대지 않은 지출과 애매한 투자를 조심하고, 내 사주에서 부족한 기운을 채우는 쪽이 이깁니다.',
        '쉽게 말하면 올해는 판이 크게 흔들리지 않습니다. 흔들리지 않는다는 건, 준비한 사람에게 유리하다는 뜻입니다.'
      ],
      points: ['애매한 투자·지출은 한 달 두고 본다', '내 일간과 용신을 기준으로 판단한다', '12개월 중 트이는 달에 집중한다']
    }
  };

  var SAMHAP = { 0: [0, 8, 4], 8: [8, 0, 4], 4: [4, 8, 0], 2: [2, 6, 10], 6: [6, 2, 10], 10: [10, 2, 6], 11: [11, 3, 7], 3: [3, 11, 7], 7: [7, 11, 3], 5: [5, 9, 1], 9: [9, 5, 1], 1: [1, 9, 5] };
  var YUKHAP = { 0: 1, 1: 0, 2: 11, 11: 2, 3: 10, 10: 3, 4: 9, 9: 4, 5: 8, 8: 5, 6: 7, 7: 6 };
  var HAI = { 0: 7, 7: 0, 1: 6, 6: 1, 2: 5, 5: 2, 3: 4, 4: 3, 8: 11, 11: 8, 9: 10, 10: 9 };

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
  function monthPillarHan(m) {
    var p = E.getPillars({ y: 2027, m: m, d: 15 }, 6);
    return E.constants.STEMS[p.month.stem].han + E.constants.BRANCHES[p.month.branch].han;
  }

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

  function renderResult(rep) {
    var b = (rep.sajuYear - 4) % 12;
    if (b < 0) b += 12;
    var relKey = REL_BY_BRANCH[b];
    var rel = REL[relKey];
    var branch = BR[b];
    var dm = rep.dayMaster, oh = rep.ohaeng, ys = oh.yongsin;
    var score = rep.year2027.score, grade = rep.year2027.grade;

    // months
    var months = rep.months.slice();
    var best3 = months.slice().sort(function (a, c) { return c.wealth - a.wealth || a.month - c.month; }).slice(0, 3);
    var worst3 = months.slice().sort(function (a, c) { return a.wealth - c.wealth || a.month - c.month; }).slice(0, 3);
    var reasonBest = {}, reasonWorst = {};
    rep.report.wealth.best.forEach(function (x) { reasonBest[x.month] = x.reason; });
    rep.report.wealth.caution.forEach(function (x) { reasonWorst[x.month] = x.reason; });

    var h = '';
    h += '<div class="result-head">' +
      '<div class="who">' + esc(rep.input.solarText) + ' · ' + (rep.input.calendar === 'lunar' ? '음력 ' : '양력 ') + '기준</div>' +
      '<div class="animal">' + branch.animal + '띠<em>' + branch.han + '</em></div>' +
      '<span class="rel-badge ' + rel.tone + '">' + rel.badge + ' · ' + rel.sub + '</span>' +
      '<p class="headline">' + rel.headline + '</p>' +
      '</div>';

    h += '<div class="duo">' +
      '<div class="box leak"><small>돈이 새는 자리</small><b>' + rel.leak + '</b></div>' +
      '<div class="box keep"><small>돈이 고이는 자리</small><b>' + rel.keep + '</b></div>' +
      '</div>';

    h += '<div class="score-row">' +
      '<div class="score-ring"><b>' + score + '</b><small>점</small></div>' +
      '<div class="score-txt"><b>2027 재물운 등급 · ' + grade.label + '</b><small>' + grade.desc + ' — ' + rep.dayMaster.han + ' 일간 · ' + oh.strength + ' · 용신 ' + ys.primary + '기운</small></div>' +
      '</div>';

    h += '<div class="mini-section"><h3>내 일간과 오행</h3><div class="oh-card">' +
      '<div class="dm">일간 <span>' + dm.han + ' ' + dm.ko + ' · ' + dm.oh + '</span> — ' + esc(dm.title) + '</div>' +
      '<p>' + esc(dm.essence) + '</p>' +
      '<div class="bar"><i style="width:' + oh.percents[oh.strongest] + '%"></i></div>' +
      '<div class="oh-stats"><span>가장 강한 기운 ' + oh.strongest + ' ' + oh.percents[oh.strongest] + '%</span><span>가장 약한 기운 ' + oh.weakest + ' ' + oh.percents[oh.weakest] + '%</span></div>' +
      '<p style="margin-top:8px">2027년에는 <b style="color:var(--gold-2)">' + ys.primary + '</b> 기운을 채울 때 흐름이 부드러워집니다. ' + esc(ys.reason) + '</p>' +
      '</div></div>';

    h += '<div class="mini-section"><h3>감질맛 미리보기</h3><div class="teaser">' +
      '<div class="row"><span>💸 가장 조심할 달</span><b class="red">' + worst3[0].month + '월</b></div>' +
      '<div class="row"><span>💰 가장 트이는 달</span><b>' + best3[0].month + '월</b></div>' +
      '<div class="row"><span>남은 두 달 · 이유</span><b style="font-size:13.5px;color:var(--muted)">잠금 🔒</b></div>' +
      '<p class="blur-line" style="margin:10px 0 0">' + esc(worst3[0].month) + '월 ' + monthPillarHan(worst3[0].month) + '월 — ' + esc(reasonWorst[worst3[0].month] || '지출과 변동이 겹치기 쉬운 달') + '. 이 달에는 큰 금액을 새로 넣지 말고 현금을 남겨 두세요.</p>' +
      '<p style="margin:10px 0 0;font-size:12.5px;color:var(--muted)">이유와 나머지 달은 아래 전체 리포트에 정리했습니다.</p>' +
      '</div></div>';

    h += '<div id="premium-head"><h2>전체 리포트 · 4개 챕터</h2><p>무료 결과는 띠와 큰 흐름까지입니다.<br>돈이 새는 달 셋과 구멍을 막는 법은 990원 리포트(PDF 8쪽)에 담았습니다.</p></div>';

    // ch1
    var ch1 = rel.detail.map(function (p) { return '<p>' + p + '</p>'; }).join('') +
      '<h5>올해 돈을 지키는 3가지</h5><ul>' + rel.points.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul>';
    h += reportCard('01', '내 띠의 2027 재물 구조', rel.badge + ' — 왜 새는가, 어디서 고이는가', ch1);

    // ch2
    var rows = rep.months.map(function (m) {
      var tag = m.wealthTag;
      return '<li>' + m.month + '월 (' + monthPillarHan(m.month) + ') — ' + tag + ' · 재물 ' + m.wealth + '점</li>';
    }).join('');
    var ch2 = '<h5>돈이 새는 달 셋</h5><ul>' +
      worst3.map(function (m) { return '<li>' + m.month + '월 (' + monthPillarHan(m.month) + ') — ' + (reasonWorst[m.month] || '지출과 변동이 겹치기 쉬운 달') + '</li>'; }).join('') + '</ul>' +
      '<h5>돈이 트이는 달 셋</h5><ul>' +
      best3.map(function (m) { return '<li>' + m.month + '월 (' + monthPillarHan(m.month) + ') — ' + (reasonBest[m.month] || '재물의 기운이 열리는 달') + '</li>'; }).join('') + '</ul>' +
      '<h5>2027년 12개월 재물 흐름</h5><ul>' + rows + '</ul>' +
      '<p>' + rep.report.wealth.headline + ' — ' + rep.report.wealth.lead + '</p>';
    h += reportCard('02', '돈이 새는 달 셋 · 트이는 달 셋', '12개월 중 지갑을 닫을 달과 열 달', ch2);

    // ch3
    var sam = SAMHAP[b].filter(function (x) { return x !== b; });
    var yuk = YUKHAP[b];
    var chungB = (b + 6) % 12, haiB = HAI[b];
    var good = [];
    sam.concat([yuk]).forEach(function (x) { if (good.indexOf(x) < 0) good.push(x); });
    var bad = [];
    [chungB, haiB].forEach(function (x) { if (bad.indexOf(x) < 0 && good.indexOf(x) < 0) bad.push(x); });
    var ch3 = '<h5>타고난 귀인 띠</h5><ul>' + good.map(function (x) { return '<li>' + bLabel(x) + '</li>'; }).join('') + '</ul>' +
      '<h5>부딪히기 쉬운 띠</h5><ul>' + bad.map(function (x) { return '<li>' + bLabel(x) + '</li>'; }).join('') + '</ul>' +
      '<h5>2027 정미년 한정</h5>' +
      '<p>올해 귀인은 돼지 亥 · 토끼 卯 · 말 午, 주의할 띠는 소 丑 · 쥐 子 · 개 戌입니다. 내 띠(' + branch.animal + ' ' + branch.han + ')와 겹치지 않는 쪽에서 사람을 고르세요.</p>' +
      '<p>재물 스타일: ' + rep.report.wealth.style.title + ' — ' + rep.report.wealth.style.body + '</p>';
    h += reportCard('03', '내 귀인 띠와 피할 띠', '사람을 고르는 기준과 2027년의 귀인', ch3);

    // ch4
    var rt = rep.report.routine;
    var ch4 = '<h5>행운의 처방</h5><ul>' +
      '<li>색: ' + rt.colors.map(function (c) { return c.name; }).join(' · ') + '</li>' +
      '<li>숫자: ' + rt.numbers.join(' · ') + ' · 방향: ' + rt.direction + '</li>' +
      '<li>아이템: ' + rt.item + '</li></ul>' +
      '<h5>아침 · 낮 · 밤 루틴</h5><ul>' +
      rt.routine.map(function (r) { return '<li>' + r.when + ' · ' + r.title + ' — ' + r.body + '</li>'; }).join('') + '</ul>' +
      '<p>' + rt.avoid.title + ' — ' + rt.avoid.body + '</p><p>' + rt.closing + '</p>';
    h += reportCard('04', '구멍 막는 개운 루틴', '행운 숫자·색·방향과 아침·낮·밤 루틴', ch4);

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
        var rep = E.computeSaju({ year: y, month: m, day: d, hourBranch: -1, gender: 'female', calendar: state.cal, leap: state.leap, topic: 'wealth' });
        state.result = rep;
        renderResult(rep);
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
  $('#chk-leap').addEventListener('change', function () { state.leap = this.checked; });
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-open-paywall]') : null;
    if (t) { e.preventDefault(); openSheet(); }
  });
  $('#sheet-close').addEventListener('click', closeSheet);
  $('#sheet-backdrop').addEventListener('click', function (e) { if (e.target === this) closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
})();
