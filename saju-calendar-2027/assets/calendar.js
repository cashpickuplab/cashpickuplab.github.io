/*!
 * 2027 정미년 월별 운세 캘린더 — calendar core (pure, deterministic, no DOM, no network).
 * 입력: SajuEngine.computeSaju() 결과(rep) → 12개월 달력·승부수 달·조심할 달·월별 행동 도출.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.CalendarCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 2027 정미년 12개월 월건(절기 기준) — 엔진의 월건과 같은 순서
  var MONTH_PILLAR = ['辛丑', '壬寅', '癸卯', '甲辰', '乙巳', '丙午', '丁未', '戊申', '己酉', '庚戌', '辛亥', '壬子'];
  var MONTH_RANGE = ['1/6~2/4', '2/4~3/6', '3/6~4/5', '4/5~5/6', '5/6~6/6', '6/6~7/7',
    '7/7~8/8', '8/8~9/8', '9/8~10/8', '10/8~11/8', '11/8~12/7', '12/7~1/6'];
  var MONTH_KEYWORD = ['정리', '시작', '확장', '계약', '이동', '발표', '수확', '결단', '문서', '정산', '배움', '연결'];
  var MONTH_LINE = [
    '정리와 마무리 — 거래처·단체 인연이 열리는 달',
    '시작과 교육 — 젊은 사람이 붙는 달',
    '확장과 초대 — 새 사람이 들어오는 달',
    '문서와 계약 — 원본으로 확인하는 달',
    '이동과 변화 — 먼 곳의 인연이 오는 달',
    '발표와 정리 — 대외 활동에서 사람이 오는 달',
    '창고가 열리는 달 — 스승·윗사람이 움직이는 달',
    '결단과 추진 — 전문가·선배가 붙는 달',
    '문서·명예·자격 — 윗사람이 알아보는 달',
    '매듭과 정산 — 미뤄 둔 일을 끝내는 달',
    '생각과 배움 — 오래된 인연이 다시 붙는 달',
    '이동과 소개 — 정보와 연결이 트이는 달'
  ];

  // 커리어 태그별 한 달 행동
  var CAREER_ACTION = {
    '승부수': '면접·제안·계약서 제출 — 밀어붙이는 달',
    '도전': '새 프로젝트·자격 시작 — 첫 삽을 뜨는 달',
    '활동': '루틴 유지·관계 넓히기 — 실속을 챙기는 달',
    '준비': '공부·정리·서류 점검 — 다음 달을 준비하는 달',
    '정비': '지출 동결·휴식·재점검 — 큰 결정은 미루는 달'
  };
  var WEALTH_ACTION = {
    '집중': '수익 실현·점검',
    '기회': '적립 시작·기회 포착',
    '균형': '현금 흐름 유지',
    '현금': '지출 점검·현금 확보',
    '방어': '큰 지출·신규 투자 동결'
  };
  var LOVE_ACTION = {
    '절정': '고백·약속·관계 진전',
    '인연': '새 인연·소개·모임',
    '교류': '관계 유지·대화',
    '평온': '평소처럼 지내기',
    '신중': '말조심·관계 점검'
  };
  var REL_NOTE = {
    he: '일지와 六合 — 사람이 붙는 달',
    chong: '일지와 沖 — 부딪히기 쉬운 달'
  };

  function cmp(key, asc) {
    return function (a, b) {
      var d = asc ? a[key] - b[key] : b[key] - a[key];
      return d !== 0 ? d : a.month - b.month;
    };
  }
  function rankBy(rows, key, n, asc) {
    return rows.slice().sort(cmp(key, asc)).slice(0, n);
  }
  function avg(rows, key) {
    var s = 0;
    for (var i = 0; i < rows.length; i++) s += rows[i][key];
    return rows.length ? Math.round(s / rows.length) : 0;
  }
  function pick(list) {
    return list.map(function (r) { return r.month; });
  }

  function buildCalendar(rep) {
    if (!rep || !rep.months || rep.months.length !== 12) throw new Error('월별 데이터가 없습니다.');
    var rows = rep.months.map(function (m) {
      var i = m.month - 1;
      return {
        month: m.month,
        pillar: m.pillar,
        range: MONTH_RANGE[i],
        keyword: MONTH_KEYWORD[i],
        line: MONTH_LINE[i],
        overall: m.overall,
        wealth: m.wealth,
        career: m.career,
        love: m.love,
        wealthTag: m.wealthTag,
        careerTag: m.careerTag,
        loveTag: m.loveTag,
        rel: m.rel || null,
        relNote: m.rel ? (REL_NOTE[m.rel] || '') : '',
        stemGod: m.stemGod,
        branchGod: m.branchGod,
        action: CAREER_ACTION[m.careerTag] || '',
        moneyAction: WEALTH_ACTION[m.wealthTag] || '',
        loveAction: LOVE_ACTION[m.loveTag] || ''
      };
    });

    var overallTop3 = rankBy(rows, 'overall', 3, false);
    var overallLow3 = rankBy(rows, 'overall', 3, true);
    var careerTop3 = rankBy(rows, 'career', 3, false);
    var careerLow2 = rankBy(rows, 'career', 2, true);
    var wealthTop3 = rankBy(rows, 'wealth', 3, false);
    var wealthLow2 = rankBy(rows, 'wealth', 2, true);
    var loveTop2 = rankBy(rows, 'love', 2, false);
    var loveLow2 = rankBy(rows, 'love', 2, true);

    var h1 = rows.filter(function (r) { return r.month <= 6; });
    var h2 = rows.filter(function (r) { return r.month >= 7; });
    var h1Avg = avg(h1, 'overall');
    var h2Avg = avg(h2, 'overall');

    return {
      rows: rows,
      overallTop3: overallTop3,
      overallLow3: overallLow3,
      careerTop3: careerTop3,
      careerLow2: careerLow2,
      wealthTop3: wealthTop3,
      wealthLow2: wealthLow2,
      loveTop2: loveTop2,
      loveLow2: loveLow2,
      bestMonth: overallTop3[0],
      worstMonth: overallLow3[0],
      bestCareer: careerTop3[0],
      worstCareer: careerLow2[0],
      bestWealth: wealthTop3[0],
      worstWealth: wealthLow2[0],
      bestLove: loveTop2[0],
      halfYear: {
        h1Avg: h1Avg,
        h2Avg: h2Avg,
        winner: h1Avg === h2Avg ? '팽팽' : (h1Avg > h2Avg ? '상반기' : '하반기')
      },
      moveMonths: pick(careerTop3.slice(0, 2)),
      cashMonths: pick(wealthTop3.slice(0, 2)),
      cautionMonths: pick(overallLow3),
      avgOverall: avg(rows, 'overall')
    };
  }

  return {
    buildCalendar: buildCalendar,
    constants: {
      MONTH_PILLAR: MONTH_PILLAR,
      MONTH_RANGE: MONTH_RANGE,
      MONTH_KEYWORD: MONTH_KEYWORD,
      MONTH_LINE: MONTH_LINE,
      CAREER_ACTION: CAREER_ACTION,
      WEALTH_ACTION: WEALTH_ACTION,
      LOVE_ACTION: LOVE_ACTION,
      REL_NOTE: REL_NOTE
    }
  };
});
