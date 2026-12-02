/**
 * search-filter-ui.js
 * Composable Search Filter, Dropdown, Watchlist & Syariah Sync,
 * Empty-State Guidance, Footer Counter & State Persistence
 */
(function initGoziSearchFilterUI() {
  const STORAGE_KEY = 'gozi_search_filter_state_v1';

  const CATEGORY_LABELS = {
    ALL: 'All Stocks',
    LIQUID: 'Top Liquid',
    BULL_CRT: 'Bull CRT',
  };

  // 1. Load persisted filter state (query input intentionally excluded)
  let filterState = {
    category: 'ALL',
    syariah: false,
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

  // 2. Inject minimal scoped styles for dropdown, toggles, reset button & footer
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
        border-radius: 5px;
        border: 1px solid var(--border, #2a2e39);
        background: var(--bg-panel-alt, #1e222d);
        color: var(--text-primary, #d1d4dc);
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .gsf-dd-trigger:hover {
        border-color: var(--accent, #2962ff);
      }
      .gsf-dd-trigger.has-cat {
        border-color: var(--accent, #2962ff);
        color: #fff;
        background: rgba(41, 98, 255, 0.18);
      }
      .gsf-dd-caret {
        font-size: 9px;
        opacity: 0.75;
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
        min-width: 145px;
        background: var(--bg-panel, #181c27);
        border: 1px solid var(--border, #2a2e39);
        border-radius: 6px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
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
        border-radius: 4px;
        background: transparent;
        color: var(--text-primary, #d1d4dc);
        font-size: 11px;
        text-align: left;
        cursor: pointer;
      }
      .gsf-dd-item:hover {
        background: rgba(255, 255, 255, 0.06);
      }
      .gsf-dd-item.active {
        background: rgba(41, 98, 255, 0.2);
        color: #6ea8fe;
        font-weight: 600;
      }
      .gsf-toggle-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 5px;
        border: 1px solid var(--border, #2a2e39);
        background: transparent;
        color: var(--text-secondary, #868993);
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .gsf-toggle-btn:hover {
        color: var(--text-primary, #d1d4dc);
        border-color: #434651;
      }
      .gsf-toggle-btn.active-syariah {
        background: rgba(16, 185, 129, 0.16);
        border-color: #10b981;
        color: #34d399;
      }
      .gsf-toggle-btn.active-watchlist {
        background: rgba(245, 158, 11, 0.16);
        border-color: #f59e0b;
        color: #fbbf24;
      }
      .gsf-reset-btn {
        display: none;
        align-items: center;
        gap: 4px;
        margin-left: auto;
        padding: 4px 8px;
        border-radius: 5px;
        border: 1px solid rgba(239, 68, 68, 0.45);
        background: rgba(239, 68, 68, 0.12);
        color: #f87171;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .gsf-reset-btn:hover {
        background: rgba(239, 68, 68, 0.22);
        color: #fca5a5;
      }
      .gsf-footer-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 7px 14px;
        border-top: 1px solid var(--border, #2a2e39);
        background: var(--bg-panel-alt, #161a25);
        color: var(--text-secondary, #868993);
        font-size: 11px;
        font-family: var(--font-mono, monospace);
      }
      .gsf-empty-box {
        padding: 28px 16px;
        text-align: center;
        color: var(--text-secondary, #868993);
        font-size: 12px;
        line-height: 1.6;
      }
      .gsf-empty-title {
        color: var(--text-primary, #d1d4dc);
        font-weight: 600;
        margin-bottom: 4px;
      }
      .gsf-empty-hint {
        color: #fbbf24;
        font-size: 11px;
      }
    `;
    document.head.appendChild(style);
  }

  // 3. Build Dropdown + Syariah + Watchlist + Reset inside #searchCatBar
  function buildFilterBar() {
    const catBar = document.getElementById('searchCatBar');
    if (!catBar) return;

    catBar.innerHTML = `
      <div class="gsf-dropdown" id="gsfCatDropdown">
        <button type="button" class="gsf-dd-trigger" id="gsfCatTrigger" aria-haspopup="listbox" aria-expanded="false">
          <span id="gsfCatLabel">${CATEGORY_LABELS[filterState.category]}</span>
          <span class="gsf-dd-caret">▼</span>
        </button>
        <div class="gsf-dd-menu" id="gsfCatMenu" role="listbox">
          <button type="button" class="gsf-dd-item" data-val="ALL"><span>All Stocks</span><span class="gsf-check"></span></button>
          <button type="button" class="gsf-dd-item" data-val="LIQUID"><span>Top Liquid</span><span class="gsf-check"></span></button>
          <button type="button" class="gsf-dd-item" data-val="BULL_CRT"><span>Bull CRT</span><span class="gsf-check"></span></button>
        </div>
      </div>

      <button type="button" class="gsf-toggle-btn" id="gsfBtnSyariah" title="Filter saham Syariah (ISSI/JII)">
        ☪ Syariah
      </button>

      <button type="button" class="gsf-toggle-btn" id="gsfBtnWatchlist" title="Filter saham di Watchlist">
        ★ Watchlist
      </button>

      <button type="button" class="gsf-reset-btn" id="gsfBtnReset" title="Reset semua filter pencarian">
        ✕ Reset
      </button>
    `;

    // Ensure footer bar exists right below #searchModalList
    const listEl = document.getElementById('searchModalList');
    if (listEl && !document.getElementById('gsfFooterBar')) {
      const footer = document.createElement('div');
      footer.id = 'gsfFooterBar';
      footer.className = 'gsf-footer-bar';
      listEl.insertAdjacentElement('afterend', footer);
    }

    bindBarEvents();
  }

  // 4. Two-way Sync with Top Toolbar #btnSyariahFilter
  function syncSyariahState(enabled, source) {
    filterState.syariah = Boolean(enabled);
    saveState();

    // Sync global variable & toolbar button from index.html
    if (typeof window.syariahOnlyMode !== 'undefined') {
      window.syariahOnlyMode = filterState.syariah;
    }
    const topBtn = document.getElementById('btnSyariahFilter');
    if (topBtn) {
      topBtn.classList.toggle('active', filterState.syariah);
    }

    // Re-render main screener & badge if coming from search modal
    if (source !== 'toolbar') {
      if (typeof window.renderScreener === 'function') window.renderScreener();
      if (typeof window.updateActiveFilterBadge === 'function') window.updateActiveFilterBadge();
    }

    updateControlsUI();
    renderFilteredSearchResults();
  }

  // Wrap existing toggleSyariahFilter() so clicking toolbar button updates search filter too
  const origToggleSyariahFilter = window.toggleSyariahFilter;
  window.toggleSyariahFilter = function patchedToggleSyariahFilter() {
    if (typeof origToggleSyariahFilter === 'function') {
      origToggleSyariahFilter.apply(this, arguments);
      syncSyariahState(Boolean(window.syariahOnlyMode), 'toolbar');
    } else {
      syncSyariahState(!filterState.syariah, 'toolbar');
    }
  };

  // Apply persisted Syariah state on initial page load
  function applyInitialPersistedSync() {
    if (filterState.syariah) {
      if (typeof window.syariahOnlyMode !== 'undefined') {
        window.syariahOnlyMode = true;
      }
      const topBtn = document.getElementById('btnSyariahFilter');
      if (topBtn) topBtn.classList.add('active');
      if (typeof window.renderScreener === 'function') window.renderScreener();
      if (typeof window.updateActiveFilterBadge === 'function') window.updateActiveFilterBadge();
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

    if (btnSyariah) {
      btnSyariah.classList.toggle('active-syariah', filterState.syariah);
    }
    if (btnWatchlist) {
      btnWatchlist.classList.toggle('active-watchlist', filterState.watchlist);
    }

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
        updateControlsUI();
        renderFilteredSearchResults();
      });
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
      if (dropdown && !dropdown.contains(e.target)) {
        dropdown.classList.remove('open');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
      }
    });

    if (btnSyariah) {
      btnSyariah.addEventListener('click', () => {
        syncSyariahState(!filterState.syariah, 'search');
      });
    }

    if (btnWatchlist) {
      btnWatchlist.addEventListener('click', () => {
        filterState.watchlist = !filterState.watchlist;
        saveState();
        updateControlsUI();
        renderFilteredSearchResults();
      });
    }

    if (btnReset) {
      btnReset.addEventListener('click', () => {
        filterState.category = 'ALL';
        filterState.watchlist = false;
        saveState();
        // Reset Syariah too & keep toolbar in sync
        syncSyariahState(false, 'search');
      });
    }
  }

  // 6. Composable Filter Pipeline + Empty State Guidance + Footer Counter
  function getActiveFilterLabels() {
    const labels = [];
    if (filterState.category !== 'ALL') {
      labels.push(CATEGORY_LABELS[filterState.category]);
    }
    if (filterState.syariah) {
      labels.push('Syariah');
    }
    if (filterState.watchlist) {
      labels.push('Watchlist');
    }
    return labels;
  }

  function renderFilteredSearchResults() {
    const listEl = document.getElementById('searchModalList');
    const footerEl = document.getElementById('gsfFooterBar');
    const inputEl = document.getElementById('searchModalInput');
    if (!listEl) return;

    const rawQuery = (inputEl ? inputEl.value : '').trim().toUpperCase();
    const allItems = Array.isArray(window.screenerData) ? window.screenerData : [];
    const wlSet = new Set(Array.isArray(window.watchlist) ? window.watchlist : []);

    // Step 1: Category filter
    let results = allItems.filter((item) => {
      if (filterState.category === 'LIQUID') {
        return Boolean(item.isLiquid || item.liquid || (item.avgVal && item.avgVal >= 10e9));
      }
      if (filterState.category === 'BULL_CRT') {
        return Boolean(item.bullCrt || item.crtSignal === 'BULL' || item.signal === 'BULL_CRT');
      }
      return true;
    });

    // Step 2: Syariah filter (composable AND)
    if (filterState.syariah) {
      results = results.filter((item) => {
        if (typeof window.isSyariahStock === 'function') {
          return window.isSyariahStock(item.ticker);
        }
        return Boolean(item.isSyariah);
      });
    }

    // Step 3: Watchlist filter (composable AND)
    if (filterState.watchlist) {
      results = results.filter((item) => wlSet.has(item.ticker));
    }

    // Step 4: Search query filter (ephemeral)
    if (rawQuery) {
      results = results.filter((item) => {
        const t = (item.ticker || '').toUpperCase();
        const n = (item.name || '').toUpperCase();
        return t.includes(rawQuery) || n.includes(rawQuery);
      });
    }

    // Update footer counter & active filter summary (Point #8)
    const activeLabels = getActiveFilterLabels();
    if (footerEl) {
      const filterSuffix = activeLabels.length > 0 ? ` · ${activeLabels.join(' · ')}` : '';
      footerEl.textContent = `${results.length} hasil${filterSuffix}`;
    }

    // Empty state with actionable guidance (Point #6)
    if (results.length === 0) {
      let suggestionHtml = '';
      if (activeLabels.length > 0) {
        suggestionHtml = `<div class="gsf-empty-hint">Coba matikan filter: ${activeLabels.join(', ')}</div>`;
      } else if (rawQuery) {
        suggestionHtml = `<div class="gsf-empty-hint">Periksa kembali kode ticker atau nama emiten "${rawQuery}"</div>`;
      }

      listEl.innerHTML = `
        <div class="gsf-empty-box">
          <div class="gsf-empty-title">Tidak ada saham yang cocok</div>
          ${suggestionHtml}
        </div>
      `;
      return;
    }

    // Render matching items using existing row styling
    const currentActiveTicker =
      (typeof window.activeTicker !== 'undefined' && window.activeTicker) || '';

    listEl.innerHTML = results
      .slice(0, 120)
      .map((item) => {
        const isSyariah =
          typeof window.isSyariahStock === 'function'
            ? window.isSyariahStock(item.ticker)
            : Boolean(item.isSyariah);
        const inWl = wlSet.has(item.ticker);
        const isCurrent = item.ticker === currentActiveTicker;
        const chg = Number(item.changePct ?? item.chg ?? 0);
        const chgClass = chg > 0 ? 'up' : chg < 0 ? 'down' : '';
        const chgText = `${chg > 0 ? '+' : ''}${chg.toFixed(2)}%`;
        const priceText = item.price != null ? Number(item.price).toLocaleString('id-ID') : '-';

        return `
          <div class="search-item ${isCurrent ? 'active' : ''}" data-ticker="${item.ticker}" onclick="selectSearchTicker('${item.ticker}')">
            <div class="search-item-left">
              <span class="search-item-ticker">${item.ticker}</span>
              ${isSyariah ? '<span class="syariah-tag" title="Saham Syariah">☪</span>' : ''}
              ${inWl ? '<span style="color:#fbbf24;font-size:11px;" title="Watchlist">★</span>' : ''}
              <span class="search-item-name">${item.name || ''}</span>
            </div>
            <div class="search-item-right">
              <span class="search-item-price">${priceText}</span>
              <span class="search-item-chg ${chgClass}">${chgText}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Override global renderSearchResults & hook openSearchModal
  window.renderSearchResults = renderFilteredSearchResults;

  const origOpenSearchModal = window.openSearchModal;
  window.openSearchModal = function patchedOpenSearchModal() {
    if (typeof origOpenSearchModal === 'function') {
      origOpenSearchModal.apply(this, arguments);
    }
    // Clear ephemeral query text on open while keeping persisted filters (Point #7)
    const inputEl = document.getElementById('searchModalInput');
    if (inputEl) inputEl.value = '';
    updateControlsUI();
    renderFilteredSearchResults();
  };

  // Boot once DOM is ready
  function boot() {
    injectStyles();
    buildFilterBar();
    applyInitialPersistedSync();
    updateControlsUI();
    renderFilteredSearchResults();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
