/*!
 * 월급줍줍 랩 — 2027 실업급여(구직급여) 1분 계산기 (계산 엔진)
 * 100% 브라우저 내부 계산 · 서버 전송 없음 · 랜덤 0건(결정론적)
 *
 * 적용 법령·고시(2027-01-01 시행 기준):
 *  - 2027년 적용 최저임금: 시간급 10,700원 (고용노동부 고시 제2026-60호, 2026.8.5.)
 *  - 구직급여일액 = 기초일액(이직 전 3개월 평균임금) × 60% (고용보험법 제46조 제1항 제1호)
 *  - 하한액 = 최저임금 × 1일 소정근로시간 × 80% (제45조 제4항 · 제46조 제1항 제2호)
 *      2027년 8시간 기준 68,480원 / 2026년 8시간 기준 66,048원
 *  - 상한액: 2027.1.1. 이후 이직자부터 기초일액 상한 = 최저임금 × 8시간 × 1.374
 *      = 117,614.4원 → 원 미만 절사 117,614원, × 60% = 70,568원
 *      (고용보험법 시행령 제68조 제1항 · 대통령령 제37052호, 2026.12.31. 공포, 2027.1.1. 시행)
 *    · 2026.12.31.까지 이직자는 종전 상한: 기초일액 113,500원 → 1일 68,100원 (부칙 제2조)
 *  - 60% 금액이 하한액보다 적으면 하한액을 지급 (제46조 제2항)
 *  - 소정급여일수: 피보험기간·연령(50세 이상 및 장애인)에 따라 120~270일 (제50조 · 별표 1)
 *  - 대기기간 7일 (제49조), 수급기간 이직일 다음 날부터 12개월 (제48조)
 *  - 일용근로자·예술인·노무제공자·자영업자 등 별도 제도는 이 계산에 포함하지 않습니다.
 *
 * ※ 참고용 추정치이며 노무·법률 자문이 아닙니다. 실제 지급액·수급자격은 관할 고용센터 결정이 기준입니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.UnemploymentEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAN = 10000;

  var CONSTANTS = {
    annualCapMultiplier: 1.374,
    benefitRate: 0.6,
    lowerRate: 0.8,
    fullTimeHours: 8,
    waitingDays: 7,
    firstPaymentDays: 8,
    cycleDays: 28,
    claimMonths: 12,
    aiDays: 7, // 실업 신고일부터 대기 7일 → 15일째 첫 실업인정(대기 제외 8일분)
    hoursMin: 1,
    hoursMax: 8,
    ageMin: 15,
    ageMax: 70,
    ageSenior: 50,
    wage3mMin: 3000000,
    wage3mMax: 300000000,
    dateMin: '2026-01-01',
    dateMax: '2027-12-31',
    bandKeys: ['lt1', '1to3', '3to5', '5to10', 'ge10'],
    bandLabels: ['1년 미만', '1~3년', '3~5년', '5~10년', '10년 이상']
  };

  // 이직일 기준 적용 법령 (2027.1.1. 시행 개정 vs 2026년 종전)
  var RULES = {
    '2027': {
      year: 2027,
      minWage: 10700,
      capBase: 117614,      // floor(10700 × 8 × 1.374) = floor(117,614.4)
      capDaily: 70568,      // floor(117614 × 0.6) = floor(70,568.4)
      lowerPerHour: 8560,   // 10700 × 80%
      capNote: '최저임금 10,700원 × 8시간 × 1.374 = 117,614.4원(상한) × 60%'
    },
    '2026': {
      year: 2026,
      minWage: 10320,
      capBase: 113500,      // 시행령 제68조 종전 정액
      capDaily: 68100,      // 113,500 × 60%
      lowerPerHour: 8256,   // 10320 × 80%
      capNote: '종전 시행령 기초일액 상한 113,500원 × 60%'
    }
  };

  // 소정급여일수 (고용보험법 별표 1) — [50세 미만, 50세 이상 및 장애인]
  var SOTD = [
    [120, 120], // 1년 미만
    [150, 180], // 1년 이상 3년 미만
    [180, 210], // 3년 이상 5년 미만
    [210, 240], // 5년 이상 10년 미만
    [240, 270]  // 10년 이상
  ];

  // ─────────────────────────── 유틸 ───────────────────────────
  function positive(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return 0;
    return n;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function comma(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function formatWon(v) { return comma(v) + '원'; }
  function formatMan(v, unit) {
    var m = Math.round((Number(v) || 0) / MAN);
    return comma(m) + (unit === false ? '' : '만 원');
  }
  function toMan(v) { return Math.round((Number(v) || 0) / MAN); }

  function parseDate(str) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || '').trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var t = Date.UTC(y, mo - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return { y: y, m: mo, d: d };
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function formatDate(p) { return p.y + '-' + pad2(p.m) + '-' + pad2(p.d); }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function addMonthsClamped(p, delta) {
    var total = p.y * 12 + (p.m - 1) + delta;
    var y = Math.floor(total / 12);
    var m = (total % 12) + 1;
    var d = Math.min(p.d, daysInMonth(y, m));
    return { y: y, m: m, d: d };
  }
  function addDays(p, delta) {
    var t = Date.UTC(p.y, p.m - 1, p.d) + delta * 86400000;
    var dt = new Date(t);
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }
  /** 이직일 기준 직전 3개월(달력) 총 일수 — 이직일 전날까지 거슬러 3개월 */
  function threeMonthsDays(dateStr) {
    var p = parseDate(dateStr);
    if (!p) return 0;
    var start = addMonthsClamped(p, -3);
    var end = addDays(p, -1);
    var diff = (Date.UTC(end.y, end.m - 1, end.d) - Date.UTC(start.y, start.m - 1, start.d)) / 86400000;
    return Math.round(diff) + 1;
  }
  function threeMonthsRange(dateStr) {
    var p = parseDate(dateStr);
    if (!p) return null;
    return { start: formatDate(addMonthsClamped(p, -3)), end: formatDate(addDays(p, -1)) };
  }
  function rulesFor(dateStr) {
    var p = parseDate(dateStr);
    if (!p) return RULES['2027'];
    var key = (p.y >= 2027) ? '2027' : '2026';
    return RULES[key];
  }

  // ─────────────────────────── 정규화 ───────────────────────────
  function normalizeInput(raw) {
    raw = raw || {};
    var dateStr = typeof raw.leaveDate === 'string' && parseDate(raw.leaveDate) ? raw.leaveDate : '2027-01-02';
    var hRaw = Number(raw.hours);
    var hours = (raw.hours === undefined || raw.hours === null || raw.hours === '' || !isFinite(hRaw)) ? 8 : Math.floor(hRaw);
    hours = clamp(hours, CONSTANTS.hoursMin, CONSTANTS.hoursMax);
    var wage3m = clamp(positive(raw.wage3m), 0, CONSTANTS.wage3mMax);
    var age = Math.floor(Number(raw.age));
    if (!isFinite(age) || age <= 0) age = 30;
    age = clamp(age, CONSTANTS.ageMin, CONSTANTS.ageMax);
    var band = Math.floor(Number(raw.band));
    if (!isFinite(band)) band = 2;
    band = clamp(band, 0, 4);
    return {
      leaveDate: dateStr,
      hours: hours,
      wage3m: Math.round(wage3m),
      age: age,
      disabled: !!raw.disabled,
      band: band
    };
  }

  // ─────────────────────────── 핵심 계산 ───────────────────────────
  function scheduledBenefitDays(band, age, disabled) {
    var senior = (age >= CONSTANTS.ageSenior) || !!disabled;
    return SOTD[band][senior ? 1 : 0];
  }

  function paymentSchedule(dailyAmount, totalDays) {
    var rows = [];
    var remain = totalDays;
    var n = 1;
    var cumulative = 0;
    while (remain > 0 && n <= 30) {
      var days = (n === 1) ? Math.min(CONSTANTS.firstPaymentDays, remain) : Math.min(CONSTANTS.cycleDays, remain);
      var amount = days * dailyAmount;
      cumulative += amount;
      rows.push({ round: n, days: days, amount: amount, cumulative: cumulative });
      remain -= days;
      n += 1;
    }
    return rows;
  }

  function calculate(raw) {
    var inp = normalizeInput(raw);
    var rule = rulesFor(inp.leaveDate);
    var days3m = threeMonthsDays(inp.leaveDate);
    var range = threeMonthsRange(inp.leaveDate);
    var avgDaily = days3m > 0 ? inp.wage3m / days3m : 0;

    var minBase = rule.minWage * inp.hours;          // 최저기초일액
    var lower = Math.floor(minBase * CONSTANTS.lowerRate); // 하한액
    var capBase = rule.capBase;                       // 기초일액 상한
    var capDaily = rule.capDaily;                     // 1일 상한액

    var appliedBase;
    var sixty;
    var daily;
    var basis;      // 'lower' | 'normal' | 'upper'
    var basisLabel;
    var basisNote;

    if (avgDaily > capBase) {
      appliedBase = capBase;
      sixty = Math.floor(appliedBase * CONSTANTS.benefitRate);
      daily = Math.max(sixty, lower);
      basis = 'upper';
      basisLabel = '상한액 적용';
      basisNote = '이직 전 평균임금이 높아 기초일액 상한(최저임금 × 8시간 × 1.374)에 걸려 1일 ' + comma(daily) + '원을 받습니다.';
    } else if (avgDaily < minBase) {
      appliedBase = minBase;
      sixty = Math.floor(appliedBase * CONSTANTS.benefitRate);
      daily = lower;
      basis = 'lower';
      basisLabel = '하한액 적용';
      basisNote = '평균임금으로 계산한 기초일액이 최저기초일액(최저임금 × ' + inp.hours + '시간)보다 낮아 하한액이 적용됩니다.';
    } else {
      appliedBase = avgDaily;
      sixty = Math.floor(appliedBase * CONSTANTS.benefitRate);
      if (sixty < lower) {
        daily = lower;
        basis = 'lower';
        basisLabel = '하한액 적용';
        basisNote = '평균임금의 60%(' + comma(sixty) + '원)가 하한액보다 적어 하한액 ' + comma(lower) + '원이 지급됩니다.';
      } else {
        daily = sixty;
        basis = 'normal';
        basisLabel = '평균임금 60% 적용';
        basisNote = '기초일액 ' + comma(Math.floor(avgDaily)) + '원의 60%가 그대로 구직급여일액이 됩니다.';
      }
    }

    var sotd = scheduledBenefitDays(inp.band, inp.age, inp.disabled);
    var total = daily * sotd;
    var schedule = paymentSchedule(daily, sotd);
    var deadline = formatDate(addMonthsClamped(parseDate(inp.leaveDate), CONSTANTS.claimMonths));

    var signup = addDays(parseDate(inp.leaveDate), 1); // 수급기간 시작일(이직일 다음 날)
    var firstAi = addDays(parseDate(inp.leaveDate), 1 + CONSTANTS.waitingDays); // 대기 7일 뒤 첫 지급 시작

    return {
      input: inp,
      rule: rule,
      days3m: days3m,
      range: range,
      avgDaily: avgDaily,
      avgDailyFloor: Math.floor(avgDaily),
      minBase: minBase,
      lower: lower,
      capBase: capBase,
      capDaily: capDaily,
      appliedBase: appliedBase,
      appliedBaseFloor: Math.floor(appliedBase),
      sixty: sixty,
      daily: daily,
      basis: basis,
      basisLabel: basisLabel,
      basisNote: basisNote,
      senior: (inp.age >= CONSTANTS.ageSenior) || inp.disabled,
      sotd: sotd,
      total: total,
      schedule: schedule,
      deadline: deadline,
      claimStart: formatDate(signup),
      firstPayStart: formatDate(firstAi),
      month30: daily * 30
    };
  }

  return {
    constants: CONSTANTS,
    rules: RULES,
    sotdTable: SOTD,
    calculate: calculate,
    normalizeInput: normalizeInput,
    rulesFor: rulesFor,
    threeMonthsDays: threeMonthsDays,
    threeMonthsRange: threeMonthsRange,
    addMonthsClamped: addMonthsClamped,
    scheduledBenefitDays: scheduledBenefitDays,
    paymentSchedule: paymentSchedule,
    parseDate: parseDate,
    formatDate: formatDate,
    formatWon: formatWon,
    formatMan: formatMan,
    toMan: toMan,
    comma: comma
  };
});
