// ==========================================
// 1. STATE, STORAGE, SYARIAH SET & IDX HELPERS
// ==========================================
let screenerData = null, fullTickerJson = null, currentChartData = null;
let currentTicker = 'BBCA', activeChartTF = '1d', screenerTF = '1d';
let activeScreenerTab = 'all', activeSection = 'crt', activeSubFilter = 'ALL';
let confluenceMinScore = 2, confluenceBiasFilter = 'ALL';
let isScreenerFullscreen = false, isChartFullscreen = false;
let renderedTickersList = [];

let pinnedTickers = JSON.parse(localStorage.getItem('gozi_pinned_tickers')) || ['BBCA', 'BUMI', 'DEWA'];
let tradeLotSize = parseInt(localStorage.getItem('gozi_lot_size')) || 100;
document.getElementById('input-lot-size').value = tradeLotSize;

// SYARIAH ONLY FILTER (ISSI / JII / DES OJK)
let syariahOnly = localStorage.getItem('gozi_syariah_only') === 'true';
const ISSI_FALLBACK_SET = new Set([
  'AADI','AALI','ABMM','ACES','ACST','ADHI','ADMF','ADMR','ADRO','AGII','AKRA','ALDO','AMFG','AMMN','AMRT','ANJT','ANTM','APLN','ARCI','ARNA','ASII','ASRI','ASSA','AUTO','AVIA',
  'BANK','BELI','BEST','BFIN','BIRD','BISI','BJBR','BJTM','BKSL','BLUE','BMTR','BOLT','BRIS','BRMS','BRPT','BSDE','BSIM','BSSR','BTPS','BUDI','BUKA','BUMI','BYAN',
  'CAMP','CARS','CEKA','CENT','CHEK','CINT','CLEO','CMNP','CMRY','CPIN','CPRO','CSAP','CTRA','CUAN',
  'DART','DAYA','DEWA','DGIK','DILD','DMAS','DMMX','DOID','DRMA','DSNG','DSSA',
  'ECII','EKAD','ELSA','EMTK','ENRG','EPMT','ERAA','ERAL','ESSA','EXCL',
  'FAST','FILM','FISH','FLMC','FPNI','FREN',
  'GEMS','GGRP','GJTL','GOOD','GOTO','GPRA','GSMF','GTBO',
  'HAIS','HDFA','HEAL','HERO','HMSP','HOKI','HRTA','HRUM',
  'ICBP','IGAR','IMAS','IMJS','IMPC','INAF','INAI','INCO','INDF','INDY','INKP','INTP','IPCC','IPCM','ISAT','ISSP','ITMG',
  'JAST','JAYA','JECC','JSMR','JTPE',
  'KAEF','KBLI','KBLM','KDSI','KEEN','KIJA','KKGI','KLBF','KMDS','KOBX','KOIN','KPIG','KRAS',
  'LION','LMPI','LPKR','LPPF','LSIP','LTLS',
  'MAIN','MAPI','MAPA','MARK','MBAP','MBMA','MCAS','MDKA','MEDC','META','MFMI','MGRO','MIDI','MIKA','MKPI','MLBI','MLIA','MLPL','MMIX','MNCN','MPMX','MPPA','MPRO','MRAT','MSIN','MTDL','MTEL','MTLA','MTMH','MYOH','MYOR',
  'NCKL','NETV','NFCX','NICE','NICL','NRCA',
  'OKAS','OMED',
  'PANI','PANR','PBID','PCAR','PDES','PEGE','PGAS','PGEO','PJAA','PKPK','PLIN','PMMP','PNBS','PNGO','POWR','PPRE','PRDA','PSAB','PSGO','PTBA','PTPP','PTRO','PWON','PYFA',
  'RAJA','RALS','RANC','RATU','RDTX','REAL','RIGS','ROTI','RUNS',
  'SAME','SAMF','SCCO','SCMA','SGER','SHID','SIDO','SILO','SIMP','SIPD','SKBM','SKLT','SMAR','SMBR','SMDR','SMGR','SMKL','SMMA','SMMT','SMRA','SMSM','SOCI','SOHO','SONA','SPMA','SPTO','SRAJ','SRTG','SSIA','SSMS','STAA','STAR','STTP','SULI','SUPR',
  'TAPG','TARA','TBIG','TCID','TEBE','TFAS','TGKA','TINS','TIRA','TKIM','TLKM','TMAS','TMPO','TOBA','TOTL','TOTO','TOWR','TPIA','TRGU','TRIN','TRIS','TRJA','TRST','TSPC','TUGU','TYRE',
  'UANG','UCID','ULTJ','UNIC','UNIQ','UNTR','UNVR','URBN',
  'VICI','VINS','VOKS',
  'WEGE','WEHA','WIFI','WIIM','WIKA','WINS','WOOD','WOWS','WSBP','WSKT','WTON',
  'YPAS','YULE',
  'ZINC','ZONE'
]);

function isSyariahTicker(stockObj) {
  if (!stockObj) return false;
  if (typeof stockObj.is_syariah === 'boolean') return stockObj.is_syariah;
  return ISSI_FALLBACK_SET.has((stockObj.ticker || '').toUpperCase());
}

function syncSyariahToggleUI() {
  const btn = document.getElementById('btn-syariah-toggle');
  if (!btn) return;
  btn.className = syariahOnly
    ? 'px-2 py-1 rounded-xs border border-[#4af6c3] bg-[#4af6c3]/15 text-[10px] font-bold tracking-wider flex items-center space-x-1 transition'
    : 'px-2 py-1 rounded-xs border t-border t-bg-sub t-text-muted hover:text-white text-[10px] font-bold tracking-wider flex items-center space-x-1 transition';
  if (syariahOnly) btn.style.color = 'var(--bull)';
  else btn.style.color = '';
}

function toggleSyariahOnly() {
  syariahOnly = !syariahOnly;
  localStorage.setItem('gozi_syariah_only', syariahOnly ? 'true' : 'false');
  syncSyariahToggleUI();
  renderStockList();
  if (!document.getElementById('symbol-search-modal').classList.contains('hidden') && typeof renderSymbolSearchList === 'function') {
    renderSymbolSearchList();
  }
  showToast(syariahOnly ? '[SYARIAH] Filter ISSI: AKTIF' : 'Filter Syariah: NONAKTIF');
}
syncSyariahToggleUI();

// INDICATOR CONFIG
const DEFAULT_IND_CONFIG = {
  instVwap: {
    active: false, visible: true, anchor: 'MTD',
    colorVwap: '#fb8b1e', widthVwap: 2,
    showDev1: true, colorDev1: '#38bdf8',
    showDev2: true, colorDev2: '#a855f7',
    showDev3: false, colorDev3: '#f43f5e'
  },
  autoHarmonic: {
    active: false, visible: true, minScore: 60, fibTol: 0.03,
    bullColor: '#4af6c3', bearColor: '#ff433d', przColor: '#fb8b1e',
    showPrz: true, showTargets: true
  },
  ma1: { active: true, visible: true, type: 'EMA', period: 9, color: '#00d2ff', width: 1.5 },
  ma2: { active: true, visible: true, type: 'EMA', period: 14, color: '#fb8b1e', width: 1.5 },
  crt: { active: true, visible: true },
  divLines: { active: false, visible: true, bullColor: '#4af6c3', bearColor: '#ff433d' },
  autoPattern: { active: false, visible: true, bullColor: '#4af6c3', bearColor: '#ff433d' },
  autoFibo: { active: false, visible: true, color: '#eab308', goldenColor: '#fb8b1e' },
  flow: { active: false, visible: true, color: '#a855f7' },
  rsi: { active: true, visible: true, period: 14, color: '#a855f7', showMa: true, maPeriod: 14, maColor: '#fb8b1e' },
  stoch: { active: true, visible: true, rsiLen: 10, stochLen: 10, smoothK: 5, smoothD: 5, colorK: '#0068ff', colorD: '#fb8b1e' },
  macd: { active: false, visible: true, fast: 12, slow: 26, sig: 9, colorLine: '#0068ff', colorSig: '#fb8b1e' }
};

function loadSavedIndConfig() {
  const saved = JSON.parse(localStorage.getItem('gozi_bbg_ind_v6')) || {};
  const merged = JSON.parse(JSON.stringify(DEFAULT_IND_CONFIG));
  Object.keys(merged).forEach(k => {
    if (saved[k]) merged[k] = { ...merged[k], ...saved[k] };
  });
  return merged;
}
let indConfig = loadSavedIndConfig();

let favoriteIndicators = JSON.parse(localStorage.getItem('gozi_fav_indicators')) || ['instVwap', 'autoHarmonic', 'ma1', 'ma2', 'rsi', 'stoch'];
let activeCatalogCategory = 'ALL';

const INDICATOR_CATALOG_META = [
  { key: 'instVwap', title: 'Institutional Anchored VWAP (Calendar + +-sigma)', cat: 'OVERLAY', author: 'Gozi Inst.', desc: 'VWAP berbasis kalender (WTD/MTD/QTD/YTD) dengan pita deviasi standar +-1, +-2, +-3' },
  { key: 'autoHarmonic', title: 'Auto Harmonic Patterns & PRZ Engine', cat: 'HARMONIC', author: 'Gozi Engine', desc: 'Gartley, Bat, Alt Bat, Butterfly, Crab, Deep Crab, Cypher, Shark (OXABC), 5-0 + PRZ & TP/SL' },
  { key: 'ma1', title: 'Moving Average #1 (EMA / SMA)', cat: 'OVERLAY', author: 'Gozi Core', desc: 'Moving Average cepat untuk struktur tren & momentum' },
  { key: 'ma2', title: 'Moving Average #2 (EMA / SMA)', cat: 'OVERLAY', author: 'Gozi Core', desc: 'Moving Average sekunder untuk konfirmasi crossover' },
  { key: 'crt', title: 'CRT Dynamic Levels & Signals', cat: 'HARMONIC', author: 'Gozi SMC', desc: 'Candle Range Theory CRTH, 50% Midpoint, CRTL, dan status Potential/Confirmed' },
  { key: 'divLines', title: 'Visual Divergence Lines (RSI / Stoch / MACD)', cat: 'OSCILLATOR', author: 'Gozi Engine', desc: 'Garis konfirmasi Regular & Hidden Divergence langsung pada harga dan osilator' },
  { key: 'autoPattern', title: 'Auto Chart & Candlestick Patterns (35)', cat: 'HARMONIC', author: 'Gozi Engine', desc: 'Deteksi otomatis pola geometris (H&S, Double Top/Bottom, Triangle, Wedge, Cup & Handle)' },
  { key: 'autoFibo', title: 'Auto-Fibonacci Retracement (IDX Tick)', cat: 'OVERLAY', author: 'Gozi Core', desc: 'Level Fibonacci otomatis dengan pembulatan fraksi harga BEI' },
  { key: 'flow', title: 'Institutional Volume Flow Proxy', cat: 'OVERLAY', author: 'Gozi Inst.', desc: 'Kurva akumulasi/distribusi berbasis tekanan close, RVOL, dan OBV' },
  { key: 'rsi', title: 'Relative Strength Index (RSI + SMA)', cat: 'OSCILLATOR', author: 'Gozi Core', desc: 'Osilator RSI dengan garis Moving Average internal' },
  { key: 'stoch', title: 'Stochastic RSI (10,10,5,5)', cat: 'OSCILLATOR', author: 'Gozi Core', desc: 'Momentum presisi Stochastic RSI %K dan %D' },
  { key: 'macd', title: 'MACD (12,26,9)', cat: 'OSCILLATOR', author: 'Gozi Core', desc: 'Moving Average Convergence Divergence dengan histogram' }
];

// ==========================================
// CANDLESTICK APPEARANCE & MULTI-THEME PRESETS (#HEX + SAVE / SAVE AS)
// ==========================================
const DEFAULT_APPEARANCE_PRESETS = {
  'GOZI Graphite': {
    bodyUp:'#26a69a',bodyDown:'#ef5350',wickUp:'#26a69a',wickDown:'#ef5350',
    bdrUp:'#26a69a',bdrDown:'#ef5350',showBorder:false,crtConf:'#26a69a',crtPot:'#f5a524'
  },
  'Bloomberg Mint/Red': {
    bodyUp: '#4af6c3', bodyDown: '#ff433d', wickUp: '#4af6c3', wickDown: '#ff433d',
    bdrUp: '#4af6c3', bdrDown: '#ff433d', showBorder: false, crtConf: '#4af6c3', crtPot: '#fb8b1e'
  },
  'Monochrome Institutional': {
    bodyUp: '#e2e8f0', bodyDown: '#334155', wickUp: '#94a3b8', wickDown: '#64748b',
    bdrUp: '#f8fafc', bdrDown: '#475569', showBorder: true, crtConf: '#38bdf8', crtPot: '#fb8b1e'
  },
  'Emerald & Rose': {
    bodyUp: '#10b981', bodyDown: '#f43f5e', wickUp: '#10b981', wickDown: '#f43f5e',
    bdrUp: '#10b981', bdrDown: '#f43f5e', showBorder: false, crtConf: '#34d399', crtPot: '#f59e0b'
  }
};

let customAppearancePresets = JSON.parse(localStorage.getItem('gozi_custom_themes_v1')) || {};
let activeAppearancePresetName = localStorage.getItem('gozi_active_theme_name_v1') || 'GOZI Graphite';

function getAllAppearancePresets() {
  return { ...DEFAULT_APPEARANCE_PRESETS, ...customAppearancePresets };
}

let appearance = JSON.parse(localStorage.getItem('gozi_bbg_appearance_v3'))
  || JSON.parse(JSON.stringify(getAllAppearancePresets()[activeAppearancePresetName] || DEFAULT_APPEARANCE_PRESETS['Bloomberg Mint/Red']));

function renderAppearancePresetDropdown() {
  const sel = document.getElementById('appearance-preset-select');
  const lbl = document.getElementById('active-theme-name-lbl');
  const delBtn = document.getElementById('btn-del-preset');
  if (!sel) return;
  const all = getAllAppearancePresets();
  if (!all[activeAppearancePresetName]) activeAppearancePresetName = 'Bloomberg Mint/Red';
  sel.innerHTML = Object.keys(all).map(name => {
    const isBuiltIn = Boolean(DEFAULT_APPEARANCE_PRESETS[name]);
    return `<option value="${name}" ${name === activeAppearancePresetName ? 'selected' : ''}>${name}${isBuiltIn ? '' : ' [CUSTOM]'}</option>`;
  }).join('');
  if (lbl) lbl.textContent = activeAppearancePresetName;
  if (delBtn) delBtn.disabled = Boolean(DEFAULT_APPEARANCE_PRESETS[activeAppearancePresetName]);
}

function selectAppearancePreset(name) {
  const all = getAllAppearancePresets();
  if (!all[name]) return;
  activeAppearancePresetName = name;
  localStorage.setItem('gozi_active_theme_name_v1', name);
  appearance = JSON.parse(JSON.stringify(all[name]));
  localStorage.setItem('gozi_bbg_appearance_v3', JSON.stringify(appearance));
  syncAppearanceInputs();
  applyAppearance();
  renderAppearancePresetDropdown();
  showToast(`Tema "${name}" diterapkan.`);
}

function saveCurrentAppearancePreset() {
  if (DEFAULT_APPEARANCE_PRESETS[activeAppearancePresetName]) {
    saveAsAppearancePreset();
    return;
  }
  customAppearancePresets[activeAppearancePresetName] = JSON.parse(JSON.stringify(appearance));
  localStorage.setItem('gozi_custom_themes_v1', JSON.stringify(customAppearancePresets));
  localStorage.setItem('gozi_bbg_appearance_v3', JSON.stringify(appearance));
  renderAppearancePresetDropdown();
  showToast(`Perubahan disimpan ke tema "${activeAppearancePresetName}".`);
}

function saveAsAppearancePreset() {
  const name = prompt('Nama tema candlestick baru:', 'Gozi Custom Theme');
  if (!name || !name.trim()) return;
  const cleanName = name.trim();
  if (DEFAULT_APPEARANCE_PRESETS[cleanName]) {
    showToast('Nama tema bawaan tidak boleh ditimpa. Gunakan nama lain.');
    return;
  }
  customAppearancePresets[cleanName] = JSON.parse(JSON.stringify(appearance));
  activeAppearancePresetName = cleanName;
  localStorage.setItem('gozi_custom_themes_v1', JSON.stringify(customAppearancePresets));
  localStorage.setItem('gozi_active_theme_name_v1', cleanName);
  localStorage.setItem('gozi_bbg_appearance_v3', JSON.stringify(appearance));
  renderAppearancePresetDropdown();
  showToast(`Tema baru "${cleanName}" berhasil disimpan.`);
}

function deleteAppearancePreset() {
  if (DEFAULT_APPEARANCE_PRESETS[activeAppearancePresetName]) return;
  delete customAppearancePresets[activeAppearancePresetName];
  localStorage.setItem('gozi_custom_themes_v1', JSON.stringify(customAppearancePresets));
  selectAppearancePreset('Bloomberg Mint/Red');
}

const SECTION_CONFIG = {
  confluence: { defaultSort: 'CONF_DESC', pills: [] },
  crt: { defaultSort: 'TX_DESC', pills: [
    { id: 'ALL', label: 'Semua CRT' }, { id: 'BULL_CRT', label: 'Bullish CRT' }, { id: 'BEAR_CRT', label: '[BEAR] Bearish CRT' },
    { id: 'POTENTIAL', label: 'Potential' }, { id: 'CONFIRMED', label: 'Confirmed' }, { id: 'MID50_RECLAIM', label: 'Reclaim 50%' }
  ]},
  div: { defaultSort: 'TX_DESC', pills: [
    { id: 'ALL', label: 'Semua Divergence' }, { id: 'RSI_DIV', label: 'RSI Div' }, { id: 'MACD_DIV', label: 'MACD Div' },
    { id: 'STOCH_DIV', label: 'StochRSI Div' }, { id: 'OBV_DIV', label: 'OBV Div' }, { id: 'BULL_DIV', label: 'Bullish Div' }, { id: 'BEAR_DIV', label: '[BEAR] Bearish Div' }
  ]},
  smc: { defaultSort: 'TX_DESC', pills: [
    { id: 'ALL', label: 'Semua SMC/ICT' }, { id: 'SWEEP', label: 'Liquidity Sweep' }, { id: 'FVG', label: 'FVG' },
    { id: 'IFVG', label: 'Inversion FVG' }, { id: 'MSS', label: 'MSS / CHoCH' }, { id: 'OB_TAP', label: 'Order Block' }, { id: 'CISD', label: 'CISD' }
  ]},
  vol: { defaultSort: 'FLOW_DESC', pills: [
    { id: 'ALL', label: 'Semua Vol/Flow' }, { id: 'VOL_SPIKE', label: 'RVOL >= 2x' }, { id: 'HIGH_TX', label: 'Likuid >= 10M' },
    { id: 'LOW_VOL_PB', label: 'Low-Vol Pullback' }, { id: 'BO_RVOL', label: 'Breakout + RVOL' }, { id: 'DIP_ABSORP', label: 'Dip Absorption' }, { id: 'ACC_DIV', label: 'Accumulation Div' }
  ]},
  trend: { defaultSort: 'TX_DESC', pills: [
    { id: 'ALL', label: 'Semua Trend/Pola' }, { id: 'HAS_PATTERN', label: '[PAT] Auto Chart Pattern' }, { id: 'PERFECT', label: 'MA20>50>200' },
    { id: 'GOLDEN', label: 'Golden Cross' }, { id: 'PB_MA20', label: 'Pullback MA20' }, { id: 'OS_UP', label: 'Oversold Uptrend' }
  ]},
  hedge: { defaultSort: 'BETA_ASC', pills: [
    { id: 'ALL', label: 'Semua Defensif' }, { id: 'NEG_BETA', label: 'Negative Beta (<0)' },
    { id: 'LOW_BETA', label: 'Low Beta (0-0.5)' }, { id: 'OUT_IHSG', label: 'Outperform IHSG' }
  ]}
};

function isIndShown(key) { return Boolean(indConfig[key]?.active && indConfig[key]?.visible); }
function isPaneVisible(paneKey) { return isIndShown(paneKey); }

function showToast(msg) {
  const el = document.getElementById('toast-banner');
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

function fmtIDXPrice(val) {
  if (val === null || val === undefined || isNaN(val)) return '-';
  return Math.round(Number(val)).toLocaleString('id-ID');
}

function getIDXTickSize(price) {
  if (price < 200) return 1;
  if (price < 500) return 2;
  if (price < 2000) return 5;
  if (price < 5000) return 10;
  return 25;
}
function snapToIDXTick(price) {
  const tick = getIDXTickSize(price);
  return Math.round(price / tick) * tick;
}
function formatRupiahCompact(num) {
  const abs = Math.abs(num);
  if (abs >= 1e9) return `Rp ${(num / 1e9).toFixed(2)}M`;
  if (abs >= 1e6) return `Rp ${(num / 1e6).toFixed(1)}Jt`;
  if (abs >= 1e3) return `Rp ${Math.round(num / 1e3)}Rb`;
  return `Rp ${Math.round(num)}`;
}
function updateLotSize(val) {
  tradeLotSize = Math.max(1, parseInt(val) || 100);
  localStorage.setItem('gozi_lot_size', tradeLotSize);
  renderDrawings();
}

function saveGlobalPresetAsDefault() {
  localStorage.setItem('gozi_bbg_ind_v6', JSON.stringify(indConfig));
  localStorage.setItem('gozi_bbg_appearance_v3', JSON.stringify(appearance));
  localStorage.setItem('gozi_fav_indicators', JSON.stringify(favoriteIndicators));
  showToast('Default Layout & Warna Indikator tersimpan permanen.');
}

// ==========================================
// 2. THEME & FULL SCREEN
// ==========================================
let isDark = (localStorage.getItem('gozi_theme') || 'dark') === 'dark';
function applyThemeUI() {
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.classList.toggle('light', !isDark);
  document.getElementById('icon-sun').classList.toggle('hidden', isDark);
  document.getElementById('icon-moon').classList.toggle('hidden', !isDark);
}
function toggleTheme() {
  isDark = !isDark; localStorage.setItem('gozi_theme', isDark ? 'dark' : 'light'); applyThemeUI();
  chartStyle = {...chartDefaults(), ...preferences.read(settingsKey())};
  const cOpts = {
    layout: { background: { color: isDark ? '#0d1117' : '#f5f7fa' }, textColor: isDark ? '#9aa5b4' : '#475569' },
    grid: { vertLines: { color: isDark ? '#1a212c' : '#e2e8f0' }, horzLines: { color: isDark ? '#1a212c' : '#e2e8f0' } }
  };
  [mainChart, subChartsMulti[1]?.chart, subChartsMulti[2]?.chart, subChartsMulti[3]?.chart, rsiChart, stochChart, macdChart].forEach(c => c && c.applyOptions(cOpts));
  refreshStyle();
}
applyThemeUI();

function toggleTools(show = document.getElementById('left-drawing-bar').classList.contains('hidden')) {
  if (!show) setDrawTool('cursor');
  document.getElementById('left-drawing-bar').classList.toggle('hidden',!show);
  document.getElementById('tools-toggle').setAttribute('aria-expanded',String(show));
  preferences.write('tools',show);
  resizeWorkspace();
}

let drawerWasClosed;
function toggleChartFullscreen() {
  const range = mainChart.timeScale().getVisibleLogicalRange();
  isChartFullscreen = !isChartFullscreen;
  const topHdr = document.getElementById('terminal-top-header');
  const brdStrip = document.getElementById('market-breadth-strip');
  const chartToolbar = document.getElementById('chart-top-toolbar');
  const infoStrip = document.getElementById('ticker-info-strip');
  const scrDrawer = document.getElementById('screener-drawer');
  const scrResizer = document.getElementById('screener-drawer-resizer');
  const fsHud = document.getElementById('fs-ticker-hud');
  const ohlcBox = document.getElementById('ohlc-legend-box');

  if (isChartFullscreen) {
    drawerWasClosed = scrDrawer.classList.contains('hidden');
    topHdr.classList.add('hidden');
    brdStrip.classList.add('hidden');
    chartToolbar.classList.add('hidden');
    infoStrip.classList.add('hidden');
    scrDrawer.classList.add('hidden');
    scrResizer?.classList.add('hidden');
    fsHud.classList.remove('hidden');
    ohlcBox.classList.remove('t-bg-panel/80', 't-border');
    ohlcBox.classList.add('fs-transparent-hud');
  } else {
    topHdr.classList.remove('hidden');
    brdStrip.classList.remove('hidden');
    chartToolbar.classList.remove('hidden');
    infoStrip.classList.remove('hidden');
    scrDrawer.classList.toggle('hidden',drawerWasClosed || innerWidth<768);
    scrResizer?.classList.toggle('hidden',drawerWasClosed || innerWidth<768);
    fsHud.classList.add('hidden');
    ohlcBox.classList.add('t-bg-panel/80', 't-border');
    ohlcBox.classList.remove('fs-transparent-hud');
  }

  renderActiveIndicatorsLegend();
  renderAllOverlays();
  document.getElementById('terminal-workspace').classList.toggle('chart-full',isChartFullscreen);
  resizeAllCharts();
  if (range) mainChart.timeScale().setVisibleLogicalRange(range);
}
