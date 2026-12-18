/**
 * search-filter-ui.js
 * Klasifikasi Indeks & Papan Bursa BEI + Syariah & Watchlist Sync
 * Terintegrasi langsung dengan #symbol-search-modal pada index.html
 */
(function initGoziSearchFilterUI() {
  const STORAGE_KEY = 'gozi_search_filter_state_v2';

  const CATEGORY_LABELS = {
    ALL: 'All Stocks',
    LQ45_IDX30: 'LQ45 / IDX30',
    PAPAN_UTAMA: 'Papan Utama',
    PAPAN_PENGEMBANGAN: 'Papan Pengembangan',
    AKSELERASI_FCA: 'Akselerasi / FCA',
  };

  // Fallback daftar konstituen inti LQ45/IDX30 jika JSON screener belum menyertakan field index/board
  const CORE_LQ45_SET = new Set([
    'ACES','ADMR','ADRO','AKRA','AMMN','AMRT','ANTM','ARTO','ASII','BBCA',
    'BBNI','BBRI','BBTN','BMRI','BRIS','BRPT','BUKA','CPIN','CTRA','ESSA',
    'EXCL','GGRM','GOTO','HRUM','ICBP','INCO','INDF','INKP','INTP','ISAT',
    'ITMG','JPFA','JSMR','KLBF','MAPI','MBMA','MDKA','MEDC','MTEL','MYOR',
    'PGAS','PGEO','PTBA','SIDO','SMGR','SMRA','TLKM','TOWR','UNTR','UNVR'
  ]);

  let filterState = {
    category: 'ALL',
    syariah: localStorage.getItem('gozi_syariah_only') === 'true',
    watchlist: false,
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (CATEGORY_LABELS[saved.category]) filterState.category = saved.category;
      if (typeof saved.syariah === 'boolean') filterState.syariah = saved.syariah;
      if (typeof saved.watchlist === 'boolean') filterState.watchlist = saved.watchlist;
    }
  } catch (e) {
    // Ignore malformed storage
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filterState));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function injectStyles() {
    if (document.getElementById('gozi-search-filter-styles')) return;
    const style = document.createElement('style');
    style.id = 'gozi-search-filter-styles';
    style.textContent = `
      #searchCatBar {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        position: relative;
      }
      .gsf-dropdown {
        position: relative;
        display: inline-block;
      }
      .gsf-dd-trigger {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 2px;
        border: 1px solid var(--border-main, #1f2633);
        background: var(--bg-sub, #10141c);
        color: var(--text-main, #f0f4f8);
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .gsf-dd-trigger:hover {
        border-color: var(--accent, #fb8b1e);
      }
      .gsf-dd-trigger.has-cat {
        border-color: var(--accent, #fb8b1e);
        color: #000000;
        background: var(--accent, #fb8b1e);
        font-weight: 700;
      }
      .gsf-dd-caret {
        font-size: 9px;
        opacity: 0.8;
        transition: transform 0.15s ease;
      }
      .gsf-dropdown.open .gsf-dd-caret {
        transform: rotate(180deg);
      }
      .gsf-dd-menu {
        display: none;
        position: absolute;
        top: calc(100% + 4px);
        left: 0;
        min-width: 195px;
        background: var(--bg-panel, #090b0f);
        border: 1px solid var(--border-main, #1f2633);
        border-radius: 2px;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.75);
        padding: 4px;
        z-index: 9999;
      }
      .gsf-dropdown.open .gsf-dd-menu {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .gsf-dd-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        padding: 6px 9px;
        border: none;
        border-radius: 2px;
        background: transparent;
        color: var(--text-main, #f0f4f8);
        font-size: 11px;
        text-align: left;
        cursor: pointer;
      }
      .gsf-dd-item:hover {
        background: var(--bg-hover, #19202c);
      }
      .gsf-dd-item.active {
        background: var(--accent-soft, rgba(251, 139, 30, 0.14));
        color: var(--accent, #fb8b1e);
        font-weight: 700;
      }
      .gsf-toggle-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 2px;
        border: 1px solid var(--border-main, #1f2633);
        background: var(--bg-sub, #10141c);
        color: var(--text-muted, #8892a0);
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .gsf-toggle-btn:hover {
        color: var(--text-main, #f0f4f8);
        border-color: #434651;
      }
      .gsf-toggle-btn.active-syariah {
        background: rgba(74, 246, 195, 0.16);
        border-color: #4af6c3;
        color: #4af6c3;
        font-weight: 700;
      }
      .gsf-toggle-btn.active-watchlist {
        background: rgba(251, 139, 30, 0.18);
        border-color: #fb8b1e;
        color: #fb8b1e;
        font-weight: 700;
      }
      .gsf-reset-btn {
        display: none;
        align-items: center;
        gap: 4px;
        margin-left: auto;
        padding: 4px 8px;
        border-radius: 2px;
        border: 1px solid rgba(255, 67, 61, 0.45);
        background: rgba(255, 67, 61, 0.14);
        color: #ff433d;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .gsf-reset-btn:hover {
        background: rgba(255, 67, 61, 0.25);
      }
      .gsf-empty-box {
        padding: 36px 16px;
        text-align: center;
        color: var(--text-muted, #8892a0);
        font-size: 12px;
        line-height: 1.6;
      }
      .gsf-empty-title {
        color: var(--text-main, #f0f4f8);
        font-weight: 700;
        margin-bottom: 4px;
      }
      .gsf-empty-hint {
        color: var(--accent, #fb8b1e);
        font-size: 11px;
      }
    `;
    document.head.appendChild(style);
  }

  function buildFilterBar() {
    const modal = document.getElementById('symbol-search-modal');
    if (!modal) return;

    let catBar = document.getElementById('searchCatBar');
    if (!catBar) {
      const legacyBtn = document.getElementById('sym-cat-ALL');
      if (legacyBtn && legacyBtn.parentElement) {
        catBar = legacyBtn.parentElement;
        catBar.id = 'searchCatBar';
        catBar.classList.remove('overflow-x-auto');
      }
    }
    if (!catBar) return;

    catBar.innerHTML = `
      <div class="gsf-dropdown" id="gsfCatDropdown">
        <button type="button" class="gsf-dd-trigger" id="gsfCatTrigger" aria-haspopup="listbox" aria-expanded="false">
          <span id="gsfCatLabel">${CATEGORY_LABELS[filterState.category]}</span>
          <span class="gsf-dd-caret">▼</span>
        </button>
        <div class="gsf-dd-menu" id="gsfCatMenu" role="listbox">
          <button type="button" class="gsf-dd-item" data-val="ALL"><span>All Stocks</span><span class="gsf-check"></span></button>
          <button type="button" class="gsf-dd-item" data-val="LQ45_IDX30"><span>LQ45 / IDX30</span><span class="gsf-check"></span></button>
          <button type="button" class="gsf-dd-item" data-val="PAPAN_UTAMA"><span>Papan Utama</span><span class="gsf-check"></span></button>
          <button type="button" class="gsf-dd-item" data-val="PAPAN_PENGEMBANGAN"><span>Papan Pengembangan</span><span class="gsf-check"></span></button>
          <button type="button" class="gsf-dd-item" data-val="AKSELERASI_FCA"><span>Akselerasi / FCA</span><span class="gsf-check"></span></button>
        </div>
      </div>

      <button type="button" class="gsf-toggle-btn" id="gsfBtnSyariah" title="Filter saham Syariah (ISSI / JII)">
        ☪ Syariah
      </button>

      <button type="button" class="gsf-toggle-btn" id="gsfBtnWatchlist" title="Filter saham di Watchlist">
        ★ Watchlist
      </button>

      <button type="button" class="gsf-reset-btn" id="gsfBtnReset" title="Reset semua filter pencarian">
        ✕ Reset
      </button>
    `;

    const listEl = document.getElementById('sym-search-list');
    if (listEl && listEl.nextElementSibling) {
      const footerLeft = listEl.nextElementSibling.querySelector('span:first-child');
      if (footerLeft) footerLeft.id = 'gsfFooterCounter';
    }

    bindBarEvents();
  }

  // Helper klasifikasi indeks & papan BEI (mendukung metadata JSON maupun heuristic fallback)
  function matchesBoardOrIndex(s, category) {
    if (category === 'ALL') return true;

    const boardRaw = String(s.board || s.papan || s.listing_board || '').toUpperCase();
    const indexRaw = Array.isArray(s.indices)
      ? s.indices.join(' ').toUpperCase()
      : String(s.index || s.idx_group || '').toUpperCase();
    const statusRaw = String(s.status || s.notation || s.special_notation || '').toUpperCase();

    if (category === 'LQ45_IDX30') {
      if (s.is_lq45 || s.is_idx30 || indexRaw.includes('LQ45') || indexRaw.includes('IDX30')) {
        return true;
      }
      return CORE_LQ45_SET.has(s.ticker);
    }

    if (category === 'PAPAN_UTAMA') {
      if (boardRaw) return boardRaw.includes('UTAMA') || boardRaw === 'MAIN';
      // Fallback jika metadata board belum tersedia di JSON: likuiditas tinggi / non-penny
      return (s.tx_value_m || 0) >= 5 && (s.close || 0) >= 100;
    }

    if (category === 'PAPAN_PENGEMBANGAN') {
      if (boardRaw) return boardRaw.includes('PENGEMBANGAN') || boardRaw === 'DEVELOPMENT';
      return (s.tx_value_m || 0) < 5 && (s.close || 0) > 50;
    }

    if (category === 'AKSELERASI_FCA') {
      if (
        s.is_fca ||
        s.is_uma ||
        boardRaw.includes('AKSELERASI') ||
        boardRaw.includes('PEMANTAUAN') ||
        statusRaw.includes('FCA') ||
        statusRaw.includes('X')
      ) {
        return true;
      }
      // Fallback: harga di bawah Rp 50 (karakteristik papan akselerasi / FCA)
      return (s.close || 0) > 0 && (s.close || 0) < 50;
    }

    return true;
  }

  function syncSyariahState(enabled, source) {
    filterState.syariah = Boolean(enabled);
    saveState();
    localStorage.setItem('gozi_syariah_only', filterState.syariah ? 'true' : 'false');

    try {
      if (typeof syariahOnly !== 'undefined' && syariahOnly !== filterState.syariah) {
        if (source !== 'toolbar' && typeof window.toggleSyariahOnly === 'function') {
          window._gsfSyncingSyariah = true;
          window.toggleSyariahOnly();
          window._gsfSyncingSyariah = false;
        }
      }
    } catch (e) {
      // Ignore scope differences
    }

    const topBtn = document.getElementById('btn-syariah-toggle');
    if (topBtn) {
      topBtn.className = filterState.syariah
        ? 'px-2 py-1 rounded-xs border border-[#4af6c3] bg-[#4af6c3]/20 text-[#4af6c3] text-[10.5px] font-bold flex items-center space-x-1 transition'
        : 'px-2 py-1 rounded-xs border t-border t-bg-sub t-text-muted hover:text-white text-[10.5px] font-bold flex items-center space-x-1 transition';
    }

    if (source !== 'toolbar' && typeof window.renderStockList === 'function') {
      window.renderStockList();
    }

    updateControlsUI();
    renderFilteredSearchResults();
  }

  const origToggleSyariahOnly = window.toggleSyariahOnly;
  if (typeof origToggleSyariahOnly === 'function') {
    window.toggleSyariahOnly = function patchedToggleSyariahOnly() {
      origToggleSyariahOnly.apply(this, arguments);
      if (window._gsfSyncingSyariah) return;
      const isNowSyariah = localStorage.getItem('gozi_syariah_only') === 'true';
      syncSyariahState(isNowSyariah, 'toolbar');
    };
  }

  function applyInitialPersistedSync() {
    const currentLs = localStorage.getItem('gozi_syariah_only') === 'true';
    if (filterState.syariah !== currentLs) {
      syncSyariahState(filterState.syariah, 'init');
    }
  }

  function updateControlsUI() {
    const trigger = document.getElementById('gsfCatTrigger');
    const label = document.getElementById('gsfCatLabel');
    const items = document.querySelectorAll('#gsfCatMenu .gsf-dd-item');
    const btnSyariah = document.getElementById('gsfBtnSyariah');
    const btnWatchlist = document.getElementById('gsfBtnWatchlist');
    const btnReset = document.getElementById('gsfBtnReset');

    if (label) label.textContent = CATEGORY_LABELS[filterState.category] || 'All Stocks';
    if (trigger) trigger.classList.toggle('has-cat', filterState.category !== 'ALL');

    items.forEach((item) => {
      const isSelected = item.dataset.val === filterState.category;
      item.classList.toggle('active', isSelected);
      const checkEl = item.querySelector('.gsf-check');
      if (checkEl) checkEl.textContent = isSelected ? '✓' : '';
    });

    if (btnSyariah) btnSyariah.classList.toggle('active-syariah', filterState.syariah);
    if (btnWatchlist) btnWatchlist.classList.toggle('active-watchlist', filterState.watchlist);

    const hasActiveFilter =
      filterState.category !== 'ALL' || filterState.syariah || filterState.watchlist;

    if (btnReset) {
      btnReset.style.display = hasActiveFilter ? 'inline-flex' : 'none';
    }
  }

  function bindBarEvents() {
    const dropdown = document.getElementById('gsfCatDropdown');
    const trigger = document.getElementById('gsfCatTrigger');
    const btnSyariah = document.getElementById('gsfBtnSyariah');
    const btnWatchlist = document.getElementById('gsfBtnWatchlist');
    const btnReset = document.getElementById('gsfBtnReset');

    if (trigger && dropdown) {
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = dropdown.classList.toggle('open');
        trigger.setAttribute('aria-expanded', String(isOpen));
      });
    }

    document.querySelectorAll('#gsfCatMenu .gsf-dd-item').forEach((item) => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        filterState.category = item.dataset.val;
        saveState();
        if (dropdown) dropdown.classList.remove('open');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
        if (typeof symSearchSelectedIndex !== 'undefined') symSearchSelectedIndex = 0;
        updateControlsUI();
        renderFilteredSearchResults();
      });
    });

    document.addEventListener('click', (e) => {
      if (dropdown && !dropdown.contains(e.target)) {
        dropdown.classList.remove('open');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
      }
    });

    if (btnSyariah) {
      btnSyariah.addEventListener('click', () => {
        if (typeof symSearchSelectedIndex !== 'undefined') symSearchSelectedIndex = 0;
        syncSyariahState(!filterState.syariah, 'search');
      });
    }

    if (btnWatchlist) {
      btnWatchlist.addEventListener('click', () => {
        filterState.watchlist = !filterState.watchlist;
        saveState();
        if (typeof symSearchSelectedIndex !== 'undefined') symSearchSelectedIndex = 0;
        updateControlsUI();
        renderFilteredSearchResults();
      });
    }

    if (btnReset) {
      btnReset.addEventListener('click', () => {
        filterState.category = 'ALL';
        filterState.watchlist = false;
        saveState();
        if (typeof symSearchSelectedIndex !== 'undefined') symSearchSelectedIndex = 0;
        syncSyariahState(false, 'search');
      });
    }
  }

  function getActiveFilterLabels() {
    const labels = [];
    if (filterState.category !== 'ALL') labels.push(CATEGORY_LABELS[filterState.category]);
    if (filterState.syariah) labels.push('Syariah');
    if (filterState.watchlist) labels.push('Watchlist');
    return labels;
  }

  function renderFilteredSearchResults() {
    const wrap = document.getElementById('sym-search-list');
    const footerEl = document.getElementById('gsfFooterCounter');
    const inp = document.getElementById('sym-search-input');
    if (!wrap) return;

    const tf = (typeof activeChartTF !== 'undefined' && activeChartTF) || '1d';
    const tfData = (typeof screenerData !== 'undefined' && (screenerData?.[tf] || screenerData?.['1d'])) || null;
    if (!tfData?.all_data) {
      wrap.innerHTML = `<div class="p-8 text-center text-xs t-text-muted">Memuat database emiten BEI...</div>`;
      return;
    }

    const q = (inp ? inp.value : '').trim().toUpperCase();
    const wlList = Array.isArray(pinnedTickers)
      ? pinnedTickers
      : JSON.parse(localStorage.getItem('gozi_pinned_tickers') || '[]');
    const wlSet = new Set(wlList);

    let items = Object.values(tfData.all_data);

    // 1. Filter Indeks / Papan Bursa BEI
    items = items.filter((s) => matchesBoardOrIndex(s, filterState.category));

    // 2. Filter Syariah (ISSI / JII)
    if (filterState.syariah) {
      items = items.filter((s) =>
        typeof isSyariahTicker === 'function' ? isSyariahTicker(s) : Boolean(s.is_syariah)
      );
    }

    // 3. Filter Watchlist
    if (filterState.watchlist) {
      items = items.filter((s) => wlSet.has(s.ticker));
    }

    // 4. Filter query pencarian + sorting likuiditas
    if (q) {
      items = items.filter((s) => s.ticker.includes(q) || s.company_name?.toUpperCase().includes(q));
      items.sort((a, b) => {
        const aStarts = a.ticker.startsWith(q) ? 0 : 1;
        const bStarts = b.ticker.startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return (b.tx_value_m || 0) - (a.tx_value_m || 0);
      });
    } else {
      items.sort((a, b) => (b.tx_value_m || 0) - (a.tx_value_m || 0));
    }

    const totalMatched = items.length;
    const matches = items.slice(0, 60);
    if (typeof symSearchMatches !== 'undefined') {
      symSearchMatches = matches;
    }

    const activeLabels = getActiveFilterLabels();
    if (footerEl) {
      const suffix = activeLabels.length > 0 ? ` · ${activeLabels.join(' · ')}` : '';
      footerEl.innerHTML = `<b class="t-text-main">${totalMatched} emiten</b>${suffix}`;
    }

    const targetPane = typeof activePaneIdx !== 'undefined' ? activePaneIdx : 0;
    const targetTf = (typeof paneStates !== 'undefined' && paneStates[targetPane]?.tf) || tf;

    if (matches.length === 0) {
      let hintHtml = '';
      if (activeLabels.length > 0) {
        hintHtml = `<div class="gsf-empty-hint">Coba matikan filter aktif: ${activeLabels.join(', ')}</div>`;
      } else if (q) {
        hintHtml = `
          <div onclick="closeSymbolSearch(); loadHTFChart('${q}', '${targetTf}', ${targetPane})"
               class="mt-2 inline-block px-3 py-1 rounded-xs t-bg-sub border t-border cursor-pointer hover:border-[#fb8b1e] text-[11px]">
            Tekan <b>Enter</b> untuk paksa buka chart <span class="t-accent-text font-bold">${q}</span>
          </div>`;
      }

      wrap.innerHTML = `
        <div class="gsf-empty-box">
          <div class="gsf-empty-title">Tidak ada emiten yang cocok</div>
          ${hintHtml}
        </div>
      `;
      return;
    }

    const selIdx = typeof symSearchSelectedIndex !== 'undefined' ? symSearchSelectedIndex : 0;
    wrap.innerHTML = matches
      .map((s, idx) => {
        const isSel = idx === selIdx;
        const isPin = wlSet.has(s.ticker);
        const isSyr = typeof isSyariahTicker === 'function' ? isSyariahTicker(s) : Boolean(s.is_syariah);
        const isLq45 = CORE_LQ45_SET.has(s.ticker) || s.is_lq45;
        const chgCol = s.change_pct >= 0 ? 'var(--bull)' : 'var(--bear)';
        const priceTxt = typeof fmtIDXPrice === 'function' ? fmtIDXPrice(s.close) : s.close;
        const tags = [s.crt, s.pattern_name, s.ifvg || s.fvg, s.cisd].filter(Boolean).slice(0, 2);

        return `
        <div onclick="closeSymbolSearch(); loadHTFChart('${s.ticker}', '${targetTf}', ${targetPane})"
          class="px-4 py-2 flex items-center justify-between gap-2 cursor-pointer t-row ${isSel ? 't-row-active' : ''}">
          <div class="flex items-center space-x-2 min-w-0">
            <button onclick="togglePinTicker(event, '${s.ticker}'); renderSymbolSearchList();" class="text-xs ${isPin ? 'text-[#4af6c3]' : 't-text-muted hover:text-white'}">${isPin ? '★' : '☆'}</button>
            <span class="font-bold text-xs t-text-main w-14 shrink-0">${s.ticker}</span>
            ${isSyr ? '<span class="px-1 py-0.2 rounded-xs bg-[#4af6c3]/15 text-[#4af6c3] text-[9px] font-bold" title="Saham Syariah">☪</span>' : ''}
            ${isLq45 ? '<span class="px-1 py-0.2 rounded-xs bg-[#fb8b1e]/15 text-[#fb8b1e] text-[9px] font-bold" title="Konstituen LQ45">LQ45</span>' : ''}
            <div class="flex flex-wrap gap-1 truncate">
              ${tags.map((t) => `<span class="px-1.5 py-0.2 rounded-xs bg-white/5 border t-border text-[9px] t-text-muted">${t}</span>`).join('')}
            </div>
          </div>
          <div class="flex items-center space-x-3 shrink-0 tabular-nums text-right">
            <span class="text-[10px] t-text-muted hidden sm:inline">${s.tx_value_m}M</span>
            <span class="font-bold text-xs t-text-main w-16">Rp ${priceTxt}</span>
            <span class="font-bold text-xs w-14" style="color:${chgCol}">${s.change_pct > 0 ? '+' : ''}${s.change_pct}%</span>
          </div>
        </div>`;
      })
      .join('');
  }

  window.renderSymbolSearchList = renderFilteredSearchResults;

  const origOpenSymbolSearch = window.openSymbolSearch;
  if (typeof origOpenSymbolSearch === 'function') {
    window.openSymbolSearch = function patchedOpenSymbolSearch(initialText = '') {
      origOpenSymbolSearch.apply(this, arguments);
      updateControlsUI();
      renderFilteredSearchResults();
    };
  }

  function boot() {
    injectStyles();
    buildFilterBar();
    applyInitialPersistedSync();
    updateControlsUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
