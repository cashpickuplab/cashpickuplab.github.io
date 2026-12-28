/*!
 * 월급줍줍 랩 — 2026년 귀속 연말정산·N잡러 1분 환급 진단 계산 엔진
 * 순수 JavaScript (외부 의존성 없음).
 * 브라우저에서는 window.TaxRefundEngine, CommonJS 환경에서는 module.exports 로 사용합니다.
 *
 * 단위: 엔진에 들어오고 나오는 모든 금액은 '원' 단위 숫자입니다. (화면 입력은 만 원 → ×10,000 변환)
 * 모든 계산은 원 단위 반올림(half-up)으로 통일합니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TaxRefundEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TAX_YEAR = 2026;
  var MAN = 10000;

  var CONSTANTS = {
    year: TAX_YEAR,
    // 2026년 근로자 4대보험 부담률 (국민연금 4.75% + 건강보험 3.595% + 장기요양 약 0.4724% + 고용보험 0.9%)
    socialInsuranceRate: 0.09717,
    basicDeductionPerPerson: 1500000,
    // 신용카드 등 소득공제
    cardThresholdRate: 0.25,
    cardRateCredit: 0.15,
    cardRateDebit: 0.30,
    cardCapLowGross: 3000000,   // 총급여 7,000만 원 이하
    cardCapHighGross: 2500000,  // 총급여 7,000만 원 초과
    cardCapSplitGross: 70000000,
    // 연금계좌 세액공제
    pensionRateLow: 0.165,      // 총급여 5,500만 원 이하
    pensionRateHigh: 0.132,     // 총급여 5,500만 원 초과
    pensionBaseCap: 9000000,
    pensionRateSplitGross: 55000000,
    // 월세 세액공제
    rentRateLow: 0.17,          // 총급여 5,500만 원 이하
    rentRateHigh: 0.15,
    rentBaseCap: 10000000,
    rentGrossLimit: 80000000,
    rentRateSplitGross: 55000000,
    // 추가 절세 진단
    cardSwitchRatio: 0.20,
    minMissedSaving: 10000,
    dependentsMin: 1,
    dependentsMax: 10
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

  function rw(x) {
    // 원 단위 반올림 (half-up)
    return Math.floor(x + 0.5);
  }

  function positive(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return 0;
    return n;
  }

  function toInt(v) {
    var n = Number(v);
    if (!isFinite(n)) return 0;
    return Math.floor(n);
  }

  // ---------------------------------------------------------------------
  // 개별 세법 계산 함수
  // ---------------------------------------------------------------------

  /** 근로소득공제 (소득세법 제47조) — 한도 2,000만 원 */
  function earnedIncomeDeduction(gross) {
    var g = positive(gross);
    var v;
    if (g <= 5000000) v = g * 0.70;
    else if (g <= 15000000) v = 3500000 + (g - 5000000) * 0.40;
    else if (g <= 45000000) v = 7500000 + (g - 15000000) * 0.15;
    else if (g <= 100000000) v = 12000000 + (g - 45000000) * 0.05;
    else v = 14750000 + (g - 100000000) * 0.02;
    return rw(Math.min(20000000, v));
  }

  /** 4대보험 근사 소득공제 (근로자 부담분, 2026년 요율 9.717%) */
  function socialInsuranceDeduction(gross) {
    return rw(positive(gross) * CONSTANTS.socialInsuranceRate);
  }

  /** 기본 인적공제 — 부양가족(본인 포함) 1인당 150만 원 */
  function basicPersonalDeduction(dependents) {
    return dependents * CONSTANTS.basicDeductionPerPerson;
  }

  /**
   * 신용카드 등 사용액 소득공제 (조세특례제한법 제126조의2, 2026년 귀속)
   * - 총급여의 25% 초과분부터 공제
   * - 신용카드 15%, 체크카드·현금영수증 30%
   * - 기본한도: 총급여 7,000만 원 이하 300만 원 / 초과 250만 원
   */
  function creditCardDeduction(gross, cardUse, debitUse) {
    var g = positive(gross);
    var card = positive(cardUse);
    var debit = positive(debitUse);
    var threshold = rw(g * CONSTANTS.cardThresholdRate);
    var weighted = card * CONSTANTS.cardRateCredit + debit * CONSTANTS.cardRateDebit;
    var offset;
    if (threshold <= card) {
      offset = threshold * CONSTANTS.cardRateCredit;
    } else if (threshold <= card + debit) {
      offset = card * CONSTANTS.cardRateCredit + (threshold - card) * CONSTANTS.cardRateDebit;
    } else {
      offset = card * CONSTANTS.cardRateCredit + debit * CONSTANTS.cardRateDebit;
    }
    var pre = Math.max(0, rw(weighted - offset));
    var cap = g <= CONSTANTS.cardCapSplitGross ? CONSTANTS.cardCapLowGross : CONSTANTS.cardCapHighGross;
    var deduction = Math.min(pre, cap);
    return {
      threshold: threshold,
      totalUse: card + debit,
      weighted: rw(weighted),
      offset: rw(offset),
      preLimit: pre,
      cap: cap,
      deduction: rw(deduction),
      remainingCap: Math.max(0, cap - deduction)
    };
  }

  /** 과세표준 구간 판정 */
  function bracketFor(taxableIncome) {
    var b = positive(taxableIncome);
    for (var i = 0; i < BRACKETS.length; i++) {
      if (b <= BRACKETS[i].upTo) return BRACKETS[i];
    }
    return BRACKETS[BRACKETS.length - 1];
  }

  /** 다음 1원에 적용되는 한계세율 구간 */
  function marginalBracketFor(taxableIncome) {
    var b = positive(taxableIncome);
    for (var i = 0; i < BRACKETS.length; i++) {
      if (b < BRACKETS[i].upTo) return BRACKETS[i];
    }
    return BRACKETS[BRACKETS.length - 1];
  }

  /** 산출세액 = 과세표준 × 세율 − 누진공제 */
  function incomeTax(taxableIncome) {
    var b = positive(taxableIncome);
    if (b <= 0) return 0;
    var br = bracketFor(b);
    return Math.max(0, rw(b * br.rate - br.deduction));
  }

  /** 근로소득세액공제 (소득세법 제59조) */
  function earnedTaxCredit(outputTax, gross) {
    var t = positive(outputTax);
    if (t <= 0) return 0;
    var pre;
    if (t <= 1300000) pre = t * 0.55;
    else pre = 715000 + (t - 1300000) * 0.30;
    var g = positive(gross);
    var limit;
    if (g <= 33000000) limit = 740000;
    else if (g <= 70000000) limit = Math.max(660000, 740000 - (g - 33000000) * 0.008);
    else if (g <= 120000000) limit = Math.max(500000, 660000 - (g - 70000000) * 0.5);
    else limit = Math.max(200000, 500000 - (g - 120000000) * 0.5);
    return rw(Math.min(pre, limit));
  }

  /** 연금계좌 세액공제 (소득세법 제59조의3) — 한도 900만 원, 16.5% / 13.2% */
  function pensionCreditCalc(gross, pensionAmount) {
    var rate = positive(gross) <= CONSTANTS.pensionRateSplitGross ? CONSTANTS.pensionRateLow : CONSTANTS.pensionRateHigh;
    var paid = positive(pensionAmount);
    var base = Math.min(paid, CONSTANTS.pensionBaseCap);
    var credit = rw(base * rate);
    var remainingBase = Math.max(0, CONSTANTS.pensionBaseCap - base);
    return {
      rate: rate,
      paid: paid,
      base: base,
      credit: credit,
      limit: CONSTANTS.pensionBaseCap,
      remainingBase: remainingBase,
      remainingCredit: rw(remainingBase * rate),
      overLimit: Math.max(0, paid - CONSTANTS.pensionBaseCap)
    };
  }

  /** 월세 세액공제 (조세특례제한법 제95조의2) — 총급여 8,000만 이하, 한도 1,000만 원, 17% / 15% */
  function rentCreditCalc(gross, rentEnabled, rentAmount, noHome) {
    var g = positive(gross);
    var rent = positive(rentAmount);
    var rate = g <= CONSTANTS.rentRateSplitGross ? CONSTANTS.rentRateLow : CONSTANTS.rentRateHigh;
    var base = Math.min(rent, CONSTANTS.rentBaseCap);
    var eligible = !!(rentEnabled && noHome && rent > 0 && g > 0 && g <= CONSTANTS.rentGrossLimit);
    var reason = '';
    if (!eligible) {
      if (!rentEnabled) reason = '월세 거주 아님';
      else if (!(rent > 0)) reason = '월세액 없음';
      else if (!noHome) reason = '무주택 요건 미확인';
      else if (g > CONSTANTS.rentGrossLimit) reason = '총급여 8,000만 원 초과';
      else reason = '대상 아님';
    }
    return {
      eligible: eligible,
      reason: reason,
      rate: rate,
      base: base,
      credit: eligible ? rw(base * rate) : 0,
      rentPaid: rent,
      overLimit: Math.max(0, rent - CONSTANTS.rentBaseCap)
    };
  }

  // ---------------------------------------------------------------------
  // 입력 정규화
  // ---------------------------------------------------------------------

  function normalizeInput(raw) {
    var src = raw || {};
    var gross = Math.max(0, Math.round(positive(src.gross)));
    var dependents = src.dependents === undefined || src.dependents === null || src.dependents === ''
      ? 1
      : toInt(src.dependents);
    if (dependents < CONSTANTS.dependentsMin) dependents = CONSTANTS.dependentsMin;
    if (dependents > CONSTANTS.dependentsMax) dependents = CONSTANTS.dependentsMax;

    var rentEnabled = !!src.rentEnabled;
    var noHome = rentEnabled ? !!src.noHome : false;
    var rent = rentEnabled ? Math.max(0, Math.round(positive(src.rent))) : 0;
    var prepaidMode = src.prepaidMode === 'manual' ? 'manual' : 'auto';

    return {
      gross: gross,
      dependents: dependents,
      prepaidMode: prepaidMode,
      prepaid: prepaidMode === 'manual' ? Math.max(0, Math.round(positive(src.prepaid))) : 0,
      card: Math.max(0, Math.round(positive(src.card))),
      debit: Math.max(0, Math.round(positive(src.debit))),
      rentEnabled: rentEnabled,
      noHome: noHome,
      rent: rent,
      pension: Math.max(0, Math.round(positive(src.pension))),
      hasSideJob: !!src.hasSideJob
    };
  }

  // ---------------------------------------------------------------------
  // 핵심 계산 (기납부세액 제외)
  // ---------------------------------------------------------------------

  function basicCore(n) {
    var earnedDeduction = earnedIncomeDeduction(n.gross);
    var socialInsurance = socialInsuranceDeduction(n.gross);
    var basicPersonal = basicPersonalDeduction(n.dependents);
    var card = creditCardDeduction(n.gross, n.card, n.debit);

    var taxableIncome = Math.max(0, rw(
      n.gross - earnedDeduction - socialInsurance - basicPersonal - card.deduction
    ));
    var bracket = bracketFor(taxableIncome);
    var outputTax = incomeTax(taxableIncome);
    var earnedCredit = earnedTaxCredit(outputTax, n.gross);
    var pension = pensionCreditCalc(n.gross, n.pension);
    var rent = rentCreditCalc(n.gross, n.rentEnabled, n.rent, n.noHome);

    var totalCredits = earnedCredit + pension.credit + rent.credit;
    var decisionTax = Math.max(0, outputTax - totalCredits);
    var unusedCredit = Math.max(0, totalCredits - outputTax);

    return {
      earnedDeduction: earnedDeduction,
      socialInsurance: socialInsurance,
      basicPersonal: basicPersonal,
      cardDeduction: card,
      taxableIncome: taxableIncome,
      bracketRate: bracket.rate,
      progressiveDeduction: bracket.deduction,
      outputTax: outputTax,
      earnedTaxCredit: earnedCredit,
      pensionCredit: pension,
      rentCredit: rent,
      totalCredits: totalCredits,
      decisionTax: decisionTax,
      unusedCredit: unusedCredit
    };
  }

  /** 연봉 기준 기납부세액 자동 추정 — 본인 1인, 추가 공제(카드·월세·연금·부양가족) 없음 가정 */
  function estimatePrepaid(gross) {
    var n = normalizeInput({ gross: gross, dependents: 1, prepaidMode: 'manual' });
    return basicCore(n).decisionTax;
  }

  // ---------------------------------------------------------------------
  // 전체 진단
  // ---------------------------------------------------------------------

  function calculate(raw) {
    var n = normalizeInput(raw);
    var core = basicCore(n);
    var autoPrepaid = estimatePrepaid(n.gross);
    var prepaid = n.prepaidMode === 'auto' ? autoPrepaid : n.prepaid;
    var refund = prepaid - core.decisionTax;
    var refundType = refund > 0 ? 'refund' : (refund < 0 ? 'due' : 'zero');

    function recalc(overrides) {
      return basicCore(normalizeInput(Object.assign({}, n, overrides)));
    }
    function savedBy(overrides) {
      return Math.max(0, core.decisionTax - recalc(overrides).decisionTax);
    }

    var marginal = marginalBracketFor(core.taxableIncome);
    var marginalRate = marginal.rate;

    // -----------------------------------------------------------------
    // 추가 절세 여력 (놓치고 있는 공제 항목) 자동 진단
    // -----------------------------------------------------------------
    var missedItems = [];
    var notes = [];

    // 1) 연금계좌 세액공제 미달분
    if (core.pensionCredit.remainingBase > 0) {
      var pensionTopUp = core.pensionCredit.base + core.pensionCredit.remainingBase;
      var pensionSave = savedBy({ pension: pensionTopUp });
      if (pensionSave >= CONSTANTS.minMissedSaving) {
        missedItems.push({
          key: 'pension',
          title: '연금저축·IRP 세액공제',
          chip: '연금 한도 미달',
          amount: pensionSave,
          desc: '한도 900만 원 중 ' + formatMan(core.pensionCredit.base) + '만 원 납입 — 남은 ' +
            formatMan(core.pensionCredit.remainingBase) + '만 원 추가 납입 시 최대 ' +
            formatWon(pensionSave) + ' 절세 (12월 31일까지 납입분 반영)',
          action: '12월 31일 전까지 연금저축·IRP에 ' + formatMan(core.pensionCredit.remainingBase) + '만 원 추가 납입'
        });
      }
    }

    // 2) 월세 세액공제 (무주택 체크 누락 시)
    if (n.rentEnabled && n.rent > 0 && !n.noHome && n.gross > 0 && n.gross <= CONSTANTS.rentGrossLimit) {
      var rentSave = savedBy({ noHome: true });
      if (rentSave >= CONSTANTS.minMissedSaving) {
        var rr = recalc({ noHome: true }).rentCredit;
        missedItems.push({
          key: 'rent',
          title: '월세 세액공제',
          chip: '무주택 요건 확인',
          amount: rentSave,
          desc: '무주택 세대주 요건을 충족하면 월세 ' + formatMan(rr.base) + '만 원 × ' +
            Math.round(rr.rate * 100) + '% = 최대 ' + formatWon(rentSave) + ' 절세',
          action: '무주택 세대주·전입신고 요건 확인 후 월세 세액공제 신청'
        });
      }
    }

    // 3) 신용카드 → 체크카드 전환 효과 (신용카드 사용액의 20%)
    if (n.card > 0) {
      var switchAmount = rw(n.card * CONSTANTS.cardSwitchRatio);
      var switchSave = savedBy({ card: n.card - switchAmount, debit: n.debit + switchAmount });
      if (switchSave >= CONSTANTS.minMissedSaving) {
        missedItems.push({
          key: 'cardSwitch',
          title: '체크카드 전환',
          chip: '카드 공제율 15%→30%',
          amount: switchSave,
          desc: '신용카드 사용액의 20%(' + formatMan(switchAmount) + '만 원)를 체크카드·현금영수증으로 바꾸면 ' +
            formatWon(switchSave) + ' 절세',
          action: '연말까지 큰 지출은 체크카드·현금영수증으로 결제'
        });
      }
    }

    // 모든 놓친 공제를 한 번에 실행했을 때의 실제 절세액 (세액 0원 하한 반영 → 개별 합계보다 작을 수 있음)
    var maxExtraSaving = 0;
    if (missedItems.length > 0) {
      var combinedOverrides = {};
      missedItems.forEach(function (it) {
        if (it.key === 'pension') {
          combinedOverrides.pension = core.pensionCredit.base + core.pensionCredit.remainingBase;
        } else if (it.key === 'rent') {
          combinedOverrides.noHome = true;
        } else if (it.key === 'cardSwitch') {
          var swAll = rw(n.card * CONSTANTS.cardSwitchRatio);
          combinedOverrides.card = n.card - swAll;
          combinedOverrides.debit = n.debit + swAll;
        }
      });
      maxExtraSaving = savedBy(combinedOverrides);
    }

    if (n.hasSideJob) {
      notes.push({
        key: 'sideJob',
        title: 'N잡 사업소득 합산',
        text: '근로소득 외 사업소득이 있으면 내년 5월 종합소득세에서 합산 과세돼요. 이 화면의 환급액은 근로소득분만 반영했어요.'
      });
    }
    if (core.pensionCredit.overLimit > 0) {
      notes.push({
        key: 'pensionOver',
        title: '연금 한도 초과',
        text: '연금계좌 납입액 중 900만 원을 넘는 ' + formatMan(core.pensionCredit.overLimit) + '만 원은 세액공제 대상이 아니에요.'
      });
    }
    if (core.rentCredit.overLimit > 0) {
      notes.push({
        key: 'rentOver',
        title: '월세 한도 초과',
        text: '월세 공제 대상금액 한도(1,000만 원)를 넘는 ' + formatMan(core.rentCredit.overLimit) + '만 원은 공제되지 않아요.'
      });
    }
    if (n.rentEnabled && n.rent > 0 && n.gross > CONSTANTS.rentGrossLimit) {
      notes.push({
        key: 'rentGrossOver',
        title: '월세 공제 대상 아님',
        text: '총급여가 8,000만 원을 넘어 월세 세액공제 대상에서 제외돼요.'
      });
    }
    if (core.cardDeduction.totalUse > 0 && core.cardDeduction.totalUse <= core.cardDeduction.threshold && n.gross > 0) {
      notes.push({
        key: 'cardBelowThreshold',
        title: '카드 공제 기준 이하',
        text: '카드·현금영수증 사용액이 총급여의 25%(' + formatMan(core.cardDeduction.threshold) + '만 원) 이하라 카드 소득공제는 0원이에요.'
      });
    }
    if (core.unusedCredit > 0) {
      notes.push({
        key: 'unusedCredit',
        title: '세액공제 잔여분',
        text: '세액공제가 산출세액을 넘어 ' + formatWon(core.unusedCredit) + '은 이월되지 않고 소멸해요.'
      });
    }

    // -----------------------------------------------------------------
    // ① 항목별 금액 시뮬레이션 (맞춤 처방전)
    // -----------------------------------------------------------------
    var sims = [];

    // 연금 추가 납입 시뮬레이션
    if (core.pensionCredit.remainingBase > 0) {
      var steps = [Math.min(1000000, core.pensionCredit.remainingBase)];
      if (core.pensionCredit.remainingBase > 3000000) steps.push(3000000);
      if (core.pensionCredit.remainingBase > 0) steps.push(core.pensionCredit.remainingBase);
      var seen = {};
      steps.forEach(function (step) {
        step = rw(step);
        if (step <= 0 || seen[step]) return;
        seen[step] = true;
        var alt = recalc({ pension: core.pensionCredit.base + step });
        var delta = Math.max(0, core.decisionTax - alt.decisionTax);
        sims.push({
          key: 'pension',
          title: '연금저축·IRP ' + formatMan(step) + '만 원 추가 납입',
          desc: '공제율 ' + (core.pensionCredit.rate * 100).toFixed(1) + '% · 납입 후 한도 잔여 ' +
            formatMan(Math.max(0, core.pensionCredit.remainingBase - step)) + '만 원',
          before: core.decisionTax,
          after: alt.decisionTax,
          delta: delta,
          note: delta < rw(step * core.pensionCredit.rate)
            ? '결정세액이 0원에 가까워 세액공제 일부는 반영되지 않아요.'
            : '12월 31일까지 입금분이 2026년 귀속으로 반영돼요.'
        });
      });
    } else {
      sims.push({
        key: 'pension',
        title: '연금계좌 한도(900만 원) 모두 채움',
        desc: '추가 납입으로 얻을 수 있는 세액공제가 없어요.',
        before: core.decisionTax,
        after: core.decisionTax,
        delta: 0,
        note: '내년에는 총급여 구간에 맞춰 900만 원 한도까지 납입을 이어가세요.'
      });
    }

    // 체크카드 전환 시뮬레이션
    if (n.card > 0) {
      var sw = rw(n.card * CONSTANTS.cardSwitchRatio);
      var altSwitch = recalc({ card: n.card - sw, debit: n.debit + sw });
      var switchDelta = Math.max(0, core.decisionTax - altSwitch.decisionTax);
      sims.push({
        key: 'cardSwitch',
        title: '신용카드 ' + formatMan(sw) + '만 원을 체크카드로 전환',
        desc: '신용카드 사용액의 20% 전환 가정 · 카드 공제 ' +
          formatWon(core.cardDeduction.deduction) + ' → ' + formatWon(altSwitch.cardDeduction.deduction),
        before: core.decisionTax,
        after: altSwitch.decisionTax,
        delta: switchDelta,
        note: switchDelta > 0
          ? '공제 한도(' + formatMan(core.cardDeduction.cap) + '만 원) 안에서 추가 공제가 반영돼요.'
          : '이미 카드 공제 한도를 채웠거나 기준 이하여서 전환 효과가 없어요.'
      });
    } else {
      sims.push({
        key: 'cardSwitch',
        title: '신용카드 사용액 없음',
        desc: '체크카드·현금영수증만 사용 중이라 추가 전환 효과가 없어요.',
        before: core.decisionTax,
        after: core.decisionTax,
        delta: 0,
        note: '카드 사용액이 총급여의 25%를 넘으면 초과분부터 30% 소득공제가 적용돼요.'
      });
    }

    // 월세 세액공제 반영/가능 시뮬레이션
    if (core.rentCredit.eligible) {
      sims.push({
        key: 'rent',
        title: '월세 세액공제 (이미 반영됨)',
        desc: '월세 ' + formatMan(core.rentCredit.base) + '만 원 × ' + Math.round(core.rentCredit.rate * 100) + '% = ' +
          formatWon(core.rentCredit.credit),
        before: core.decisionTax + core.rentCredit.credit,
        after: core.decisionTax,
        delta: core.rentCredit.credit,
        note: core.rentCredit.overLimit > 0
          ? '월세액 한도 1,000만 원 초과분(' + formatMan(core.rentCredit.overLimit) + '만 원)은 공제 제외예요.'
          : '임대차계약서 사본·계좌이체 입금내역을 회사에 제출하세요.'
      });
    } else if (n.rentEnabled && n.rent > 0) {
      var rentAlt = recalc({ noHome: true });
      var rentDelta = Math.max(0, core.decisionTax - rentAlt.decisionTax);
      sims.push({
        key: 'rent',
        title: '월세 세액공제 미적용 — ' + core.rentCredit.reason,
        desc: n.gross <= CONSTANTS.rentGrossLimit
          ? '무주택 요건 충족 시 월세 ' + formatMan(core.rentCredit.base) + '만 원 × ' +
            Math.round(core.rentCredit.rate * 100) + '% = 최대 ' + formatWon(rentDelta) + ' 절세'
          : '총급여 8,000만 원 초과로 월세 세액공제 대상이 아니에요.',
        before: core.decisionTax,
        after: rentAlt.decisionTax,
        delta: rentDelta,
        note: n.gross <= CONSTANTS.rentGrossLimit
          ? '무주택 세대주·전입신고·임대차계약 요건을 확인하세요.'
          : '해당 없음.'
      });
    } else {
      sims.push({
        key: 'rent',
        title: '월세 거주 아님 — 해당 없음',
        desc: '월세를 내고 있다면 입력 후 월세 세액공제를 확인해 보세요.',
        before: core.decisionTax,
        after: core.decisionTax,
        delta: 0,
        note: '무주택 세대주·총급여 8,000만 원 이하·연 1,000만 원 한도.'
      });
    }

    // 부양가족 1명 추가 등록 시뮬레이션
    if (n.dependents < CONSTANTS.dependentsMax) {
      var altDep = recalc({ dependents: n.dependents + 1 });
      var depDelta = Math.max(0, core.decisionTax - altDep.decisionTax);
      sims.push({
        key: 'dependents',
        title: '부양가족 1명 추가 등록 (요건 충족 시)',
        desc: '기본공제 150만 원 추가 → ' + formatWon(depDelta) + ' 절세 (현재 ' + n.dependents + '명 기준)',
        before: core.decisionTax,
        after: altDep.decisionTax,
        delta: depDelta,
        note: '나이·소득(연 100만 원 이하)·생계 요건을 충족하는 가족만 올릴 수 있어요.'
      });
    }

    // N잡 사업소득 합산 참고
    if (n.hasSideJob) {
      var perMillion = rw(1000000 * marginalRate * 1.1);
      sims.push({
        key: 'njob',
        title: 'N잡 사업소득 5월 합산 시',
        desc: '현재 한계세율 ' + Math.round(marginalRate * 100) + '% (지방소득세 포함 ' +
          (marginalRate * 110).toFixed(1) + '%) → 사업소득금액 100만 원당 약 ' + formatWon(perMillion) + ' 추가 부담',
        before: null,
        after: null,
        delta: null,
        note: '같은 과세표준 구간 안에서의 단순 추정이며, 사업소득이 커지면 더 높은 세율 구간이 적용돼요.'
      });
    }

    // -----------------------------------------------------------------
    // ② 회사/홈택스 제출 필수 서류 체크리스트 3종
    // -----------------------------------------------------------------
    var rentTag = core.rentCredit.eligible ? '해당' : (n.rentEnabled && n.rent > 0 ? '요건 확인' : '해당 시');
    var docs = [
      {
        key: 'company',
        title: '회사 제출 — 연말정산 공제신고서',
        badge: '연말정산 때 회사 제출',
        items: [
          { text: '근로자 소득·세액공제 신청서 (공통)', tag: '필수' },
          { text: '신용카드 등 사용액 소득공제 신청서 — 간소화 자료 자동 반영', tag: (n.card + n.debit) > 0 ? '해당' : '선택' },
          { text: '월세 세액공제 신청서 + 임대차계약서 사본', tag: rentTag },
          { text: '연금저축·IRP 납입증명서 (금융기관 발급)', tag: n.pension > 0 ? '해당' : '추가 납입 시' },
          { text: '부양가족 기본공제 신청 (인적공제)', tag: n.dependents > 1 ? '해당' : '가족 등록 시' }
        ]
      },
      {
        key: 'hometax',
        title: '홈택스·간소화 서비스 — 2027.1.15 개통 예정',
        badge: '증빙·자료 확인',
        items: [
          { text: '근로소득 지급명세서·원천징수영수증으로 기납부세액 대조', tag: '필수' },
          { text: '월세 계좌이체 입금내역·현금영수증 + 주민등록등본(전입세대확인서)', tag: core.rentCredit.eligible ? '해당' : '월세 시' },
          { text: '연금저축·IRP 납입증명서 (홈택스 간소화 조회)', tag: n.pension > 0 ? '해당' : '선택' },
          { text: '부양가족 증빙서류 (가족관계증명서 등)', tag: n.dependents > 1 ? '해당' : '선택' }
        ]
      },
      {
        key: 'sidejob',
        title: 'N잡·프리랜서 — 5월 종합소득세',
        badge: '5월 1~31일 신고',
        items: [
          { text: '3.3% 사업소득 지급명세서·원천징수영수증 (홈택스 조회)', tag: n.hasSideJob ? '필수' : '해당 시' },
          { text: '필요경비 증빙 — 세금계산서·카드전표·이체내역·인건비 대장', tag: n.hasSideJob ? '필수' : '해당 시' },
          { text: '노란우산 납입증명서 (가입 시 소득공제, 12/31까지 납입)', tag: n.hasSideJob ? '검토' : '해당 시' },
          { text: '종합소득세 신고서 + 기납부세액(3.3%) 대조', tag: n.hasSideJob ? '필수' : '해당 시' }
        ]
      }
    ];

    // -----------------------------------------------------------------
    // ③ N잡러 5월 종합소득세 합산 주의사항 & 경비 전략
    // -----------------------------------------------------------------
    var perMillionTax = rw(1000000 * marginalRate * 1.1);
    var sideJobPoints = [
      {
        title: '근로소득 + 사업소득 합산 과세',
        body: '5월 종합소득세는 근로소득금액(총급여 − 근로소득공제)과 사업소득금액(사업수입 − 필요경비)을 합친 금액에 누진세율을 적용해요. 현재 과세표준 구간 기준 한계세율은 ' +
          Math.round(marginalRate * 100) + '%(지방소득세 포함 ' + (marginalRate * 110).toFixed(1) + '%) → 사업소득금액 100만 원당 약 ' + formatWon(perMillionTax) + ' 추가 부담이에요.'
      },
      {
        title: '3.3% 원천징수는 미리 낸 세금',
        body: '프리랜서·N잡 사업소득은 지급처가 3.3%(소득세 3% + 지방소득세 0.3%)를 원천징수해요. 5월 신고 때 이 금액을 기납부세액으로 빼고 차액만 더 내거나 돌려받아요. 지급명세서를 꼭 확인하세요.'
      },
      {
        title: '경비율 전략 — 단순경비율 vs 실제 경비',
        body: '신규·소규모 사업자는 업종별 단순경비율을 적용하고, 일정 규모 이상이면 기준경비율이 적용돼요. 실제 경비(세금계산서·카드전표·인건비·임차료)가 경비율보다 크면 장부를 갖춰 실제 경비로 신고하는 편이 유리해요.'
      },
      {
        title: '노란우산 소득공제 (사업자등록 프리랜서 포함)',
        body: '2026년 귀속 소득공제 한도는 사업소득금액에 따라 600만·500만·400만·200만 원이에요. 12월 31일까지 납입하면 되고, 한도 600만 원을 채우면 현재 한계세율 기준 약 ' +
          formatWon(rw(6000000 * marginalRate * 1.1)) + ' 절세(지방소득세 포함 추정)를 기대할 수 있어요.'
      },
      {
        title: '건강보험료 — 보수외소득 2,000만 원 체크',
        body: '직장가입자는 보수외소득이 연 2,000만 원을 넘으면 초과분에 대해 추가 건강보험료가 부과될 수 있어요. 가족의 피부양자로 등록된 경우에도 보수외소득 2,000만 원 초과 시 자격이 상실될 수 있으니 미리 확인하세요.'
      },
      {
        title: '신고 일정과 가산세',
        body: '2027년 5월 1일~5월 31일까지 신고·납부해야 해요. 무신고 시 산출세액의 20% 가산세와 납부지연이자가 붙을 수 있고, 12월 31일 전 연금·노란우산 납입을 마치면 절세가 가능해요.'
      }
    ];

    var insight = maxExtraSaving > 0
      ? '12월 31일 전 추가 행동 시 최대 +' + formatWon(maxExtraSaving) + ' 절세 가능'
      : (n.hasSideJob
        ? '지금은 추가 절세 여력이 적어요. N잡 사업소득 5월 합산 점검이 필요해요.'
        : '현재 입력 기준으로는 놓친 공제가 없어요. 계산 내역을 확인해 보세요.');

    return {
      year: TAX_YEAR,
      input: n,
      core: core,
      prepaid: prepaid,
      autoPrepaid: autoPrepaid,
      prepaidSource: n.prepaidMode === 'auto' ? 'estimated' : 'manual',
      refund: refund,
      refundType: refundType,
      marginalRate: marginalRate,
      bracketRate: core.bracketRate,
      missed: {
        items: missedItems,
        count: missedItems.length,
        maxSaving: maxExtraSaving,
        notes: notes
      },
      insight: insight,
      sims: sims,
      docs: docs,
      njob: {
        applicable: n.hasSideJob,
        headline: n.hasSideJob
          ? 'N잡 사업소득이 있어요 — 5월 종합소득세 합산 신고 대상'
          : 'N잡·프리랜서가 된다면 미리 알아둘 5월 종합소득세',
        marginalRate: marginalRate,
        perMillionTax: perMillionTax,
        points: sideJobPoints
      }
    };
  }

  // ---------------------------------------------------------------------
  // 표시용 헬퍼
  // ---------------------------------------------------------------------

  function formatWon(v) {
    var n = Math.round(Number(v) || 0);
    var neg = n < 0;
    var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s + '원';
  }

  /** 원 → 'OO만 원' (소수 첫째 자리까지, 0이면 0만 원) */
  function formatMan(v) {
    var man = (Number(v) || 0) / MAN;
    if (Math.abs(man - Math.round(man)) < 1e-9) return String(Math.round(man));
    return man.toFixed(1).replace(/\.0$/, '');
  }

  return {
    TAX_YEAR: TAX_YEAR,
    MAN: MAN,
    CONSTANTS: CONSTANTS,
    BRACKETS: BRACKETS,
    calculate: calculate,
    estimatePrepaid: estimatePrepaid,
    formatWon: formatWon,
    formatMan: formatMan,
    _internals: {
      rw: rw,
      earnedIncomeDeduction: earnedIncomeDeduction,
      socialInsuranceDeduction: socialInsuranceDeduction,
      basicPersonalDeduction: basicPersonalDeduction,
      creditCardDeduction: creditCardDeduction,
      bracketFor: bracketFor,
      marginalBracketFor: marginalBracketFor,
      incomeTax: incomeTax,
      earnedTaxCredit: earnedTaxCredit,
      pensionCreditCalc: pensionCreditCalc,
      rentCreditCalc: rentCreditCalc,
      normalizeInput: normalizeInput,
      basicCore: basicCore
    }
  };
});
