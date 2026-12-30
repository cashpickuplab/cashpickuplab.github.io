/*!
 * 월급줍줍 랩 — 2027 퇴직금 · 미사용 연차수당 · 퇴직소득세 1분 실수령 계산기 (계산 엔진)
 * 100% 브라우저 내부 계산 · 서버 전송 없음 · 랜덤 0건(결정론적)
 *
 * 적용 기준(2027년 퇴사 가정):
 *  - 퇴직금: 근로자퇴직급여 보장법 — 1년 이상 계속근로, 1일 평균임금 × 30일 × (재직일수 ÷ 365)
 *  - 평균임금: 퇴직일 전 3개월 임금총액 ÷ 그 기간 일수
 *      · 최근 3개월 월 급여가 같다고 가정 (월급여 × 3)
 *      · 연간 상여금·성과급은 지급기준일 전 1년 지급액의 3/12을 반영
 *      · 미사용 연차수당은 평균임금에 넣지 않고 별도 합산 (회사·해석에 따라 달라질 수 있음)
 *      · 평균임금이 통상임금(월 급여 ÷ 209 × 8)보다 낮으면 통상임금으로 산정
 *  - 미사용 연차수당: 1일 통상임금 × 미사용 연차일수 (연차수당은 근로소득으로 과세)
 *  - 퇴직소득세: 2023.1.1. 이후 퇴직자 기준 개정 체계 (소득세법 제48조)
 *      · 근속연수공제 → 환산급여 → 환산급여공제 → 기본세율 → ÷12 × 근속연수 → 지방소득세 10%
 *      · 세법상 근속연수: 1개월 미만 일수는 1개월, 1년 미만 월수는 1년으로 계산
 *  - IRP 이연: 퇴직금을 IRP로 이체하면 퇴직소득세 납부 이연, 연금으로 수령 시
 *      수령기간 10년 이하 70% · 10년 초과 20년 이하 60% · 20년 초과 50% 감면 (소득세법 제48조의3)
 *  ※ 실제 퇴직금·세액은 회사 규정·급여 항목·근속 기간·공단 고지에 따라 달라질 수 있는 참고용 추정치입니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SeveranceEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAN = 10000;
  var YEAR = 2027;
  var DAY = 86400000;

  var CONSTANTS = {
    year: YEAR,
    man: MAN,
    // 퇴직금
    minServiceDays: 365,
    severanceDaysPerYear: 30,
    monthlyHours: 209,
    hoursPerDay: 8,
    bonusIncludeMonths: 3,      // 연간 상여금의 3/12 반영
    // 미사용 연차
    leaveMax: 60,
    // 퇴직소득세 (2023년 이후 체계)
    taxBracketNote: '2026년 귀속 종합소득세 기본세율',
    // IRP 연금 수령 감면율
    irpReduction: { upTo10: 0.70, upTo20: 0.60, over20: 0.50 },
    // 입력 범위
    salaryMin: 1000000,
    salaryMax: 500000000,
    bonusMax: 100000000
  };

  // 기본세율 (소득세법 제55조) — 퇴직소득 환산산출세액에도 같은 세율표를 씁니다
  var BRACKETS = [
    { upTo: 14000000, rate: 0.06, deduction: 0 },
    { upTo: 50000000, rate: 0.15, deduction: 1260000 },
    { upTo: 88000000, rate: 0.24, deduction: 5760000 },
    { upTo: 150000000, rate: 0.35, deduction: 15440000 },
    { upTo: 300000000, rate: 0.38, deduction: 19940000 },
    { upTo: 500000000, rate: 0.40, deduction: 25940000 },
    { upTo: 1000000000, rate: 0.42, deduction: 35940000 },
    { upTo: Infinity, rate: 0.45, deduction: 65940000 }
  ];

  // ─────────────────────────── 수치·날짜 유틸 ───────────────────────────
  function positive(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return 0;
    return n;
  }
  function rw(x) { return Math.floor(x + 0.5); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function comma(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  /** 원 → "1,234,567원" */
  function formatWon(v) { return comma(v) + '원'; }
  /** 원 → "1,234만 원" (반올림) */
  function formatMan(v, unit) {
    var m = Math.round((Number(v) || 0) / MAN);
    return comma(m) + (unit === false ? '' : '만 원');
  }
  /** 원 → 만원 단위 반올림 숫자 */
  function toMan(v) { return Math.round((Number(v) || 0) / MAN); }

  /** 'YYYY-MM-DD' → UTC ms (잘못된 값이면 null) */
  function parseDate(s) {
    if (typeof s !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var ms = Date.UTC(y, mo - 1, d);
    var dt = new Date(ms);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return ms;
  }
  function formatDate(ms) {
    var dt = new Date(ms);
    var y = dt.getUTCFullYear();
    var mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
    var d = String(dt.getUTCDate()).padStart(2, '0');
    return y + '-' + mo + '-' + d;
  }
  /** 달 더하기 (일이 없으면 그 달 말일로 맞춤) */
  function addMonths(ms, delta) {
    var dt = new Date(ms);
    var y = dt.getUTCFullYear(), m = dt.getUTCMonth(), d = dt.getUTCDate();
    var total = y * 12 + m + delta;
    var ny = Math.floor(total / 12), nm = ((total % 12) + 12) % 12;
    var last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
    return Date.UTC(ny, nm, Math.min(d, last));
  }
  function daysDiff(a, b) { return Math.round((b - a) / DAY); }

  /** 두 날짜 사이의 경과: 재직일수(양끝 포함), 꽉 찬 개월 수, 남은 일수 */
  function serviceSpan(hireMs, leaveMs) {
    var days = daysDiff(hireMs, leaveMs) + 1;
    var h = new Date(hireMs), l = new Date(leaveMs);
    var months = (l.getUTCFullYear() - h.getUTCFullYear()) * 12 + (l.getUTCMonth() - h.getUTCMonth());
    if (l.getUTCDate() < h.getUTCDate()) months -= 1;
    if (months < 0) months = 0;
    var anchor = addMonths(hireMs, months);
    var remDays = daysDiff(anchor, leaveMs); // anchor 다음 날부터 남은 일수
    return { days: days, fullMonths: months, remDays: remDays };
  }

  // ─────────────────────────── 세법 계산 ───────────────────────────
  function bracketFor(taxable) {
    var t = positive(taxable);
    for (var i = 0; i < BRACKETS.length; i++) {
      if (t <= BRACKETS[i].upTo) return BRACKETS[i];
    }
    return BRACKETS[BRACKETS.length - 1];
  }
  /** 기본세율에 따른 산출세액 */
  function incomeTax(taxable) {
    var t = positive(taxable);
    if (t <= 0) return 0;
    var b = bracketFor(t);
    return Math.max(0, rw(t * b.rate - b.deduction));
  }

  /** 근속연수공제 (2023년 이후) — 원 */
  function serviceYearDeduction(years) {
    var n = Math.max(0, Number(years) || 0);
    if (n <= 0) return 0;
    if (n <= 5) return rw(n * 1000000);
    if (n <= 10) return rw(5000000 + (n - 5) * 2000000);
    if (n <= 20) return rw(15000000 + (n - 10) * 2500000);
    return rw(40000000 + (n - 20) * 3000000);
  }

  /** 환산급여공제 (2023년 이후) — 원 */
  function convertedSalaryDeduction(converted) {
    var c = positive(converted);
    if (c <= 0) return 0;
    if (c <= 8000000) return c;
    if (c <= 70000000) return rw(8000000 + (c - 8000000) * 0.60);
    if (c <= 100000000) return rw(45200000 + (c - 70000000) * 0.55);
    if (c <= 300000000) return rw(61700000 + (c - 100000000) * 0.45);
    return rw(151700000 + (c - 300000000) * 0.35);
  }

  /** 세법상 근속연수 — 1개월 미만 일수는 1개월, 1년 미만 월수는 1년 */
  function taxServiceYears(span) {
    var months = span.fullMonths + (span.remDays > 0 ? 1 : 0);
    if (months <= 0) months = 1;
    return Math.max(1, Math.ceil(months / 12));
  }

  /**
   * 퇴직소득세 (2023년 이후 퇴직자)
   * @param {number} retirementIncome 과세대상 퇴직소득금액(퇴직금)
   * @param {number} years 세법상 근속연수
   */
  function severanceTax(retirementIncome, years) {
    var income = positive(retirementIncome);
    var y = Math.max(1, Math.floor(Number(years) || 1));
    if (income <= 0) {
      return {
        serviceYears: y, retirementIncome: 0, serviceDeduction: 0, convertedSalary: 0,
        convertedDeduction: 0, taxBase: 0, convertedTax: 0, tax: 0, localTax: 0, totalTax: 0
      };
    }
    var sDed = Math.min(income, serviceYearDeduction(y));
    var afterSDed = Math.max(0, income - sDed);
    var converted = rw(afterSDed * 12 / y);
    var cDed = Math.min(converted, convertedSalaryDeduction(converted));
    var taxBase = Math.max(0, converted - cDed);
    var convertedTax = incomeTax(taxBase);
    var tax = rw(convertedTax * y / 12);
    var localTax = Math.floor(tax * 0.1);
    return {
      serviceYears: y,
      retirementIncome: income,
      serviceDeduction: sDed,
      convertedSalary: converted,
      convertedDeduction: cDed,
      taxBase: taxBase,
      convertedTax: convertedTax,
      tax: tax,
      localTax: localTax,
      totalTax: tax + localTax
    };
  }

  // ─────────────────────────── 정규화 ───────────────────────────
  function normalizeInput(raw) {
    raw = raw || {};
    var hireMs = parseDate(raw.hireDate);
    var leaveMs = parseDate(raw.leaveDate);
    var salary = clamp(rw(positive(raw.monthlySalary)), 0, CONSTANTS.salaryMax);
    var bonus = clamp(rw(positive(raw.annualBonus)), 0, CONSTANTS.bonusMax);
    var leave = Math.floor(Number(raw.unusedLeave) || 0);
    leave = clamp(leave, 0, CONSTANTS.leaveMax);
    return {
      hireDate: hireMs == null ? null : formatDate(hireMs),
      leaveDate: leaveMs == null ? null : formatDate(leaveMs),
      monthlySalary: salary,
      annualBonus: bonus,
      unusedLeave: leave,
      _hireMs: hireMs,
      _leaveMs: leaveMs
    };
  }

  // ─────────────────────────── 핵심 계산 ───────────────────────────
  function core(inp) {
    var hireMs = inp._hireMs, leaveMs = inp._leaveMs;
    if (hireMs == null || leaveMs == null || leaveMs < hireMs) {
      throw new Error('INVALID_DATES');
    }
    var span = serviceSpan(hireMs, leaveMs);
    var serviceDays = span.days;
    var eligible = serviceDays >= CONSTANTS.minServiceDays;
    var taxYears = taxServiceYears(span);

    // 평균임금 산정기간: 마지막 근무일(퇴사일)부터 거꾸로 3개월
    //   예) 마지막 근무일 8/31 → 6/1~8/31(92일), 7/15 → 4/16~7/15(91일)
    var periodEnd = leaveMs;
    var periodStart = addMonths(periodEnd, -3) + DAY;
    var periodDays = daysDiff(periodStart, periodEnd) + 1;

    var monthlySalary = inp.monthlySalary;
    var bonusShare = rw(inp.annualBonus * CONSTANTS.bonusIncludeMonths / 12);
    var wage3m = monthlySalary * 3 + bonusShare;
    var dailyAvg = periodDays > 0 ? rw(wage3m / periodDays) : 0;
    var dailyOrdinary = rw(monthlySalary / CONSTANTS.monthlyHours * CONSTANTS.hoursPerDay);
    var usedOrdinary = dailyAvg < dailyOrdinary;
    var dailyWage = Math.max(dailyAvg, dailyOrdinary);

    var severanceGross = eligible ? rw(dailyWage * CONSTANTS.severanceDaysPerYear * serviceDays / 365) : 0;
    var leavePay = rw(dailyOrdinary * inp.unusedLeave);
    var tax = severanceTax(severanceGross, taxYears);
    var netSeverance = severanceGross - tax.totalTax;

    // IRP 이연 시뮬레이션 — 일시수령 세액 vs 연금 수령(감면율별)
    var r = CONSTANTS.irpReduction;
    var irp = {
      lumpSumTax: tax.totalTax,
      lumpSumNet: severanceGross - tax.totalTax,
      // 10년 이하 수령
      upTo10: { reduction: r.upTo10, tax: rw(tax.totalTax * (1 - r.upTo10)) },
      upTo20: { reduction: r.upTo20, tax: rw(tax.totalTax * (1 - r.upTo20)) },
      over20: { reduction: r.over20, tax: rw(tax.totalTax * (1 - r.over20)) }
    };
    irp.upTo10.saving = tax.totalTax - irp.upTo10.tax;
    irp.upTo20.saving = tax.totalTax - irp.upTo20.tax;
    irp.over20.saving = tax.totalTax - irp.over20.tax;
    irp.maxSaving = irp.upTo10.saving;
    irp.pensionNetUpTo10 = severanceGross - irp.upTo10.tax;

    // 퇴직금 중간정산 참고(1년 단위 법정 퇴직금 = 30일 × 1일 임금)
    var oneYearSeverance = rw(dailyWage * CONSTANTS.severanceDaysPerYear);

    return {
      input: inp,
      hireDate: inp.hireDate,
      leaveDate: inp.leaveDate,
      periodStart: formatDate(periodStart),
      periodEnd: formatDate(periodEnd),
      periodDays: periodDays,
      serviceDays: serviceDays,
      serviceFullMonths: span.fullMonths,
      serviceRemainDays: span.remDays,
      taxYears: taxYears,
      eligible: eligible,
      monthlySalary: monthlySalary,
      annualBonus: inp.annualBonus,
      bonusShare: bonusShare,
      wage3m: wage3m,
      dailyAvg: dailyAvg,
      dailyOrdinary: dailyOrdinary,
      dailyWage: dailyWage,
      usedOrdinary: usedOrdinary,
      oneYearSeverance: oneYearSeverance,
      severanceGross: severanceGross,
      leavePay: leavePay,
      unusedLeave: inp.unusedLeave,
      tax: tax,
      netSeverance: netSeverance,
      totalPackage: severanceGross + leavePay,
      netTotal: netSeverance + leavePay,
      irp: irp
    };
  }

  // ─────────────────────────── 체크·리포트 ───────────────────────────
  function buildChecks(inp, c) {
    var checks = [];
    if (!c.eligible) {
      checks.push({
        key: 'under1y',
        title: '근속 1년 미만 — 법정 퇴직금은 0원',
        body: '근로자퇴직급여 보장법상 법정 퇴직금은 1년 이상 계속근로한 경우에만 발생합니다. 다만 DC형(확정기여형) 퇴직연금에 가입돼 있다면 회사가 납입한 적립금과 운용수익은 받을 수 있으니 퇴직연금 적립 내역을 확인하세요.'
      });
    } else {
      checks.push({
        key: 'avgwage',
        title: '퇴직금은 퇴사 전 3개월 평균임금으로 정해집니다',
        body: '산정기간 ' + c.periodStart + ' ~ ' + c.periodEnd + ' (' + c.periodDays + '일)의 임금총액이 기준입니다. 이 기간의 급여·수당·상여 배분이 그대로 1일 평균임금(' + formatWon(rw(c.dailyAvg)) + ')에 반영됐습니다. 퇴사일을 정하기 전에 3개월 평균임금과 미사용 연차 정산 기준을 인사팀에 서면으로 확인해 두세요.'
      });
    }
    if (inp.unusedLeave > 0) {
      checks.push({
        key: 'leave',
        title: '미사용 연차 ' + inp.unusedLeave + '일 = ' + formatWon(c.leavePay),
        body: '연차수당은 통상임금(월 급여 ÷ 209 × 8 = ' + formatWon(rw(c.dailyOrdinary)) + ') 기준으로 계산했습니다. 회사가 연차 사용을 촉진했는지(연차사용촉진제도)에 따라 연차수당 지급 의무가 달라질 수 있으니, 남은 연차 일수와 소멸 시점을 퇴사 전에 확인하세요.'
      });
    } else {
      checks.push({
        key: 'leave0',
        title: '미사용 연차 0일 — 남은 연차부터 확인하세요',
        body: '연차수당은 통상임금 1일분(' + formatWon(rw(c.dailyOrdinary)) + ') × 미사용 일수입니다. 퇴사 전에 사용하지 못한 연차가 있는지 인사팀에 확인하고, 있다면 입력 화면의 미사용 연차 일수를 바꿔 다시 계산해 보세요.'
      });
    }
    return checks.slice(0, 2);
  }

  function calculate(raw) {
    var inp = normalizeInput(raw);
    var c = core(inp);
    c.checks = buildChecks(inp, c);
    return c;
  }

  return {
    YEAR: YEAR,
    constants: CONSTANTS,
    brackets: BRACKETS,
    calculate: calculate,
    normalizeInput: normalizeInput,
    parseDate: parseDate,
    formatDate: formatDate,
    addMonths: addMonths,
    serviceSpan: serviceSpan,
    serviceYearDeduction: serviceYearDeduction,
    convertedSalaryDeduction: convertedSalaryDeduction,
    taxServiceYears: taxServiceYears,
    severanceTax: severanceTax,
    incomeTax: incomeTax,
    formatWon: formatWon,
    formatMan: formatMan,
    toMan: toMan,
    comma: comma
  };
});
