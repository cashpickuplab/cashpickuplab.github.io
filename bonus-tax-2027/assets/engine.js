/*!
 * 월급줍줍 랩 — 2027 성과급 · 상여금 · 인센티브 실수령액 & 절세 계산기 (계산 엔진)
 * 100% 브라우저 내부 계산 · 서버 전송 없음 · 랜덤 0건(결정론적)
 *
 * 적용 기준(2027년 귀속 가정 · 2026년 귀속 현행 세법 유지 가정):
 *  - 소득세: 종합소득세 누진세율(소득세법 제55조) 8구간 · 지방소득세 10%
 *  - 근로소득공제(제47조, 한도 2,000만 원)
 *  - 기본공제 1인당 150만 원(제50조) · 연금보험료공제(근로자 국민연금)
 *  - 근로소득세액공제(제59조) · 자녀세액공제(제59조의2: 1명 25만 · 2명 55만 · 3명 이상 55만+1명당 40만)
 *  - 표준세액공제 7만 원
 *  - 4대보험: 국민연금 2027년 10%(근로자 5.0%) · 기준소득월액 상한 659만 원 / 하한 41만 원,
 *    건강보험 2026년 7.19%(근로자 3.595%) 잠정 · 장기요양 0.9448%/7.19% · 고용보험 0.9%
 *  - 비과세 식대 월 20만 원(연 240만 원) 반영 선택
 *  - 연금계좌 세액공제: 총급여 5,500만 원 이하 16.5% / 초과 13.2% · 납입한도 900만 원
 *  - 월세 세액공제: 총급여 8,000만 원 이하 · 연 월세 1,000만 원 한도 · 17%/15%
 *
 *  ※ 성과급은 월급과 같은 근로소득으로 합산 과세됩니다. 지급 때 회사가 근로소득 간이세액표로
 *    미리 원천징수하고(소득세법 제136조), 다음 해 2월 연말정산에서 확정 세액과 정산합니다(제137조).
 *  ※ 참고용 추정치이며 세무·노무 자문이 아닙니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BonusEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAN = 10000;
  var YEAR = 2027;

  var CONSTANTS = {
    year: YEAR,
    taxYear: 2026,
    man: MAN,
    pensionRate: 0.05,
    pensionCapMonthly: 6590000,
    pensionFloorMonthly: 410000,
    healthRate: 0.03595,
    healthWageCapMonthly: 127725731,
    healthMinMonthly: 10080,
    ltcRatio: 0.9448 / 7.19,
    employmentRate: 0.009,
    mealTaxFreeMonthly: 200000,
    mealTaxFreeAnnual: 2400000,
    basicDeductionPerPerson: 1500000,
    dependentsMin: 1,
    dependentsMax: 10,
    childrenMax: 5,
    standardTaxCredit: 70000,
    // 자녀세액공제 (소득세법 제59조의2 · 2026년 귀속 기준 유지)
    childCreditOne: 250000,
    childCreditTwo: 550000,
    childCreditFromThree: 400000,
    // 연금계좌 세액공제
    pensionCreditRateLow: 0.165,
    pensionCreditRateHigh: 0.132,
    pensionCreditSplitGross: 55000000,
    pensionCreditCap: 9000000,
    // 월세 세액공제
    rentCreditRateLow: 0.17,
    rentCreditRateHigh: 0.15,
    rentCreditSplitGross: 55000000,
    rentCreditCap: 10000000,
    rentGrossLimit: 80000000,
    // 입력 범위
    salaryMin: 12000000,
    salaryMax: 500000000,
    bonusMax: 300000000
  };

  // 2026년 귀속 종합소득세 누진세율 (소득세법 제55조)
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

  // 총급여 구간 경계 — 성과급 때문에 넘으면 공제가 달라지는 선
  var THRESHOLDS = [
    { limit: 33000000, label: '근로소득세액공제 한도 74만 → 66만 원' },
    { limit: 55000000, label: '연금계좌 세액공제율 16.5% → 13.2% · 월세 세액공제율 17% → 15%' },
    { limit: 70000000, label: '근로소득세액공제 한도 66만 → 50만 원 · 신용카드 소득공제 기본한도 300만 → 250만 원' },
    { limit: 80000000, label: '월세 세액공제 대상(총급여 8,000만 원 이하)에서 제외' },
    { limit: 120000000, label: '근로소득세액공제 한도 50만 → 30만 원' }
  ];

  // ─────────────────────────── 수치 유틸 ───────────────────────────
  function positive(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return 0;
    return n;
  }
  function rw(x) { return Math.floor(x + 0.5); }
  function floor10(x) { return Math.floor((x + 1e-4) / 10) * 10; }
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

  // ─────────────────────────── 세법 계산 ───────────────────────────
  /** 근로소득공제 (소득세법 제47조) — 한도 2,000만 원 */
  function earnedIncomeDeduction(gross) {
    var g = positive(gross), v;
    if (g <= 5000000) v = g * 0.70;
    else if (g <= 15000000) v = 3500000 + (g - 5000000) * 0.40;
    else if (g <= 45000000) v = 7500000 + (g - 15000000) * 0.15;
    else if (g <= 100000000) v = 12000000 + (g - 45000000) * 0.05;
    else v = 14750000 + (g - 100000000) * 0.02;
    return rw(Math.min(20000000, v));
  }

  function bracketFor(taxable) {
    var t = positive(taxable);
    for (var i = 0; i < BRACKETS.length; i++) {
      if (t <= BRACKETS[i].upTo) return BRACKETS[i];
    }
    return BRACKETS[BRACKETS.length - 1];
  }

  /** 산출세액 */
  function incomeTax(taxable) {
    var t = positive(taxable);
    if (t <= 0) return 0;
    var b = bracketFor(t);
    return Math.max(0, rw(t * b.rate - b.deduction));
  }

  /** 근로소득세액공제 (산출세액 130만 이하 55% · 초과 71.5만+30%, 총급여별 한도) */
  function earnedIncomeTaxCredit(outputTax, gross) {
    var o = positive(outputTax);
    if (o <= 0) return 0;
    var c = o <= 1300000 ? o * 0.55 : 715000 + (o - 1300000) * 0.30;
    var g = positive(gross);
    var limit = g <= 33000000 ? 740000 : g <= 70000000 ? 660000 : g <= 120000000 ? 500000 : 300000;
    return Math.floor(Math.min(c, limit));
  }

  /** 자녀세액공제 — 1명 25만 · 2명 55만 · 3명 이상 55만 + 2명 초과 1명당 40만 */
  function childTaxCredit(children) {
    var n = Math.max(0, Math.floor(Number(children) || 0));
    if (n <= 0) return 0;
    if (n === 1) return CONSTANTS.childCreditOne;
    if (n === 2) return CONSTANTS.childCreditTwo;
    return CONSTANTS.childCreditTwo + (n - 2) * CONSTANTS.childCreditFromThree;
  }

  // ─────────────────────────── 4대보험 ───────────────────────────
  /** 월 보수(과세대상) 기준 4대보험 근로자 부담 (월) */
  function monthlyInsurance(monthlyTaxable) {
    var m = positive(monthlyTaxable);
    if (m <= 0) return { pension: 0, health: 0, ltc: 0, employment: 0, total: 0 };
    var pBase = clamp(m, CONSTANTS.pensionFloorMonthly, CONSTANTS.pensionCapMonthly);
    var pension = floor10(pBase * CONSTANTS.pensionRate);
    var hBase = Math.min(m, CONSTANTS.healthWageCapMonthly);
    var health = Math.max(CONSTANTS.healthMinMonthly, floor10(hBase * CONSTANTS.healthRate));
    var ltc = floor10(health * CONSTANTS.ltcRatio);
    var employment = floor10(m * CONSTANTS.employmentRate);
    return { pension: pension, health: health, ltc: ltc, employment: employment, total: pension + health + ltc + employment };
  }

  // ─────────────────────────── 정규화 ───────────────────────────
  function normalizeInput(raw) {
    raw = raw || {};
    var salary = clamp(positive(raw.salary), 0, CONSTANTS.salaryMax);
    var bonus = clamp(positive(raw.bonus), 0, CONSTANTS.bonusMax);
    var dependents = Math.floor(Number(raw.dependents) || 1);
    dependents = clamp(dependents, CONSTANTS.dependentsMin, CONSTANTS.dependentsMax);
    var children = Math.floor(Number(raw.children) || 0);
    children = clamp(children, 0, CONSTANTS.childrenMax);
    return {
      salary: rw(salary),
      bonus: rw(bonus),
      dependents: dependents,
      children: children,
      meal: raw.meal !== false
    };
  }

  /** 총급여(비과세 식대 제외) → 연간 세금·4대보험 계산 */
  function computeTax(taxableSalary, dependents, children) {
    var gross = positive(taxableSalary);
    var earnedDed = earnedIncomeDeduction(gross);
    var earnedIncome = Math.max(0, gross - earnedDed);
    var insM = monthlyInsurance(gross / 12);
    var ins = {
      pension: insM.pension * 12,
      health: insM.health * 12,
      ltc: insM.ltc * 12,
      employment: insM.employment * 12,
      total: insM.total * 12,
      monthly: insM
    };
    var pensionDed = ins.pension; // 연금보험료공제 = 근로자 국민연금 기여분
    var basicDed = dependents * CONSTANTS.basicDeductionPerPerson;
    var taxBase = Math.max(0, earnedIncome - pensionDed - basicDed);
    var outTax = incomeTax(taxBase);
    var earnedCr = Math.min(earnedIncomeTaxCredit(outTax, gross), outTax);
    var childCr = childTaxCredit(children);
    var stdCr = CONSTANTS.standardTaxCredit;
    var determined = Math.max(0, outTax - earnedCr - childCr - stdCr);
    var local = Math.floor(determined * 0.1);
    var bracket = bracketFor(taxBase);
    return {
      taxableSalary: gross,
      earnedDed: earnedDed,
      earnedIncome: earnedIncome,
      ins: ins,
      pensionDed: pensionDed,
      basicDed: basicDed,
      taxBase: taxBase,
      bracketRate: bracket.rate,
      bracketDeduction: bracket.deduction,
      outTax: outTax,
      earnedCr: earnedCr,
      childCr: childCr,
      stdCr: stdCr,
      determined: determined,
      local: local,
      totalTax: determined + local
    };
  }

  function deltaOf(base, withB, bonus) {
    var d = {
      incomeTax: withB.determined - base.determined,
      localTax: withB.local - base.local,
      tax: withB.totalTax - base.totalTax,
      pension: withB.ins.pension - base.ins.pension,
      health: withB.ins.health - base.ins.health,
      ltc: withB.ins.ltc - base.ins.ltc,
      employment: withB.ins.employment - base.ins.employment,
      insurance: withB.ins.total - base.ins.total
    };
    d.burden = d.tax + d.insurance;
    d.net = bonus - d.burden;
    d.effectiveRate = bonus > 0 ? d.burden / bonus : 0;
    d.taxRate = bonus > 0 ? d.tax / bonus : 0;
    d.insuranceRate = bonus > 0 ? d.insurance / bonus : 0;
    return d;
  }

  /** 소득 구간 한계세액공제율 안내 */
  function thresholdInfo(baseGross, withGross) {
    return THRESHOLDS.map(function (t) {
      var crossed = baseGross <= t.limit && withGross > t.limit;
      var already = baseGross > t.limit;
      return {
        limit: t.limit,
        label: t.label,
        crossed: crossed,
        already: already,
        gap: Math.max(0, t.limit - baseGross)
      };
    });
  }

  /** 연금계좌(연금저축·IRP) 세액공제 */
  function pensionCredit(totalSalary, contribution) {
    var gross = positive(totalSalary);
    var rate = gross <= CONSTANTS.pensionCreditSplitGross ? CONSTANTS.pensionCreditRateLow : CONSTANTS.pensionCreditRateHigh;
    var applied = Math.min(positive(contribution), CONSTANTS.pensionCreditCap);
    var credit = Math.round(applied * rate);
    return { rate: rate, cap: CONSTANTS.pensionCreditCap, applied: applied, credit: credit, remainingCap: Math.max(0, CONSTANTS.pensionCreditCap - applied) };
  }

  /** 월세 세액공제 (월세액 연 1,000만 원 한도 가정) */
  function rentCredit(totalSalary, annualRent) {
    var gross = positive(totalSalary);
    var eligible = gross > 0 && gross <= CONSTANTS.rentGrossLimit;
    var rate = gross <= CONSTANTS.rentCreditSplitGross ? CONSTANTS.rentCreditRateLow : CONSTANTS.rentCreditRateHigh;
    var applied = eligible ? Math.min(positive(annualRent) || CONSTANTS.rentCreditCap, CONSTANTS.rentCreditCap) : 0;
    return { eligible: eligible, rate: rate, cap: CONSTANTS.rentCreditCap, applied: applied, credit: Math.round(applied * rate) };
  }

  // ─────────────────────────── 핵심 계산 ───────────────────────────
  function calculate(raw) {
    var inp = normalizeInput(raw);
    var mealFree = inp.meal ? Math.min(CONSTANTS.mealTaxFreeAnnual, inp.salary) : 0;
    var baseGross = Math.max(0, inp.salary - mealFree);
    var totalSalary = inp.salary + inp.bonus;
    var withGross = Math.max(0, totalSalary - mealFree);

    var base = computeTax(baseGross, inp.dependents, inp.children);
    var withB = computeTax(withGross, inp.dependents, inp.children);
    var delta = deltaOf(base, withB, inp.bonus);

    // 성과급 배수 시나리오 (0.5 · 1 · 1.5 · 2 · 3배)
    var scenarioMult = [0.5, 1, 1.5, 2, 3];
    var scenarios = scenarioMult.map(function (m) {
      var b = Math.round(inp.bonus * m);
      var w = computeTax(Math.max(0, inp.salary + b - mealFree), inp.dependents, inp.children);
      var d = deltaOf(base, w, b);
      return { mult: m, bonus: b, tax: d.tax, insurance: d.insurance, burden: d.burden, net: d.net, effectiveRate: d.effectiveRate };
    });

    // 성과급 증액 시 실수령 (지금 성과급에서 더 받으면)
    var additions = [1000000, 3000000, 5000000, 10000000];
    var raiseTable = additions.map(function (add) {
      var w = computeTax(Math.max(0, inp.salary + inp.bonus + add - mealFree), inp.dependents, inp.children);
      var d = deltaOf(withB, w, add);
      return { add: add, tax: d.tax, insurance: d.insurance, burden: d.burden, net: d.net, effectiveRate: d.effectiveRate };
    });

    // 총급여 구간 경계
    var thresholds = thresholdInfo(baseGross, withGross);
    var crossed = thresholds.filter(function (t) { return t.crossed; });

    // 절세 시뮬레이션 — 연금계좌
    var pensionTable = [3000000, 6000000, 9000000].map(function (c) {
      var pc = pensionCredit(withGross, c);
      var effective = Math.min(pc.credit, withB.determined);
      return { contribution: c, rate: pc.rate, credit: pc.credit, effective: effective, afterTax: withB.determined - effective };
    });
    var pensionMax = pensionCredit(withGross, CONSTANTS.pensionCreditCap);
    var rent = rentCredit(withGross);

    // 지급 때 원천징수 안내용 금액 (지급대상기간 12개월 가정)
    var monthlyAvg = Math.round(baseGross / 12);
    var bonusMonthly = Math.round(inp.bonus / 12);
    var monthlyWithBonus = monthlyAvg + bonusMonthly;

    return {
      input: inp,
      mealFree: mealFree,
      baseGross: baseGross,
      totalSalary: totalSalary,
      withGross: withGross,
      base: base,
      withBonus: withB,
      delta: delta,
      scenarios: scenarios,
      raiseTable: raiseTable,
      thresholds: thresholds,
      crossed: crossed,
      pensionMax: pensionMax,
      pensionTable: pensionTable,
      rent: rent,
      withholding: {
        months: 12,
        monthlyAvg: monthlyAvg,
        bonusMonthly: bonusMonthly,
        monthlyWithBonus: monthlyWithBonus
      },
      // 별칭
      netBonus: delta.net,
      effectiveRate: delta.effectiveRate
    };
  }

  return {
    YEAR: YEAR,
    constants: CONSTANTS,
    brackets: BRACKETS,
    thresholdsList: THRESHOLDS,
    calculate: calculate,
    normalizeInput: normalizeInput,
    computeTax: computeTax,
    earnedIncomeDeduction: earnedIncomeDeduction,
    incomeTax: incomeTax,
    earnedIncomeTaxCredit: earnedIncomeTaxCredit,
    childTaxCredit: childTaxCredit,
    monthlyInsurance: monthlyInsurance,
    pensionCredit: pensionCredit,
    rentCredit: rentCredit,
    formatWon: formatWon,
    formatMan: formatMan,
    toMan: toMan,
    comma: comma
  };
});
