/* 2027 정미년 내 천을귀인 진단 — app.js */
(function () {
  'use strict';
  var E = window.SajuEngine;
  var PRODUCT_URL = 'https://www.latpeed.com/products/5SQaW';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var BR = E.constants.BRANCHES;

  var state = { view: 'landing', cal: 'solar', leap: false, result: null };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ── 2027 정미년 천을귀인 (丙丁豬鷄位) ────────────────────────
  // 지지 인덱스: 0子 1丑 2寅 3卯 4辰 5巳 6午 7未 8申 9酉 10戌 11亥
  var GWIIN_B = { 9: '닭 酉', 11: '돼지 亥' };
  var MUNCHANG = 9;   // 丁의 문창귀인 = 酉
  var AMROK = 7;      // 丁의 암록 = 未
  // 일간별 천을귀인 지지 (甲乙丙丁戊己庚辛壬癸)
  var CHEONEUL = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [1, 7], [2, 6], [3, 5], [3, 5]];
  // 2027년 월건 중 각 일간 그룹의 천을귀인 달
  var GWIIN_MONTHS = { 0: [1, 7], 4: [1, 7], 6: [1, 7], 1: [8, 12], 5: [8, 12], 2: [9, 11], 3: [9, 11], 8: [3, 5], 9: [3, 5], 7: [2, 6] };
  var GWIIN_MONTH_NOTE = {
    1: '정리와 마무리, 거래처·단체 인연이 열리는 달',
    7: '창고가 열리는 달 — 스승·윗사람이 움직이는 달',
    8: '결단과 추진, 전문가·선배가 붙는 달',
    12: '이동과 소개, 정보와 연결이 트이는 달',
    9: '문서·명예·자격 — 윗사람이 알아보는 달',
    11: '생각과 배움, 오래된 인연이 다시 붙는 달',
    3: '확장과 초대 — 새 사람이 들어오는 달',
    5: '이동과 변화, 먼 곳의 인연이 오는 달',
    2: '시작과 교육 — 젊은 사람이 붙는 달',
    6: '발표와 정리, 대외 활동에서 사람이 오는 달'
  };

  var PROFILE = {
    you: {
      title: '닭 酉 — 천을귀인 + 문창귀인',
      body: [
        '닭 酉는 2027 정화의 천을귀인이자 문창귀인 자리입니다. 한 자리에 두 개의 귀인이 겹칩니다.',
        '천을귀인은 사람을 데려오고, 문창귀인은 글·시험·자격·명예를 열어 줍니다. 뒤에서 받쳐 주는 사람과 앞에서 이끌어 주는 이름이 함께 붙는 해입니다.',
        '닭은 미토와 부딪히지도 합하지도 않는 무특의 띠였지만, 무특 다섯 띠(호랑이·용·뱀·원숭이·닭) 중 2027년 천을귀인을 받는 띠는 닭 하나뿐입니다. 창고는 잠기지 않았고, 대신 사람이 문을 열어 줍니다.'
      ],
      points: ['귀인은 윗사람(스승·선배·상사)으로 온다 — 먼저 손을 내민다', '문창귀인이 붙었으니 배움·자격 하나를 올해 안에 끝낸다', '닭은 말이 세다 — 겸손이 귀인을 지킨다']
    },
    hae: {
      title: '돼지 亥 — 천을귀인 + 삼합 창고 잠김',
      body: [
        '돼지 亥는 2027 정화의 천을귀인 자리입니다. 게다가 未와 삼합(亥卯未)을 이루어 미토 창고가 잠기는 띠입니다. 귀인과 창고가 같이 붙는 해입니다.',
        '돼지의 귀인은 내 편이 되어 줄 사람으로 옵니다. 새로 만나는 사람보다, 늘 옆에 있던 가족과 오래된 친구가 올해 크게 중요해집니다.',
        '정이 많아 사람을 쉽게 받아들이는 만큼, 모인 사람 중 나를 소모시키는 사람이 섞입니다. 같이 쓰는 돈의 기준은 꼭 글로 남기세요.'
      ],
      points: ['내 편 한 사람을 천천히 고른다', '큰돈·보증은 하루 두고 결정한다', '가족에게 먼저 잘한다']
    },
    none: {
      title: '酉·亥 없음 — 일간과 달로 귀인을 부른다',
      body: [
        '내 띠·태어난 달·태어난 날 중에 2027 정화의 천을귀인 자리(酉·亥)가 직접 걸리지는 않았습니다.',
        '다만 천을귀인은 일간으로도 판정합니다. 일간이 甲·戊·庚이면 2027년의 未 자체가 내 천을귀인이 들어오는 해입니다. 일간이 丙·丁이면 타고난 천을귀인 자리(亥·酉)가 올해의 귀인 자리와 겹칩니다.',
        '직접 걸린 자리가 없어도, 2027년 12개월 중 천을귀인이 드는 달에 사람을 만나고 손을 내밀면 귀인의 문은 열립니다.'
      ],
      points: ['천을귀인이 드는 달에 사람을 만난다', '애매한 약속·투자는 한 달 두고 본다', '내 일간과 용신을 기준으로 판단한다']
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

  function gradeOf(score) {
    if (score >= 90) return { label: '대귀 大貴', desc: '하늘의 귀인이 사방에서 붙는 해' };
    if (score >= 80) return { label: '귀인 貴人', desc: '귀인이 사람으로 찾아오는 해' };
    if (score >= 70) return { label: '순조 順調', desc: '귀인의 문이 반쯤 열린 해' };
    if (score >= 60) return { label: '잠복 潛伏', desc: '귀인을 직접 불러야 하는 해' };
    return { label: '준비 準備', desc: '내 자리를 먼저 다지는 해' };
  }

  function renderResult(rep) {
    var dayStem = rep.pillars[2].stem, dayBranch = rep.pillars[2].branch;
    var bY = (rep.sajuYear - 4) % 12; if (bY < 0) bY += 12;
    var bM = rep.pillars[1].branch;
    var hits = [];
    if (GWIIN_B[bY]) hits.push({ pos: 'year', label: '띠 (태어난 해)', b: bY });
    if (GWIIN_B[bM]) hits.push({ pos: 'month', label: '태어난 달', b: bM });
    if (GWIIN_B[dayBranch]) hits.push({ pos: 'day', label: '태어난 날', b: dayBranch });
    var yearHit = !!GWIIN_B[bY], monthHit = !!GWIIN_B[bM], dayHit = !!GWIIN_B[dayBranch];
    var ilganHit = [0, 4, 6].indexOf(dayStem) >= 0;
    var aligned = [2, 3].indexOf(dayStem) >= 0;
    var hasYou = (bY === 9 || bM === 9 || dayBranch === 9);
    var hasHae = (bY === 11 || bM === 11 || dayBranch === 11);

    var score = 52;
    if (yearHit) score += 18;
    if (monthHit) score += 16;
    if (dayHit) score += 10;
    if (ilganHit) score += 14;
    if (hasYou) score += 5;
    if (aligned) score += 3;
    score = Math.max(55, Math.min(97, score));
    var grade = gradeOf(score);

    var badge, tone, headline;
    if (hits.length) {
      tone = 'good';
      badge = '천을귀인 天乙貴人';
      headline = yearHit ? '닭·돼지 띠 — 2027년 귀인이 내 띠에 붙습니다.'
        : (monthHit ? '태어난 달에 걸렸습니다 — 일터에서 사람이 옵니다.'
          : '태어난 날에 걸렸습니다 — 가까운 사람이 내 편이 됩니다.');
      if (hasYou && hasHae) headline = '닭·돼지가 함께 걸렸습니다 — 2027년 귀인이 짙게 붙습니다.';
      else if (hasYou) headline = (monthHit ? '태어난 달이 닭달 — 일터에서 귀인이 옵니다.' : (yearHit ? '닭띠 — 천을귀인과 문창귀인이 함께 붙습니다.' : '태어난 날이 닭 — 가까운 사람이 내 편이 됩니다.'));
      else if (hasHae) headline = (monthHit ? '태어난 달이 돼지달 — 조용히 귀인이 옵니다.' : (yearHit ? '돼지띠 — 천을귀인과 창고가 함께 붙습니다.' : '태어난 날이 돼지 — 가까운 사람이 내 편이 됩니다.'));
    } else if (ilganHit) {
      tone = 'good';
      badge = '未가 내 천을귀인';
      headline = '일간 甲·戊·庚 — 2027년의 未가 내 천을귀인입니다.';
    } else {
      tone = 'plain';
      badge = '천을귀인 자리 없음';
      headline = '귀인 자리는 비어 있습니다. 올해는 내가 귀인을 부르는 해입니다.';
    }

    var hitText = hits.length ? hits.map(function (h) { return h.label + ' · ' + bLabel(h.b); }).join(' / ')
      : (ilganHit ? '일간 기준 — 2027년 未 자리가 천을귀인' : '— (일간·달 기준으로 확인)');
    var modeText = monthHit ? '일터와 사회에서 오는 귀인'
      : (yearHit ? '내 띠 자리에 붙는 하늘의 귀인 — 큰 틀에서 사람이 온다'
        : (dayHit ? '배우자·가까운 사람 중의 귀인'
          : (ilganHit ? '해가 나를 돕는 귀인 — 스승·선배·문서'
            : '내가 먼저 손을 내밀면 열리는 귀인')));

    var gw = GWIIN_MONTHS[dayStem];
    var byOverall = rep.months.slice().sort(function (a, c) { return c.overall - a.overall || a.month - c.month; });
    var third = null;
    for (var i = 0; i < byOverall.length; i++) { if (gw.indexOf(byOverall[i].month) < 0) { third = byOverall[i]; break; } }
    if (!third) third = byOverall[0];
    var top3 = gw.slice().sort(function (a, c) { return a - c; });
    var gmSorted = gw.slice().sort(function (a, c) { return rep.months[c - 1].overall - rep.months[a - 1].overall; });
    var bestGm = gmSorted[0], otherGm = gmSorted[1];
    var low2 = rep.months.slice().sort(function (a, c) { return a.overall - c.overall || a.month - c.month; }).slice(0, 2);
    var mPil = function (m) { return rep.months[m - 1].pillar; };

    var h = '';
    h += '<div class="result-head">' +
      '<div class="who">' + esc(rep.input.solarText) + ' · ' + (rep.input.calendar === 'lunar' ? '음력 ' : '양력 ') + '기준</div>' +
      '<div class="animal">' + BR[bY].animal + '띠<em>' + BR[bY].han + '</em></div>' +
      '<span class="rel-badge ' + tone + '">' + badge + '</span>' +
      '<p class="headline">' + headline + '</p>' +
      '</div>';

    h += '<div class="duo">' +
      '<div class="box keep"><small>2027 천을귀인이 걸린 자리</small><b>' + esc(hitText) + '</b></div>' +
      '<div class="box leak"><small>올해 귀인의 모습</small><b>' + modeText + '</b></div>' +
      '</div>';

    h += '<div class="score-row">' +
      '<div class="score-ring"><b>' + score + '</b><small>점</small></div>' +
      '<div class="score-txt"><b>2027 귀인운 등급 · ' + grade.label + '</b><small>' + grade.desc + ' — ' + rep.dayMaster.han + ' 일간 · ' + rep.dayMaster.title + '</small></div>' +
      '</div>';

    h += '<div class="mini-section"><h3>내 사주 세 자리</h3><div class="oh-card">' +
      '<div class="dm">일간 <span>' + rep.dayMaster.han + ' ' + rep.dayMaster.ko + ' · ' + rep.dayMaster.oh + '</span> — ' + esc(rep.dayMaster.title) + '</div>' +
      '<p>' + esc(rep.dayMaster.essence) + '</p>' +
      '<div class="pos-row">' +
      '<span class="pos-pill' + (yearHit ? ' on' : '') + '">띠 ' + BR[bY].animal + ' ' + BR[bY].han + (yearHit ? ' ✓' : '') + '</span>' +
      '<span class="pos-pill' + (monthHit ? ' on' : '') + '">태어난 달 ' + BR[bM].animal + ' ' + BR[bM].han + '달' + (monthHit ? ' ✓' : '') + '</span>' +
      '<span class="pos-pill' + (dayHit ? ' on' : '') + '">태어난 날 ' + bLabel(dayBranch) + (dayHit ? ' ✓' : '') + '</span>' +
      '<span class="pos-pill' + (ilganHit ? ' on' : '') + '">일간 ' + rep.dayMaster.han + (ilganHit ? ' → 未 귀인 ✓' : '') + '</span>' +
      '</div>' +
      '<p style="margin-top:8px">2027 정미년 천간 <b style="color:var(--gold-2)">丁</b>의 천을귀인은 <b style="color:var(--gold-2)">돼지 亥 · 닭 酉</b>. 내 일간 <b style="color:var(--gold-2)">' + rep.dayMaster.han + '</b>의 천을귀인 자리는 ' +
      CHEONEUL[dayStem].map(function (x) { return bLabel(x); }).join(' · ') + '입니다' + (aligned ? ' — 올해 귀인 자리와 같은 자리라 타고난 귀인과 겹칩니다.' : '.') + '</p>' +
      '</div></div>';

    h += '<div class="mini-section"><h3>감질맛 미리보기</h3><div class="teaser">' +
      '<div class="row"><span>💫 2027년 내 천을귀인 드는 달</span><b>' + bestGm + '월 · ' + otherGm + '월</b></div>' +
      '<div class="row"><span>🔥 가장 귀인이 가까운 달</span><b>' + bestGm + '월 (' + mPil(bestGm) + ')</b></div>' +
      '<div class="row"><span>⚠️ 가장 조심할 달</span><b class="red">' + low2[0].month + '월</b></div>' +
      '<p style="margin:10px 0 0;font-size:13px;color:var(--ink)">' + bestGm + '월 ' + mPil(bestGm) + '월 — ' + GWIIN_MONTH_NOTE[bestGm] + '.</p>' +
      '<p class="blur-line" style="margin:8px 0 0">' + otherGm + '월 ' + mPil(otherGm) + '월 — ' + GWIIN_MONTH_NOTE[otherGm] + '. 이 달과 세 번째 달의 이유는 아래 전체 리포트에 정리했습니다.</p>' +
      '</div></div>';

    h += '<div id="premium-head"><h2>전체 리포트 · 4개 챕터</h2><p>무료 결과는 내 자리와 큰 흐름까지입니다.<br>귀인 오는 달 셋과 귀인을 부르는 법은 990원 리포트(PDF 8쪽)에 담았습니다.</p></div>';

    // ch1
    var ch1 = '';
    ch1 += '<h5>2027 천을귀인이 걸린 자리</h5><ul>';
    ch1 += '<li>띠(태어난 해) ' + bLabel(bY) + ' — ' + (yearHit ? '천을귀인 자리 ✓' : '해당 없음') + '</li>';
    ch1 += '<li>태어난 달(월지) ' + bLabel(bM) + ' — ' + (monthHit ? '천을귀인 자리 ✓' : '해당 없음') + '</li>';
    ch1 += '<li>태어난 날(일지) ' + bLabel(dayBranch) + ' — ' + (dayHit ? '천을귀인 자리 ✓' : '해당 없음') + '</li>';
    ch1 += '<li>일간 ' + rep.dayMaster.han + ' — ' + (ilganHit ? '2027년 未가 천을귀인 ✓' : '일간 기준 천을귀인 자리 ' + CHEONEUL[dayStem].map(bLabel).join(' · ')) + '</li>';
    ch1 += '</ul>';
    if (hasYou) ch1 += '<h5>' + PROFILE.you.title + '</h5>' + PROFILE.you.body.map(function (p) { return '<p>' + p + '</p>'; }).join('') +
      '<ul>' + PROFILE.you.points.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul>';
    if (hasHae) ch1 += '<h5>' + PROFILE.hae.title + '</h5>' + PROFILE.hae.body.map(function (p) { return '<p>' + p + '</p>'; }).join('') +
      '<ul>' + PROFILE.hae.points.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul>';
    if (!hasYou && !hasHae) ch1 += '<h5>' + PROFILE.none.title + '</h5>' + PROFILE.none.body.map(function (p) { return '<p>' + p + '</p>'; }).join('') +
      '<ul>' + PROFILE.none.points.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul>';
    h += reportCard('01', '내 사주에서 2027 천을귀인이 걸린 자리', '띠·태어난 달·태어난 날·일간 — 어디에 걸렸고 무엇을 뜻하는가', ch1);

    // ch2
    var rows = rep.months.map(function (m) {
      var isG = gw.indexOf(m.month) >= 0;
      return '<li>' + m.month + '월 (' + m.pillar + ') — ' + m.wealthTag + ' · 종합 ' + m.overall + '점' + (isG ? ' · 천을귀인 달 ✓' : '') + '</li>';
    }).join('');
    var ch2 = '<h5>2027년 천을귀인이 드는 달 — 내 일간 ' + rep.dayMaster.han + ' 기준</h5><ul>' +
      gw.map(function (m) { return '<li>' + m + '월 (' + mPil(m) + ') — ' + GWIIN_MONTH_NOTE[m] + '</li>'; }).join('') + '</ul>' +
      '<h5>귀인이 움직이는 달 셋 (천을귀인 달 + 종합 흐름 1위)</h5><ul>' +
      top3.map(function (m) { return '<li>' + m + '월 (' + mPil(m) + ') — 종합 ' + rep.months[m - 1].overall + '점 · ' + (gw.indexOf(m) >= 0 ? '천을귀인 달' : '기운이 트이는 달') + '</li>'; }).join('') + '</ul>' +
      '<h5>조심할 달 둘</h5><ul>' +
      low2.map(function (m) { return '<li>' + m.month + '월 (' + m.pillar + ') — 종합 ' + m.overall + '점 · 큰 결정과 큰 지출은 미룬다</li>'; }).join('') + '</ul>' +
      '<h5>2027년 12개월 흐름</h5><ul>' + rows + '</ul>';
    h += reportCard('02', '귀인이 움직이는 달 셋 · 조심할 달', '내 일간으로 계산한 2027년 12개월 천을귀인 달력', ch2);

    // ch3
    var sam = SAMHAP[bY].filter(function (x) { return x !== bY; });
    var yuk = YUKHAP[bY];
    var chungB = (bY + 6) % 12, haiB = HAI[bY];
    var good = [];
    sam.concat([yuk]).forEach(function (x) { if (good.indexOf(x) < 0) good.push(x); });
    var bad = [];
    [chungB, haiB].forEach(function (x) { if (bad.indexOf(x) < 0 && good.indexOf(x) < 0) bad.push(x); });
    var ch3 = '<h5>내 띠(' + bLabel(bY) + ') 기준 타고난 귀인 띠</h5><ul>' + good.map(function (x) { return '<li>' + bLabel(x) + '</li>'; }).join('') + '</ul>' +
      '<h5>부딪히기 쉬운 띠</h5><ul>' + bad.map(function (x) { return '<li>' + bLabel(x) + '</li>'; }).join('') + '</ul>' +
      '<h5>2027 정미년 한정 — 천을귀인 띠</h5>' +
      '<p>올해의 천을귀인 띠는 <b>닭 酉 · 돼지 亥</b>입니다. 닭 酉는 문창귀인도 함께 받습니다. 귀인을 고를 때는 이 두 띠, 그리고 내 띠와 삼합·육합을 이루는 띠(위 목록)에서 사람을 찾으면 됩니다.</p>' +
      '<p>피할 띠는 내 띠와 충(沖)을 이루는 ' + bLabel(chungB) + ', 해(害)를 이루는 ' + bLabel(haiB) + '입니다. 다만 이 띠들이 모두 나쁜 사람은 아닙니다 — 큰돈 거래와 보증만 조심하면 됩니다.</p>' +
      '<p>내 띠의 2027 정미년 관계: ' + (GWIIN_B[bY] ? '천을귀인 띠' : '천을귀인 띠는 아님 — 올해는 사람을 직접 고르는 해') + ' · 재물 스타일: ' + rep.report.wealth.style.title + ' — ' + rep.report.wealth.style.body + '</p>';
    h += reportCard('03', '내 귀인 띠와 피할 띠', '사람을 고르는 기준 — 타고난 귀인과 2027 한정 귀인', ch3);

    // ch4
    var rt = rep.report.routine;
    var ch4 = '<h5>행운의 처방</h5><ul>' +
      '<li>색: ' + rt.colors.map(function (c) { return c.name; }).join(' · ') + '</li>' +
      '<li>숫자: ' + rt.numbers.join(' · ') + ' · 방향: ' + rt.direction + '</li>' +
      '<li>아이템: ' + rt.item + '</li></ul>' +
      '<h5>아침 · 낮 · 밤 루틴</h5><ul>' +
      rt.routine.map(function (r) { return '<li>' + r.when + ' · ' + r.title + ' — ' + r.body + '</li>'; }).join('') + '</ul>' +
      '<p>' + rt.avoid.title + ' — ' + rt.avoid.body + '</p><p>' + rt.closing + '</p>';
    h += reportCard('04', '귀인을 부르는 개운 루틴', '행운 숫자·색·방향과 아침·낮·밤 루틴', ch4);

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
        var rep = E.computeSaju({ year: y, month: m, day: d, hourBranch: -1, gender: 'female', calendar: state.cal, leap: state.leap, topic: 'total' });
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
