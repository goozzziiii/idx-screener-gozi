(() => {
  const dialog = document.querySelector('#research');
  const input = dialog.querySelector('input');
  const output = dialog.querySelector('section');
  const nav = dialog.querySelector('nav');
  let revision = 0;

  function add(tag, text, parent = output) {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  }

  const ratios = {
    market_cap_t:'Kapitalisasi (Rp T)', per:'PER', pbv:'PBV', roe_pct:'ROE %',
    roa_pct:'ROA %', der:'DER', div_yield_pct:'Dividen %', eps:'EPS', profit_margin_pct:'Margin %'
  };
  function summary(row, financials) {
    add('p', [row.sector, row.industry].filter(Boolean).join(' · '));
    const grid = add('dl', '');
    const fields = financials ? ratios : {
      close:'Penutupan (Rp)', change_pct:'Perubahan %', rel_ihsg:'Relatif IHSG (pp)',
      rsi14:'RSI 14', macd:'MACD', crt_status:'CRT', ...ratios
    };
    for (const [key, label] of Object.entries(fields)) {
      const pair = add('div', '', grid);
      add('dt', label, pair);
      const value = row[key];
      add('dd', typeof value === 'number' ? value.toLocaleString('id-ID') : value || '—', pair);
    }
  }

  async function news(row) {
    const id = revision;
    const loading = add('p', 'Memuat berita…');
    const feed = await market.getNews();
    if (revision !== id || !dialog.open) return;
    const articles = feed?.articles || [];
    const tagged = articles.filter(a => a.tickers?.includes(row.ticker));
    loading.textContent = tagged.length ? 'Berita ' + row.ticker :
      articles.length ? 'Berita pasar umum · tanpa kecocokan emiten' : 'Berita tidak tersedia';
    for (const article of (tagged.length ? tagged : articles).slice(0, 10)) {
      if (!/^https?:\/\//i.test(article.url)) continue;
      const link = add('a', article.title);
      link.href = article.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      add('small', [article.source, article.published_at].filter(Boolean).join(' · '));
    }
  }

  function register(id, label, requiresSymbol, execute) {
    commands.set(id, {id, label, requiresSymbol, execute});
    const button = add('button', label, nav);
    button.onclick = () => run(id);
  }
  register('DES', 'Overview', true, row => summary(row, false));
  register('FA', 'Rasio', true, row => summary(row, true));
  register('NEWS', 'Berita', true, news);
  register('CHART', 'Chart', true, () => dialog.close());
  register('SCAN', 'Screener', false, () => {
    dialog.close();
    if (innerWidth < 768) mobileSwitchView('screener');
    else if (document.querySelector('#screener-drawer').classList.contains('hidden')) toggleScreenerDrawer();
    switchScreenerTab('screener');
  });
  for (const [id,label,fn] of [
    ['WATCH','Watchlist',()=>{if(sidebar.classList.contains('hidden')) toggleScreenerDrawer();switchScreenerTab('watch');}],
    ['OBJECTS','Objects',toggleObjectTreeModal],['SCRIPT','Script',openScriptModal],
    ['BACKTEST','Backtest',()=>openBacktestStudio()],['KEYS','Shortcuts',()=>shortcutHelp()],
    ['TAB','New tab',()=>newChartTab()],['FIT','Fit',()=>fitChart()],['RESET','Reset',()=>zoomChart(85)],
    ['FOCUS','Focus',()=>toggleChartFullscreen()]
  ]) commands.set(id,{id,label,requiresSymbol:false,execute:()=>{dialog.close();fn();}});
  register('HELP', 'Bantuan', false, () => {
    add('h2', 'Perintah terminal');
    add('p', 'Ketik ticker untuk Overview. Contoh: BBCA, IDX:BBCA atau BBCA.JK.');
    for (const cmd of commands.values()) add('p', cmd.id + (cmd.requiresSymbol ? ' BBCA' : '') + ' — ' + cmd.label);
  });

  async function run(line) {
    const id = ++revision;
    const parts = line.trim().toUpperCase().split(/\s+/);
    const command = commands.get(parts[0]) || commands.get('DES');
    if (commands.has(parts[0])) parts.shift();
    output.replaceChildren();
    if (parts.length > Number(command.requiresSymbol)) return add('p', 'Perintah tidak dikenal. Ketik HELP.');
    const pane = activePaneIdx;
    const state = paneStates[pane];
    const symbol = (parts[0] || state.ticker).replace(/^IDX:/, '').replace(/\.JK$/, '');
    const row = market.getSnapshot(symbol);
    if (command.requiresSymbol) {
      if (!row?.ticker) return add('p', 'Ticker tidak ditemukan. Coba BBCA atau HELP.');
      if (parts.length || !state.data) {
        add('p', 'Memuat ' + symbol + '…');
        await loadHTFChart(symbol, state.tf, pane);
        if (id !== revision || !dialog.open) return;
        output.replaceChildren();
        if (state.ticker !== symbol || !state.data) return add('p', 'Grafik tidak tersedia untuk ' + symbol);
      }
      add('h2', [symbol, row.company_name].filter(Boolean).join(' · '));
      add('small', 'Snapshot harian · ' + (row.last_date || 'tanggal tidak tersedia') + ' · Yahoo Finance / GOZI');
    }
    for (const button of nav.children) button.setAttribute('aria-current', String(button.textContent === command.label));
    command.execute(row);
  }

  function open() {
    dialog.showModal();
    input.value = '';
    input.focus();
    run('DES');
  }
  document.querySelector('#command-open').onclick = open;
  for (const button of document.querySelectorAll('[data-research]')) {
    button.onclick = () => {
      dialog.showModal();
      input.value = '';
      run(button.dataset.research);
    };
  }
  document.querySelector('#dismiss').onclick = () => dialog.close();
  dialog.onclose = () => revision++;
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    run(input.value);
    input.select();
  };
  window.addEventListener('keydown', event => {
    if (document.querySelector('.gozi-editor[open]')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      open();
    }
    if (dialog.open) event.stopImmediatePropagation();
  }, true);
})();
