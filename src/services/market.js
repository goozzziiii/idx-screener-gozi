// ==========================================
// 7. LOAD DATA & RECOMPUTE ALL INDICATORS
// ==========================================
async function fetchJsonWithFallback(relPath) {
  const clean = String(relPath || '').replace(/^\/+/, '');
  const withData = clean.startsWith('data/') ? clean : `data/${clean}`;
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


const market = {
  getSymbols: () => Object.keys(screenerData?.['1d']?.all_data ?? {}),
  getSnapshot: symbol => screenerData?.['1d']?.all_data?.[symbol] ?? null,
  getCandles: symbol => fetchJsonWithFallback(`data/charts/${symbol}.json`),
  getNews: () => fetchJsonWithFallback('market_news.json')
};
