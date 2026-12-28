/*!
 * Saju Compat 2027 — deterministic two-person ohaeng compatibility engine for 2027 정미년.
 * Reuses the verified SajuEngine (KASI 24절기 · KARI 음력 · 60갑자) for each person.
 * No randomness, no network, no clock dependency: identical input always yields identical output.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(require('./engine.js'));
  } else {
    root.SajuCompat = factory(root.SajuEngine);
  }
})(typeof self !== 'undefined' ? self : this, function (Saju) {
  'use strict';

  var C = Saju.constants;
  var OHAENG = C.OHAENG;
  var STEMS = C.STEMS;
  var BRANCHES = C.BRANCHES;
  var META = C.OHAENG_META;

  var MODE_LABEL = { love: '연인 궁합', business: '비즈니스 파트너 궁합' };

  // ─────────────────────────────────────────────────────────────
  // 1. Utilities
  // ─────────────────────────────────────────────────────────────
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function round(n) { return Math.round(n); }
  function ohIdx(oh) { return OHAENG.indexOf(oh); }
  function generates(a, b) { return ohIdx(b) === (ohIdx(a) + 1) % 5; }
  function controls(a, b) { return ohIdx(b) === (ohIdx(a) + 2) % 5; }
  function hasBatchim(word) {
    var s = String(word);
    if (!s) return false;
    var c = s.charCodeAt(s.length - 1);
    if (c < 0xAC00 || c > 0xD7A3) return false;
    return (c - 0xAC00) % 28 !== 0;
  }
  function josa(word, withB, noB) { return word + (hasBatchim(word) ? withB : noB); }
  function pctText(v) { return (Math.round(v * 10) / 10).toFixed(1) + '%'; }

  // ─────────────────────────────────────────────────────────────
  // 2. Relation tables
  // ─────────────────────────────────────────────────────────────
  // 天干合: 甲己 · 乙庚 · 丙辛 · 丁壬 · 戊癸
  function stemCombine(a, b) { return (a + 5) % 10 === b; }
  // 天干沖: 甲庚 · 乙辛 · 丙壬 · 丁癸
  var STEM_CHONG = { 0: 6, 6: 0, 1: 7, 7: 1, 2: 8, 8: 2, 3: 9, 9: 3 };
  // 地支六合: 子丑 · 寅亥 · 卯戌 · 辰酉 · 巳申 · 午未
  var LIUHE = { 0: 1, 1: 0, 2: 11, 11: 2, 3: 10, 10: 3, 4: 9, 9: 4, 5: 8, 8: 5, 6: 7, 7: 6 };
  // 三合: 申子辰(수) · 亥卯未(목) · 寅午戌(화) · 巳酉丑(금)
  var SANHE = [[8, 0, 4], [11, 3, 7], [2, 6, 10], [5, 9, 1]];
  // 六害: 子未 · 丑午 · 寅巳 · 卯辰 · 申亥 · 酉戌
  var HAI = [[0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10]];
  // 破: 子酉 · 丑辰 · 寅亥 · 卯午 · 巳申 · 未戌
  var PO = [[0, 9], [1, 4], [2, 11], [3, 6], [5, 8], [7, 10]];
  var DOHWA = [0, 6, 3, 9]; // 子午卯酉
  var YEAR_BRANCH_2027 = 7; // 未

  function inPairs(list, a, b) {
    for (var i = 0; i < list.length; i++) {
      if ((list[i][0] === a && list[i][1] === b) || (list[i][0] === b && list[i][1] === a)) return true;
    }
    return false;
  }
  function hyeong(a, b) {
    if ((a === 0 && b === 3) || (a === 3 && b === 0)) return true; // 子卯
    if ([2, 5, 8].indexOf(a) >= 0 && [2, 5, 8].indexOf(b) >= 0 && a !== b) return true; // 寅巳申
    if ([1, 10, 7].indexOf(a) >= 0 && [1, 10, 7].indexOf(b) >= 0 && a !== b) return true; // 丑戌未
    if (a === b && [4, 6, 9, 11].indexOf(a) >= 0) return true; // 辰午酉亥 자형
    return false;
  }
  function sanheGroup(a, b) {
    for (var i = 0; i < SANHE.length; i++) {
      if (SANHE[i].indexOf(a) >= 0 && SANHE[i].indexOf(b) >= 0 && a !== b) return SANHE[i];
    }
    return null;
  }
  function branchRelation(a, b) {
    var hA = BRANCHES[a].han, hB = BRANCHES[b].han;
    if (LIUHE[a] === b) {
      return {
        code: 'he', label: '六合(육합)', delta: 8,
        headline: hA + hB + ' 육합 — 타고난 짝꿍 결',
        desc: '두 사람의 일지가 六合을 이뤄, 말하지 않아도 통하는 편안함과 자연스러운 끌림이 있습니다. 함께 있는 시간이 길수록 정이 깊어지는 결입니다.'
      };
    }
    if (sanheGroup(a, b)) {
      return {
        code: 'samhap', label: '三合(삼합)', delta: 5,
        headline: hA + hB + ' 삼합 — 같은 목표를 향하는 팀',
        desc: '두 사람의 일지가 三合을 이뤄, 함께 목표를 세우면 각자보다 큰 힘이 납니다. 일이나 공동 프로젝트에서 특히 잘 맞습니다.'
      };
    }
    if ((a + 6) % 12 === b) {
      return {
        code: 'chong', label: '沖(충)', delta: -8,
        headline: hA + hB + ' 충 — 정반대에서 끌리는 자극',
        desc: '두 사람의 일지가 沖을 이뤄, 생활 리듬과 생각의 방향이 자주 엇갈립니다. 그만큼 서로에게 없는 것을 배우게 되지만, 속도를 맞추는 노력이 필요합니다.'
      };
    }
    if (hyeong(a, b)) {
      return {
        code: 'hyeong', label: '刑(형)', delta: -4,
        headline: hA + hB + ' 형 — 예민하게 맞닿는 지점',
        desc: '두 사람의 일지가 刑을 이뤄, 가까울수록 서로의 약점이 더 잘 보이고 말투에 예민해지기 쉽습니다. 사실만 말하고 성격을 공격하지 않는 규칙이 힘을 발휘합니다.'
      };
    }
    if (inPairs(HAI, a, b)) {
      return {
        code: 'hae', label: '害(해)', delta: -4,
        headline: hA + hB + ' 해 — 말하지 않은 서운함',
        desc: '두 사람의 일지가 害를 이뤄, 괜찮은 척하다 쌓아 둔 서운함이 뒤늦게 터질 수 있습니다. 작은 감정일 때 자주 꺼내 놓는 대화가 해답입니다.'
      };
    }
    if (inPairs(PO, a, b)) {
      return {
        code: 'pa', label: '破(파)', delta: -3,
        headline: hA + hB + ' 파 — 사소한 틈이 생기는 지점',
        desc: '두 사람의 일지가 破를 이뤄, 사소한 약속이나 말의 속도에서 틈이 생기기 쉽습니다. 지킬 수 있는 약속만 하기로 정하면 틈이 메워집니다.'
      };
    }
    return {
      code: 'none', label: '무특(無特)', delta: 0,
      headline: hA + hB + ' — 은은하게 흐르는 결',
      desc: '두 사람의 일지 사이에 특별한 合·沖이 없어, 관계의 흐름이 비교적 고르게 유지됩니다. 큰 파도 없이 차분히 깊어지는 결입니다.'
    };
  }

  // 일간(오행) 관계
  function dmRelation(A, B) {
    var ea = A.dayOh, eb = B.dayOh;
    var ha = META[ea].han, hb = META[eb].han;
    var na = A.name, nb = B.name;
    if (ea === eb) {
      return {
        code: 'same', base: 60, label: '비화(比和) · 같은 결',
        headline: ea + '(' + ha + ') · ' + eb + '(' + hb + ') — 같은 기운으로 나란히',
        short: '같은 오행의 일간끼리 만나 서로의 생각과 속도를 잘 이해하는 사이입니다.',
        desc: '같은 오행의 일간끼리 만나 서로의 생각과 속도를 잘 이해합니다. ' +
          josa(na, '은', '는') + ' ' + josa(nb, '이', '가') + ' 편하게 느끼는 점이 많지만, 닮은 만큼 고집도 함께 커집니다. 결정이 막히면 한 사람이 먼저 양보하는 순서를 정해 두세요.'
      };
    }
    if (generates(ea, eb)) {
      return {
        code: 'a-gen-b', base: 70, label: '상생(相生) · ' + na + ' → ' + nb,
        headline: ea + '(' + ha + ') → ' + eb + '(' + hb + ') — ' + josa(na, '이', '가') + ' ' + josa(nb, '을', '를') + ' 키워요',
        short: josa(na, '이', '가') + ' ' + josa(nb, '을', '를') + ' 자연스럽게 키워 주는 상생의 결입니다.',
        desc: josa(na, '이', '가') + ' 먼저 방향을 열고 ' + josa(nb, '이', '가') + ' 그 에너지를 받아 꽃피우는 구조입니다. ' +
          josa(na, '은', '는') + ' ' + josa(nb, '을', '를') + ' 보며 보람을, ' + josa(nb, '은', '는') + ' ' + josa(na, ' 덕분에', ' 덕분에') + ' 표현할 용기를 얻습니다. 한쪽이 일방적으로 베풀기보다 고마움을 말로 돌려주면 오래갑니다.'
      };
    }
    if (generates(eb, ea)) {
      return {
        code: 'b-gen-a', base: 72, label: '상생(相生) · ' + nb + ' → ' + na,
        headline: eb + '(' + hb + ') → ' + ea + '(' + ha + ') — ' + josa(nb, '이', '가') + ' ' + josa(na, '을', '를') + ' 키워요',
        short: josa(nb, '이', '가') + ' ' + josa(na, '을', '를') + ' 자연스럽게 키워 주는 상생의 결입니다.',
        desc: josa(nb, '이', '가') + ' 먼저 방향을 열고 ' + josa(na, '이', '가') + ' 그 에너지를 받아 꽃피우는 구조입니다. ' +
          josa(nb, '은', '는') + ' ' + josa(na, '을', '를') + ' 보며 보람을, ' + josa(na, '은', '는') + ' ' + josa(nb, ' 덕분에', ' 덕분에') + ' 표현할 용기를 얻습니다. 한쪽이 일방적으로 베풀기보다 고마움을 말로 돌려주면 오래갑니다.'
      };
    }
    if (controls(ea, eb)) {
      return {
        code: 'a-ctl-b', base: 56, label: '상극(相剋) · ' + na + ' → ' + nb,
        headline: ea + '(' + ha + ') → ' + eb + '(' + hb + ') — ' + josa(na, '이', '가') + ' ' + josa(nb, '을', '를') + ' 다스려요',
        short: josa(na, '이', '가') + ' ' + josa(nb, '을', '를') + ' 다스리는 상극의 결이라, 서로 다른 점이 또렷합니다.',
        desc: josa(na, '의', '의') + ' ' + ea + ' 기운이 ' + josa(nb, '의', '의') + ' ' + eb + ' 기운을 누르는 구조입니다. ' +
          josa(na, '은', '는') + ' 당연하다고 말하지만 ' + josa(nb, '은', '는') + ' 지시처럼 느낄 수 있습니다. 반대로 ' + josa(nb, '은', '는') + ' ' + josa(na, '에게', '에게') + ' 없는 기준과 결단을 배우게 됩니다. 결정권을 번갈아 쥐고, "어떻게 생각해?"를 먼저 묻는 습관이 긴장을 풀어 줍니다.'
      };
    }
    return {
      code: 'b-ctl-a', base: 54, label: '상극(相剋) · ' + nb + ' → ' + na,
      headline: eb + '(' + hb + ') → ' + ea + '(' + ha + ') — ' + josa(nb, '이', '가') + ' ' + josa(na, '을', '를') + ' 다스려요',
      short: josa(nb, '이', '가') + ' ' + josa(na, '을', '를') + ' 다스리는 상극의 결이라, 서로 다른 점이 또렷합니다.',
      desc: josa(nb, '의', '의') + ' ' + eb + ' 기운이 ' + josa(na, '의', '의') + ' ' + ea + ' 기운을 누르는 구조입니다. ' +
        josa(nb, '은', '는') + ' 당연하다고 말하지만 ' + josa(na, '은', '는') + ' 지시처럼 느낄 수 있습니다. 반대로 ' + josa(na, '은', '는') + ' ' + josa(nb, '에게', '에게') + ' 없는 기준과 결단을 배우게 됩니다. 결정권을 번갈아 쥐고, "어떻게 생각해?"를 먼저 묻는 습관이 긴장을 풀어 줍니다.'
    };
  }

  // ─────────────────────────────────────────────────────────────
  // 3. Extract person data from SajuEngine result
  // ─────────────────────────────────────────────────────────────
  function stemIndexByHan(han) {
    for (var i = 0; i < STEMS.length; i++) if (STEMS[i].han === han) return i;
    return -1;
  }
  function seasonOf(branch) {
    if ([11, 0, 1].indexOf(branch) >= 0) return 'winter';
    if ([2, 3, 4].indexOf(branch) >= 0) return 'spring';
    if ([5, 6, 7].indexOf(branch) >= 0) return 'summer';
    return 'autumn';
  }
  var SEASON_KO = { winter: '겨울', spring: '봄', summer: '여름', autumn: '가을' };

  function extractPerson(res, fallbackName) {
    var pByKey = {};
    res.pillars.forEach(function (p) { pByKey[p.key] = p; });
    var stem = stemIndexByHan(res.dayMaster.han);
    var branch = pByKey.day.branch;
    var name = (res.input && res.input.name && res.input.name !== '당신') ? res.input.name : fallbackName;
    return {
      name: name,
      gender: res.input.gender,
      genderKo: res.input.gender === 'male' ? '남성' : '여성',
      solarText: res.input.solarText,
      solar: res.input.solar,
      hourLabel: res.input.hourLabel,
      timeKnown: res.input.timeKnown,
      stem: stem,
      branch: branch,
      yearBranch: pByKey.year.branch,
      monthBranch: pByKey.month.branch,
      dayOh: res.dayMaster.oh,
      dmHan: res.dayMaster.han,
      dmKo: res.dayMaster.ko,
      dmTitle: res.dayMaster.title,
      dmEssence: res.dayMaster.essence,
      dmStrength: res.dayMaster.strengthWord,
      dmCaution: res.dayMaster.caution,
      yinYang: res.dayMaster.yinYang,
      profile: res.dayMaster.profile,
      percents: res.ohaeng.percents,
      strongest: res.ohaeng.strongest,
      secondStrongest: res.ohaeng.secondStrongest,
      weakest: res.ohaeng.weakest,
      secondWeakest: res.ohaeng.secondWeakest,
      strength: res.ohaeng.strength,
      yongsin: res.ohaeng.yongsin,
      yearScore: res.year2027.score,
      yearGrade: res.year2027.grade,
      yearKeywords: res.year2027.keywords,
      yearStemGod: res.year2027.stemGod,
      yearBranchGod: res.year2027.branchGod,
      season: seasonOf(pByKey.month.branch),
      months: res.months
    };
  }

  // ─────────────────────────────────────────────────────────────
  // 4. Ohaeng comparison & complementarity
  // ─────────────────────────────────────────────────────────────
  function compareOhaeng(A, B) {
    var combined = {}, minK = '목', minV = 101, maxK = '목', maxV = -1;
    var diff = 0;
    OHAENG.forEach(function (k) {
      combined[k] = Math.round(((A.percents[k] + B.percents[k]) / 2) * 10) / 10;
      diff += Math.abs(A.percents[k] - B.percents[k]);
    });
    // fix rounding remainder to 100.0
    var sum = 0;
    OHAENG.forEach(function (k) { sum += combined[k]; });
    combined[OHAENG[0]] = Math.round((combined[OHAENG[0]] + (100 - sum)) * 10) / 10;
    OHAENG.forEach(function (k) {
      if (combined[k] < minV) { minV = combined[k]; minK = k; }
      if (combined[k] > maxV) { maxV = combined[k]; maxK = k; }
    });
    diff = Math.round(diff / 2);
    var simType, simDesc;
    if (diff < 20) {
      simType = '닮은꼴 오행';
      simDesc = '두 사람의 오행 분포가 서로 비슷해, 세상을 보는 결이 닮았습니다. 통하는 게 빠른 대신 약점도 함께 겹칠 수 있어 서로 다른 사람의 시선을 일부러 빌려 오면 좋습니다.';
    } else if (diff > 40) {
      simType = '보완형 오행';
      simDesc = '두 사람의 오행 분포가 크게 달라, 서로에게 없는 기운을 채워 주는 보완형입니다. 처음에는 낯설 수 있지만, 함께 있으면 오행의 빈 곳이 자연스럽게 메워집니다.';
    } else {
      simType = '균형형 오행';
      simDesc = '두 사람의 오행 분포가 적당히 어우러져, 닮은 점과 다른 점이 반반입니다. 함께 결정할 때 각자의 강점을 나눠 맡기면 가장 이상적입니다.';
    }
    return { combined: combined, diff: diff, simType: simType, simDesc: simDesc, combinedMin: minK, combinedMinPct: minV, combinedMax: maxK, combinedMaxPct: maxV };
  }

  // what Y fills into X's yongsin
  function fillInto(X, Y) {
    var out = { weight: 0, elements: [], text: null, avoidHit: false };
    var pri = X.yongsin.primary, sec = X.yongsin.secondary, avo = X.yongsin.avoid;
    var yp = Y.percents;
    if (Y.strongest === avo && yp[avo] >= 30) {
      out.avoidHit = true;
    }
    if (Y.strongest === pri || yp[pri] >= 15) {
      out.weight += (Y.strongest === pri ? 4 : 2);
      out.elements.push(pri);
      out.text = josa(Y.name, '의', '의') + ' ' + pri + '(' + META[pri].han + ') 기운(' + pctText(yp[pri]) + ')이 ' + josa(X.name, '에게', '에게') + ' 부족한 ' + pri + ' 기운을 채워 줍니다.';
    } else if (Y.strongest === sec || yp[sec] >= 15) {
      out.weight += (Y.strongest === sec ? 2 : 1);
      out.elements.push(sec);
      out.text = josa(Y.name, '의', '의') + ' ' + sec + '(' + META[sec].han + ') 기운(' + pctText(yp[sec]) + ')이 ' + josa(X.name, '에게', '에게') + ' 보조로 필요한 ' + sec + ' 기운을 보태 줍니다.';
    }
    return out;
  }

  // ─────────────────────────────────────────────────────────────
  // 5. Grades & keywords
  // ─────────────────────────────────────────────────────────────
  function pairGrade(score) {
    if (score >= 85) return { key: 'best', label: '찰떡 궁합', desc: '말하지 않아도 통하는 결이 많은 사이' };
    if (score >= 75) return { key: 'good', label: '잘 맞는 궁합', desc: '서로의 장점을 자연스럽게 살려 주는 사이' };
    if (score >= 65) return { key: 'balance', label: '노력형 궁합', desc: '조금만 맞춰 주면 훨씬 깊어지는 사이' };
    if (score >= 55) return { key: 'grow', label: '성장형 궁합', desc: '다름을 알면 서로를 크게 넓혀 주는 사이' };
    return { key: 'contrast', label: '대조형 궁합', desc: '다른 점이 많아 규칙과 배려가 힘을 발휘하는 사이' };
  }
  function yearGrade(score) {
    if (score >= 88) return { key: 'peak', label: '절정', desc: '두 사람의 흐름이 활짝 열리는 해' };
    if (score >= 80) return { key: 'rise', label: '상승', desc: '함께하는 기회가 여러 갈래로 이어지는 해' };
    if (score >= 70) return { key: 'steady', label: '순항', desc: '꾸준함이 함께한 결실로 쌓이는 해' };
    if (score >= 62) return { key: 'balance', label: '균형', desc: '속도를 맞추며 균형을 잡는 해' };
    return { key: 'reset', label: '정비', desc: '재정비 뒤 함께 도약을 준비하는 해' };
  }

  function buildKeywords(ctx) {
    var k = [];
    function add(w) { if (w && k.indexOf(w) < 0) k.push(w); }
    var seed = (ctx.A.stem * 3 + ctx.B.stem * 7 + ctx.A.branch * 5 + ctx.B.branch * 11 + ctx.A.yearBranch + ctx.B.yearBranch * 2) % 100;
    // 1) 2027 pair keyword
    if (ctx.pair2027 >= 82) add(seed % 2 === 0 ? '결실' : '도약');
    else if (ctx.pair2027 >= 73) add(seed % 2 === 0 ? '순항' : '확장');
    else if (ctx.pair2027 >= 64) add(seed % 2 === 0 ? '균형' : '정착');
    else add(seed % 2 === 0 ? '재정비' : '내실');
    // 2) day master relation keyword
    var relPools = {
      'a-gen-b': ['성장', '응원'], 'b-gen-a': ['성장', '응원'],
      'same': ['공감', '동지'],
      'a-ctl-b': ['조율', '균형'], 'b-ctl-a': ['조율', '균형']
    };
    var pool = relPools[ctx.rel.code];
    add(pool[seed % 2]); add(pool[(seed + 1) % 2]);
    // 3) branch / stem / yongsin keyword
    var bMap = { he: ['찰떡 호흡'], samhap: ['팀워크'], chong: ['새로운 자극'], hyeong: ['섬세한 대화'], hae: ['솔직한 표현'], pa: ['작은 배려'] };
    if (bMap[ctx.branch.code]) add(bMap[ctx.branch.code][0]);
    if (ctx.stem.combine) add('강한 끌림');
    if (ctx.fillsAB.weight > 0 || ctx.fillsBA.weight > 0) add('부족함을 채움');
    if (ctx.mode === 'love') add('설렘'); else add('신뢰');
    add('균형'); add('다정함');
    return k.slice(0, 3);
  }

  // ─────────────────────────────────────────────────────────────
  // 6. Paid chapter builders
  // ─────────────────────────────────────────────────────────────
  var WARMTH = { 목: 2, 화: 3, 토: 1, 금: 0, 수: -1 };
  var WARMTH_WORD = { 목: '따뜻한', 화: '뜨거운', 토: '포근한', 금: '차분한', 수: '서늘한' };
  var ROLE = {
    목: { role: '방향·기획', line: '판을 열고 성장 스토리를 만드는 역할' },
    화: { role: '발표·소통', line: '사람을 모으고 분위기를 데우는 역할' },
    토: { role: '운영·관리', line: '일정과 살림을 단단히 받치는 역할' },
    금: { role: '기준·마감', line: '품질과 약속을 지키는 역할' },
    수: { role: '분석·전략', line: '흐름을 읽고 아이디어를 연결하는 역할' }
  };

  function buildHeart(ctx) {
    var A = ctx.A, B = ctx.B, mode = ctx.mode;
    var wa = WARMTH[A.dayOh], wb = WARMTH[B.dayOh];
    var mwa = META[A.dayOh].han, mwb = META[B.dayOh].han;
    var title = mode === 'love' ? '감정 시너지' : '신뢰 시너지';
    var headline, lead;
    if (wa - wb >= 2) {
      headline = A.name + '의 ' + A.dayOh + '(' + mwa + '·' + WARMTH_WORD[A.dayOh] + ' 온도)와 ' + B.name + '의 ' + B.dayOh + '(' + mwb + '·' + WARMTH_WORD[B.dayOh] + ' 온도) — 온도차가 만드는 끌림';
      lead = (mode === 'love'
        ? josa(A.name, '은', '는') + ' 감정을 먼저 드러내고, ' + josa(B.name, '은', '는') + ' 마음이 정리된 뒤에야 표현하는 편입니다. ' + josa(A.name, '의', '의') + ' 속도를 한 박자 늦추고 ' + josa(B.name, '이', '가') + ' 먼저 말해 주면 온도가 잘 맞습니다.'
        : josa(A.name, '은', '는') + ' 관계를 먼저 챙기고, ' + josa(B.name, '은', '는') + ' 기준과 결과를 먼저 봅니다. ' + josa(A.name, '이', '가') + ' 신뢰의 말을 먼저 건네고 ' + josa(B.name, '이', '가') + ' 결과로 답해 주면 서로의 안심이 커집니다.');
    } else if (wb - wa >= 2) {
      headline = B.name + '의 ' + B.dayOh + '(' + mwb + '·' + WARMTH_WORD[B.dayOh] + ' 온도)와 ' + A.name + '의 ' + A.dayOh + '(' + mwa + '·' + WARMTH_WORD[A.dayOh] + ' 온도) — 온도차가 만드는 끌림';
      lead = (mode === 'love'
        ? josa(B.name, '은', '는') + ' 감정을 먼저 드러내고, ' + josa(A.name, '은', '는') + ' 마음이 정리된 뒤에야 표현하는 편입니다. ' + josa(B.name, '의', '의') + ' 속도를 한 박자 늦추고 ' + josa(A.name, '이', '가') + ' 먼저 말해 주면 온도가 잘 맞습니다.'
        : josa(B.name, '은', '는') + ' 관계를 먼저 챙기고, ' + josa(A.name, '은', '는') + ' 기준과 결과를 먼저 봅니다. ' + josa(B.name, '이', '가') + ' 신뢰의 말을 먼저 건네고 ' + josa(A.name, '이', '가') + ' 결과로 답해 주면 서로의 안심이 커집니다.');
    } else if (wa === wb) {
      headline = josa(A.name, '과', '와') + ' ' + B.name + ', ' + WARMTH_WORD[A.dayOh] + ' 온도가 닮아 편안한 결';
      lead = (mode === 'love'
        ? '두 사람 모두 감정을 ' + WARMTH_WORD[A.dayOh] + ' 온도로 표현하는 편이라, 서로의 표현 방식을 잘 이해합니다. 다만 둘 다 참는 편이면 서운함이 쌓이기 쉬우니, 작은 감정일 때 먼저 꺼내는 연습이 필요합니다.'
        : '두 사람 모두 신뢰를 비슷한 속도로 쌓는 편이라, 함께 일할 때 답답함이 적습니다. 다만 둘 다 말없이 지나가는 부분은 체크리스트로 남겨 확인하는 습관이 좋습니다.');
    } else if (wa > wb) {
      headline = josa(A.name, '의', '의') + ' ' + A.dayOh + '(' + mwa + '·' + WARMTH_WORD[A.dayOh] + ')가 ' + josa(B.name, '의', '의') + ' ' + B.dayOh + '(' + mwb + '·' + WARMTH_WORD[B.dayOh] + ') 온도를 한 칸 데워 주는 결';
      lead = (mode === 'love'
        ? josa(A.name, '이', '가') + ' 먼저 표현하고 ' + josa(B.name, '이', '가') + ' 한 박자 늦게 따라오는 정도라, 온도차가 크지 않아 서로 맞추기 편합니다. ' + josa(A.name, '은', '는') + ' 속도를 조금만 늦추고 ' + josa(B.name, '은', '는') + ' 먼저 한마디를 건네면 잘 맞습니다.'
        : josa(A.name, '이', '가') + ' 관계의 온도를 먼저 데우고 ' + josa(B.name, '이', '가') + ' 차분히 신뢰로 따라오는 구조입니다. ' + josa(A.name, '은', '는') + ' 표현을 조금만 줄이고 ' + josa(B.name, '은', '는') + ' 먼저 마음을 열면 훨씬 빨리 가까워집니다.');
    } else {
      headline = josa(B.name, '의', '의') + ' ' + B.dayOh + '(' + mwb + '·' + WARMTH_WORD[B.dayOh] + ')가 ' + josa(A.name, '의', '의') + ' ' + A.dayOh + '(' + mwa + '·' + WARMTH_WORD[A.dayOh] + ') 온도를 한 칸 데워 주는 결';
      lead = (mode === 'love'
        ? josa(B.name, '이', '가') + ' 먼저 표현하고 ' + josa(A.name, '이', '가') + ' 한 박자 늦게 따라오는 정도라, 온도차가 크지 않아 서로 맞추기 편합니다. ' + josa(B.name, '은', '는') + ' 속도를 조금만 늦추고 ' + josa(A.name, '은', '는') + ' 먼저 한마디를 건네면 잘 맞습니다.'
        : josa(B.name, '이', '가') + ' 관계의 온도를 먼저 데우고 ' + josa(A.name, '이', '가') + ' 차분히 신뢰로 따라오는 구조입니다. ' + josa(B.name, '은', '는') + ' 표현을 조금만 줄이고 ' + josa(A.name, '은', '는') + ' 먼저 마음을 열면 훨씬 빨리 가까워집니다.');
    }

    var tips = [];
    if (ctx.branch.code === 'he') tips.push({ t: '둘만의 의식 만들기', b: '六合의 결을 살리려면 주말 산책, 같은 카페, 기념일 한 줄처럼 두 사람만의 작은 의식을 반복해 보세요.' });
    else if (ctx.branch.code === 'chong') tips.push({ t: '중요한 말은 직접', b: '표현 속도가 달라 오해가 생기기 쉬운 沖의 결입니다. 중요한 이야기는 문자 대신 얼굴을 보고, 하루 안에 끝내는 규칙을 정해 보세요.' });
    else if (ctx.branch.code === 'hyeong' || ctx.branch.code === 'hae') tips.push({ t: '사실만 말하기', b: '서운함이 쌓이기 쉬운 결이라 "그 말은 상처였어"처럼 사실만 말하고, 성격을 공격하는 표현은 피하는 것이 좋습니다.' });
    else if (ctx.branch.code === 'samhap') tips.push({ t: '함께 만드는 목표 하나', b: '삼합의 힘은 공동 목표에서 커집니다. 올해 함께 이루고 싶은 것 하나를 눈에 보이게 적어 두세요.' });
    else tips.push({ t: '하루 한 줄 안부', b: '큰 파도가 없는 결일수록 작은 루틴이 온도를 지켜 줍니다. 하루 한 줄 안부나 짧은 산책을 정해 두세요.' });

    if (ctx.rel.code === 'a-gen-b') tips.push({ t: A.name + '의 아낌을 말로', b: josa(A.name, '이', '가') + ' 먼저 챙겨 주는 흐름이 굳어지지 않게, ' + josa(B.name, '이', '가') + ' 고마움을 말로 돌려주고 ' + josa(A.name, '도', '도') + ' 받을 줄 아는 것이 오래가는 비결입니다.' });
    else if (ctx.rel.code === 'b-gen-a') tips.push({ t: B.name + '의 아낌을 말로', b: josa(B.name, '이', '가') + ' 먼저 챙겨 주는 흐름이 굳어지지 않게, ' + josa(A.name, '이', '가') + ' 고마움을 말로 돌려주고 ' + josa(B.name, '도', '도') + ' 받을 줄 아는 것이 오래가는 비결입니다.' });
    else if (ctx.rel.code === 'same') tips.push({ t: '양보 순서 정하기', b: '같은 기운끼리 만나 생각이 비슷한 대신, 한번 꺾이면 둘 다 물러서지 않습니다. 결정이 5분 안에 안 나면 번갈아 양보하는 규칙을 정해 두세요.' });
    else tips.push({ t: '결정권 번갈아 쥐기', b: '한쪽이 주도하는 흐름이 굳어지면 긴장이 쌓입니다. 이번 주는 한 사람, 다음 주는 다른 사람이 고르는 식으로 순서를 나눠 보세요.' });

    var fillAB = ctx.fillsAB.weight > 0 ? ctx.fillsAB : (ctx.fillsBA.weight > 0 ? ctx.fillsBA : null);
    if (fillAB) tips.push({ t: '부족한 기운을 함께 채우기', b: fillAB.text + ' 둘이 있을 때 ' + fillAB.elements[0] + ' 기운이 드는 곳(' + META[fillAB.elements[0]].place + ')을 자주 찾으면 기분이 한결 부드러워집니다.' });
    else tips.push({ t: '표현 크기를 한 단계씩', b: '평소보다 한 단계 큰 표현(문자 한 줄 더, 안아 주기, "고마워" 한마디)을 정해 두면 상대가 훨씬 안심합니다.' });

    var hs = 55;
    hs += (ctx.rel.base - 70) * 0.5;
    hs += ctx.branch.delta * 0.4;
    if (ctx.stem.combine) hs += 5;
    if (ctx.stem.chong) hs -= 3;
    hs += ctx.fillsAB.weight * 0.4 + ctx.fillsBA.weight * 0.4;
    if (Math.abs(wa - wb) >= 2) hs += 2;
    if (mode === 'business' && ctx.rel.code === 'same') hs += 3;
    if (mode === 'love' && (DOHWA.indexOf(A.branch) >= 0 || DOHWA.indexOf(B.branch) >= 0)) hs += 2;
    hs = clamp(round(hs), 42, 96);

    return {
      title: title,
      teaser: mode === 'love' ? '두 사람이 마음을 표현하는 온도와 서로를 안심시키는 3가지' : '두 사람이 신뢰를 쌓는 방식과 안심을 주는 3가지',
      headline: headline,
      lead: lead,
      scoreLabel: mode === 'love' ? '감정 온도 궁합' : '신뢰 온도 궁합',
      score: hs,
      aStyle: { name: A.name, oh: A.dayOh, han: META[A.dayOh].han, dmTitle: A.dmTitle, text: A.profile.love, trustText: A.dmEssence },
      bStyle: { name: B.name, oh: B.dayOh, han: META[B.dayOh].han, dmTitle: B.dmTitle, text: B.profile.love, trustText: B.dmEssence },
      tips: tips,
      closing: mode === 'love' ? '마음은 표현한 만큼만 전달됩니다.' : '신뢰는 약속한 만큼만 쌓입니다.'
    };
  }

  function buildWork(ctx) {
    var A = ctx.A, B = ctx.B, mode = ctx.mode;
    var ra = ROLE[A.dayOh], rb = ROLE[B.dayOh];
    var title = mode === 'love' ? '생활·업무 시너지' : '업무 시너지';
    var headline, lead;
    if (A.dayOh !== B.dayOh) {
      headline = josa(A.name, '은', '는') + ' ' + ra.role + ', ' + josa(B.name, '은', '는') + ' ' + rb.role + ' — 겹치지 않아 시너지가 나는 조합';
      lead = '두 사람의 일간 오행이 달라 맡기 좋은 역할이 겹치지 않습니다. ' + josa(A.name, '은', '는') + ' ' + ra.line + ', ' + josa(B.name, '은', '는') + ' ' + rb.line + '. 서로의 자리를 존중하면서 "이건 네가 결정해"라고 맡겨 주면 힘이 두 배가 됩니다.';
    } else {
      headline = '둘 다 ' + A.dayOh + '(' + META[A.dayOh].han + ') — ' + ra.role + '에 강한 조합, 경쟁보다 분업이 열쇠';
      lead = '두 사람의 일간 오행이 같아 잘하는 일도 닮았습니다. 같은 자리를 두고 경쟁하기보다, 한 사람은 앞에서 열고 다른 사람은 뒤에서 다듬는 식으로 단계를 나누면 같은 기운이 두 배로 커집니다.';
    }
    var bullets = [];
    bullets.push({ t: '역할 분담', b: A.name + ' → ' + ra.role + ' (' + ra.line + ') / ' + B.name + ' → ' + rb.role + ' (' + rb.line + ')' });
    if (ctx.branch.code === 'samhap') bullets.push({ t: '공동 프로젝트에 강함', b: '三合의 결로, 함께 목표를 세우면 각자보다 큰 힘이 납니다. 공동 프로젝트·부업·스터디를 함께 시작하기 좋습니다.' });
    else if (ctx.branch.code === 'he') bullets.push({ t: '호흡이 잘 맞는 팀', b: '六合의 결로, 말을 많이 하지 않아도 역할이 자연스럽게 나뉩니다. 오래 호흡을 맞출 팀·동업에 유리합니다.' });
    else if (ctx.branch.code === 'chong') bullets.push({ t: '방향을 먼저 합의하세요', b: '沖의 결로 추진 방향이 엇갈리기 쉽습니다. 일을 시작하기 전에 목표와 마감을 한 장으로 적어 합의해 두세요.' });
    else if (ctx.branch.code === 'hyeong' || ctx.branch.code === 'hae' || ctx.branch.code === 'pa') bullets.push({ t: '약속과 기준을 문서로', b: '작은 오해가 쌓이기 쉬운 결이라 역할·기한·수익 배분을 말이 아니라 글로 남겨 두는 것이 안전합니다.' });
    else bullets.push({ t: '작은 체크인으로 흐름 유지', b: '큰 마찰이 없는 결이지만 바쁘면 소통이 끊기기 쉽습니다. 주 1회 10분 체크인으로 진행 상황을 나눠 보세요.' });
    if (ctx.fillsAB.weight > 0) bullets.push({ t: A.name + '의 빈 곳을 채우는 ' + B.name, b: ctx.fillsAB.text });
    if (ctx.fillsBA.weight > 0) bullets.push({ t: B.name + '의 빈 곳을 채우는 ' + A.name, b: ctx.fillsBA.text });
    if (bullets.length < 3) bullets.push({ t: '한 번에 하나씩', b: '두 사람의 속도가 다를 때는 할 일을 한 번에 하나씩만 정하고, 끝낸 뒤 다음을 고르는 방식이 마찰이 적습니다.' });

    var fields = [];
    fields.push(A.name + '의 결: ' + META[A.yongsin.primary].industry);
    if (B.yongsin.primary !== A.yongsin.primary) fields.push(B.name + '의 결: ' + META[B.yongsin.primary].industry);

    var ws = 55;
    ws += (ctx.rel.base - 70) * 0.5;
    ws += ctx.branch.delta * 0.4;
    if (ctx.stem.combine) ws += 4;
    if (ctx.stem.chong) ws -= 2;
    ws += ctx.fillsAB.weight * 0.4 + ctx.fillsBA.weight * 0.4;
    if (A.dayOh !== B.dayOh) ws += 3;
    if (ctx.branch.code === 'samhap') ws += 3;
    if (ctx.rel.code === 'a-gen-b' || ctx.rel.code === 'b-gen-a') ws += 2;
    if (mode === 'business' && ctx.oCompare.simType === '보완형 오행') ws += 2;
    ws = clamp(round(ws), 42, 96);

    return {
      title: title,
      teaser: '역할 분담, 함께 잘 맞는 분야, 두 사람이 일할 때의 3가지 규칙',
      headline: headline,
      lead: lead,
      scoreLabel: mode === 'love' ? '생활 궁합' : '업무 궁합',
      score: ws,
      aWork: { name: A.name, oh: A.dayOh, han: META[A.dayOh].han, dmTitle: A.dmTitle, text: A.profile.work, strength: A.dmStrength, caution: A.dmCaution, role: ra.role, roleLine: ra.line },
      bWork: { name: B.name, oh: B.dayOh, han: META[B.dayOh].han, dmTitle: B.dmTitle, text: B.profile.work, strength: B.dmStrength, caution: B.dmCaution, role: rb.role, roleLine: rb.line },
      bullets: bullets,
      fields: fields,
      closing: mode === 'love' ? '살림도 일도, 맡는 사람이 정해지면 싸움이 줄어듭니다.' : '역할이 겹치면 경쟁이, 나뉘면 시너지가 납니다.'
    };
  }

  function buildConflict(ctx) {
    var A = ctx.A, B = ctx.B, mode = ctx.mode;
    var rel = ctx.rel, br = ctx.branch;
    var seed1, seed2;
    if (rel.code === 'a-gen-b') seed1 = { title: A.name + '만 맞춰 주다 지치는 패턴', body: josa(A.name, '이', '가') + ' ' + josa(B.name, '을', '를') + ' 돕고 이끄는 흐름이 굳어지면 ' + josa(A.name, '은', '는') + ' 지치고 ' + josa(B.name, '은', '는') + ' 미안함을 느낍니다. 도움은 요청이 있을 때만 건네는 규칙을 정해 두세요.' };
    else if (rel.code === 'b-gen-a') seed1 = { title: B.name + '만 맞춰 주다 지치는 패턴', body: josa(B.name, '이', '가') + ' ' + josa(A.name, '을', '를') + ' 돕고 이끄는 흐름이 굳어지면 ' + josa(B.name, '은', '는') + ' 지치고 ' + josa(A.name, '은', '는') + ' 미안함을 느낍니다. 도움은 요청이 있을 때만 건네는 규칙을 정해 두세요.' };
    else if (rel.code === 'same') seed1 = { title: '같은 고집이 맞부딪히는 순간', body: '같은 기운끼리 만나 생각이 비슷한 대신, 한번 꺾이면 둘 다 물러서지 않습니다. 결정이 5분 안에 안 나면 동전 던지기·번갈아 양보 같은 규칙으로 끊어 주세요.' };
    else if (rel.code === 'a-ctl-b') seed1 = { title: '속도와 결정권 다툼', body: josa(A.name, '의', '의') + ' ' + A.dayOh + ' 기운이 ' + josa(B.name, '의', '의') + ' ' + B.dayOh + ' 기운을 누르는 구조라, ' + josa(A.name, '은', '는') + ' 당연하다고 말하지만 ' + josa(B.name, '은', '는') + ' 지시처럼 느낄 수 있습니다. "어떻게 생각해?"를 먼저 묻는 습관이 방어막을 풉니다.' };
    else seed1 = { title: '속도와 결정권 다툼', body: josa(B.name, '의', '의') + ' ' + B.dayOh + ' 기운이 ' + josa(A.name, '의', '의') + ' ' + A.dayOh + ' 기운을 누르는 구조라, ' + josa(B.name, '은', '는') + ' 당연하다고 말하지만 ' + josa(A.name, '은', '는') + ' 지시처럼 느낄 수 있습니다. "어떻게 생각해?"를 먼저 묻는 습관이 방어막을 풉니다.' };

    var bMap = {
      he: { title: '둘만의 세계에 갇히는 것', body: '사이가 너무 좋으면 주변과의 약속이 뒤로 밀리기 쉽습니다. 각자의 시간을 일주일에 한 번은 지켜 주면 오히려 관계가 오래갑니다.' },
      samhap: { title: '목표가 어긋날 때의 실망', body: '같은 방향을 보는 힘이 큰 만큼, 한 사람이 페이스를 바꾸면 배신감처럼 느껴질 수 있습니다. 분기마다 방향을 다시 확인하세요.' },
      chong: { title: '정반대의 생활 리듬', body: '서로 반대 방향에서 끌리는 沖의 결이라 생활 리듬과 소비 기준이 자주 부딪힙니다. 공동 지출과 개인 지출을 나눠 두면 불필요한 다툼이 줄어듭니다.' },
      hyeong: { title: '예민한 말투와 꼬투리', body: '서로의 약점을 정확히 아는 만큼, 기분이 나쁠 때 그 지점을 찌르기 쉽습니다. "그 말은 상처였어"라고 사실만 말하고 성격을 공격하지 않기로 정하세요.' },
      hae: { title: '쌓아 두는 서운함', body: '말하지 않은 서운함이 조용히 쌓이는 결입니다. 한 달에 한 번, 고마웠던 일과 서운했던 일을 하나씩 꺼내는 시간을 마련하세요.' },
      pa: { title: '사소한 약속을 넘기는 순간', body: '작은 약속("이따 연락할게")을 넘기면서 신뢰가 조금씩 금이 갑니다. 지킬 수 있는 약속만 하기로 정하면 해결됩니다.' },
      none: { title: '무관심이 만드는 거리감', body: '큰 갈등이 없는 대신 바쁘면 서로에게 소홀해지기 쉽습니다. 하루 한 줄 안부 같은 작은 루틴을 정해 두면 온도가 유지됩니다.' }
    };
    seed2 = bMap[br.code];

    var seed3 = {
      title: '서로의 약점이 겹칠 때',
      body: '일간 성향의 주의점으로 ' + josa(A.name, '은', '는') + ' "' + A.dmCaution + '", ' + josa(B.name, '은', '는') + ' "' + B.dmCaution + '" 같은 모습이 나올 수 있습니다. 이 말이 떠오르는 순간이 바로 한 박자 쉬어야 할 신호입니다.'
    };

    var warmA = WARMTH[A.dayOh], warmB = WARMTH[B.dayOh];
    var rules = [];
    if (Math.max(warmA, warmB) >= 2) rules.push({ t: '말의 규칙 · 열이 오르면 10분 멈추기', b: '감정이 올라오면 그 자리에서 결론 내지 않기 — "지금은 정리하고 저녁에 다시 얘기하자"로 10분만 멈춥니다.' });
    else rules.push({ t: '말의 규칙 · 곪기 전에 한 문장으로', b: '생각을 오래 쌓아 두지 말고 "나 지금 서운한 게 있어"를 먼저 말합니다.' });
    rules.push({ t: '타이밍 · 답장의 기한 정하기', b: '연락·답장은 하루 안에 끝내는 규칙을 정합니다. 바쁘면 "저녁에 답할게" 한 줄만 남겨도 오해가 줄어듭니다.' });
    rules.push({ t: '환기 · 함께 채우는 기운', b: '갈등 뒤 회복 루틴으로 ' + A.yongsin.primary + '·' + B.yongsin.primary + ' 기운이 드는 산책·카페·운동·정리를 정해 두면 감정이 빨리 가라앉습니다.' });
    if (mode === 'love') rules.push({ t: '합의 · 돈과 집안일', b: '돈·집안일·주말 계획은 분기마다 한 번 번갈아 주도해서 정합니다. 한 사람이 다 정하면 불만이 쌓입니다.' });
    else rules.push({ t: '합의 · 역할과 배분', b: '역할·의사결정권·수익 배분은 문서 한 장으로 미리 정해 두면 감정 싸움을 막습니다.' });

    var best = ctx.pairMonths.slice().sort(function (a, b) { return b.score - a.score || a.month - b.month; });
    var worst = ctx.pairMonths.slice().sort(function (a, b) { return a.score - b.score || a.month - b.month; }).slice(0, 2);

    return {
      title: '갈등을 피하는 법',
      teaser: '싸움의 씨앗 3가지, 피하는 대화 규칙 4개, 조심할 달',
      headline: '다름은 문제가 아니라 아직 번역되지 않은 언어입니다',
      lead: '두 사람이 반복해서 부딪히기 쉬운 지점과, 그 자리를 비켜 가는 규칙을 정리했습니다. 갈등이 없는 사이가 아니라, 갈등이 생겨도 돌아오는 길이 있는 사이가 오래갑니다.',
      seeds: [seed1, seed2, seed3],
      rules: rules,
      cautionMonths: worst.map(function (m) { return { month: m.month, pillar: m.pillar, score: m.score, tag: m.tag, line: m.line }; }),
      script: mode === 'love' ? '화해 한 줄 — "내 말이 세게 들렸을 수 있어. 네 입장부터 들을게."' : '합의 한 줄 — "지금 이슈는 사람이 아니라 일정이니까, 기준부터 맞춰 보자."',
      closing: '규칙은 감정이 오를 때를 위해 미리 정해 두는 것입니다.'
    };
  }

  function buildMonths(ctx) {
    var A = ctx.A, B = ctx.B, mode = ctx.mode;
    var pairMonths = ctx.pairMonths;
    var sorted = pairMonths.slice().sort(function (a, b) { return b.score - a.score || a.month - b.month; });
    var low = pairMonths.slice().sort(function (a, b) { return a.score - b.score || a.month - b.month; });
    var top3 = sorted.slice(0, 3);
    var bottom2 = low.slice(0, 2);
    var headline = top3[0].month + '월이 가장 빛나는 달 — ' + top3[1].month + '월·' + top3[2].month + '월에 중요한 일정을 놓아 보세요';
    var lead = '두 사람의 2027 월별 흐름을 합산한 지수입니다. ' + (mode === 'love' ? '연애·교류' : '업무·재물') + ' 흐름과 두 사람의 일지 관계를 함께 반영했어요. ' + bottom2[0].month + '월·' + bottom2[1].month + '월은 속도를 낮추고 서로의 페이스를 맞추기 좋습니다.';
    return {
      title: mode === 'love' ? '2027 정미년 월별 포인트' : '2027 정미년 월별 비즈니스 포인트',
      teaser: '12개월 궁합 지수, 가장 좋은 달 3개와 조심할 달 2개',
      headline: headline,
      lead: lead,
      scoreLabel: mode === 'love' ? '2027 함께하는 해' : '2027 함께 일하는 해',
      months: pairMonths,
      best: top3.map(function (m) { return { month: m.month, pillar: m.pillar, score: m.score, tag: m.tag, reason: m.reason, line: m.line }; }),
      caution: bottom2.map(function (m) { return { month: m.month, pillar: m.pillar, score: m.score, tag: m.tag, reason: m.reason, line: m.line }; })
    };
  }

  // ─────────────────────────────────────────────────────────────
  // 7. Main compute
  // ─────────────────────────────────────────────────────────────
  function computeCompat(input) {
    if (!input || typeof input !== 'object') throw new Error('입력값이 없습니다.');
    var mode = input.mode === 'business' ? 'business' : 'love';
    var pa = input.a, pb = input.b;
    if (!pa || !pb) throw new Error('두 사람의 정보를 모두 입력해 주세요.');
    if (!pa.gender || !pb.gender) throw new Error('두 사람의 성별을 모두 선택해 주세요.');

    var fallbackA = '나';
    var fallbackB = mode === 'love' ? '연인' : '파트너';
    var nameA = (pa.name && String(pa.name).trim()) ? String(pa.name).trim().slice(0, 12) : fallbackA;
    var nameB = (pb.name && String(pb.name).trim()) ? String(pb.name).trim().slice(0, 12) : fallbackB;

    function runOne(p, name) {
      return Saju.computeSaju({
        name: name, gender: p.gender, calendar: p.calendar === 'lunar' ? 'lunar' : 'solar',
        year: p.year, month: p.month, day: p.day, leap: !!p.leap,
        hourBranch: typeof p.hourBranch === 'number' ? p.hourBranch : (p.hourBranch === -1 ? -1 : -1),
        topic: 'total'
      });
    }
    var resA = runOne(pa, nameA);
    var resB = runOne(pb, nameB);
    var A = extractPerson(resA, fallbackA);
    var B = extractPerson(resB, fallbackB);

    var rel = dmRelation(A, B);
    var branch = branchRelation(A.branch, B.branch);
    var stemCombineFlag = stemCombine(A.stem, B.stem);
    var stemChongFlag = STEM_CHONG[A.stem] === B.stem;
    var stem = {
      combine: stemCombineFlag, chong: stemChongFlag,
      label: stemCombineFlag ? '天干合(천간합) — ' + A.dmHan + B.dmHan + '이 서로 끌리는 짝' : (stemChongFlag ? '天干沖(천간충) — ' + A.dmHan + B.dmHan + '이 서로 반대에서 당기는 결' : null)
    };

    var oCompare = compareOhaeng(A, B);
    var fillsAB = fillInto(A, B); // what B gives A
    var fillsBA = fillInto(B, A); // what A gives B

    // season
    var seasonAdj = 0, seasonNote = null;
    if ((A.season === 'winter' && B.season === 'summer') || (A.season === 'summer' && B.season === 'winter')) {
      seasonAdj = 3; seasonNote = '겨울생과 여름생이 만나 서로의 한난(寒暖)을 맞춰 줍니다.';
    } else if (A.season === B.season) {
      seasonAdj = -1; seasonNote = '두 사람 모두 ' + SEASON_KO[A.season] + '생이라 계절의 기운이 겹칩니다. 반대 계절의 취미를 함께 즐기면 균형이 좋아집니다.';
    } else {
      seasonAdj = 0; seasonNote = '두 사람의 태어난 계절이 달라 계절의 기운이 고르게 섞입니다.';
    }

    // 2027 pair score
    var pair2027 = round((A.yearScore + B.yearScore) / 2);
    var yAdj = 0;
    if (A.branch === 6 || B.branch === 6) yAdj += 3;   // 午未 六合
    if (A.branch === 1 || B.branch === 1) yAdj -= 3;   // 丑未 沖
    if (A.branch === 7 || B.branch === 7) yAdj += 1;   // 未未
    if (A.branch === 10 || B.branch === 10) yAdj -= 2; // 未戌 刑·破
    if (A.branch === 0 || B.branch === 0) yAdj -= 2;   // 子未 害
    pair2027 = clamp(pair2027 + yAdj, 55, 97);
    var g27 = yearGrade(pair2027);

    // pair score
    var s = rel.base;
    if (stemCombineFlag) s += 6;
    if (stemChongFlag) s -= 4;
    s += branch.delta;
    s += fillsAB.weight + fillsBA.weight;
    s += seasonAdj;
    if (oCompare.diff < 20) s += 1;
    if (oCompare.combinedMinPct >= 8) s += 2;
    if (mode === 'love') {
      if (branch.code === 'he' || branch.code === 'samhap') s += 1;
      if (A.yinYang !== B.yinYang) s += 1;
      if (DOHWA.indexOf(A.branch) >= 0 || DOHWA.indexOf(B.branch) >= 0) s += 1;
    } else {
      if (rel.code === 'a-gen-b' || rel.code === 'b-gen-a') s += 2;
      if (rel.code === 'same') s += 1;
      if (branch.code === 'samhap') s += 2;
      if (stemCombineFlag) s += 1;
    }
    var score = clamp(round(s), 45, 97);
    var grade = pairGrade(score);

    // pair months 2027
    var cross = function (monthBranch, dayBranch) {
      if (LIUHE[monthBranch] === dayBranch) return 1; // he
      if (sanheGroup(monthBranch, dayBranch)) return 2; // samhap
      if ((monthBranch + 6) % 12 === dayBranch) return -1; // chong
      return 0;
    };
    var pairMonths = [];
    for (var m = 0; m < 12; m++) {
      var ma = A.months[m], mb = B.months[m];
      var base;
      if (mode === 'love') base = (ma.love + mb.love) / 2;
      else base = (ma.career + mb.career + ma.wealth + mb.wealth) / 4;
      var cr = cross(ma.branch, B.branch) + cross(mb.branch, A.branch);
      var crossAdj = cr >= 1 ? cr * 2 : cr * 3;
      var ps = clamp(round(base + crossAdj), 35, 96);
      pairMonths.push({
        month: ma.month, pillar: ma.pillar, stemHan: ma.stemHan, branchHan: ma.branchHan,
        score: ps, aGod: ma.stemGod + '·' + ma.branchGod, bGod: mb.stemGod + '·' + mb.branchGod,
        raw: Math.round(base), crossAdj: crossAdj
      });
    }
    // tags
    var order = pairMonths.slice().sort(function (x, y) { return y.score - x.score || x.month - y.month; });
    order.forEach(function (mo, rank) {
      if (rank === 0) mo.tag = '절정';
      else if (rank <= 2) mo.tag = '기회';
      else if (rank >= 11) mo.tag = '주의';
      else if (rank >= 9) mo.tag = '신중';
      else mo.tag = '균형';
    });
    var LINE_BY_TAG = {
      '절정': '두 사람의 에너지가 가장 맞물리는 달. 중요한 약속·발표·여행을 잡기 좋습니다.',
      '기회': '대화가 잘 통하는 달. 함께 계획을 세우거나 다음 단계를 의논하기 좋습니다.',
      '균형': '무난하게 흐르는 달. 작은 루틴과 일상을 함께 챙기기 좋습니다.',
      '신중': '피로가 쌓이기 쉬운 달. 큰 결정은 미루고 서로의 속도를 맞춰 주세요.',
      '주의': '말과 감정이 날카로워지기 쉬운 달. 중요한 대화는 날을 따로 잡고 가벼운 약속은 미루세요.'
    };
    pairMonths.forEach(function (mo) {
      mo.line = LINE_BY_TAG[mo.tag];
      var crossTxt = mo.crossAdj > 0 ? ' · 월지가 상대 일지와 合' : (mo.crossAdj < 0 ? ' · 월지가 상대 일지와 沖' : '');
      mo.reason = mo.pillar + '월 · ' + A.name + ' ' + mo.aGod + ' / ' + B.name + ' ' + mo.bGod + crossTxt;
    });

    var ctx = {
      mode: mode, modeLabel: MODE_LABEL[mode], A: A, B: B, rel: rel, branch: branch, stem: stem,
      oCompare: oCompare, fillsAB: fillsAB, fillsBA: fillsBA, seasonAdj: seasonAdj, seasonNote: seasonNote,
      pair2027: pair2027, grade27: g27, score: score, grade: grade, pairMonths: pairMonths
    };
    ctx.keywords = buildKeywords(ctx);
    var heart = buildHeart(ctx);
    var work = buildWork(ctx);
    var conflict = buildConflict(ctx);
    var months = buildMonths(ctx);

    // free summary
    var fillLines = [];
    if (fillsAB.text) fillLines.push(fillsAB.text);
    if (fillsBA.text) fillLines.push(fillsBA.text);
    if (fillLines.length === 0) {
      fillLines.push('두 사람의 기운이 서로의 부족한 오행을 직접 채우지는 않지만, 함께 어떤 기운을 더하면 좋은지 아래 오행 비교에서 확인할 수 있습니다.');
    }
    if (fillsAB.avoidHit) fillLines.push(josa(B.name, '의', '의') + ' 가장 강한 ' + B.strongest + ' 기운이 ' + josa(A.name, '의', '의') + ' 기피 오행(' + A.yongsin.avoid + ')과 겹쳐, 함께 있을 때 ' + A.yongsin.avoid + ' 기운이 과해지지 않게 균형을 챙기세요.');
    if (fillsBA.avoidHit) fillLines.push(josa(A.name, '의', '의') + ' 가장 강한 ' + A.strongest + ' 기운이 ' + josa(B.name, '의', '의') + ' 기피 오행(' + B.yongsin.avoid + ')과 겹쳐, ' + B.name + ' 쪽에서 부담을 느낄 수 있어 배려가 필요합니다.');
    if (oCompare.combinedMinPct < 8) fillLines.push('두 사람을 합쳐도 ' + oCompare.combinedMin + '(' + META[oCompare.combinedMin].han + ') 기운이 ' + pctText(oCompare.combinedMinPct) + '로 가장 적습니다. 함께 ' + oCompare.combinedMin + ' 기운을 의식적으로 채우면 균형이 좋아집니다.');
    else fillLines.push('두 사람을 합치면 가장 약한 ' + oCompare.combinedMin + ' 기운도 ' + pctText(oCompare.combinedMinPct) + '로, 다섯 오행이 비교적 고르게 갖춰집니다.');

    var p1 = josa(A.name, '의', '의') + ' 일간은 ' + A.dmHan + '(' + A.dmKo + A.dayOh + ') "' + A.dmTitle + '", ' + josa(B.name, '의', '의') + ' 일간은 ' + B.dmHan + '(' + B.dmKo + B.dayOh + ') "' + B.dmTitle + '"입니다. ' +
      rel.headline + ' — ' + rel.short + ' ' + josa(A.name, '과', '와') + ' ' + B.name + '의 일지 관계는 ' + branch.headline + '입니다.';
    var p2 = josa(A.name, '은', '는') + ' ' + A.strongest + ' ' + pctText(A.percents[A.strongest]) + '로 가장 강하고 ' + A.weakest + ' ' + pctText(A.percents[A.weakest]) + '로 가장 약하며, ' + josa(B.name, '은', '는') + ' ' + B.strongest + ' ' + pctText(B.percents[B.strongest]) + '로 가장 강하고 ' + B.weakest + ' ' + pctText(B.percents[B.weakest]) + '로 가장 약합니다. 두 사람의 오행은 "' + oCompare.simType + '"으로, ' + fillLines[0];
    var p3 = '2027 정미년, 두 사람이 함께하는 해의 지수는 ' + pair2027 + '점(' + g27.label + ')입니다. ' +
      (pair2027 >= 76 ? '함께 계획을 키우고 관계를 다음 단계로 넓히기 좋은 해로, ' : (pair2027 >= 66 ? '속도를 맞추며 꾸준히 결실을 쌓기 좋은 해로, ' : '재정비하고 서로의 페이스를 맞추기 좋은 해로, ')) +
      '핵심 키워드는 ' + ctx.keywords.join(' · ') + '입니다.' + (seasonNote ? ' ' + seasonNote : '');

    return {
      engineVersion: '1.0.0',
      mode: mode, modeLabel: ctx.modeLabel,
      a: {
        name: A.name, gender: A.gender, genderKo: A.genderKo, solarText: A.solarText, hourLabel: A.hourLabel, timeKnown: A.timeKnown,
        dmHan: A.dmHan, dmKo: A.dmKo, dayOh: A.dayOh, dmTitle: A.dmTitle, dmEssence: A.dmEssence, dmStrength: A.dmStrength, dmCaution: A.dmCaution,
        yinYang: A.yinYang, strongest: A.strongest, weakest: A.weakest, strength: A.strength,
        percents: A.percents, yongsin: A.yongsin, yearScore: A.yearScore, yearGrade: A.yearGrade, yearKeywords: A.yearKeywords,
        profile: A.profile
      },
      b: {
        name: B.name, gender: B.gender, genderKo: B.genderKo, solarText: B.solarText, hourLabel: B.hourLabel, timeKnown: B.timeKnown,
        dmHan: B.dmHan, dmKo: B.dmKo, dayOh: B.dayOh, dmTitle: B.dmTitle, dmEssence: B.dmEssence, dmStrength: B.dmStrength, dmCaution: B.dmCaution,
        yinYang: B.yinYang, strongest: B.strongest, weakest: B.weakest, strength: B.strength,
        percents: B.percents, yongsin: B.yongsin, yearScore: B.yearScore, yearGrade: B.yearGrade, yearKeywords: B.yearKeywords,
        profile: B.profile
      },
      relation: rel,
      branchRel: branch,
      stemRel: stem,
      ohaengCompare: {
        combined: oCompare.combined, diff: oCompare.diff, simType: oCompare.simType, simDesc: oCompare.simDesc,
        combinedMin: oCompare.combinedMin, combinedMinPct: oCompare.combinedMinPct, combinedMax: oCompare.combinedMax, combinedMaxPct: oCompare.combinedMaxPct,
        fills: fillLines
      },
      seasonNote: seasonNote,
      score: score, grade: grade,
      pair2027: pair2027, grade2027: g27,
      keywords: ctx.keywords,
      summary: [p1, p2, p3],
      report: { heart: heart, work: work, conflict: conflict, months: months }
    };
  }

  return {
    computeCompat: computeCompat,
    branchRelation: branchRelation,
    dmRelation: dmRelation,
    constants: { MODE_LABEL: MODE_LABEL }
  };
});
