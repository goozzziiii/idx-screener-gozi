// ==========================================
// 14. BOOTSTRAP
// ==========================================
async function bootstrapTerminal() {
  const desktop = matchMedia('(min-width: 768px)');
  function restoreWidth() {
    const width = preferences.read('width');
    document.getElementById('screener-drawer').style.width = desktop.matches && width > 0
      ? Math.min(innerWidth * .65, Math.max(320, width)) + 'px' : '';
  }
  desktop.addEventListener('change', restoreWidth);
  restoreWidth();
  initCharts();
  if (preferences.read('tools')===false) toggleTools(false);
  for (const button of document.querySelectorAll('button[title]')) {
    if (!button.textContent.trim()) button.setAttribute('aria-label',button.title);
  }
  const data = await fetchJsonWithFallback('screener_idx.json') || await fetchJsonWithFallback('data/screener_idx.json');
  if (data) {
    screenerData = data;
    document.getElementById('last-updated').textContent = `Update: ${screenerData.last_updated || '-'}`;
    const mb = screenerData['1d']?.market_breadth || {};
    document.getElementById('brd-ihsg').textContent = mb.ihsg_close ? `${fmtIDXPrice(mb.ihsg_close)} (${mb.ihsg_chg > 0 ? '+' : ''}${mb.ihsg_chg}%)` : '-';
    document.getElementById('brd-up').textContent = mb.adv || 0;
    document.getElementById('brd-down').textContent = mb.dec || 0;
    document.getElementById('brd-flat').textContent = mb.unch || 0;
    document.getElementById('brd-ma20').textContent = `${mb.above_ma20_pct || 0}%`;
    document.getElementById('brd-ma50').textContent = `${mb.above_ma50_pct || 0}%`;
    document.getElementById('brd-bear-crt').textContent = mb.bear_crt_count || 0;

    const allD = Object.values(screenerData['1d']?.all_data || {});
    document.getElementById('top-scr-count').textContent = allD.filter(s => s.crt).length;
    renderStockList();
  }
  initializeWorkspace();
  await loadHTFChart('BBCA', '1d', 0);
  const layout = preferences.read('layout');
  if (desktop.matches && ['2v','2h','3v','3h','3l'].includes(layout)) setChartLayout(layout);
  if (window.innerWidth < 768) {
    mobileSwitchView('chart', true);
  }
}
bootstrapTerminal();
