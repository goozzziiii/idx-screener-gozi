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

  const groups=[
    ['Valuasi',{market_cap_t:['Kapitalisasi (Rp T)','Nilai pasar ekuitas'],per:['PER','Harga / laba per saham'],pbv:['PBV','Harga / nilai buku per saham'],eps:['EPS','Laba per saham']}],
    ['Profitabilitas',{roe_pct:['ROE %','Laba terhadap ekuitas'],roa_pct:['ROA %','Laba terhadap aset'],profit_margin_pct:['Margin %','Laba terhadap pendapatan']}],
    ['Pertumbuhan & risiko',{revenue_growth_pct:['Pertumbuhan pendapatan %','Perubahan pendapatan'],der:['DER','Utang terhadap ekuitas'],div_yield_pct:['Dividen %','Dividen per saham terhadap harga']}]
  ];
  function researchViews(target,valid) {
    const append=(tag,text,parent=target)=>add(tag,text,parent);
    function summary(row,financials) {
      append('small',dailySource()+' · '+dailyStatus(row));
      append('p',[row.sector,row.industry].filter(Boolean).join(' · ')||'Profil industri belum tersedia');
      if(financials) {
        const risk=groups[2][1];
        const sections=[...groups.slice(0,2),['Growth',{revenue_growth_pct:risk.revenue_growth_pct}],
          ['Balance Sheet · leverage',{der:risk.der}],['Dividends',{div_yield_pct:risk.div_yield_pct}]];
        const provenance=append('small','Loading profile source…');
        const missing=append('details','');
        const summary=append('summary','',missing);
        const unavailable=[];
        const tabs=append('nav','');tabs.className='finance-tabs';
        const panels=[];
        function pick(index){
          panels.forEach((box,i)=>box.hidden=index!==-1&&index!==i);
          [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',index===i-1));
        }
        action(tabs,'Overview',()=>pick(-1));
        for(const [heading,metrics] of sections) {
          const index=panels.length;
          action(tabs,heading,()=>pick(index));
          const box=append('section','');panels.push(box);
          append('h3',heading,box);
          const grid=append('dl','',box);grid.className='ratio-table';
          for(const [key,[name,definition]] of Object.entries(metrics)) {
            if(!Number.isFinite(row[key])){unavailable.push(name);continue;}
            const pair=append('div','',grid);
            const label=append('dt',name,pair);label.title=definition;label.tabIndex=0;
            const unit=key.endsWith('_pct')?'%':['per','pbv','der'].includes(key)?'×':'';
            append('dd',financialNumber(row[key])+unit,pair);
          }
          if(grid.children.length===0){
            const pair=append('div','',grid);
            append('dt','Data unavailable',pair);append('dd','—',pair);
          }
        }
        missing.hidden=!unavailable.length;
        summary.textContent='Unavailable ratios ('+unavailable.length+')';
        append('p',unavailable.join(' · '),missing);
        pick(-1);
        if(target!==output){
          action(target,'Open chart',()=>ResearchDesk.open(row.ticker));
          discoveryLinks(target,row);
        }
        if(row.pbvReview!=null)append('p','PBV · perlu verifikasi. Nilai mentah '+financialNumber(row.pbvReview)+'×. Mata uang harga dan nilai buku belum terkonfirmasi. Dikecualikan dari filter.');

        market.getProfile(row.ticker).then(profile=>{
          if(!provenance.isConnected) return;
          provenance.textContent=profile?
            'Profile snapshot '+(profile.updated_at||'unknown')+' · PER basis '+(profile.per_basis||'unavailable')+
            ' · Reporting period and publication date unavailable. Ratios are not historical filings.':
            'Profile metadata unavailable. Reporting period and publication date unavailable.';
        });
        return;
      }
      for(const [title,values] of [
        ['Pasar',{close:'Penutupan (Rp)',change_pct:'Perubahan %',rel_ihsg:'Relatif IHSG (pp)',tx_value_m:'Proksi transaksi (Rp miliar)'}],
        ['Kinerja harga',{low_52w:'Terendah 52W',high_52w:'Tertinggi 52W',pct_from_52w_high:'Dari puncak %',beta:'Beta'}],
        ['Teknikal',{rsi14:'RSI 14',macd:'MACD',crt_status:'CRT',vol_ratio:'RVOL'}],
        ['Fundamental',{market_cap_t:'Kapitalisasi (Rp T)',per:'PER',pbv:'PBV',roe_pct:'ROE %'}]
      ]) {
        append('h3',title);
        const grid=append('dl','');
        for(const [key,label] of Object.entries(values)) {
          const pair=append('div','',grid);
          append('dt',label,pair);
          const value=row[key];
          const dd=append('dd',typeof value==='string'?value||'—':financialNumber(value),pair);
          if(['change_pct','rel_ihsg'].includes(key) && value) dd.style.color=value>0?'var(--bull)':'var(--bear)';
        }
      }
      news(row,true);
    }

    let pendingNews;
    async function news(row,preview=false) {
      const id=revision;
      const status=append('h3','Memuat berita…');
      pendingNews??=market.getNews().catch(()=>null).finally(()=>{pendingNews=null;});
      const feed=await pendingNews;
      if(!valid(id)) return;
      if(!preview)discoveryLinks(target,row,!feed?.articles?.length);
      if(!Array.isArray(feed?.articles)) {status.textContent='No archived headlines available for this dataset.';return;}
      if(!preview&&target!==output){
        status.textContent='News Intelligence';
        return NewsDesk.mount(target,row,feed);
      }
      append('small','RSS archive · File timestamp '+(feed.last_updated||'unknown')+' · Legacy article timezones unverified');
      const articles=feed.articles;
      const tagged=articles.filter(a=>Array.isArray(a.tickers)&&a.tickers.includes(row.ticker));
      const items=tagged.length?tagged:articles.filter(a=>!a.tickers?.length);
      status.textContent=tagged.length?'Berita '+row.ticker:items.length?'Berita pasar umum · tanpa kecocokan emiten':'Tidak ada berita emiten atau pasar umum';
      if(!items.length) return;
      const search=preview?null:append('input','');
      const results=append('div','');results.className='headlines';
      function filter() {
        const q=search?.value.trim().toLowerCase()||'';
        const matches=items.filter(a=>[a.title,a.source].join(' ').toLowerCase().includes(q));
        results.replaceChildren();
        if(!matches.length) append('p','Tidak ada hasil.',results);
        for(const a of matches.slice(0,preview?3:items.length)) {
          const link=append('a',a.title,results);
          link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';
          append('small',[a.source,a.published_at].filter(Boolean).join(' · '),results);
        }
      }
      if(search) {
        search.type='search';search.placeholder='Cari judul atau sumber';search.ariaLabel=search.placeholder;
        search.oninput=filter;
      }
      filter();
    }

    return {summary,news};
  }
  const {summary,news}=researchViews(output,id=>id===revision && dialog.open);
  window.renderResearchPage=(target,row,mode)=>{
    const views=researchViews(target,()=>target.isConnected);
    if(mode==='news') return views.news(row);
    views.summary(row,mode==='financials');
  };

  function register(id, label, requiresSymbol, execute) {
    commands.set(id, {id, label, requiresSymbol, execute});
    const button = add('button', label, nav);
    button.onclick = () => run(id);
  }
  register('DES', 'Overview', true, row => summary(row, false));
  register('FA', 'Rasio', true, row => summary(row, true));
  register('NEWS', 'Berita', true, news);
  register('CHART', 'Chart', true, () => {dialog.close();goziShell.navigate('chart');});
  register('SCAN', 'Screener', false, () => {
    dialog.close();
    if(goziShell.route!=='chart')return goziShell.navigate('screener');
    if (innerWidth < 768) mobileSwitchView('screener');
    else if (document.querySelector('#screener-drawer').classList.contains('hidden')) toggleScreenerDrawer();
    switchScreenerTab('screener');
  });
  for (const [id,label,fn] of [
    ['FILTER','Advanced Screener',()=>goziShell.navigate('screener')],
    ['LISTS','Watchlists',()=>goziShell.navigate('watchlist')],
    ['SYMBOLS','Symbols Explorer',()=>goziShell.navigate('symbols')],
    ['SECTORS','Sector Intelligence',()=>MarketDesk.jump('market/rotation','sector')],
    ['THEMES','Industry themes',()=>MarketDesk.jump('market/rotation','theme')],
    ['HEAT','Market heatmap',()=>MarketDesk.jump('market/overview','equity-map')],
    ['MOOD','IDX sentiment',()=>MarketDesk.jump('market/overview','sentiment')],
    ['WATCH','Watchlist',()=>{if(sidebar.classList.contains('hidden')) toggleScreenerDrawer();switchScreenerTab('watch');}],
    ['OBJECTS','Objects',toggleObjectTreeModal],['SCRIPT','Script',openScriptModal],
    ['BACKTEST','Backtest',()=>openBacktestStudio()],['KEYS','Shortcuts',()=>shortcutHelp()],
    ['TAB','New tab',()=>newChartTab()],['FIT','Fit',()=>fitChart()],['RESET','Reset',()=>zoomChart(85)],
    ['FOCUS','Focus',()=>toggleChartFullscreen()]
  ]) commands.set(id,{id,label,requiresSymbol:false,execute:()=>{dialog.close();fn();}});
  window.registerScreenCommands=presets=>{
    for(const preset of Object.keys(presets)){
      const id='SCAN.'+preset.toUpperCase().replaceAll(' ','_');
      commands.set(id,{id,label:preset,requiresSymbol:false,execute:()=>{dialog.close();ResearchDesk.launch({preset});}});
    }
  };
  register('HELP', 'Bantuan', false, () => {
    add('h2', 'Perintah terminal');
    add('p', 'Ketik ticker untuk Overview. Contoh: BBCA, IDX:BBCA atau BBCA.JK.');
    for (const cmd of commands.values()) add('p', cmd.id + (cmd.requiresSymbol ? ' BBCA' : '') + ' — ' + cmd.label);
  });

  function directory(query=''){
    ++revision;
    output.replaceChildren();
    add('h2','Feature directory');
    const list=directoryResults(output,query,()=>dialog.close());
    output.scrollTop=0;
    return list;
  }
  const browse=add('button','Features',nav);
  browse.onclick=()=>{input.value='';directory();input.focus();};
  input.oninput=()=>{
    const q=input.value.trim().toUpperCase();
    if((q.split(/\s+/).length>2||!commands.has(q.split(/\s+/)[0]))&&!market.getSnapshot(q))directory(q);
  };
  window.showFeatures=()=>{dialog.showModal();input.value='';directory();input.focus();};
  async function run(line) {
    const id = ++revision;
    const parts = line.trim().toUpperCase().split(/\s+/);
    if(line.trim()&&(parts.length>2||!commands.has(parts[0]))&&!market.getSnapshot(parts[0].replace(/^IDX:/,'').replace(/\.JK$/,''))){
      directory(line).querySelector('button')?.click();return;
    }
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
      add('small', 'Snapshot harian · ' + (row.last_date || 'tanggal tidak tersedia') + ' · '+dailySource()+' / GOZI');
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
