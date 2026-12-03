'use strict';
// ui/debug.js — Test ve hata ayıklama arayüzü (window.G).

// ============================ TEST / HATA AYIKLAMA ============================
window.G = {
  get st() { return st; },
  alertsOf, branchIssues, ALERT_DEF, lostProfit, resolveCard, onLog, newBranchAuto, autoTxt, modeCheck, AUTO_KEYS, // v24
  loanQuote, creditBlockers, cashStatus, payCalendar, altFinance, LOAN_TERMS,
  get meta() { return meta; },
  SECTORS, SEC, EVENTS, CARDS, SYNERGIES, PERKS, RANKS, createState, simDay, act, netWorth, demandAt, managerPlan, STRATS, STRAT, stratOf, popSS, popPriceFx, stockBand, botRun, money,
  SEC_LEVERS, MECH, mechInfo, mechDemand, mechCap, mechUnit, mechNeed, mechCost, supplyFlow, lvMul, leverFee, satMul, satMulN, satGain, satCount, satLine, SAT_K, leverage, levPrem, coverage, covTick, COV_WARN, COV_HEART, COV_OK, LEV_FREE, STOCKS, PROPS, LUX, offlineSummary, applyOffline, checkOffline, simulateOffline, offlineDays, PROFILES, applyProfile, skyAt, spawnPops, portfolioValue, propsValue, rebuildTicker,
  migrate, curRank, loanLimit, starterLoan, STARTER_LOAN, visionFor, companyValue, marketShare, upgradeAllPlan, staffPlan, bracketTax, periodTax, profit30, divPool,
  REGIONS, regionOpen, regionStats, leaderTick, tenderTick, tenderWinP, contractsTick, secRegCount, tabLock, toggleSum, tenderQuote, tenderMargin, turnTick, triggerEvent, directorRegion, marketTick, goalsTick, regionRulesTick, GOAL_KINDS, REG_RULES, SPECS, refPrice, capacity, SELLERS, negoSeller, SECTOR_PROFILE, hashNoise, rampMul, propTick, propNet, propSellMul, marketHeat, STOCK_DAYS, stockAllPlan, DAY_SEC, MGR_TIERS, MODES, secMode, mgrHireFee, tipPlan, tenderBeat, tenderQual, tenderReady, tenderLoad, secLoad, turnCheck, TUT, tutStep, tutTick, creditRoom, supplierLine, supplierFloor, turnDebtTotal,
  homeTick, wealthSheet, personalNet, HOMES, homesValue, personalDebt,
  execTick, ipoTick, ipoCheck, ipoReqs, ipoConfTarget, ownShare, stockFund, execOf, holdAbsorb, IPO_SHARES, IPO_CONTROL, CSU,
  marketValue, branchMV, rivalEstProfit, holdAI, holdVal, stakePrice, takePrice, stakesValue, stakeDiv, holdSecMul, holdExtra, holdBranches, HOLD_STYLE, holdPrem, rivalTick,
  supplyTick, secModDemand, SUPPLY, SUPPLY_DISC, unitCostBase, capexMul, secDemandMul, supplyDisc, insaatCov, campaignCost, SECTOR_RANK, DEFENSIVE,
  econTick, costIdx, priceIdx, rateIdx, econDemand, purchasingPower, econOil, econFx, realFx, repriceLoan, ECON, bracketOf, INCOME_BRACKETS, loanPrin, basePrice,
  pressTick, pressOpen, pressResolve, pressAuto, pressAvail, PRESS, defPress, hotSecs, mpkExpect, taxPreview, newsAhead, holdDistress, holdBankrupt, bigTender, newsCat, pushNews, FEED_CATS,
  holdTick, crisisTick, holdCollapse, holdBoard, achTick, ACH, CRISIS_PH, HOLD_DEFS, crisisMul, propPrice, loanRate,
  crisisPolicy, policyPick, CSUITE, MEGA, megaValue, csCost, csWage, openCost, upgradeCost, loseHeart, buyPerk, spawnCard, refreshSynergy, unitCost, rentOf, wagesOf,
  newGame: (seed) => newGame(seed),
  load: () => { const s = loadSave(); if (s) startGame(s); return !!s; },
  save, saveMeta, openPrestige,
  days: (n) => { botRunning = true; try { tickDays(n); } finally { botRunning = false; } renderAll(true); return st.day; },
  setSpeed: (v) => { speed = v; renderTop(); },
  get view() { return view; },
};
