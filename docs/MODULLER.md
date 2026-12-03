# Modül haritası

_Bu dosya `node scripts/module-map.mjs` ile üretilir; elle düzenleme._

Oyun derleme adımı olmadan çalışır: `public/index.html`, aşağıdaki dosyaları bu sırayla düz `<script src>` olarak yükler. Hepsi aynı global kapsamı paylaşır. Bir dosyanın yüklenirken hemen çalışan kodu yalnızca kendinden önceki dosyalardaki tanımları kullanabilir; fonksiyon gövdeleri ise her dosyadaki tanımı kullanabilir.

| # | Dosya | Boyut | İçerik |
|---|---|---|---|
| 1 | `public/js/data/sectors.js` | 24.0 KB | Sektör tanımları (SECTORS), ekonomik profiller, sektör kaldıraçları (SEC_LEVERS) ve temel sabitler. |
| 2 | `public/js/data/events-cards.js` | 30.4 KB | Kariyer merdiveni (RANKS), pasif olaylar (EVENTS), karar kartları (CARDS) ve holding sinerjileri. |
| 3 | `public/js/data/finance-assets.js` | 8.8 KB | Kredi süreleri, prestij perkleri, kulis haberleri, hisseler, gayrimenkul, koleksiyon ve vergi dilimleri. |
| 4 | `public/js/engine/macro-supply.js` | 12.1 KB | v19 makroekonomi (enflasyon, kur, petrol, faiz, econTick) ve v20 tedarik zinciri. |
| 5 | `public/js/data/holding-defs.js` | 13.1 KB | C-Level, kurul, mega projeler, bölgeler, bölge kuralları, profiller, uzmanlaşma, ihale ve pazarlık sabitleri, RNG. |
| 6 | `public/js/engine/state.js` | 14.3 KB | Yeni oyun durumu (createState) ve kayıt göçü (migrate). |
| 7 | `public/js/engine/formulas.js` | 17.0 KB | Talep, maliyet, maaş, kira, doygunluk, değerleme, net değer, rütbe, log ve kalp formülleri. |
| 8 | `public/js/engine/sector-mech.js` | 20.5 KB | Sektöre özgü canlı göstergeler: her sektörün her gün değişen, oyuncunun davranışına tepki veren bir şube göstergesi var. |
| 9 | `public/js/engine/regions-tutorial-goals.js` | 10.8 KB | Bölgeler, Başlangıç Rehberi (TUT), bölge kuralları ve Yönetim Kurulu hedefleri. |
| 10 | `public/js/engine/tenders.js` | 8.7 KB | İhale masası, sözleşmeler, pazar payı, toplu yükseltme ve kadro planı. |
| 11 | `public/js/engine/automation.js` | 15.5 KB | Kriz politikası, şube otomasyonu (AUTO_KEYS, newBranch), stok, uyarılar ve müdür planı (managerPlan). |
| 12 | `public/js/engine/simulation.js` | 16.0 KB | Günlük simülasyon (simDay). |
| 13 | `public/js/engine/director-events.js` | 5.2 KB | Sektör direktörü, olay seçimi/tetikleme ve haber bandı kaydı. |
| 14 | `public/js/systems/news-crisis.js` | 14.6 KB | v23 Haber ve Kriz Merkezi motoru (pressTick, gündem, haber akışı). |
| 15 | `public/js/systems/market-offline-cards.js` | 12.5 KB | Borsa, çevrimdışı simülasyon, karar kartı akışı ve satılık rakip işletmeler. |
| 16 | `public/js/systems/rival-holdings.js` | 9.9 KB | v14 rakip holdingler, büyük ekonomik kriz, kişisel mülk ve holding sıralaması. |
| 17 | `public/js/systems/valuation-ma.js` | 11.5 KB | v21 piyasa değerlemesi, rakip CEO yapay zekâsı, hisse alımı ve devralma. |
| 18 | `public/js/systems/execs-ipo.js` | 9.6 KB | v22 kişi bazlı yöneticiler, halka arz ve başarımlar. |
| 19 | `public/js/engine/credit.js` | 11.9 KB | Kredi limiti, esnaf kredisi, kaldıraç, borç karşılama, kredi teklifi ve nakit takvimi. |
| 20 | `public/js/engine/actions.js` | 39.4 KB | Oyuncu eylemleri (ACTIONS). Arayüz ve testler bunları act() ile çağırır. |
| 21 | `public/js/engine/act.js` | 8.4 KB | Pazarlık satıcısı, batık şirket kurtarma, act() ve botRun. |
| 22 | `public/js/ui/format-audio.js` | 5.1 KB | Para/sayı biçimlendirme ve prosedürel ses. |
| 23 | `public/js/ui/app-save.js` | 8.7 KB | Arayüz durumu, prestij kaydı, bildirimler, kayıt/yükleme ve startGame. |
| 24 | `public/js/ui/offline-hud.js` | 12.8 KB | Çevrimdışı brifing, yeni oyun, doAction, akan sayılar, sekme kilitleri, özet/rehber kartları. |
| 25 | `public/js/ui/top-cards.js` | 11.0 KB | Üst panel, şirket kartı, uyarılar, karar kartı ve pazarlık pencereleri. |
| 26 | `public/js/ui/sectors.js` | 33.6 KB | Sektör listesi, sektör sayfası ve şube kartları. |
| 27 | `public/js/ui/holding.js` | 14.8 KB | Holding sekmesi: uzmanlaşma, rütbe, pazarlar, kurul hedefleri, kriz, rakipler, başarımlar. |
| 28 | `public/js/ui/wealth-board.js` | 18.7 KB | Servet tablosu, kişisel gayrimenkul ve Yönetim Kurulu paneli. |
| 29 | `public/js/ui/finance-tenders.js` | 20.7 KB | Finans alt sekmeleri, İhale Masası, pazarlık ve batık şirket kartları. |
| 30 | `public/js/ui/bank.js` | 16.7 KB | Banka: kredi, vergi, rakip satın alma. |
| 31 | `public/js/ui/news-prestige.js` | 18.8 KB | Haber ve Kriz Merkezi ekranı ve prestij akışı. |
| 32 | `public/js/ui/charts.js` | 30.8 KB | v18 Holding Terminali ve SVG grafik yardımcıları. |
| 33 | `public/js/ui/city.js` | 7.4 KB | Şehir görünümü (canvas). |
| 34 | `public/js/ui/input.js` | 17.0 KB | Girdi: tıklama, klavye ve form olayları. |
| 35 | `public/js/ui/loop.js` | 5.3 KB | Haber bandı, oyun döngüsü ve başlangıç. |
| 36 | `public/js/ui/debug.js` | 3.2 KB | Test ve hata ayıklama arayüzü (window.G). |

## Üst düzey tanımlar

### `public/js/data/sectors.js`

`SECTORS`, `SECTOR_PROFILE`, `hashNoise`, `LEVER_FEE`, `SEC_LEVERS`, `leverOf`, `lvVer`, `LV_KEYS`, `LV_ONE`, `lvMul`, `lvAll`, `syncLvCap`, `leverFee`, `secE`, `rampMul`, `SEC`, `MAX_BRANCHES`, `MAX_LEVEL`, `START_CASH`, `WIN_NW`, `START_HEARTS`, `DEBT_DAYS_PER_HEART`, `SAVE_VERSION`

### `public/js/data/events-cards.js`

`RANKS`, `RANK_INFO`, `SECTOR_RANK`, `BANK_RANK`, `MA_RANK`, `CSUITE_RANK`, `MEGA_RANK`, `EVENTS`, `FOOD`, `ownedSecs`, `pickOwned`, `secNames`, `noMgrFrac`, `CARDS`, `hasSec`, `secCard`, `CARD`, `SYNERGIES`, `SYN`, `synergyProgress`, `refreshSynergy`

### `public/js/data/finance-assets.js`

`LOAN_TERMS`, `TAX_PERIOD`, `LOAN_MISS_DAYS`, `CALM_DAYS_PER_HEART`, `RIVAL_PREFIX`, `RIVAL_SUFFIX`, `PERKS`, `pk`, `emptyMeta`, `visionFor`, `buyPerk`, `EVENT_HINTS`, `STOCKS`, `STK`, `STOCK_FEE`, `DIV_PERIOD`, `LOAN_VAR_DISC`, `LOAN_EARLY_FEE`, `PROPS`, `PROP`, `PROP_MAX`, `PROP_APPREC`, `PROP_SELL`, `PROP_TAX`, `LUX`, `LUXM`, `LUX_NW`, `luxSum`, `HOMES`, `HOMEM`, `MORT_DOWN`, `MORT_RATE`, `MORT_DAYS`, `MORT_MISS`, `HOME_SELL`, `HOME_FORECLOSE`, `homesValue`, `personalDebt`, `OFFLINE_MIN_MS`, `OFFLINE_MAX_MS`, `OFFLINE_DAYS_PER_HOUR`, `TAX_BRACKETS`, `bracketTax`

### `public/js/engine/macro-supply.js`

`ECON`, `OIL_SHARE`, `FX_SHARE`, `ECON_INC_SECS`, `INCOME_BRACKETS`, `TAX_DEBT_INT`, `TAX_DEBT_DAYS`, `TAX_WARN_DAYS`, `defEcon`, `econOf`, `_ex`, `econOil`, `econFx`, `realFx`, `rateIdx`, `purchasingPower`, `econCycle`, `econDemand`, `costIdx`, `priceIdx`, `bracketOf`, `pctTxt`, `econTick`, `repriceLoan`, `SUPPLY_DISC`, `SUPPLY_CAP`, `SUPPLY`, `INSAAT_CAPEX`, `MEDYA_ADS`, `supplyTick`, `supplyDisc`, `insaatCov`, `capexMul`, `ownsSec`, `secDemandMul`, `DEFENSIVE`, `supplyFrom`, `supplyFlow`

### `public/js/data/holding-defs.js`

`CSUITE`, `CSU`, `CS_MAX`, `csCost`, `csWage`, `CS_TRANSFER_LVL`, `CS_TRANSFER_MUL`, `csl`, `SALARY_TIERS`, `DIV_WITHHOLD`, `DIV_SAFE`, `DIV_GREEDY`, `MARKET_BASE`, `ANTITRUST_SHARE`, `ANTITRUST_COOLDOWN`, `MEGA`, `MEGAM`, `megaDone`, `REGIONS`, `REG`, `TIER_NAMES`, `TIER_RANK`, `LEADER_BONUS`, `REG_RULES`, `regRule`, `PROFILES`, `applyProfile`, `GOAL_PERIOD`, `GOAL_DAYS`, `GOAL_OFFER_DAYS`, `GOAL_REP`, `GOAL_FAIL_REP`, `SPECS`, `SPEC_LVL`, `SPEC_SWITCH`, `specOf`, `refPrice`, `TENDER_PERIOD`, `TENDER_BID_DAYS`, `TENDER_KINDS`, `BID_MIN`, `BID_MAX`, `BID_DEF`, `OVERRUN_MIN`, `OVERRUN_MAX`, `TENDER_DEPOSIT`, `TENDER_REP_WIN`, `TENDER_REP_LOSS`, `RIVAL_LO`, `RIVAL_HI`, `LOAD_BASE`, `LOAD_MAX`, `FAST_DAYS`, `FAST_LOAD`, `FAST_WIN`, `NEGO_ROUNDS`, `NEGO_BLOCK_DAYS`, `NEGO_FLOOR_MIN`, `NEGO_FLOOR_MAX`, `NEGO_MEM_DAYS`, `SELLERS`, `NEGO_OFFERS`, `TURN_DAYS`, `TURN_OK_DAYS`, `TURN_POP`, `UNLOCK_FIN_NW`, `UNLOCK_HOLD_NW`, `RESTRUCT_DAYS`, `RESTRUCT_OK_DAYS`, `POLICIES`, `TP_STEPS`, `SL_STEPS`, `rnd`

### `public/js/engine/state.js`

`createState`, `defBoard`, `defPolicies`, `migrate`

### `public/js/engine/formulas.js`

`_modCache`, `modMul`, `modMulRaw`, `repTarget`, `repMul`, `mgrMul`, `MGR_TIERS`, `mgrTier`, `hasMgr`, `MODES`, `MODE`, `secMode`, `rivalPressure`, `lvlMul`, `basePrice`, `unitCost`, `unitCostBase`, `branchUnit`, `megaDemand`, `maxCashiers`, `rentOf`, `leaderMul`, `propRegMul`, `propRent`, `propCost`, `propNet`, `marketHeat`, `recession`, `propSellMul`, `propTick`, `capacity`, `secModDemand`, `demandAt`, `demandCore`, `regDemand`, `wageMulOf`, `wagesOf`, `directorWage`, `regOf`, `secRegCount`, `SAT_K`, `satMulN`, `satC`, `satCount`, `satMul`, `satGain`, `satLine`, `openCost`, `cooMul`, `upgradeCost`, `campaignCost`, `loanRateOf`, `loanPrin`, `loanPayoff`, `loanDebt`, `xItem`, `xBook`, `portfolioValue`, `propsValue`, `megaValue`, `companyValue`, `personalNet`, `netWorth`, `wealthSheet`, `rankIdxOf`, `curRank`, `rankOf`, `bankOpen`, `log`, `addRep`, `loseHeart`, `startRestructuring`

### `public/js/engine/sector-mech.js`

`clamp01`, `pctSign`, `pct0`, `mxWages`, `mxCapex`, `mxKafeTarget`, `mxTurTarget`, `MX_KAFE_GAIN`, `MX_MARKET_DAYS`, `MX_GALERI_FREE`, `MX_LOJ_WEAR`, `MX_TEL_STEP`, `MX_TEL_MAX`, `MECH`, `mxCalc`, `mxDirty`, `MX_ONE`, `mxOf`, `mxRead`, `mxC`, `mechDemand`, `mechCap`, `mechUnit`, `mechDemandSS`, `mechSS`, `mechSpoil`, `mechBuy`, `mechTick`, `mechNeed`, `mechCost`, `mechDo`, `mechInfo`

### `public/js/engine/regions-tutorial-goals.js`

`regionOpen`, `regionStats`, `leaderTick`, `TUT`, `TUTM`, `tutStep`, `tutTick`, `TUT_FLAG`, `checkUnlocks`, `regionRulesTick`, `GOAL_KINDS`, `GOALK`, `goalReward`, `goalsTick`

### `public/js/engine/tenders.js`

`tenderTick`, `tenderBeat`, `secLoad`, `tenderLoad`, `tenderReady`, `tenderQual`, `tenderWinP`, `contractsTick`, `sum30`, `profit30`, `csWages`, `marketShare`, `upgradeAllPlan`, `STAFF_FEE_DAYS`, `staffPlan`

### `public/js/engine/automation.js`

`crisisPolicy`, `expectFx`, `policyPick`, `POLICY_WHO`, `AUTO_KEYS`, `AUTO_LBL`, `autoTxt`, `newBranchAuto`, `modeCheck`, `newBranch`, `STOCK_DAYS`, `LOW_STOCK_DAYS`, `stockDaily`, `stockDaysLeft`, `ALERT_MUTE_DAYS`, `LOSS_ALERT_DAYS`, `PRICE_HI`, `ALERT_DEF`, `lostProfit`, `branchIssues`, `alertsOf`, `stockAllPlan`, `buyStockQty`, `STRATS`, `STRAT`, `STRAT_DEF`, `PAY_FLOOR`, `PAY_TODAY`, `stratOf`, `popPriceFx`, `popSS`, `stockBand`, `tipPlan`, `managerPlan`

### `public/js/engine/simulation.js`

`simDay`

### `public/js/engine/director-events.js`

`directorRegion`, `DIR_MIN_GAIN`, `directorAct`, `pickEvent`, `triggerEvent`, `FEED_MAX`, `FEED_CAT_MAX`, `FEED_CATS`, `FEED_EMOJI`, `newsCat`, `pushNews`

### `public/js/systems/news-crisis.js`

`mpkExpect`, `mpkWord`, `TAX_PREVIEW`, `taxPreview`, `newsAhead`, `BK_GAP`, `holdDistress`, `holdBankrupt`, `BIG_TENDER_RANK`, `BIG_TENDER_P`, `BIG_TENDER_MUL`, `bigTender`, `PRESS_DAYS`, `PRESS_GAP`, `PRESS_CD`, `PRESS_MIN_DAY`, `PRESS_MIN_BR`, `PRESS_DEMAND`, `PRESS_DECAY`, `PRESS_OVER`, `PRESS_SHARE`, `PRESS_LEV`, `PRESS_MAXP`, `defPress`, `pressRev`, `hotSecs`, `pressLev`, `PRESS`, `pressOf`, `pressCost`, `pressAvail`, `pressAuto`, `pressOpen`, `pressResolve`, `pressTick`

### `public/js/systems/market-offline-cards.js`

`initMarket`, `gauss`, `pct`, `marketTick`, `offlineDays`, `offlineSummary`, `simulateOffline`, `applyOffline`, `spawnCard`, `applyFx`, `resolveCard`, `branchValue`, `rivalTick`

### `public/js/systems/rival-holdings.js`

`HOLD_K`, `HOLD_RANK`, `HOLD_MOVE`, `HOLD_WAR_DAYS`, `HOLD_DEFS`, `defHoldings`, `CRISIS_RANK`, `CRISIS_WARN`, `CRISIS_FIRST`, `CRISIS_GAP`, `CRISIS_CRASH`, `AUSTERITY`, `CRISIS_PH`, `CRISIS_NEXT`, `defCrisis`, `crisisFx`, `crisisMul`, `crisisTick`, `homeTick`, `holdTick`, `holdCollapse`, `holdBoard`, `holdPlace`

### `public/js/systems/valuation-ma.js`

`VAL_DAYS`, `RIVAL_VAL_DAYS`, `brandMul`, `branchMV`, `marketValue`, `rivalEstProfit`, `HOLD_STYLE`, `HOLD_SPARE`, `HOLD_STEP`, `HOLD_STAKE_MAX`, `HOLD_PACT_MIN`, `HOLD_TAKE_MIN`, `HOLD_TAKE_RANK`, `HOLD_RESPAWN`, `HOLD_TAKE_BR`, `holdStyle`, `holdExtra`, `holdVal`, `holdBranches`, `holdPrem`, `stakePrice`, `takePrice`, `stakesValue`, `stakeDiv`, `holdSecMul`, `holdAI`, `sectorRev`, `holdAbsorb`

### `public/js/systems/execs-ipo.js`

`EXEC_FIRST`, `EXEC_LAST`, `EXEC_PROMO_DAYS`, `EXEC_SEV_DAYS`, `EXEC_BONUS_DAYS`, `EXEC_PROMO_DISC`, `pickOf`, `execNew`, `execOf`, `execKpi`, `execTick`, `IPO_RANK`, `IPO_MIN_CV`, `IPO_MIN_DAY`, `IPO_SHARES`, `IPO_FEE`, `IPO_DISC`, `IPO_FLOATS`, `IPO_CONTROL`, `IPO_TICKER`, `ownShare`, `ipoReqs`, `ipoCheck`, `ipoConfTarget`, `ipoTick`, `stockFund`, `holdRespawn`, `ACH_REP`, `ACH`, `achCount`, `achTick`

### `public/js/engine/credit.js`

`creditRoom`, `loanLimit`, `STARTER_LOAN`, `STARTER_TERM`, `starterLoan`, `SUPPLIER_DAYS`, `branchProfitable`, `supplierLine`, `SUP_USED`, `supUsedToday`, `supplierFloor`, `supplierDrew`, `stockFloor`, `propPrice`, `periodTax`, `loanRate`, `LEV_FREE`, `LEV_PREM`, `COV_MIN`, `COV_OK`, `COV_WARN`, `COV_HEART`, `COV_CASH_DAYS`, `leverage`, `levPrem`, `coverage`, `covTick`, `LOAN_MIN`, `LOAN_MAX_N`, `loanQuote`, `RISK_TXT`, `creditBlockers`, `cashStatus`, `payCalendar`, `altFinance`

### `public/js/engine/actions.js`

`ACTIONS`

### `public/js/engine/act.js`

`negoSeller`, `negoClose`, `turnCheck`, `turnTick`, `turnDebtTotal`, `mgrHireFee`, `specSwitchCost`, `csTransferCost`, `divPool`, `FROZEN`, `act`, `botRun`

### `public/js/ui/format-audio.js`

`money`, `narrowMQ`, `moneyTop`, `qty`, `esc`, `params`, `muted`, `actx`, `noiseBuf`, `audio`, `tone`, `noise`, `SFX`

### `public/js/ui/app-save.js`

`$`, `st`, `speed`, `tab`, `view`, `loanTerm`, `loanVar`, `finTab`, `DAY_SEC`, `acc`, `dirty`, `holdUntil`, `lastRender`, `pointerDown`, `best`, `inAction`, `botRunning`, `freshCards`, `flashToggles`, `META_KEY`, `meta`, `loadMeta`, `saveMeta`, `toastSeen`, `onLog`, `onHeart`, `onRankUp`, `onRestructure`, `onCard`, `toast`, `showRankUp`, `confetti`, `saveState`, `TAB_ID`, `saveWarn`, `save`, `claimTab`, `exportSave`, `parseSave`, `loadSave`, `startGame`

### `public/js/ui/offline-hud.js`

`offlineOpen`, `offlineSum`, `checkOffline`, `startProfile`, `newGame`, `doAction`, `knownIds`, `markNewBranches`, `disp`, `animNumbers`, `lastFloat`, `lastPops`, `spawnPops`, `floatProfit`, `TAB_LABEL`, `tabLock`, `tabLockText`, `onUnlock`, `sumOpen`, `renderSum`, `toggleSum`, `goalCard`, `tutCard`

### `public/js/ui/top-cards.js`

`rankTier`, `PAGE_SUB`, `rankProg`, `coKey`, `renderCo`, `renderTop`, `tipText`, `alertsOpen`, `alertHTML`, `cardHTML`, `renderCardModal`, `negoHTML`, `renderNegoModal`

### `public/js/ui/sectors.js`

`branchCard`, `popStars`, `stratCompare`, `stratCard`, `sectorSummary`, `synChips`, `shareChip`, `bulkRow`, `supplyLine`, `SEC_CATS`, `SEC_CAT`, `secCat`, `secTrend`, `secHealth`, `secPortfolioCard`, `renderSectors`, `renderSectorDetail`, `mechRow`, `leverCard`, `modeCard`, `brFilter`, `brView`, `stockDaysSel`, `stockBar`, `branchRow`

### `public/js/ui/holding.js`

`specCard`, `holdTab`, `copySel`, `secCfgOpen`, `HOLD_TABS`, `renderHolding`, `renderMarkets`, `renderGoals`, `crisisBanner`, `renderCrisis`, `renderRivals`, `holdOpen`, `holdCard`, `renderAch`

### `public/js/ui/wealth-board.js`

`renderWealth`, `renderHomes`, `renderHoldingMain`, `renderBoard`, `renderPolicy`, `renderCSuite`, `renderMega`

### `public/js/ui/finance-tenders.js`

`renderFinance`, `tenderOk`, `tenderMargin`, `tenderFast`, `OVER_AVG`, `tenderQuote`, `tenderQuoteHTML`, `readyHTML`, `renderTenders`, `tenderSlide`, `stockSpark`, `nextStep`, `renderIPO`, `renderStocks`, `renderEstate`, `negoBtn`, `renderTurnarounds`

### `public/js/ui/bank.js`

`quoteLine`, `renderCashCard`, `renderAltFinance`, `renderBank`, `renderReport`

### `public/js/ui/news-prestige.js`

`feedTab`, `renderNews`, `renderSettings`, `renderPanel`, `renderAll`, `showEnd`, `prestigeStage`, `openPrestige`, `renderPrestige`

### `public/js/ui/charts.js`

`CH_IN`, `CH_OUT`, `avgOf`, `kpiTile`, `spark`, `growthPct`, `renderTerminal`, `PRIO_SHOW`, `priorityItems`, `prioOpen`, `renderPriority`, `recentNews`, `CW`, `CHh`, `isDesk`, `wideChart`, `yScale`, `yAxis`, `legend`, `svgWrap`, `noData`, `chartIncExp`, `lineChart`, `chartValue`, `chartCashDebt`, `hBars`, `chartSectorRev`, `chartBranches`, `renderSupply`, `renderEcon`, `FC_DAYS`, `FC_BASE`, `cashForecast`, `chartForecast`, `forecastNote`, `EXP_COLORS`, `expenseParts`, `chartExpense`, `renderCharts`, `drawChart`

### `public/js/ui/city.js`

`city`, `cx`, `walkers`, `trucks`, `floats`, `cityTime`, `layout`, `cityFresh`, `bornAt`, `layoutKey`, `cityLayout`, `SKY_KEYS`, `skyAt`, `easeOutBack`, `drawCity`

### `public/js/ui/input.js`

`CONFIRM_A`, `focusBranch`, `panelClick`, `showTip`, `renderTitle`, `FOCUSABLE`, `textarea`, `shownEl`, `openModal`, `modalReturn`, `syncModalFocus`

### `public/js/ui/loop.js`

`NEWS_ATMOS`, `tickPxPerSec`, `rebuildTicker`, `tickerState`, `tickerPlay`, `tickDays`, `last`, `loop`

### `public/js/ui/debug.js`

_yok_
