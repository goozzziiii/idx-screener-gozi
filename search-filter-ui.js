/**
 * search-filter-ui.js
 * Composable Search Filter, Dropdown, Watchlist & Syariah Sync,
 * Empty-State Guidance, Footer Counter & State Persistence
 * Terintegrasi langsung dengan #symbol-search-modal pada index.html
 */
(function initGoziSearchFilterUI() {
  const STORAGE_KEY = 'gozi_search_filter_state_v1';

  const CATEGORY_LABELS = {
    ALL: 'All Stocks',
    LIQUID: 'Top Liquid (>10M)',
    BULL_CRT: 'Bull CRT',
    SMC: 'SMC / iFVG / CISD',
    PATTERN: 'Chart Patterns',
  };

  // 1. Load persisted filter state (query input intentionally excluded)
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

  // 2. Inject minimal scoped styles matching Gozi Terminal palette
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
        min-width: 175px;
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

  // 3. Locate category bar inside #symbol-search-modal and mount composable controls
  function buildFilterBar() {
    const modal = document.getElementById('symbol-search-modal');
    if (!modal) return;

    // Cari container tombol kategori bawaan (#sym-cat-ALL parent) dan beri id="searchCatBar"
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
          <button type="button" class="gsf-dd-item" data-val="LIQUID"><span>Top Liquid (&gt;10M)</span><span class="gsf-check"></span></button>
          <button type="button" class="gsf-dd-item" data-val="BULL_CRT"><span>Bull CRT</span><span class="gsf-check"></span></button>
          <button type="button" class="gsf-dd-item" data-val="SMC"><span>SMC / iFVG / CISD</span><span class="gsf-check"></span></button>
          <button type="button" class="gsf-dd-item" data-val="PATTERN"><span>Chart Patterns</span><span class="gsf-check"></span></button>
        </div>
      </div>

      <button type="button" class="gsf-toggle-btn" id="gsfBtnSyariah" title="Filter saham Syariah (ISSI / DES OJK)">
        ☪ Syariah
      </button>

      <button type="button" class="gsf-toggle-btn" id="gsfBtnWatchlist" title="Filter saham di Watchlist">
        ★ Watchlist
      </button>

      <button type="button" class="gsf-reset-btn" id="gsfBtnReset" title="Reset semua filter pencarian">
        ✕ Reset
      </button>
    `;

    // Gunakan footer bawaan modal sebagai counter hasil
    const listEl = document.getElementById('sym-search-list');
    if (listEl && listEl.nextElementSibling) {
      const footerLeft = listEl.nextElementSibling.querySelector('span:first-child');
      if (footerLeft) footerLeft.id = 'gsfFooterCounter';
    }

    bindBarEvents();
  }

  // 4. Two-way Sync with Top Toolbar #btn-syariah-toggle & syariahOnly state
  function syncSyariahState(enabled, source) {
    filterState.syariah = Boolean(enabled);
    saveState();
    localStorage.setItem('gozi_syariah_only', filterState.syariah ? 'true' : 'false');

    // Sinkronkan variabel global let syariahOnly di index.html jika berbeda
    try {
      if (typeof syariahOnly !== 'undefined' && syariahOnly !== filterState.syariah) {
        if (source !== 'toolbar' && typeof window.toggleSyariahOnly === 'function') {
          window._gsfSyncingSyariah = true;
          window.toggleSyariahOnly();
          window._gsfSyncingSyariah = false;
        }
      }
    } catch (e) {
      // Fallback jika scope berbeda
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

  // Hook toggleSyariahOnly() di index.html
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

  // 5. Update Dropdown, Toggles, and Conditional Reset Button UI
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

  // 6. Composable Filter Pipeline + Empty State Guidance + Footer Counter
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
    const wlList = Array.isArray(pinnedTickers) ? pinnedTickers : (JSON.parse(localStorage.getItem('gozi_pinned_tickers') || '[]'));
    const wlSet = new Set(wlList);

    let items = Object.values(tfData.all_data);

    // Step 1: Category filter
    if (filterState.category === 'LIQUID') {
      items = items.filter((s) => (s.tx_value_m || 0) >= 10);
    } else if (filterState.category === 'BULL_CRT') {
      items = items.filter((s) => (s.crt || '').includes('BULL CRT'));
    } else if (filterState.category === 'SMC') {
      items = items.filter((s) => s.fvg || s.ifvg || s.sweep || s.mss_choch || s.ob_tap || s.cisd);
    } else if (filterState.category === 'PATTERN') {
      items = items.filter((s) => Boolean(s.pattern_name));
    }

    // Step 2: Syariah filter (composable AND)
    if (filterState.syariah) {
      items = items.filter((s) =>
        typeof isSyariahTicker === 'function' ? isSyariahTicker(s) : Boolean(s.is_syariah)
      );
    }

    // Step 3: Watchlist filter (composable AND)
    if (filterState.watchlist) {
      items = items.filter((s) => wlSet.has(s.ticker));
    }

    // Step 4: Ephemeral query filter + relevance sort
    if (q) {
      items = items.filter((s) => s.ticker.includes(q));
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

    // Update footer counter & active filter summary
    const activeLabels = getActiveFilterLabels();
    if (footerEl) {
      const suffix = activeLabels.length > 0 ? ` · ${activeLabels.join(' · ')}` : '';
      footerEl.innerHTML = `<b class="t-text-main">${totalMatched} hasil</b>${suffix}`;
    }

    const targetPane = typeof activePaneIdx !== 'undefined' ? activePaneIdx : 0;
    const targetTf = (typeof paneStates !== 'undefined' && paneStates[targetPane]?.tf) || tf;

    // Empty state with actionable guidance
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
        const chgCol = s.change_pct >= 0 ? 'var(--bull)' : 'var(--bear)';
        const priceTxt = typeof fmtIDXPrice === 'function' ? fmtIDXPrice(s.close) : s.close;
        const tags = [s.crt, s.pattern_name, s.ifvg || s.fvg, s.cisd].filter(Boolean).slice(0, 2);

        return `
        <div onclick="closeSymbolSearch(); loadHTFChart('${s.ticker}', '${targetTf}', ${targetPane})"
          class="px-4 py-2 flex items-center justify-between gap-2 cursor-pointer t-row ${isSel ? 't-row-active' : ''}">
          <div class="flex items-center space-x-2.5 min-w-0">
            <button onclick="togglePinTicker(event, '${s.ticker}'); renderSymbolSearchList();" class="text-xs ${isPin ? 'text-[#4af6c3]' : 't-text-muted hover:text-white'}">${isPin ? '★' : '☆'}</button>
            <span class="font-bold text-xs t-text-main w-14 shrink-0">${s.ticker}</span>
            ${isSyr ? '<span class="px-1 py-0.2 rounded-xs bg-[#4af6c3]/15 text-[#4af6c3] text-[9px] font-bold">☪</span>' : ''}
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

  // Override renderSymbolSearchList & hook openSymbolSearch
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
