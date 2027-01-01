/*!
 * 월급줍줍 랩 — 2027 연봉 실수령액 · N잡 세금 · 건보료 1분 시뮬레이터 (계산 엔진)
 * 100% 브라우저 내부 계산 · 서버 전송 없음 · 랜덤 0건(결정론적)
 *
 * 적용 기준(2027년 1월 가정):
 *  - 소득세: 2026년 귀속 종합소득세 누진세율(소득세법 제55조), 근로소득공제·기본공제·연금보험료공제·근로소득세액공제·자녀세액공제·표준세액공제
 *  - 국민연금: 2027년 10% (근로자 5.0%) · 기준소득월액 상한 659만 원 / 하한 41만 원 (2026.7~2027.6 고시)
 *  - 건강보험: 2026년 7.19%(근로자 3.595%) 잠정 적용 · 장기요양 0.9448%/7.19% · 고용보험 0.9%
 *  - 비과세 식대: 월 20만 원(연 240만 원) 한도 반영 선택
 *  - N잡: 사업소득(프리랜서 등) 필요경비 60% 가정·원천징수 3.3% / 기타소득 필요경비 60%·원천징수 8.8%
 *  - 직장가입자 보수 외 소득 연 2,000만 원 초과 시 건강보험료 추가 부과(소득평가율 100%)
 *  ※ 실제 급여명세서·국세청·공단 고지액과 차이가 있을 수 있는 참고용 추정치입니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SalaryEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAN = 10000;
  var YEAR = 2027;

  var CONSTANTS = {
    year: YEAR,
    taxYear: 2026,
    man: MAN,
    // 2027년 국민연금 (총 10% → 근로자 5.0%)
    pensionRate: 0.05,
    pensionCapMonthly: 6590000,
    pensionFloorMonthly: 410000,
    // 2026년 건강보험 요율 (2027년 고시 전 · 잠정 적용)
    healthRate: 0.03595,
    healthWageCapMonthly: 127725731,
    healthMinMonthly: 10080,
    ltcRate: 0.9448,
    ltcRatio: 0.9448 / 7.19,
    employmentRate: 0.009,
    // 비과세 식대 (월 20만 원)
    mealTaxFreeMonthly: 200000,
    mealTaxFreeAnnual: 2400000,
    // 인적공제
    basicDeductionPerPerson: 1500000,
    dependentsMin: 1,
    dependentsMax: 10,
    childrenMax: 5,
    // 세액공제
    standardTaxCredit: 70000,
    childCreditOne: 250000,
    childCreditTwo: 550000,
    childCreditThreePlusPerChild: 400000,
    // N잡
    sideExpenseRate: 0.60,
    businessWithholdingRate: 0.033,
    otherWithholdingRate: 0.088,
    healthSideThreshold: 20000000,
    sideGrossMax: 300000000,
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
    // 연봉 범위
    salaryMin: 12000000,
    salaryMax: 500000000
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
  /** 원 → "1,234,567원" */
  function formatWon(v) { return comma(v) + '원'; }
  /** 원 → "1,234만 원" (반올림) */
  function formatMan(v, unit) {
    var m = Math.round((Number(v) || 0) / MAN);
    return comma(m) + (unit === false ? '' : '만 원');
  }
  /** 원 → "만원 단위 반올림 숫자" */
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

  /** 자녀세액공제 — 2026년 귀속 개정: 1명 25만 · 2명 55만 · 3명 이상 55만 + 1명당 40만 */
  function childTaxCredit(children) {
    var n = Math.max(0, Math.floor(Number(children) || 0));
    if (n <= 0) return 0;
    if (n === 1) return CONSTANTS.childCreditOne;
    if (n === 2) return CONSTANTS.childCreditTwo;
    return CONSTANTS.childCreditTwo + (n - 2) * CONSTANTS.childCreditThreePlusPerChild;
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

  /** 직장가입자 보수 외 소득(연 2,000만 원 초과분) 건강보험료 추가 (월) */
  function sideHealthPremium(sideNet) {
    var excess = Math.max(0, positive(sideNet) - CONSTANTS.healthSideThreshold);
    if (excess <= 0) return { excess: 0, monthlyHealth: 0, monthlyLtc: 0, monthly: 0, annual: 0 };
    var base = excess / 12;
    var h = floor10(base * 0.0719);
    var ltc = floor10(h * CONSTANTS.ltcRatio);
    return { excess: excess, monthlyHealth: h, monthlyLtc: ltc, monthly: h + ltc, annual: (h + ltc) * 12 };
  }

  // ─────────────────────────── 정규화 ───────────────────────────
  function normalizeInput(raw) {
    raw = raw || {};
    var salary = clamp(positive(raw.salary), 0, CONSTANTS.salaryMax);
    var dependents = Math.floor(Number(raw.dependents) || 1);
    dependents = clamp(dependents, CONSTANTS.dependentsMin, CONSTANTS.dependentsMax);
    var children = Math.floor(Number(raw.children) || 0);
    children = clamp(children, 0, CONSTANTS.childrenMax);
    var sideType = raw.sideType === 'business' || raw.sideType === 'other' ? raw.sideType : 'none';
    var sideIncome = clamp(positive(raw.sideIncome), 0, CONSTANTS.sideGrossMax);
    if (sideType === 'none') sideIncome = 0;
    if (sideIncome === 0) sideType = 'none';
    return {
      salary: rw(salary),
      meal: raw.meal !== false,
      dependents: dependents,
      children: children,
      sideType: sideType,
      sideIncome: rw(sideIncome)
    };
  }

  // ─────────────────────────── 핵심 계산 ───────────────────────────
  function core(inp) {
    var salary = inp.salary;
    var mealFree = inp.meal ? Math.min(CONSTANTS.mealTaxFreeAnnual, salary) : 0;
    var taxableSalary = Math.max(0, salary - mealFree);
    var earnedDed = earnedIncomeDeduction(taxableSalary);
    var earnedIncome = Math.max(0, taxableSalary - earnedDed);

    var insM = monthlyInsurance(taxableSalary / 12);
    var ins = {
      pension: insM.pension * 12,
      health: insM.health * 12,
      ltc: insM.ltc * 12,
      employment: insM.employment * 12,
      total: insM.total * 12,
      monthly: insM
    };
    var pensionDed = ins.pension; // 연금보험료공제 = 근로자 국민연금 기여분
    var basicDed = inp.dependents * CONSTANTS.basicDeductionPerPerson;

    // ── 근로소득만 기준(직장 급여 실수령)
    var taxBaseSalary = Math.max(0, earnedIncome - pensionDed - basicDed);
    var outSalary = incomeTax(taxBaseSalary);
    var earnedCrSalary = Math.min(earnedIncomeTaxCredit(outSalary, taxableSalary), outSalary);
    var childCr = childTaxCredit(inp.children);
    var stdCr = CONSTANTS.standardTaxCredit;
    var determinedSalary = Math.max(0, outSalary - earnedCrSalary - childCr - stdCr);
    var localSalary = Math.floor(determinedSalary * 0.1);
    var salaryTax = determinedSalary + localSalary;
    var salaryNet = salary - salaryTax - ins.total;
    var salaryNetMonthly = salaryNet / 12;
    var effectiveRate = salary > 0 ? (salary - salaryNet) / salary : 0;

    // ── N잡 합산
    var sideGross = inp.sideType === 'none' ? 0 : inp.sideIncome;
    var sideExpense = rw(sideGross * CONSTANTS.sideExpenseRate);
    var sideNet = sideGross - sideExpense;
    var withheldSide = inp.sideType === 'business' ? rw(sideGross * CONSTANTS.businessWithholdingRate)
      : inp.sideType === 'other' ? rw(sideGross * CONSTANTS.otherWithholdingRate) : 0;
    var sideHealth = sideHealthPremium(sideNet);

    var combinedIncome = earnedIncome + sideNet;
    var taxBaseTotal = Math.max(0, combinedIncome - pensionDed - basicDed);
    var outTotal = incomeTax(taxBaseTotal);
    var share = combinedIncome > 0 ? earnedIncome / combinedIncome : 1;
    var earnedCrTotal = Math.min(earnedIncomeTaxCredit(outTotal * share, taxableSalary), outTotal);
    var determinedTotal = Math.max(0, outTotal - earnedCrTotal - childCr - stdCr);
    var localTotal = Math.floor(determinedTotal * 0.1);
    var finalTaxTotal = determinedTotal + localTotal; // 직장+N잡 최종 소득세(지방세 포함)
    var prepaidTotal = salaryTax + withheldSide;       // 직장 기납부 + N잡 원천징수
    var sideAdditionalTax = finalTaxTotal - prepaidTotal; // +면 5월 추가납부, -면 환급

    var sideFinalTax = withheldSide + sideAdditionalTax; // N잡 소득분 최종 세부담(지방세 포함)
    var sideTotalCost = sideAdditionalTax + sideHealth.annual; // 5월에 추가로 나가는 돈(환급이면 음수)
    var combinedNet = salaryNet + sideGross - withheldSide - sideAdditionalTax - sideHealth.annual;
    var combinedNetMonthly = combinedNet / 12;

    return {
      input: inp,
      mealFree: mealFree,
      taxableSalary: taxableSalary,
      earnedDed: earnedDed,
      earnedIncome: earnedIncome,
      ins: ins,
      pensionDed: pensionDed,
      basicDed: basicDed,
      taxBaseSalary: taxBaseSalary,
      outSalary: outSalary,
      earnedCrSalary: earnedCrSalary,
      childCr: childCr,
      stdCr: stdCr,
      determinedSalary: determinedSalary,
      localSalary: localSalary,
      salaryTax: salaryTax,
      salaryNet: salaryNet,
      salaryNetMonthly: salaryNetMonthly,
      effectiveRate: effectiveRate,
      // N잡
      sideGross: sideGross,
      sideExpense: sideExpense,
      sideNet: sideNet,
      withheldSide: withheldSide,
      sideHealth: sideHealth,
      combinedIncome: combinedIncome,
      taxBaseTotal: taxBaseTotal,
      outTotal: outTotal,
      earnedCrTotal: earnedCrTotal,
      determinedTotal: determinedTotal,
      localTotal: localTotal,
      finalTaxTotal: finalTaxTotal,
      prepaidTotal: prepaidTotal,
      sideAdditionalTax: sideAdditionalTax,
      sideFinalTax: sideFinalTax,
      sideTotalCost: sideTotalCost,
      combinedNet: combinedNet,
      combinedNetMonthly: combinedNetMonthly
    };
  }

  // ─────────────────────────── 역산 ───────────────────────────
  /** 목표 월 실수령액(원)을 받으려면 필요한 세전 연봉(원) */
  function reverseSalary(targetMonthlyNet, opts) {
    opts = opts || {};
    var target = positive(targetMonthlyNet);
    if (target <= 0) return 0;
    var lo = CONSTANTS.salaryMin, hi = CONSTANTS.salaryMax;
    for (var i = 0; i < 60; i++) {
      var mid = Math.floor((lo + hi) / 2 / 10000) * 10000;
      var base = normalizeInput({
        salary: mid, meal: opts.meal !== false, dependents: opts.dependents || 1,
        children: opts.children || 0, sideType: 'none', sideIncome: 0
      });
      var net = core(base).salaryNetMonthly;
      if (net >= target) hi = mid; else lo = mid + 10000;
      if (hi - lo <= 10000) break;
    }
    return Math.round(hi / 10000) * 10000;
  }

  /** 연봉 인상률 시나리오 */
  function raiseScenarios(inp, rates) {
    var base = core(inp);
    return (rates || [0.03, 0.05, 0.07, 0.10]).map(function (r) {
      var ni = normalizeInput(Object.assign({}, inp, { salary: Math.round(inp.salary * (1 + r) / 10000) * 10000 }));
      var n = core(ni);
      return {
        rate: r,
        newSalary: ni.salary,
        newMonthlyNet: n.salaryNetMonthly,
        monthlyDelta: n.salaryNetMonthly - base.salaryNetMonthly,
        annualDelta: n.salaryNet - base.salaryNet
      };
    });
  }

  // ─────────────────────────── 리포트 데이터 ───────────────────────────
  function buildReport(inp, c) {
    var mGross = inp.salary / 12;
    var mNet = c.salaryNetMonthly;

    // 1) 월별 실수령 캘린더 (매월 동일 가정 · 누적)
    var calendar = [];
    var cum = 0;
    for (var m = 1; m <= 12; m++) {
      cum += mNet;
      calendar.push({ month: m, gross: mGross, net: mNet, cumulative: cum });
    }

    // 성과급·상여 100만 원 세후 추정 (한계세율)
    var bonus = 1000000;
    var outBonus = incomeTax(c.taxBaseSalary + bonus);
    var marginalIncomeTax = Math.max(0, outBonus - c.outSalary);
    var marginalRate = bonus > 0 ? (marginalIncomeTax * 1.1) / bonus : 0;
    var bonusNet = Math.round(bonus * (1 - marginalRate));

    // 2) 2027 연봉협상 카드
    var targets = [2500000, 3000000, 3500000, 4000000, 4500000, 5000000, 6000000];
    var reverseTable = targets.map(function (t) {
      var need = reverseSalary(t, { meal: inp.meal, dependents: inp.dependents, children: inp.children });
      return { targetMonthlyNet: t, requiredSalary: need, gapFromNow: need - inp.salary };
    });
    var raise = raiseScenarios(inp, [0.03, 0.05, 0.07, 0.10]);

    // 퇴직금·연차수당 참고
    var monthlyWage = inp.salary / 12;
    var severance = [1, 3, 5, 10].map(function (y) {
      return { years: y, amount: Math.round(monthlyWage * y) };
    });
    var dailyOrdinary = (monthlyWage / 209) * 8;
    var leavePay5 = Math.round(dailyOrdinary * 5);

    // 3) N잡 세금
    var side = {
      exists: inp.sideType !== 'none' && inp.sideIncome > 0,
      typeLabel: inp.sideType === 'business' ? '사업소득 (프리랜서·스마트스토어 등)' : inp.sideType === 'other' ? '기타소득 (강의·원고 등)' : '없음',
      gross: c.sideGross,
      expense: c.sideExpense,
      net: c.sideNet,
      withheld: c.withheldSide,
      withheldRate: c.sideGross > 0 ? c.withheldSide / c.sideGross : 0,
      additionalTax: c.sideAdditionalTax,
      finalTax: c.sideFinalTax,
      effectiveRate: c.sideGross > 0 ? (c.withheldSide + c.sideAdditionalTax) / c.sideGross : 0,
      health: c.sideHealth,
      threshold: CONSTANTS.healthSideThreshold,
      thresholdUse: c.sideNet / CONSTANTS.healthSideThreshold,
      thresholdLeft: Math.max(0, CONSTANTS.healthSideThreshold - c.sideNet),
      // 유형 비교(같은 수입 기준)
      compare: inp.sideIncome > 0 ? {
        businessWithholding: rw(inp.sideIncome * CONSTANTS.businessWithholdingRate),
        otherWithholding: rw(inp.sideIncome * CONSTANTS.otherWithholdingRate)
      } : { businessWithholding: 0, otherWithholding: 0 },
      tips: [
        '프리랜서 사업소득은 5월 확정신고 때 실제 필요경비(장비·소프트웨어·교통비 등)를 적격증빙으로 챙기면 소득금액이 줄어듭니다. 이 시뮬레이터는 필요경비 60%를 가정했습니다.',
        '원천징수 3.3%는 "미리 낸 세금"이라 5월에 더 낼 수도, 돌려받을 수도 있습니다. 원천징수율이 낮아질수록 5월 추가납부 가능성이 커집니다.',
        '노란우산공제(소기업·소상공인 공제)는 사업소득 규모에 따라 연 최대 300~500만 원 소득공제가 가능합니다(가입 가능 요건 별도).',
        '직장가입자는 N잡 소득금액이 연 2,000만 원을 넘으면 초과분에 대해 건강보험료가 매달 추가로 부과됩니다. 연말 전에 미리 확인해 두세요.'
      ]
    };

    // 4) 절세 체크리스트
    var pensionRate = c.taxableSalary <= CONSTANTS.pensionCreditSplitGross ? CONSTANTS.pensionCreditRateLow : CONSTANTS.pensionCreditRateHigh;
    var pensionFullCredit = Math.round(CONSTANTS.pensionCreditCap * pensionRate);
    var rentRate = c.taxableSalary <= CONSTANTS.rentCreditSplitGross ? CONSTANTS.rentCreditRateLow : CONSTANTS.rentCreditRateHigh;
    var rentEligible = inp.salary <= CONSTANTS.rentGrossLimit;
    var rentMaxCredit = rentEligible ? Math.round(CONSTANTS.rentCreditCap * rentRate) : 0;
    var saving = {
      pensionRate: pensionRate,
      pensionCap: CONSTANTS.pensionCreditCap,
      pensionCredit: pensionFullCredit,
      pensionMonthly: Math.round(CONSTANTS.pensionCreditCap / 12),
      rentEligible: rentEligible,
      rentRate: rentRate,
      rentCredit: rentMaxCredit,
      childCredit: c.childCr,
      stdCredit: c.stdCr,
      total: pensionFullCredit + rentMaxCredit + c.childCr + c.stdCr,
      items: [
        { key: 'pension', title: '연금저축 · IRP 세액공제', detail: '연 900만 원 납입 시 ' + comma(pensionFullCredit) + '원 세액공제 (총급여 5,500만 원 이하 16.5% / 초과 13.2%)', amount: pensionFullCredit },
        { key: 'rent', title: '월세 세액공제', detail: rentEligible ? '무주택 세대주 · 총급여 8,000만 원 이하 · 연 월세 최대 1,000만 원 × ' + Math.round(rentRate * 100) + '% = ' + comma(rentMaxCredit) + '원' : '총급여 8,000만 원 초과로 월세 세액공제 대상이 아닙니다', amount: rentMaxCredit },
        { key: 'child', title: '자녀세액공제', detail: inp.children > 0 ? '자녀 ' + inp.children + '명 기준 ' + comma(c.childCr) + '원 (이미 세액에 반영됨)' : '자녀가 있으면 1명 25만 원부터 세액공제', amount: c.childCr },
        { key: 'medical', title: '의료비 · 기부금 · 보장성보험', detail: '총급여 3% 초과 의료비 15% · 기부금 15% · 보장성보험 연 100만 원 한도 12% 세액공제 — 홈택스 연말정산 미리보기에서 확인하세요', amount: 0 }
      ]
    };

    // 5) N잡 타임라인
    var timeline = [
      { when: '2027.01 ~ 12', title: '원천징수 3.3% 또는 8.8%로 미리 납부', body: '거래처가 사업소득 3.3%, 기타소득 8.8%를 원천징수해 국세청에 납부합니다. 이 금액은 5월에 정산됩니다.' },
      { when: '2027.05.01 ~ 05.31', title: '2026년 귀속 종합소득세 확정신고', body: '직장 근로소득과 N잡 소득을 합산해 신고합니다. 추가납부 대상이면 5월 31일까지 납부해야 합니다.' },
      { when: '2027.11', title: '건강보험 보수 외 소득 정산 안내', body: '공단이 전년도 보수 외 소득을 확인해 11월에 추가 보험료를 부과합니다. 소득금액 2,000만 원 초과분부터입니다.' },
      { when: '2028.05', title: '2027년 귀속 종합소득세 신고', body: '2027년에 번 N잡 소득은 2028년 5월에 신고합니다. 이 시뮬레이터의 5월 추가납부 예상액이 그 기준입니다.' }
    ];

    return {
      calendar: calendar,
      bonus: { gross: bonus, marginalRate: marginalRate, net: bonusNet },
      reverseTable: reverseTable,
      raise: raise,
      severance: severance,
      leavePay5: leavePay5,
      side: side,
      saving: saving,
      timeline: timeline
    };
  }

  // ─────────────────────────── 공개 API ───────────────────────────
  function calculate(raw) {
    var inp = normalizeInput(raw);
    var c = core(inp);
    c.report = buildReport(inp, c);
    return c;
  }

  /** 목표 월 실수령(만 원)을 위한 연봉 역산 */
  function requiredSalaryForMonthlyNet(monthlyNetMan, opts) {
    return reverseSalary(positive(monthlyNetMan) * MAN, opts);
  }

  /** 월 실수령 기준 연봉(원) → 월 실수령(원) */
  function monthlyNetOf(salary, opts) {
    opts = opts || {};
    return core(normalizeInput({
      salary: salary, meal: opts.meal !== false, dependents: opts.dependents || 1,
      children: opts.children || 0, sideType: 'none', sideIncome: 0
    })).salaryNetMonthly;
  }

  return {
    YEAR: YEAR,
    constants: CONSTANTS,
    brackets: BRACKETS,
    calculate: calculate,
    core: core,
    normalizeInput: normalizeInput,
    earnedIncomeDeduction: earnedIncomeDeduction,
    incomeTax: incomeTax,
    earnedIncomeTaxCredit: earnedIncomeTaxCredit,
    childTaxCredit: childTaxCredit,
    monthlyInsurance: monthlyInsurance,
    sideHealthPremium: sideHealthPremium,
    reverseSalary: reverseSalary,
    requiredSalaryForMonthlyNet: requiredSalaryForMonthlyNet,
    monthlyNetOf: monthlyNetOf,
    formatWon: formatWon,
    formatMan: formatMan,
    toMan: toMan,
    comma: comma
  };
});
