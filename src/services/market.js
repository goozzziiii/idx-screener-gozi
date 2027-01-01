// ==========================================
// 7. LOAD DATA & RECOMPUTE ALL INDICATORS
// ==========================================
// Compatibility layer for legacy snapshots. Never infer a currency conversion.
function normalizeSnapshotFields(data){
  for(const tf of ['1d','1w','1m']){
    for(const row of Object.values(data[tf]?.all_data||{})){
      if(!row)continue;
      // Old snapshots substituted 1 for a missing denominator. Rounded zero
      // trading value alone is insufficient evidence for a neutral ratio.
      if(row.vol_ratio===1&&row.tx_miliar===0&&row.avg_tx_miliar===0)row.vol_ratio=null;
      if(Number.isFinite(row.pbv)&&Math.abs(row.pbv)>=1000){
        row.pbvReview=row.pbv;
        row.pbv=null;
      }
    }
  }
  return data;
}
function dailySource() {
  const meta = screenerData?.metadata;
  if(meta?.source==='idx_archive')return 'Historical IDX · Yahoo Finance';
  return meta?.scope==='demo'?'Synthetic demo':meta?.scope === 'personal' ? (meta.source==='yahoo_unadjusted'?'Yahoo Finance · Personal':'CSV · '+meta.source) : (meta?.source||'Source unverified');
}

async function fetchJsonWithFallback(relPath) {
  const clean = String(relPath || '').replace(/^\/+/, '');
  const withData = clean.startsWith('data/') ? clean : `data/${clean}`;
  if (document.querySelector('meta[name="gozi-local"],meta[name="gozi-demo"],meta[name="gozi-public"]')) {
    const sidecar=document.querySelector('meta[name=gozi-local]') && /^data\/(market_macro|economic_calendar|economic_observations|market_news|fundamentals_cache|corporate_actions)\.json$/.test(withData);
    if (!sidecar && !/^data\/(charts\/[A-Z0-9]{4}|screener_idx|screener_multi_tf|coverage)\.json$/.test(withData)) return null;
    try {
      const res = await fetch(withData);
      return res.ok ? await res.json() : null;
    } catch (_) { return null; }
  }
  const ghToken = localStorage.getItem('gozi_gh_pat') || '';

  for (const p of new Set([withData, clean])) {
    try {
      const res = await fetch(`${p}?t=${Date.now()}`);
      if (res.ok) return await res.json();
    } catch (_) {}
  }

  try {
    const res = await fetch(`https://raw.githubusercontent.com/goozzziiii/idx-screener-gozi/main/${withData}?t=${Date.now()}`);
    if (res.ok) return await res.json();
  } catch (_) {}

  if (ghToken) {
    try {
      const res = await fetch(`https://api.github.com/repos/goozzziiii/idx-screener-gozi/contents/${withData}?ref=main`, {
        headers: {
          'Authorization': `Bearer ${ghToken}`,
          'Accept': 'application/vnd.github.raw+json'
        }
      });
      if (res.ok) return await res.json();
    } catch (_) {}
  }
  return null;
}


// Optional files must not block chart bootstrap. Cache successful reads only.
const datasets = new Map();
function dataset(file) {
  if(!datasets.has(file)){
    const pending=fetchJsonWithFallback(file).catch(()=>null).then(value=>{
      if(!value&&datasets.get(file)===pending)datasets.delete(file);
      return value;
    });
    datasets.set(file,pending);
  }
  return datasets.get(file);
}
// Four calendar days is a caution threshold, not an exchange calendar.
function snapshotFreshness(date=market.getSnapshot('IHSG')?.last_date){
  const meta=screenerData?.metadata||{};
  const age=(Date.now()+7*3600000-Date.parse(date+'T00:00:00Z'))/86400000;
  const stale=!(age>=0&&age<4);
  const refreshed=meta.scope==='demo'?null:meta.refreshed||(meta.retrievedAt?screenerData.last_updated:null);
  return {stale,refreshed,status:!date?'Date unavailable':stale?'Historical / stale':'Snapshot · last session not verified'};
}
function dailyStatus(row) {
  const date=row?.last_date;
  if(!date) return 'Date unavailable';
  if(market.coverage?.excluded?.includes(row.ticker)) return date+' · OHLC warning';
  const latest=market.getSnapshot('IHSG')?.last_date;
  return date+(latest && date<latest?' · Behind IHSG':' · '+snapshotFreshness(date).status);
}
const market = {
  coverage:null,
  // One identity for the in-memory snapshot, including same-session revisions.
  version:null,
  syncVersion(){
    const meta=screenerData?.metadata||{},rows=screenerData?.['1d']?.all_data;
    const key=JSON.stringify([meta.scope,meta.source,meta.dataset,meta.version,meta.research,
      meta.refreshed,meta.as_of,screenerData?.last_updated,rows?.IHSG?.last_date,Object.keys(rows||{}).length]);
    if(this.version?.data===screenerData&&this.version.key===key)return false;
    const changed=!!this.version;
    this.version={key,data:screenerData};
    if(changed){datasets.clear();requests.clear();this.coverage=null;}
    return changed;
  },
  async loadCoverage(){
    const version=this.version,result=await dataset('coverage.json');
    if(version!==this.version)return null;
    if(result?.as_of===market.getSnapshot('IHSG')?.last_date && Array.isArray(result?.eligible))
      market.coverage=result;
    return market.coverage;
  },
  getMacro:()=>dataset('market_macro.json'),
  getObservations:()=>dataset('economic_observations.json'),
  getCalendar:()=>dataset('economic_calendar.json'),
  getActions:()=>dataset('corporate_actions.json'),
  async getProfile(symbol){
    const cache=await dataset('fundamentals_cache.json');
    return cache?.[symbol]||null;
  },
  getSymbols: () => Object.keys(screenerData?.['1d']?.all_data ?? {}),
  getSnapshot: symbol => screenerData?.['1d']?.all_data?.[symbol] ?? null,
  getCandles: symbol => fetchJsonWithFallback(`data/charts/${symbol}.json`),
  async getNews(){
    let feed=await dataset('market_news.json');
    if(document.querySelector('meta[name=gozi-local]')&&localResearchMode()){
      try{
        const page=await privateStatus('/news/0');
        if(page?.articles.length)feed={...feed,articles:[...page.articles,...(feed?.articles||[])],total:page.count};
      }catch{feed={...feed,articles:feed?.articles||[],error:true};}
    }
    if(!Array.isArray(feed?.articles)) return null;
    const seen=new Set();
    const articles=feed.articles.filter(a=>{
      if(!a?.title || !a.source || !/^https?:\/\//i.test(a.url) || seen.has(a.url)) return false;
      seen.add(a.url);
      return true;
    });
    return {...feed,articles};
  }
};

// Commit labels, drawing keys and prices together only after the latest request wins.
const requests = new Map();
async function requestChart(pane, symbol, tf) {
  const request = Symbol();
  requests.set(pane, request);
  const data = await market.getCandles(symbol);
  if (requests.get(pane) !== request) return null;
  if (!data?.[tf]?.candles?.length || (data.ticker && data.ticker !== symbol)) {
    showToast('Data tidak tersedia: ' + symbol + ' ' + tf);
    return null;
  }
  return data;
}
