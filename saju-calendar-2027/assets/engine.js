/*!
 * Saju 2027 Engine — deterministic Korean saju (Four Pillars) calculator & 2027 정미년 report generator.
 * No randomness, no network, no clock dependency: identical input always yields identical output.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(require('./lunar_table.js'), require('./term_table.js'));
  } else {
    root.SajuEngine = factory(root.LUNAR_TABLE, root.TERM_TABLE);
  }
})(typeof self !== 'undefined' ? self : this, function (LUNAR_TABLE, TERM_TABLE) {
  'use strict';

  // ─────────────────────────────────────────────────────────────
  // 1. Constants
  // ─────────────────────────────────────────────────────────────
  var OHAENG = ['목', '화', '토', '금', '수'];

  var STEMS = [
    { han: '甲', ko: '갑', oh: '목', yang: true },
    { han: '乙', ko: '을', oh: '목', yang: false },
    { han: '丙', ko: '병', oh: '화', yang: true },
    { han: '丁', ko: '정', oh: '화', yang: false },
    { han: '戊', ko: '무', oh: '토', yang: true },
    { han: '己', ko: '기', oh: '토', yang: false },
    { han: '庚', ko: '경', oh: '금', yang: true },
    { han: '辛', ko: '신', oh: '금', yang: false },
    { han: '壬', ko: '임', oh: '수', yang: true },
    { han: '癸', ko: '계', oh: '수', yang: false }
  ];

  var BRANCHES = [
    { han: '子', ko: '자', oh: '수', time: '23:00–00:59', animal: '쥐' },
    { han: '丑', ko: '축', oh: '토', time: '01:00–02:59', animal: '소' },
    { han: '寅', ko: '인', oh: '목', time: '03:00–04:59', animal: '호랑이' },
    { han: '卯', ko: '묘', oh: '목', time: '05:00–06:59', animal: '토끼' },
    { han: '辰', ko: '진', oh: '토', time: '07:00–08:59', animal: '용' },
    { han: '巳', ko: '사', oh: '화', time: '09:00–10:59', animal: '뱀' },
    { han: '午', ko: '오', oh: '화', time: '11:00–12:59', animal: '말' },
    { han: '未', ko: '미', oh: '토', time: '13:00–14:59', animal: '양' },
    { han: '申', ko: '신', oh: '금', time: '15:00–16:59', animal: '원숭이' },
    { han: '酉', ko: '유', oh: '금', time: '17:00–18:59', animal: '닭' },
    { han: '戌', ko: '술', oh: '토', time: '19:00–20:59', animal: '개' },
    { han: '亥', ko: '해', oh: '수', time: '21:00–22:59', animal: '돼지' }
  ];

  // 지장간 (hidden stems) with weights: [stemIndex, weight]
  var HIDDEN = [
    [[9, 1.0]],                    // 子 癸
    [[5, 0.6], [9, 0.3], [7, 0.1]], // 丑 己癸辛
    [[0, 0.6], [2, 0.3], [4, 0.1]], // 寅 甲丙戊
    [[1, 1.0]],                    // 卯 乙
    [[4, 0.6], [1, 0.3], [9, 0.1]], // 辰 戊乙癸
    [[2, 0.6], [4, 0.3], [6, 0.1]], // 巳 丙戊庚
    [[3, 0.7], [5, 0.3]],          // 午 丁己
    [[5, 0.6], [3, 0.3], [1, 0.1]], // 未 己丁乙
    [[6, 0.6], [8, 0.3], [4, 0.1]], // 申 庚壬戊
    [[7, 1.0]],                    // 酉 辛
    [[4, 0.6], [7, 0.3], [3, 0.1]], // 戌 戊辛丁
    [[8, 0.7], [0, 0.3]]           // 亥 壬甲
  ];

  // 12절기 (solar terms that open each month branch). Month/day are approximate brackets for the root finder.
  var TERMS = [
    { key: '소한', target: 285, month: 1, day: 6, branch: 1, prevYear: true },
    { key: '입춘', target: 315, month: 2, day: 4, branch: 2, prevYear: false },
    { key: '경칩', target: 345, month: 3, day: 6, branch: 3, prevYear: false },
    { key: '청명', target: 15, month: 4, day: 5, branch: 4, prevYear: false },
    { key: '입하', target: 45, month: 5, day: 6, branch: 5, prevYear: false },
    { key: '망종', target: 75, month: 6, day: 6, branch: 6, prevYear: false },
    { key: '소서', target: 105, month: 7, day: 7, branch: 7, prevYear: false },
    { key: '입추', target: 135, month: 8, day: 8, branch: 8, prevYear: false },
    { key: '백로', target: 165, month: 9, day: 8, branch: 9, prevYear: false },
    { key: '한로', target: 195, month: 10, day: 8, branch: 10, prevYear: false },
    { key: '입동', target: 225, month: 11, day: 7, branch: 11, prevYear: false },
    { key: '대설', target: 255, month: 12, day: 7, branch: 0, prevYear: false }
  ];

  var GOD_GROUP = {
    비견: '비겁', 겁재: '비겁',
    식신: '식상', 상관: '식상',
    편재: '재성', 정재: '재성',
    편관: '관성', 정관: '관성',
    편인: '인성', 정인: '인성'
  };

  var GOD_INFO = {
    비견: { brief: '주도', sentence: '내 힘으로 밀어붙이는 기운이 강해집니다.' },
    겁재: { brief: '경쟁', sentence: '경쟁과 지출이 함께 늘어 페이스를 조절해야 합니다.' },
    식신: { brief: '표현', sentence: '아이디어가 자연스럽게 결과물로 이어집니다.' },
    상관: { brief: '돌파', sentence: '기존 틀을 깨는 시도가 빛을 봅니다.' },
    편재: { brief: '기회', sentence: '예상 밖의 수익 기회가 여러 방향에서 들어옵니다.' },
    정재: { brief: '수익', sentence: '꾸준한 수입과 현실적인 결실이 쌓입니다.' },
    편관: { brief: '변화', sentence: '변수와 압박이 크니 무리한 확장은 금물입니다.' },
    정관: { brief: '신뢰', sentence: '직책과 평가가 올라가며 신뢰가 자산이 됩니다.' },
    편인: { brief: '직관', sentence: '남다른 직관과 연구가 새로운 길을 열어 줍니다.' },
    정인: { brief: '배움', sentence: '배움과 지원이 나를 받쳐 주며 내실이 깊어집니다.' }
  };

  var OHAENG_META = {
    목: {
      han: '木', colorName: '세이지 그린', hex: '#7FB58A', deepHex: '#2F5D46',
      nums: [3, 8], dir: '동쪽', animal: '호랑이·토끼',
      item: '작은 화분, 나무 소재 소품, 초록 스카프',
      place: '서점·도서관, 산책길, 배움의 모임',
      traits: '한결같이 성장하려는 사람, 배움에 진심인 사람',
      industry: '교육·콘텐츠·출판·유통·그린 산업',
      morning: '창가에서 5분 햇빛과 스트레칭으로 몸을 깨웁니다.',
      midday: '통화·회의 전에 하고 싶은 말을 한 문장으로 정리합니다.',
      evening: '오늘 배운 것 한 줄, 내일의 할 일 세 가지를 노트에 적습니다.',
      avoid: '오래 앉아 미루는 습관, 탁한 실내 공기',
      closing: '가진 기운을 덜어내고 나누는 해 — 베풀수록 크게 돌아옵니다.'
    },
    화: {
      han: '火', colorName: '코랄 레드', hex: '#E0786A', deepHex: '#8E352C',
      nums: [2, 7], dir: '남쪽', animal: '뱀·말',
      item: '따뜻한 조명, 레드 포인트 소품, 향초',
      place: '전시·공연장, 운동 모임, 햇볕 드는 카페',
      traits: '표현이 밝고 분위기를 데워 주는 사람',
      industry: '마케팅·미디어·엔터테인먼트·전자·에너지',
      morning: '집 안 불을 모두 켜고 기지개로 몸의 열기를 깨웁니다.',
      midday: '빠른 산책이나 짧은 고강도 운동 10분을 끼워 넣습니다.',
      evening: '화면 밝기를 낮추고 내일 기대되는 일 한 가지를 적습니다.',
      avoid: '밤샘, 과음, 감정이 앞선 말',
      closing: '불꽃을 오래 태우려면 장작을 아껴야 하는 해 — 속도보다 지속력입니다.'
    },
    토: {
      han: '土', colorName: '샴페인 베이지', hex: '#D9B879', deepHex: '#7A6038',
      nums: [5, 10], dir: '중앙(집의 중심)', animal: '소·용·양·개',
      item: '도자기 머그컵, 베이지 니트, 흙 소재 인테리어',
      place: '단골 식당, 동네 모임, 가족 행사',
      traits: '말보다 행동으로 안정감을 주는 사람',
      industry: '부동산·건설·요식·플랫폼 운영·농식품',
      morning: '따뜻한 물 한 잔과 규칙적인 아침 식사로 하루를 엽니다.',
      midday: '책상이나 가방 한 곳을 5분만 정리합니다.',
      evening: '감사한 일 세 가지를 적고 늘 같은 시간에 잠자리에 듭니다.',
      avoid: '불규칙한 식사, 과식, 산만한 멀티태스킹',
      closing: '뿌리가 깊어야 열매가 큰 해 — 서두르지 않는 사람이 이깁니다.'
    },
    금: {
      han: '金', colorName: '실버 화이트', hex: '#D5D9E0', deepHex: '#6B7383',
      nums: [4, 9], dir: '서쪽', animal: '원숭이·닭',
      item: '실버 액세서리, 화이트 셔츠, 금속 펜',
      place: '업무 자리, 정돈된 공간, 전문가 모임',
      traits: '기준이 분명하고 약속을 지키는 사람',
      industry: '금융·회계·법무·제조·B2B 영업',
      morning: '찬물로 세수하고 오늘의 우선순위 하나만 정합니다.',
      midday: '말을 줄이고 듣는 데 집중하는 시간을 만듭니다.',
      evening: '내일 입을 옷과 가방을 미리 챙겨 둡니다.',
      avoid: '즉흥적인 결제, 말로 남을 깎아내리는 습관',
      closing: '불필요한 것을 덜어낼수록 날카로워지는 해 — 정리의 해입니다.'
    },
    수: {
      han: '水', colorName: '미드나이트 네이비', hex: '#6E9BD1', deepHex: '#1E2A4D',
      nums: [1, 6], dir: '북쪽', animal: '쥐·돼지',
      item: '블루 스톤, 물병, 네이비 노트',
      place: '물가·카페, 여행지, 온라인 커뮤니티',
      traits: '지혜롭고 흐름을 읽어 유연하게 맞춰 주는 사람',
      industry: '물류·무역·여행·온라인 커머스·데이터',
      morning: '기상 직후 미지근한 물 한 잔과 5분 명상으로 시작합니다.',
      midday: '눈을 감고 3분 호흡 — 머릿속 소음을 비웁니다.',
      evening: '저녁 산책이나 따뜻한 샤워로 생각을 정리합니다.',
      avoid: '카페인 과다, 밤늦은 화면, 충동적인 결정',
      closing: '흐르는 물은 막히지 않는 해 — 고집을 내려놓으면 길이 열립니다.'
    }
  };

  // 일간 프로필 (10)
  var DAY_MASTER = {
    '甲': {
      title: '곧게 뻗은 큰 나무',
      essence: '한번 세운 목표를 향해 곧게 자라는 사람. 책임감과 리더십이 있고, 남이 기대는 든든함이 있습니다. 무뚝뚝해 보이지만 속은 정이 많아 한번 마음 준 사람에게는 오래갑니다.',
      strength: '밀어붙이는 힘', caution: '고집과 융통성 부족',
      love: '표현은 서툴러도 행동으로 지키는 스타일. 상대의 말을 끝까지 들어 주는 것만으로도 관계가 깊어집니다.',
      work: '장기 프로젝트와 조직을 이끄는 자리에서 강합니다.',
      money: '크게 벌고 크게 쓰기보다 자산을 쌓고 지키는 데 강합니다.'
    },
    '乙': {
      title: '유연한 넝쿨나무',
      essence: '어떤 환경에서도 잘 자라나는 유연함. 눈치가 빠르고 분위기를 읽는 감각이 뛰어나며, 부드러운 말 속에 단단한 고집을 숨기고 있습니다.',
      strength: '적응력과 섬세함', caution: '우유부단함과 눈치 보기',
      love: '상대의 기분을 먼저 살피는 다정한 스타일. 다만 참다가 한 번에 마음이 닫히지 않도록 작은 서운함을 바로 말해 보세요.',
      work: '기획·조율·고객 응대처럼 사람과 흐름을 잇는 자리에서 빛납니다.',
      money: '작은 수입도 놓치지 않고 모으는 데 재능이 있습니다.'
    },
    '丙': {
      title: '한낮의 태양',
      essence: '숨김없이 환하게 비추는 사람. 열정과 표현이 넘치고 사람을 끌어모으는 힘이 있습니다. 감정의 기복이 있어도 금방 회복하는 활력이 강점입니다.',
      strength: '열정과 존재감', caution: '조급함과 과한 자신감',
      love: '좋아하면 티가 확 나는 직진 스타일. 상대의 속도도 함께 살피면 관계가 오래갑니다.',
      work: '발표·영업·브랜딩처럼 앞에 서는 자리에서 강합니다.',
      money: '들어오는 만큼 나가는 편이라 자동이체 저축이 약입니다.'
    },
    '丁': {
      title: '은은한 촛불',
      essence: '조용하지만 오래 타오르는 집중력. 섬세한 직감으로 남들이 놓친 디테일을 잡아내며, 마음속에 식지 않는 열정을 품고 있습니다.',
      strength: '섬세함과 집중력', caution: '생각 과잉과 감정의 소모',
      love: '한 사람에게 깊게 빠지는 스타일. 표현을 조금만 더 크게 해 주면 상대가 훨씬 안심합니다.',
      work: '전문성과 디테일이 중요한 자리, 연구·기획·콘텐츠에서 빛납니다.',
      money: '새는 돈을 줄이고 현금 흐름을 관리할 때 재물이 쌓입니다.'
    },
    '戊': {
      title: '두터운 산',
      essence: '흔들리지 않는 중심과 안정감. 말보다 행동으로 신뢰를 쌓는 사람이며, 주변 사람들이 힘들 때 기대는 큰 산 같은 존재입니다.',
      strength: '안정감과 신뢰', caution: '변화에 대한 거부감',
      love: '천천히 믿음을 쌓아 가는 스타일. 마음을 열면 끝까지 곁을 지킵니다.',
      work: '관리·중재·책임 있는 자리에서 진가를 발휘합니다.',
      money: '부동산처럼 오래 두고 가는 자산과 궁합이 좋습니다.'
    },
    '己': {
      title: '넓은 밭흙',
      essence: '무엇이든 키워내는 포용력과 현실 감각. 세심하고 실무에 강하며, 사람들이 편하게 기대어 쉬어 가는 따뜻한 존재입니다.',
      strength: '포용력과 실무 감각', caution: '남의 짐을 떠안고 지치기 쉬움',
      love: '챙겨 주고 돌보는 스타일. 내 마음도 먼저 말로 표현해 주세요.',
      work: '운영·관리·교육처럼 사람을 키우는 자리에서 강합니다.',
      money: '줄일 건 줄이는 알뜰함으로 꾸준한 저축에 유리합니다.'
    },
    '庚': {
      title: '단단한 원석',
      essence: '결단력과 추진력이 칼 같습니다. 옳고 그름이 분명하고 앞장서는 용기가 있으며, 한번 결심하면 끝까지 밀어붙입니다.',
      strength: '결단과 추진력', caution: '직설적인 화법과 성급함',
      love: '솔직하고 시원한 스타일. 부드러운 한마디가 조각칼 같은 말을 덮어 줍니다.',
      work: '개척·영업·법무·전문직처럼 결단이 필요한 자리에서 강합니다.',
      money: '큰 수익의 기회를 잡는 과감함이 있으나 분산 투자가 필수입니다.'
    },
    '辛': {
      title: '세공된 보석',
      essence: '감각과 심미안이 빛나는 사람. 기준이 높고 섬세하며 존재감이 세련됩니다. 예민한 만큼 남이 보지 못한 아름다움을 먼저 발견합니다.',
      strength: '심미안과 기준', caution: '날카로움과 자존심',
      love: '취향과 분위기를 중요하게 생각하는 스타일. 기대를 솔직하게 말해 주면 오해가 줄어듭니다.',
      work: '디자인·브랜딩·전문 기술처럼 감각이 무기인 자리에서 빛납니다.',
      money: '품질과 가치를 따지는 소비로 낭비가 적은 편입니다.'
    },
    '壬': {
      title: '넓은 바다',
      essence: '스케일이 크고 포부가 깊습니다. 정보를 흡수하고 흐름을 읽는 능력이 탁월하며, 어디에나 녹아들면서도 자기 색을 잃지 않습니다.',
      strength: '큰 그림과 적응력', caution: '산만함과 마무리 부족',
      love: '자유롭고 넉넉한 스타일. 다만 상대가 안심할 수 있는 약속과 표현이 필요합니다.',
      work: '전략·기획·글로벌 비즈니스처럼 큰 흐름을 다루는 자리에서 강합니다.',
      money: '들고 나는 흐름이 큰 편이라 고정 지출을 묶어 두는 것이 관건입니다.'
    },
    '癸': {
      title: '조용한 이슬비',
      essence: '감수성이 풍부하고 생각이 깊습니다. 작은 것에서 의미를 읽는 지혜가 있으며, 말없이 주변을 섬세하게 챙기는 다정함이 있습니다.',
      strength: '감수성과 지혜', caution: '걱정 과다와 망설임',
      love: '마음이 깊고 섬세한 스타일. 상대를 향한 마음을 말로 확인해 주면 흔들림이 줄어듭니다.',
      work: '분석·콘텐츠·상담처럼 깊이를 요하는 자리에서 강합니다.',
      money: '현금 흐름을 세밀하게 관리할 때 가장 안정적입니다.'
    }
  };

  var TOPIC_LABEL = { wealth: '재물·사업', career: '이직·직장', love: '연애·재회', total: '종합 운세' };

  // ─────────────────────────────────────────────────────────────
  // 2. Utilities
  // ─────────────────────────────────────────────────────────────
  function mod(n, m) { return ((n % m) + m) % m; }
  function hasBatchim(word) {
    var s = String(word);
    if (!s) return false;
    var c = s.charCodeAt(s.length - 1);
    if (c < 0xAC00 || c > 0xD7A3) return false;
    return (c - 0xAC00) % 28 !== 0;
  }
  function josa(word, withBatchim, withoutBatchim) { return word + (hasBatchim(word) ? withBatchim : withoutBatchim); }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function round(n) { return Math.round(n); }
  function ohIdx(oh) { return OHAENG.indexOf(oh); }
  function generates(a, b) { return ohIdx(b) === (ohIdx(a) + 1) % 5; }
  function controls(a, b) { return ohIdx(b) === (ohIdx(a) + 2) % 5; }
  function pairIndex(stem, branch) {
    for (var i = 0; i < 60; i++) { if (i % 10 === stem && i % 12 === branch) return i; }
    return -1;
  }

  // ─────────────────────────────────────────────────────────────
  // 3. Calendar: Julian day, solar terms, pillars
  // ─────────────────────────────────────────────────────────────
  var KST_OFFSET_MS = 9 * 3600 * 1000;
  var DAY_MS = 86400000;

  function jdnFromYmd(y, m, d) {
    var a = Math.floor((14 - m) / 12);
    var yy = y + 4800 - a;
    var mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  function ymdFromJdn(jdn) {
    var a = jdn + 32044;
    var b = Math.floor((4 * a + 3) / 146097);
    var c = a - Math.floor(146097 * b / 4);
    var d = Math.floor((4 * c + 3) / 1461);
    var e = c - Math.floor(1461 * d / 4);
    var m = Math.floor((5 * e + 2) / 153);
    return {
      y: 100 * b + d - 4800 + Math.floor(m / 10),
      m: m + 3 - 12 * Math.floor(m / 10),
      d: e - Math.floor((153 * m + 2) / 5) + 1
    };
  }
  function fmtYmd(p) {
    return p.y + '.' + String(p.m).padStart(2, '0') + '.' + String(p.d).padStart(2, '0');
  }
  function toRad(deg) { return deg * Math.PI / 180; }
  function sunLongitude(jd) {
    var T = (jd - 2451545.0) / 36525.0;
    var L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    var M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
    var Mr = toRad(M);
    var C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mr)
      + (0.019993 - 0.000101 * T) * Math.sin(2 * Mr)
      + 0.000289 * Math.sin(3 * Mr);
    var omega = 125.04 - 1934.136 * T;
    var lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(toRad(omega));
    return mod(lambda, 360);
  }
  function termJd(year, term) {
    var approx = Date.UTC(year, term.month - 1, term.day, 0, 0) / DAY_MS + 2440587.5;
    var lo = approx - 6, hi = approx + 6;
    for (var i = 0; i < 60; i++) {
      var mid = (lo + hi) / 2;
      var diff = mod(sunLongitude(mid) - term.target + 180, 360) - 180;
      if (diff < 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  function kstPartsFromJd(jd) {
    var dt = new Date((jd - 2440587.5) * DAY_MS + KST_OFFSET_MS);
    return {
      y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(),
      h: dt.getUTCHours(), mi: dt.getUTCMinutes()
    };
  }
  var _termCache = {};
  function jdFromKstParts(y, m, d, h, mi) {
    return Date.UTC(y, m - 1, d, h - 9, mi) / DAY_MS + 2440587.5;
  }
  function getTermEvents(year) {
    if (_termCache[year]) return _termCache[year];
    var list;
    if (TERM_TABLE && TERM_TABLE[String(year)]) {
      // KASI 24절기 입기 시각 (1920–2100, KST) — exact to the minute
      var rows = TERM_TABLE[String(year)];
      list = TERMS.map(function (t, i) {
        var r = rows[i];
        var kst = { y: year, m: r[0], d: r[1], h: r[2], mi: r[3] };
        return {
          key: t.key, jd: jdFromKstParts(year, r[0], r[1], r[2], r[3]), branch: t.branch,
          sajuYear: t.prevYear ? year - 1 : year, kst: kst, source: 'KASI'
        };
      });
    } else {
      // Meeus low-precision solar longitude fallback (1900–1919, outside the KASI table)
      list = TERMS.map(function (t) {
        var jd = termJd(year, t);
        return {
          key: t.key, jd: jd, branch: t.branch, sajuYear: t.prevYear ? year - 1 : year,
          kst: kstPartsFromJd(jd), source: 'approx'
        };
      });
    }
    _termCache[year] = list;
    return list;
  }
  function getSolarTerms(year) {
    return getTermEvents(year).map(function (e) {
      return { key: e.key, y: e.kst.y, m: e.kst.m, d: e.kst.d, h: e.kst.h, mi: e.kst.mi, sajuYear: e.sajuYear, branch: e.branch, source: e.source };
    });
  }

  // Compute 4 pillars for a Gregorian (KST) date and hour-branch (-1 = unknown → noon used for term boundaries)
  function getPillars(solar, hourBranch) {
    var y = solar.y, m = solar.m, d = solar.d;
    var hour, minute;
    if (hourBranch === -1 || hourBranch === undefined || hourBranch === null) {
      hour = 12; minute = 0;
    } else if (hourBranch === 0) {
      hour = 0; minute = 30; // early 자시 (00:30) — 23:00 이후 출생은 다음 날짜+자시로 입력
    } else {
      hour = 2 * hourBranch - 1; minute = 30;
    }
    var birthMs = Date.UTC(y, m - 1, d, hour - 9, minute);
    var birthJd = birthMs / DAY_MS + 2440587.5;

    // collect term events from year-1 .. year+1, pick latest <= birth
    var events = [].concat(getTermEvents(y - 1), getTermEvents(y), getTermEvents(y + 1));
    var ev = events[0];
    for (var i = 0; i < events.length; i++) {
      if (events[i].jd <= birthJd) ev = events[i]; else break;
    }
    var sajuYear = ev.sajuYear;
    var yearIdx = mod(sajuYear - 4, 60);
    var yearStem = yearIdx % 10, yearBranch = yearIdx % 12;
    var monthBranch = ev.branch;
    var monthStartStem = ((yearStem % 5) * 2 + 2) % 10;
    var monthStem = (monthStartStem + mod(monthBranch - 2, 12)) % 10;

    var jdn = jdnFromYmd(y, m, d);
    var dayIdx = mod(jdn + 49, 60);
    var dayStem = dayIdx % 10, dayBranch = dayIdx % 12;

    var result = {
      year: { stem: yearStem, branch: yearBranch, index: pairIndex(yearStem, yearBranch) },
      month: { stem: monthStem, branch: monthBranch, index: pairIndex(monthStem, monthBranch) },
      day: { stem: dayStem, branch: dayBranch, index: dayIdx },
      hour: null,
      sajuYear: sajuYear,
      monthTerm: { key: ev.key, jd: ev.jd, kst: ev.kst },
      birthJd: birthJd
    };
    if (hourBranch !== -1 && hourBranch !== undefined && hourBranch !== null) {
      var hStem = ((dayStem % 5) * 2 + hourBranch) % 10;
      result.hour = { stem: hStem, branch: hourBranch, index: pairIndex(hStem, hourBranch) };
    }
    return result;
  }

  // ─────────────────────────────────────────────────────────────
  // 4. Lunar → Solar (KARI-based lookup table)
  // ─────────────────────────────────────────────────────────────
  function parseIsoDate(s) {
    var p = s.split('-');
    return { y: parseInt(p[0], 10), m: parseInt(p[1], 10), d: parseInt(p[2], 10) };
  }
  function lunarLeapMonth(y) {
    var e = LUNAR_TABLE[String(y)];
    return e ? e.leap : 0;
  }
  function lunarMonthInfo(y, m, isLeap) {
    var e = LUNAR_TABLE[String(y)];
    if (!e) return { ok: false, error: '음력 ' + y + '년 데이터가 없습니다. 1900~2050년 사이로 입력해 주세요.' };
    if (m < 1 || m > 12) return { ok: false, error: '음력 월은 1~12 사이여야 합니다.' };
    var leap = e.leap;
    if (isLeap) {
      if (!leap) return { ok: false, error: y + '년에는 윤달이 없습니다.' };
      if (leap !== m) return { ok: false, error: y + '년의 윤달은 윤' + leap + '월입니다. (윤' + leap + '월로 다시 선택해 주세요)' };
    }
    var idx;
    if (!leap) idx = m - 1;
    else if (m === leap && isLeap) idx = leap; // leap month slot (0-based index = leap)
    else if (m <= leap) idx = m - 1;
    else idx = m;
    var startStr = e.starts[idx];
    if (!startStr) return { ok: false, error: '음력 ' + y + '년 ' + m + '월 데이터가 없습니다.' };
    // next start
    var nextStr = null;
    if (idx + 1 < e.starts.length) nextStr = e.starts[idx + 1];
    if (!nextStr) {
      var ne = LUNAR_TABLE[String(y + 1)];
      nextStr = ne ? ne.starts[0] : null;
    }
    var start = parseIsoDate(startStr);
    var next = nextStr ? parseIsoDate(nextStr) : null;
    var len = next ? (jdnFromYmd(next.y, next.m, next.d) - jdnFromYmd(start.y, start.m, start.d)) : 30;
    return { ok: true, start: start, length: len, leapMonth: leap, index: idx };
  }
  function lunarToSolar(y, m, d, isLeap) {
    var info = lunarMonthInfo(y, m, isLeap);
    if (!info.ok) return info;
    if (!d || d < 1 || d > info.length) {
      return { ok: false, error: y + '년 음력 ' + (isLeap ? '윤' : '') + m + '월은 ' + info.length + '일까지 있습니다.' };
    }
    var jdn = jdnFromYmd(info.start.y, info.start.m, info.start.d) + (d - 1);
    var s = ymdFromJdn(jdn);
    return { ok: true, solar: s, isEmpty: false };
  }

  // ─────────────────────────────────────────────────────────────
  // 5. Ten gods & ohaeng analysis
  // ─────────────────────────────────────────────────────────────
  function tenGod(dayStemIdx, otherStemIdx) {
    var de = STEMS[dayStemIdx].oh, oe = STEMS[otherStemIdx].oh;
    var same = (dayStemIdx % 2) === (otherStemIdx % 2);
    if (de === oe) return same ? '비견' : '겁재';
    if (generates(de, oe)) return same ? '식신' : '상관'; // 我生
    if (generates(oe, de)) return same ? '편인' : '정인'; // 生我
    if (controls(de, oe)) return same ? '편재' : '정재';  // 我克
    return same ? '편관' : '정관';                        // 克我
  }

  var PILLAR_WEIGHTS = {
    yearStem: 10, yearBranch: 8, monthStem: 10, monthBranch: 12,
    dayStem: 10, dayBranch: 10, hourStem: 10, hourBranch: 8
  };

  function addStem(raw, stemIdx, w) { raw[STEMS[stemIdx].oh] += w; }
  function addBranch(raw, branchIdx, w) {
    var hs = HIDDEN[branchIdx];
    for (var i = 0; i < hs.length; i++) raw[STEMS[hs[i][0]].oh] += w * hs[i][1];
  }

  function largestRemainderPercents(raw) {
    var total = 0;
    OHAENG.forEach(function (k) { total += raw[k]; });
    var scaled = {}, floorSum = 0;
    OHAENG.forEach(function (k) {
      scaled[k] = raw[k] / total * 1000;
      scaled[k] = Math.floor(scaled[k] + 1e-9);
      floorSum += scaled[k];
    });
    var remainders = OHAENG.map(function (k, i) {
      return { k: k, rem: raw[k] / total * 1000 - Math.floor(raw[k] / total * 1000 + 1e-9), i: i };
    }).sort(function (a, b) { return b.rem - a.rem || a.i - b.i; });
    var need = 1000 - floorSum;
    for (var j = 0; j < need; j++) scaled[remainders[j % 5].k] += 1;
    var pct = {};
    OHAENG.forEach(function (k) { pct[k] = scaled[k] / 10; });
    return pct;
  }

  function analyzeOhaeng(pillars) {
    var raw = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
    addStem(raw, pillars.year.stem, PILLAR_WEIGHTS.yearStem);
    addBranch(raw, pillars.year.branch, PILLAR_WEIGHTS.yearBranch);
    addStem(raw, pillars.month.stem, PILLAR_WEIGHTS.monthStem);
    addBranch(raw, pillars.month.branch, PILLAR_WEIGHTS.monthBranch);
    addStem(raw, pillars.day.stem, PILLAR_WEIGHTS.dayStem);
    addBranch(raw, pillars.day.branch, PILLAR_WEIGHTS.dayBranch);
    if (pillars.hour) {
      addStem(raw, pillars.hour.stem, PILLAR_WEIGHTS.hourStem);
      addBranch(raw, pillars.hour.branch, PILLAR_WEIGHTS.hourBranch);
    }
    var pct = largestRemainderPercents(raw);
    var counts = {};
    OHAENG.forEach(function (k) { counts[k] = Math.round(raw[k] * 10) / 10; });

    var sorted = OHAENG.slice().sort(function (a, b) { return pct[b] - pct[a] || ohIdx(a) - ohIdx(b); });
    var strongest = sorted[0], secondStrong = sorted[1], weakest = sorted[4], secondWeak = sorted[3];

    var dmElem = STEMS[pillars.day.stem].oh;
    var dmI = ohIdx(dmElem);
    var parentElem = OHAENG[(dmI + 4) % 5];  // 生我 (인성)
    var childElem = OHAENG[(dmI + 1) % 5];   // 我生 (식상)
    var wealthElem = OHAENG[(dmI + 2) % 5];  // 我克 (재성)
    var officerElem = OHAENG[(dmI + 3) % 5]; // 克我 (관성)

    var supportPct = Math.round((pct[dmElem] + pct[parentElem]) * 10) / 10;
    var strength = supportPct >= 55 ? '신강' : (supportPct <= 40 ? '신약' : '중화');

    var primary, secondary, avoid, reason;
    if (strength === '신강') {
      primary = pct[childElem] <= pct[wealthElem] ? childElem : wealthElem;
      secondary = primary === childElem ? wealthElem : childElem;
      avoid = pct[dmElem] >= pct[parentElem] ? dmElem : parentElem;
      reason = '일간의 기운이 강해 식상(표현)과 재성(결실)으로 기운을 덜어내는 것이 균형의 열쇠입니다.';
    } else if (strength === '신약') {
      primary = parentElem; secondary = dmElem;
      avoid = pct[officerElem] >= pct[wealthElem] ? officerElem : wealthElem;
      reason = '일간의 기운이 부드러워 인성(배움·지원)과 비겁(동료·자신감)으로 기운을 채우는 것이 균형의 열쇠입니다.';
    } else {
      primary = weakest; secondary = secondWeak; avoid = strongest;
      reason = '기운이 고르게 균형을 이뤄, 가장 부족한 오행을 채워 넣을 때 흐름이 한층 좋아집니다.';
    }

    return {
      counts: counts, percents: pct,
      strongest: strongest, secondStrongest: secondStrong, weakest: weakest, secondWeakest: secondWeak,
      supportPct: supportPct, strength: strength,
      dmElem: dmElem, parentElem: parentElem, childElem: childElem, wealthElem: wealthElem, officerElem: officerElem,
      yongsin: { primary: primary, secondary: secondary, avoid: avoid, reason: reason }
    };
  }

  // ─────────────────────────────────────────────────────────────
  // 6. 2027 정미년 & monthly scoring
  // ─────────────────────────────────────────────────────────────
  var YEAR_2027 = { year: 2027, stem: 3, branch: 7, mainHidden: 5 }; // 丁未, 未 main hidden stem 己
  var GOD_YEAR_SCORE = { 정인: 12, 편인: 10, 식신: 12, 상관: 11, 정재: 11, 편재: 10, 정관: 9, 편관: 2, 비견: 5, 겁재: 2 };

  var LIUHE = { 0: 1, 1: 0, 2: 11, 11: 2, 3: 10, 10: 3, 4: 9, 9: 4, 5: 8, 8: 5, 6: 7, 7: 6 };
  function branchRel(a, b) {
    if (LIUHE[a] === b) return 'he';
    if ((a + 6) % 12 === b) return 'chong';
    return null;
  }
  var STEM_CHONG = { 0: 6, 6: 0, 1: 7, 7: 1, 2: 8, 8: 2, 3: 9, 9: 3 }; // 甲庚 乙辛 丙壬 丁癸
  var DOHWA = [0, 6, 3, 9]; // 子午卯酉

  var DIM_BASE = {
    wealth: { 재성: 18, 식상: 15, 관성: 8, 인성: 6, 비겁: 3 },
    career: { 관성: 16, 식상: 14, 인성: 14, 재성: 9, 비겁: 6 },
    love_male: { 재성: 18, 식상: 13, 인성: 7, 관성: 5, 비겁: 2 },
    love_female: { 관성: 18, 재성: 11, 인성: 7, 식상: 6, 비겁: 2 }
  };
  function dimGodScore(dim, god) {
    var g = GOD_GROUP[god];
    var s = DIM_BASE[dim][g];
    if (god === '편관') s -= 5;
    if (god === '겁재') s -= 3;
    if (god === '정관') s += 1;
    if ((dim === 'wealth' || dim === 'love_male') && god === '정재') s += 2;
    if (dim === 'love_female' && god === '정관') s += 2;
    if (god === '식신' && dim === 'wealth') s += 2;
    if (god === '상관' && dim === 'love_female') s -= 2;
    return s;
  }
  function elemAdj(elem, yongsin) {
    if (elem === yongsin.primary) return 8;
    if (elem === yongsin.secondary) return 4;
    if (elem === yongsin.avoid) return -6;
    return 0;
  }
  function seasonOf(monthBranch) {
    if ([11, 0, 1].indexOf(monthBranch) >= 0) return 'winter';
    if ([2, 3, 4].indexOf(monthBranch) >= 0) return 'spring';
    if ([5, 6, 7].indexOf(monthBranch) >= 0) return 'summer';
    return 'autumn';
  }
  function seasonKo(s) { return { winter: '겨울', spring: '봄', summer: '여름', autumn: '가을' }[s]; }

  function computeMonths2027(dayStem, dayBranch, gender, yongsin) {
    var months = [];
    for (var m = 1; m <= 12; m++) {
      var p = getPillars({ y: 2027, m: m, d: 15 }, 6); // 정오 기준, 월건 확인용
      var ms = p.month.stem, mb = p.month.branch;
      var stemGod = tenGod(dayStem, ms);
      var mainHidden = HIDDEN[mb][0][0];
      var branchGod = tenGod(dayStem, mainHidden);
      var stemOh = STEMS[ms].oh, branchOh = BRANCHES[mb].oh;
      var rel = branchRel(mb, dayBranch);
      var loveDim = gender === 'male' ? 'love_male' : 'love_female';

      function scoreDim(dim) {
        var s = 46;
        s += 0.58 * dimGodScore(dim, stemGod) + 0.42 * dimGodScore(dim, branchGod);
        s += 1.4 * elemAdj(stemOh, yongsin) + 1.1 * elemAdj(branchOh, yongsin);
        if (rel === 'he') s += 7; else if (rel === 'chong') s -= 8;
        return clamp(round(s), 35, 96);
      }
      var wealth = scoreDim('wealth');
      var career = scoreDim('career');
      var love = scoreDim(loveDim);
      if (DOHWA.indexOf(mb) >= 0) love = clamp(love + 4, 35, 96);
      var overall = round((wealth + career + love) / 3);

      months.push({
        month: m,
        pillar: STEMS[ms].han + BRANCHES[mb].han,
        stem: ms, branch: mb,
        stemHan: STEMS[ms].han, branchHan: BRANCHES[mb].han,
        stemGod: stemGod, branchGod: branchGod,
        stemOh: stemOh, branchOh: branchOh,
        rel: rel,
        wealth: wealth, career: career, love: love, overall: overall
      });
    }
    // tags
    function assignTags(key, tagMap) {
      var sorted = months.slice().sort(function (a, b) { return b[key] - a[key] || a.month - b.month; });
      sorted.forEach(function (mo, rank) {
        var tag;
        if (rank === 0) tag = tagMap.top;
        else if (rank <= 2) tag = tagMap.high;
        else if (rank >= 11) tag = tagMap.bottom;
        else if (rank >= 9) tag = tagMap.low;
        else tag = tagMap.mid;
        mo[key + 'Tag'] = tag;
      });
    }
    assignTags('wealth', { top: '집중', high: '기회', mid: '균형', low: '현금', bottom: '방어' });
    assignTags('career', { top: '승부수', high: '도전', mid: '활동', low: '준비', bottom: '정비' });
    assignTags('love', { top: '절정', high: '인연', mid: '교류', low: '평온', bottom: '신중' });
    return months;
  }

  // ─────────────────────────────────────────────────────────────
  // 7. Narrative builders
  // ─────────────────────────────────────────────────────────────
  function topMonths(months, key, n, asc) {
    return months.slice().sort(function (a, b) {
      return asc ? (a[key] - b[key] || a.month - b.month) : (b[key] - a[key] || a.month - b.month);
    }).slice(0, n);
  }
  function monthReason(mo) {
    var rel = mo.rel === 'he' ? ' · 일지와 六合' : (mo.rel === 'chong' ? ' · 일지와 沖' : '');
    return mo.pillar + '월 · 월간 ' + mo.stemHan + '(' + mo.stemGod + '), 월지 ' + mo.branchHan + '(' + mo.branchGod + ')' + rel;
  }
  function monthReasonShort(mo) {
    return '월간 ' + mo.stemGod + '·월지 ' + mo.branchGod + (mo.rel === 'he' ? '·일지 六合' : (mo.rel === 'chong' ? '·일지 沖' : ''));
  }

  function buildWealthReport(ctx) {
    var months = ctx.months, strength = ctx.strength, pct = ctx.ohaeng.percents;
    var best = topMonths(months, 'wealth', 3);
    var low = topMonths(months, 'wealth', 2, true);
    var style;
    if (strength === '신강') {
      style = {
        title: '공격적 적립형',
        body: '일간의 기운이 단단해 밀어붙이는 힘이 좋습니다. 매달 같은 날 고정 금액을 자동이체로 적립하고, ' + best[0].month + '월에 비중을 조금 넓히는 방식이 잘 맞습니다. 단기 추격 매수보다 분산이 유리합니다.'
      };
    } else if (strength === '신약') {
      style = {
        title: '현금 방어형',
        body: '일간의 기운이 부드러워 무리한 확장은 피하는 편이 좋습니다. 현금성 자산을 30% 이상 남기고, 원금 손실이 작은 상품 위주로 ' + best[0].month + '월과 ' + best[1].month + '월에 나눠 들어가세요.'
      };
    } else {
      style = {
        title: '코어-위성 균형형',
        body: '기운이 균형을 이룬 사주로 큰 흐름과 작은 기회를 함께 잡기 좋습니다. 중심 자산(코어)은 유지하고, ' + best[0].month + '월에 위성 자산 비중을 조금 늘리는 전략이 어울립니다.'
      };
    }
    return {
      headline: best[0].month + '월이 재물의 물꼬, ' + low[0].month + '월은 지갑 잠금',
      lead: '2027년 재물운은 丁火 ' + ctx.year.stemGod + '과 未土 ' + ctx.year.branchGod + '의 흐름 위에서 움직입니다. ' +
        '12개월 중 ' + best[0].month + '월에 재물의 기운이 가장 크게 열리고, ' + best[1].month + '월·' + best[2].month + '월이 뒤를 받칩니다. ' +
        '반대로 ' + low[0].month + '월과 ' + low[1].month + '월은 지출과 변동이 겹치기 쉬운 달입니다.',
      best: best.map(function (m) { return { month: m.month, score: m.wealth, reason: monthReason(m), tag: m.wealthTag }; }),
      caution: low.map(function (m) { return { month: m.month, score: m.wealth, reason: monthReason(m), tag: m.wealthTag }; }),
      bullets: [
        { label: '수익 실현·점검', text: best[0].month + '월 — ' + monthReasonShort(best[0]) + '. 이 달에 들어온 성과를 확인하고 비중을 조정하세요.' },
        { label: '적립 시작', text: best[1].month + '월 — ' + monthReasonShort(best[1]) + '. 고정 금액 자동이체를 새로 걸기 좋습니다.' },
        { label: '신규 투자 자제', text: low[0].month + '월 — ' + monthReasonShort(low[0]) + '. 큰 금액을 새로 넣기보다 현금을 남겨 두세요.' },
        { label: '지출 점검', text: low[1].month + '월 — ' + monthReasonShort(low[1]) + '. 카드값과 구독료를 한 번 정리하기 좋습니다.' }
      ],
      style: style,
      months: months.map(function (m) { return { month: m.month, score: m.wealth, wealth: m.wealth, tag: m.wealthTag }; }),
      note: '이 내용은 전통 명리학 기반의 참고용 콘텐츠이며 투자 자문이 아닙니다. 최종 투자 판단과 책임은 본인에게 있습니다.'
    };
  }

  var WEAPON_BY_GROUP = {
    인성: { title: '문서·자격·전문성', body: '증명서, 자격증, 포트폴리오를 정비하면 기회가 따라오는 해입니다. 눈에 띄는 자리보다 실력을 증명하는 자리에서 평가가 올라갑니다.' },
    식상: { title: '말·콘텐츠·표현', body: '발표, 글, 영상, 영업처럼 내 생각을 밖으로 꺼내는 자리에서 두각을 나타냅니다. 준비만 하기보다 먼저 보여 주세요.' },
    재성: { title: '숫자·거래·현금 흐름', body: '성과를 수치로 증명하는 자리, 협상과 계약에서 강합니다. 내가 만든 결과를 얼마로 평가받을지 직접 챙기세요.' },
    관성: { title: '직책·책임·평가', body: '조직의 신뢰를 얻는 자리가 이동에 유리합니다. 맡은 일의 책임 범위를 넓히면 좋은 자리가 먼저 제안됩니다.' },
    비겁: { title: '네트워크·동료', body: '혼자보다 팀과 연대할 때 시너지가 커집니다. 동료와의 약속을 지키는 것이 곧 커리어 자산이 됩니다.' }
  };

  function buildCareerReport(ctx) {
    var months = ctx.months;
    var move = topMonths(months, 'career', 2);
    var bizSorted = months.slice().sort(function (a, b) {
      var ba = (a.wealth + a.career) / 2, bb = (b.wealth + b.career) / 2;
      return bb - ba || a.month - b.month;
    });
    var biz = bizSorted.slice(0, 2);
    var caution = topMonths(months, 'career', 1, true)[0];
    var weapon = WEAPON_BY_GROUP[GOD_GROUP[ctx.year.stemGod]];
    var field = OHAENG_META[ctx.yongsin.primary];
    return {
      headline: '이직·이동의 창 ' + move[0].month + '월·' + move[1].month + '월 / 사업 승부수 ' + biz[0].month + '월',
      lead: '2027년 직장운은 ' + ctx.year.stemGod + '(' + GOD_INFO[ctx.year.stemGod].brief + ')과 ' + ctx.year.branchGod + '(' + GOD_INFO[ctx.year.branchGod].brief + ')의 기운이 번갈아 들어옵니다. ' +
        '면접·이직 서류를 넣기 좋은 달은 ' + move[0].month + '월과 ' + move[1].month + '월, 사업·부업을 본격화하기 좋은 달은 ' + biz[0].month + '월과 ' + biz[1].month + '월입니다.',
      move: move.map(function (m) { return { month: m.month, score: m.career, reason: monthReason(m), tag: m.careerTag }; }),
      biz: biz.map(function (m) { return { month: m.month, score: round((m.wealth + m.career) / 2), reason: monthReason(m), tag: m.careerTag }; }),
      caution: { month: caution.month, score: caution.career, reason: monthReason(caution), tag: caution.careerTag },
      weapon: weapon,
      field: { element: ctx.yongsin.primary, text: field.industry, direction: field.dir },
      tip: move[0].month + '월에는 ' + move[0].stemGod + ' 기운이 들어와 ' +
        (GOD_GROUP[move[0].stemGod] === '관성' ? '조직의 평가와 직책 변화에 유리합니다. 면접·승진 면담을 잡기 좋은 시기입니다.' :
          GOD_GROUP[move[0].stemGod] === '식상' ? '내 실력을 드러내기 좋습니다. 포트폴리오와 발표를 준비해 두세요.' :
            GOD_GROUP[move[0].stemGod] === '재성' ? '연봉 협상과 계약에서 유리한 고지를 점할 수 있습니다.' :
              GOD_GROUP[move[0].stemGod] === '인성' ? '자격·교육·추천을 통해 이동의 문이 열립니다.' :
                '동료의 제안이나 공동 작업에서 기회가 옵니다.') +
        ' ' + caution.month + '월은 ' + monthReasonShort(caution) + '이라 충동적인 사직·계약 변경은 피하세요.',
      months: months.map(function (m) { return { month: m.month, score: m.career, career: m.career, tag: m.careerTag }; })
    };
  }

  var LOVE_YEAR_ADVICE = {
    인성: '혼자만의 속도가 빨라지기 쉬운 해입니다. 마음이 급할수록 한 박자 천천히 — 좋은 인연은 배움과 대화가 통하는 곳에서 찾아옵니다.',
    식상: '표현이 자연스러워지는 해입니다. 좋아하는 마음을 숨기지 말고 가볍게 먼저 표현할 때 인연이 열립니다.',
    재성: '현실적인 조건과 데이트의 리듬을 함께 봐야 하는 해입니다. 일과 사람 사이의 균형을 맞추면 관계가 단단해집니다.',
    관성: '약속과 이름이 중요해지는 해입니다. 결혼·동거·재회처럼 관계의 정의를 묻는 대화가 오갑니다.',
    비겁: '친구와 동료 사이에서 인연이 시작되기 쉽습니다. 다만 자존심 경쟁이 연애를 방해하지 않도록 조심하세요.'
  };

  function buildLoveReport(ctx) {
    var months = ctx.months;
    var best = topMonths(months, 'love', 2);
    var low = topMonths(months, 'love', 2, true);
    var primary = ctx.yongsin.primary;
    var meta = OHAENG_META[primary];
    var genderLine = ctx.gender === 'female'
      ? '여성 사주에서 연애의 인연은 관성(官星)의 흐름을 따라 움직입니다. 2027년은 ' + ctx.year.stemGod + ' 기운이 들어와 ' + GOD_INFO[ctx.year.stemGod].sentence
      : '남성 사주에서 연애의 인연은 재성(財星)의 흐름을 따라 움직입니다. 2027년은 ' + ctx.year.stemGod + ' 기운이 들어와 ' + GOD_INFO[ctx.year.stemGod].sentence;
    return {
      headline: '연애운이 달아오르는 달 ' + best[0].month + '월·' + best[1].month + '월, 귀인은 ' + meta.animal,
      lead: genderLine + ' 12개월 중 ' + best[0].month + '월과 ' + best[1].month + '월에 인연의 기운이 가장 밝게 들어옵니다. ' +
        '반면 ' + low[0].month + '월과 ' + low[1].month + '월은 감정의 온도차가 커지기 쉬우니 서운함을 쌓아 두지 말고 바로 표현하세요.',
      best: best.map(function (m) { return { month: m.month, score: m.love, reason: monthReason(m), tag: m.loveTag }; }),
      caution: low.map(function (m) { return { month: m.month, score: m.love, reason: monthReason(m), tag: m.loveTag }; }),
      advice: LOVE_YEAR_ADVICE[GOD_GROUP[ctx.year.stemGod]],
      style: ctx.dmProfile.love,
      gyein: {
        element: primary,
        animals: meta.animal,
        traits: meta.traits,
        place: meta.place,
        color: meta.colorName
      },
      months: months.map(function (m) { return { month: m.month, score: m.love, love: m.love, tag: m.loveTag }; })
    };
  }

  function buildRoutineReport(ctx) {
    var primary = ctx.yongsin.primary, secondary = ctx.yongsin.secondary, avoid = ctx.yongsin.avoid;
    var m1 = OHAENG_META[primary], m2 = OHAENG_META[secondary], mAvoid = OHAENG_META[avoid];
    return {
      headline: '행운 숫자 ' + m1.nums.join('·') + ' · ' + m1.colorName + ' · ' + m1.dir,
      lead: '사주에서 ' + primary + ' 기운이 균형의 열쇠(용신)입니다. 일상에 ' + primary + '의 색과 습관을 조금씩 들이면 2027년의 흐름이 한결 부드러워집니다.',
      colors: [
        { name: m1.colorName, hex: m1.hex, deepHex: m1.deepHex, role: '메인 컬러' },
        { name: m2.colorName, hex: m2.hex, deepHex: m2.deepHex, role: '서브 컬러' }
      ],
      numbers: m1.nums,
      direction: m1.dir,
      item: m1.item,
      routine: [
        { when: '아침', title: primary + ' 기운 깨우기', body: m1.morning },
        { when: '낮', title: '흐름을 잇는 짧은 의식', body: m1.midday },
        { when: '밤', title: '하루를 닫는 정리', body: m1.evening }
      ],
      avoid: {
        element: avoid,
        title: avoid + ' 기운은 과해지지 않게',
        body: mAvoid.avoid + ' 같은 습관을 줄이세요. ' + avoid + '의 기운이 강해지는 날일수록 결정을 하루 미루는 것이 좋습니다.'
      },
      closing: m1.closing,
      note: '개운 루틴은 전통 명리학 기반의 참고용 제안입니다. 건강·의학적 조언을 대신하지 않습니다.'
    };
  }

  function topicTeaser(ctx) {
    var t = ctx.topic;
    if (t === 'wealth') {
      return '재물·사업을 물으셨으니, 올해는 ' + (ctx.strength === '신강' ? '밀어붙이기보다 수익 실현의 타이밍' : '욕심보다 현금 흐름 관리') + '가 관건입니다. 재물이 트이는 달과 지갑을 닫을 달은 정밀 리포트 ①에 정리했습니다.';
    }
    if (t === 'career') {
      return '이직·직장을 물으셨으니, 올해는 ' + (GOD_GROUP[ctx.year.stemGod] === '관성' || GOD_GROUP[ctx.year.stemGod] === '인성' ? '조직 안에서의 승진·이동' : '준비된 실력을 밀어내는 이동') + '에 무게가 실립니다. 승부수를 던질 달은 정밀 리포트 ②에 담았습니다.';
    }
    if (t === 'love') {
      return '연애·재회를 물으셨으니, 올해는 ' + (GOD_GROUP[ctx.year.stemGod] === '재성' || GOD_GROUP[ctx.year.stemGod] === '관성' ? '관계의 이름이 바뀌는 흐름' : '마음의 온도를 천천히 맞추는 흐름') + '입니다. 인연이 밝아지는 달과 귀인은 정밀 리포트 ③에서 알려드립니다.';
    }
    return '전체적인 흐름은 ' + ctx.keywords.join('·') + '입니다. 월별 재물·이직·연애 타이밍과 개운 루틴은 정밀 리포트 ①~④에서 확인하세요.';
  }

  function buildKeywords(ctx) {
    var sPool = {
      인성: ['충전', '내실', '실력'], 식상: ['표현', '도전', '확장'], 재성: ['수익', '결실', '기회'],
      관성: ['승진', '책임', '질서'], 비겁: ['주도', '독립', '동맹']
    };
    var bPool = {
      인성: ['멘토', '학습', '회복'], 식상: ['창작', '발신', '발산'], 재성: ['현금', '협상', '투자'],
      관성: ['조직', '타이틀', '신뢰'], 비겁: ['동료', '경쟁', '자립']
    };
    var sg = GOD_GROUP[ctx.year.stemGod], bg = GOD_GROUP[ctx.year.branchGod];
    var k = [];
    function pick(pool, idx) {
      for (var i = 0; i < pool.length; i++) {
        var c = pool[(idx + i) % pool.length];
        if (k.indexOf(c) < 0) { k.push(c); return; }
      }
      k.push(pool[idx]);
    }
    pick(sPool[sg], ctx.dayStem % 3);
    pick(bPool[bg], Math.floor(ctx.dayStem / 2) % 3);
    // third: strength / season based
    var season = ctx.season;
    var third;
    if (ctx.strength === '신강') third = (season === 'winter' ? '온기' : '절제');
    else if (ctx.strength === '신약') third = (season === 'summer' ? '휴식' : '재정비');
    else third = (season === 'winter' ? '온기' : (season === 'summer' ? '지혜' : '흐름'));
    if (k.indexOf(third) >= 0) third = '균형';
    k.push(third);
    return k;
  }

  // ─────────────────────────────────────────────────────────────
  // 8. Main compute
  // ─────────────────────────────────────────────────────────────
  function computeSaju(input) {
    if (!input || typeof input !== 'object') throw new Error('입력값이 없습니다.');
    var year = parseInt(input.year, 10);
    var month = parseInt(input.month, 10);
    var day = parseInt(input.day, 10);
    if (!year || !month || !day) throw new Error('생년월일을 모두 선택해 주세요.');
    if (year < 1900 || year > 2050) throw new Error('출생 연도는 1900~2050년 사이로 입력해 주세요.');
    var calendar = input.calendar === 'lunar' ? 'lunar' : 'solar';
    var solar;
    if (calendar === 'lunar') {
      var conv = lunarToSolar(year, month, day, !!input.leap);
      if (!conv.ok) throw new Error(conv.error);
      solar = conv.solar;
      if (solar.y > 2050) throw new Error('양력 변환 결과가 지원 범위(2050년)를 넘습니다.');
    } else {
      // validate solar date
      var daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      if (month < 1 || month > 12) throw new Error('생월이 올바르지 않습니다.');
      if (day < 1 || day > daysInMonth) throw new Error(year + '년 ' + month + '월은 ' + daysInMonth + '일까지 있습니다.');
      solar = { y: year, m: month, d: day };
    }
    var hourBranch = (input.hourBranch === -1 || input.hourBranch === null || input.hourBranch === undefined) ? -1 : parseInt(input.hourBranch, 10);
    if (hourBranch < -1 || hourBranch > 11) throw new Error('태어난 시간이 올바르지 않습니다.');
    var gender = input.gender === 'male' ? 'male' : 'female';
    var topic = ['wealth', 'career', 'love', 'total'].indexOf(input.topic) >= 0 ? input.topic : 'total';
    var displayName = (input.name && String(input.name).trim()) ? String(input.name).trim().slice(0, 12) : '당신';
    var nameHon = displayName === '당신' ? '당신' : displayName + '님';

    var pillars = getPillars(solar, hourBranch);
    var dayStem = pillars.day.stem, dayBranch = pillars.day.branch;
    var ohaeng = analyzeOhaeng(pillars);
    var yongsin = ohaeng.yongsin;
    var dm = STEMS[dayStem];
    var dmProfile = DAY_MASTER[dm.han];

    // pillar list
    function mkPillar(key, label, p, isDay) {
      if (!p) return null;
      var stemGod = isDay ? '일간' : tenGod(dayStem, p.stem);
      var branchGod = tenGod(dayStem, HIDDEN[p.branch][0][0]);
      return {
        key: key, label: label, isDay: !!isDay,
        stem: p.stem, branch: p.branch,
        stemHan: STEMS[p.stem].han, stemKo: STEMS[p.stem].ko, stemOh: STEMS[p.stem].oh,
        branchHan: BRANCHES[p.branch].han, branchKo: BRANCHES[p.branch].ko, branchOh: BRANCHES[p.branch].oh,
        stemGod: stemGod, branchGod: branchGod,
        hanja: STEMS[p.stem].han + BRANCHES[p.branch].han
      };
    }
    var pillarsList = [
      mkPillar('year', '년주', pillars.year, false),
      mkPillar('month', '월주', pillars.month, false),
      mkPillar('day', '일주', pillars.day, true)
    ];
    if (pillars.hour) pillarsList.push(mkPillar('hour', '시주', pillars.hour, false));

    // 2027 year analysis
    var yearStemGod = tenGod(dayStem, YEAR_2027.stem);
    var yearBranchGod = tenGod(dayStem, YEAR_2027.mainHidden);
    var yearBranchGroup = GOD_GROUP[yearBranchGod];
    var season = seasonOf(pillars.month.branch);

    var score = 58 + GOD_YEAR_SCORE[yearStemGod] + 0.8 * GOD_YEAR_SCORE[yearBranchGod];
    score += elemAdj('화', yongsin) + 0.8 * elemAdj('토', yongsin);
    if (ohaeng.strength === '신강') {
      if (['식상', '재성', '관성'].indexOf(yearBranchGroup) >= 0) score += 6; else score -= 3;
    } else if (ohaeng.strength === '신약') {
      if (['인성', '비겁'].indexOf(yearBranchGroup) >= 0) score += 6; else score -= 2;
    }
    if (season === 'winter') score += 5;
    else if (season === 'summer') score -= 2;
    else if (season === 'spring') score += 2;
    else score += 1;

    var relDayBranch = branchRel(YEAR_2027.branch, dayBranch);
    if (relDayBranch === 'he') score += 4;
    else if (relDayBranch === 'chong') score -= 5;
    var stemChong = STEM_CHONG[dayStem] === YEAR_2027.stem;
    if (stemChong) score -= 3;
    score = clamp(round(score), 55, 96);

    var grade;
    if (score >= 88) grade = { key: 'peak', label: '절정', desc: '큰 흐름이 활짝 열리는 해' };
    else if (score >= 80) grade = { key: 'rise', label: '상승', desc: '기회가 여러 갈래로 이어지는 해' };
    else if (score >= 70) grade = { key: 'steady', label: '순항', desc: '꾸준함이 결실로 쌓이는 해' };
    else if (score >= 62) grade = { key: 'balance', label: '균형', desc: '속도를 맞추며 균형을 잡는 해' };
    else grade = { key: 'reset', label: '정비', desc: '재정비 뒤 도약을 준비하는 해' };

    var ctx = {
      displayName: displayName, gender: gender, topic: topic,
      pillars: pillars, pillarsList: pillarsList,
      dayStem: dayStem, dayBranch: dayBranch, dm: dm, dmProfile: dmProfile,
      ohaeng: ohaeng, strength: ohaeng.strength, yongsin: yongsin, season: season,
      year: { stemGod: yearStemGod, branchGod: yearBranchGod, score: score, grade: grade }
    };
    ctx.keywords = buildKeywords(ctx);
    ctx.months = computeMonths2027(dayStem, dayBranch, gender, yongsin);

    // year relation sentence
    var relSentence;
    if (relDayBranch === 'he') relSentence = '일지(日支)가 2027년 未와 六合을 이루어 사람 사이의 인연과 협업운이 올해 유독 따뜻합니다.';
    else if (relDayBranch === 'chong') relSentence = '일지(日支)가 2027년 未와 沖을 이루어 환경의 변화와 이동이 많은 한 해가 됩니다. 변화를 두려워하지 말고 미리 준비하세요.';
    else relSentence = '일지와 2027년 未 사이에 특별한 合·沖이 없어 흐름이 비교적 고르게 유지됩니다.';
    if (stemChong) relSentence += ' 일간이 丁火와 沖을 이루어 생각과 현실 사이에서 흔들림이 있을 수 있지만, 그만큼 변화의 에너지도 큽니다.';

    // free summary
    var dmTitle = dmProfile.title;
    var summary = [
      '2027년은 丁火(붉은 불)와 未土(노란 흙)가 만난 정미년입니다. 불이 흙을 따뜻하게 데워 싹을 틔우는 형상이라, 머릿속 구상이 실제 결과물로 바뀌기 좋은 해입니다.',
      nameHon + '의 일간은 ' + dm.han + OHAENG_META[dm.oh].han + '(' + dm.ko + dm.oh + '), "' + dmTitle + '"입니다. 2027년의 丁火는 ' + josa(yearStemGod + '(' + GOD_INFO[yearStemGod].brief + ')', '으로', '로') + ' 들어옵니다. ' + GOD_INFO[yearStemGod].sentence + ' 未土의 ' + yearBranchGod + ' 기운이 받쳐 주어 ' + GOD_INFO[yearBranchGod].sentence,
      '사주에서 ' + ohaeng.strongest + ' 기운이 ' + ohaeng.percents[ohaeng.strongest] + '%로 가장 강하고 ' + ohaeng.weakest + ' 기운은 ' + ohaeng.percents[ohaeng.weakest] + '%로 가장 약합니다. ' +
        (ohaeng.strength === '신강' ? '밀어붙이는 힘이 단단한 신강(身强) 사주로, 덜어내고 나누는 것이 균형의 열쇠입니다.'
          : ohaeng.strength === '신약' ? '일간의 기운이 부드러운 신약(身弱) 사주로, 사람과 환경의 도움을 받을 때 크게 성장합니다.'
            : '신강과 신약 사이의 중화(中和) 사주로, 부족한 기운 하나만 채워도 흐름이 크게 좋아집니다.') +
        ' 올해는 ' + yongsin.primary + ' 기운을 보충할 때 흐름이 한결 부드러워집니다.',
      relSentence + ' ' + topicTeaser(ctx)
    ];

    var report = {
      wealth: buildWealthReport(ctx),
      career: buildCareerReport(ctx),
      love: buildLoveReport(ctx),
      routine: buildRoutineReport(ctx)
    };

    // input echo
    var hourLabel = hourBranch === -1 ? '시간 모름' : BRANCHES[hourBranch].time + ' (' + BRANCHES[hourBranch].ko + '시)';
    var lunarInfo = calendar === 'lunar' ? { y: year, m: month, d: day, leap: !!input.leap } : null;

    return {
      engineVersion: '1.0.0',
      input: {
        name: displayName, nameHon: nameHon, gender: gender, calendar: calendar,
        lunar: lunarInfo,
        solar: solar, solarText: fmtYmd(solar),
        hourBranch: hourBranch, hourLabel: hourLabel, timeKnown: hourBranch !== -1,
        topic: topic, topicLabel: TOPIC_LABEL[topic]
      },
      pillars: pillarsList,
      sajuYear: pillars.sajuYear,
      dayMaster: {
        han: dm.han, ko: dm.ko, oh: dm.oh, yang: dm.yang, yinYang: dm.yang ? '양' : '음',
        title: dmTitle, essence: dmProfile.essence, strengthWord: dmProfile.strength, caution: dmProfile.caution,
        profile: { love: dmProfile.love, work: dmProfile.work, money: dmProfile.money }
      },
      ohaeng: ohaeng,
      year2027: {
        pillar: '丁未', stemHan: '丁', stemKo: '정', stemOh: '화', branchHan: '未', branchKo: '미', branchOh: '토',
        stemGod: yearStemGod, branchGod: yearBranchGod,
        score: score, grade: grade, keywords: ctx.keywords,
        summary: summary
      },
      months: ctx.months,
      report: report
    };
  }

  return {
    computeSaju: computeSaju,
    getPillars: getPillars,
    getSolarTerms: getSolarTerms,
    jdnFromYmd: jdnFromYmd,
    ymdFromJdn: ymdFromJdn,
    lunarToSolar: lunarToSolar,
    lunarLeapMonth: lunarLeapMonth,
    lunarMonthInfo: lunarMonthInfo,
    tenGod: tenGod,
    constants: {
      OHAENG: OHAENG, STEMS: STEMS, BRANCHES: BRANCHES, HIDDEN: HIDDEN,
      OHAENG_META: OHAENG_META, TOPIC_LABEL: TOPIC_LABEL
    }
  };
});
