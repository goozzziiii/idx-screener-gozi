// ==========================================
// 11. DEDICATED BACKTEST STUDIO + CUSTOM SCRIPT ENGINE
// ==========================================
const SCRIPT_PRESETS = {
  bull_crt: `// Bullish CRT · match indicators.analyze_crt on each closed prefix.
function onBar(ctx) {
  const bars=ctx.candles;
  if(bars.length<5)return null;
  let dir=0,top,bottom;
  for(let j=Math.max(1,bars.length-61);j<bars.length;j++){
    const a=bars[j-1],b=bars[j];
    if(b.high>top||b.low<bottom)dir=0;
    const buffer=Math.max(1,a.low*.001);
    if(a.high<=a.low||Math.max(b.open,b.close)>a.high||Math.min(b.open,b.close)<a.low)continue;
    const next=b.low<=a.low-buffer&&b.high<=a.high?1:b.high>=a.high+buffer&&b.low>=a.low?-1:0;
    if(!next||dir&&dir!==next)continue;
    dir=next;top=a.high;bottom=a.low;
    if(j===bars.length-1&&dir===1){
      const entry=ctx.snapTick(b.close),sl=ctx.snapTick(b.low);
      if(sl>0&&entry>sl)return {action:'BUY',entry,sl,tp:ctx.snapTick(entry+2*(entry-sl))};
    }
  }
  return null;
}`,
  ma_stoch: `// Strategi: EMA 9 > EMA 14 + StochRSI Bullish Crossover di bawah 35
function onBar(ctx) {
  const i = ctx.i;
  if (i < 25) return null;
  const e9 = ctx.ema9[i], e14 = ctx.ema14[i];
  const k0 = ctx.stochK[i - 1], k1 = ctx.stochK[i];
  const d0 = ctx.stochD[i - 1], d1 = ctx.stochD[i];
  if (e9 == null || e14 == null || k0 == null || d0 == null || k1 == null || d1 == null) return null;

  const trendUp = e9 > e14;
  const crossUp = k0 <= d0 && k1 > d1 && k1 < 35;
  if (trendUp && crossUp) {
    const entry = ctx.snapTick(ctx.candles[i].close);
    const swingLow = ctx.lowest(ctx.candles.map(c => c.low), 5, i);
    const sl = ctx.snapTick(Math.min(swingLow, entry * 0.96));
    const risk = Math.max(ctx.tickSize(entry) * 2, entry - sl);
    const tp = ctx.snapTick(entry + risk * 2.5);
    return { action: 'BUY', entry, sl, tp };
  }
  return null;
}`,
  breakout_rvol: `// Strategi: Breakout Highest 20 Bar dengan konfirmasi RVOL >= 1.8x
function onBar(ctx) {
  const i = ctx.i;
  if (i < 22 || !Number.isFinite(ctx.sma50[i])) return null;
  const prevHigh20 = ctx.highest(ctx.candles.map(c => c.high), 20, i - 1);
  const close = ctx.candles[i].close;
  const rvol = ctx.rvol[i] || 0;
  if (close > prevHigh20 && rvol >= 1.8 && close > ctx.sma50[i]) {
    const entry = ctx.snapTick(close);
    const sl = ctx.snapTick(Math.max(ctx.candles[i].low, entry * 0.95));
    const risk = Math.max(ctx.tickSize(entry) * 2, entry - sl);
    const tp = ctx.snapTick(entry + risk * 3.0);
    return { action: 'BUY', entry, sl, tp };
  }
  return null;
}`,
  rsi_rebound: `// Strategi: Mean Reversion RSI(14) rebound dari area Oversold (< 30)
function onBar(ctx) {
  const i = ctx.i;
  if (i < 20) return null;
  const r0 = ctx.rsi[i - 1], r1 = ctx.rsi[i];
  if (r0 == null || r1 == null) return null;
  if (r0 < 30 && r1 >= 30 && ctx.candles[i].close > ctx.candles[i].open) {
    const entry = ctx.snapTick(ctx.candles[i].close);
    const sl = ctx.snapTick(ctx.lowest(ctx.candles.map(c => c.low), 3, i));
    const risk = Math.max(ctx.tickSize(entry) * 2, entry - sl);
    const tp = ctx.snapTick(entry + risk * 2.0);
    return { action: 'BUY', entry, sl, tp };
  }
  return null;
}`
};

let savedUserScript = localStorage.getItem('gozi_user_custom_script_v1') || SCRIPT_PRESETS.ma_stoch;
let btPriceChart = null, btCandleSeries = null, btEquityChart = null, btEquitySeries = null;
let lastBacktestTrades = [];

function openScriptModal() {
  document.getElementById('quick-script-code').value = savedUserScript;
  document.getElementById('script-quick-modal').classList.remove('hidden');
}
function closeScriptModal() { document.getElementById('script-quick-modal').classList.add('hidden'); }
function syncQuickScriptPreset(val) {
  const code = val === 'custom' ? savedUserScript : (SCRIPT_PRESETS[val] || SCRIPT_PRESETS.ma_stoch);
  document.getElementById('quick-script-code').value = code;
}
function saveQuickScript() {
  savedUserScript = document.getElementById('quick-script-code').value;
  localStorage.setItem('gozi_user_custom_script_v1', savedUserScript);
  document.getElementById('bt-script-code').value = savedUserScript;
  showToast('Script strategi tersimpan.');
}

function loadScriptPresetToEditor(val) {
  const code = val === 'custom' ? savedUserScript : (SCRIPT_PRESETS[val] || SCRIPT_PRESETS.ma_stoch);
  document.getElementById('bt-script-code').value = code;
}
function saveCustomScript() {
  savedUserScript = document.getElementById('bt-script-code').value;
  localStorage.setItem('gozi_user_custom_script_v1', savedUserScript);
  showToast('Custom Script disimpan ke browser.');
}

function openBacktestStudio(autoRun = false, fromShell = false) {
  if (window.goziShell && !fromShell) return goziShell.navigate('backtest',autoRun);
  document.getElementById('terminal-workspace').classList.add('hidden');
  document.getElementById('backtest-workspace').classList.remove('hidden');
  if(!btPriceChart||autoRun){
    document.getElementById('bt-ticker').value = currentTicker;
    document.getElementById('bt-tf').value = activeChartTF;
  }
  if (!document.getElementById('bt-script-code').value.trim()) {
    document.getElementById('bt-script-code').value = savedUserScript;
  }
  initBacktestCharts();
  setTimeout(() => {
    resizeBacktestCharts();
    if (autoRun) runBacktestEngine();
  }, 40);
}

function closeBacktestStudio() {
  if (window.goziShell) return goziShell.navigate('chart');
  document.getElementById('backtest-workspace').classList.add('hidden');
  document.getElementById('terminal-workspace').classList.remove('hidden');
  setTimeout(resizeAllCharts, 40);
}

function initBacktestCharts() {
  if (!btPriceChart) {
    btPriceChart = LightweightCharts.createChart(document.getElementById('bt-price-chart'), getBaseChartOptions(true));
    btCandleSeries = btPriceChart.addCandlestickSeries({
      upColor: appearance.bodyUp, downColor: appearance.bodyDown,
      wickUpColor: appearance.wickUp, wickDownColor: appearance.wickDown,
      borderVisible: appearance.showBorder,
      priceFormat: { type: 'price', precision: 0, minMove: 1 }
    });
  }
  if (!btEquityChart) {
    btEquityChart = LightweightCharts.createChart(document.getElementById('bt-equity-chart'), {
      ...getBaseChartOptions(true),
      localization: { priceFormatter: (p) => formatRupiahCompact(p) }
    });
    btEquitySeries = btEquityChart.addAreaSeries({
      lineColor: '#4af6c3', topColor: 'rgba(74, 246, 195, 0.28)', bottomColor: 'rgba(74, 246, 195, 0.02)', lineWidth: 2
    });
  }
}

function resizeBacktestCharts() {
  const pEl = document.getElementById('bt-price-chart');
  const eEl = document.getElementById('bt-equity-chart');
  if (btPriceChart && pEl?.clientWidth) btPriceChart.resize(pEl.clientWidth, pEl.clientHeight);
  if (btEquityChart && eEl?.clientWidth) btEquityChart.resize(eEl.clientWidth, eEl.clientHeight);
}
window.addEventListener('resize', () => {
  if (!document.getElementById('backtest-workspace').classList.contains('hidden')) resizeBacktestCharts();
});

let backtestRequest=0;
async function runBacktestEngine() {
  const request=++backtestRequest;
  const report=document.getElementById('bt-performance');
  report.disabled=true;report.onclick=null;
  const errBox = document.getElementById('bt-script-error');
  errBox.classList.add('hidden');
  const ticker = (document.getElementById('bt-ticker').value || 'BBCA').trim().toUpperCase();
  const tf = document.getElementById('bt-tf').value || '1d';
  const code = document.getElementById('bt-script-code').value;

  report.textContent='Running…';
  let options;
  try{options=backtestInputs('bt-');}
  catch(error){
    report.textContent='Previous results';
    errBox.textContent=error.message;errBox.classList.remove('hidden');return;
  }
  const json = await Intelligence.history(ticker);
  if(request!==backtestRequest)return;
  if (!json?.[tf]?.candles?.length) {
    report.textContent='History unavailable';
    showToast(`Data historis ${ticker} (${tf.toUpperCase()}) tidak ditemukan.`);
    return;
  }

  try {
    // User scripts receive a private copy, never the shared history objects.
    const series=structuredClone(json[tf]);
    const result=evaluateStrategy(series,code,options);
    lastBacktestTrades=result.trades;
    renderBacktestResults(result);
    report.disabled=false;report.textContent="Performance ↗";
    report.onclick=async()=>{
      report.disabled=true;
      const index=await Intelligence.history('IHSG');
      if(request!==backtestRequest)return;
      report.disabled=false;
      if(document.getElementById('backtest-workspace').classList.contains('hidden'))return;
      try{performanceReport({result,options,ticker,tf,series,code},index?.[tf]?.candles||[]);}
      catch(error){showToast(error.message);}
    };
  } catch(error) {
    report.textContent='Previous results';
    errBox.textContent=error.message;
    errBox.classList.remove('hidden');
  }
}

function backtestInputs(prefix) {
  const initCapital = document.getElementById(prefix+'capital').valueAsNumber;
  const riskPct = document.getElementById(prefix+'risk-pct').valueAsNumber / 100;
  if(!(initCapital>=1000000&&riskPct>=.001&&riskPct<=.1))throw Error('Capital ≥ Rp 1,000,000 · risk 0.1–10%');
  const fee = (id, fallback) => {
    const v=parseFloat(document.getElementById(prefix+id).value);
    if(executionPolicy.mode==='legacy'&&v===0)return fallback/100;
    if(!(v>=0&&v<100))throw Error('Enter both trading fees between 0 and 100% (exclusive upper limit)');
    return v/100;
  };
  const feeBuy=fee('fee-buy',.15);
  const feeSell=fee('fee-sell',.25);
  return {initCapital,riskPct,feeBuy,feeSell,...executionPolicy};
}

function evaluateStrategy(data,code,{initCapital,riskPct,feeBuy,feeSell,mode='legacy',bps=0,targetScale=1}) {
  const next=mode==='next';
  if(!Number.isFinite(initCapital)||initCapital<=0||!Number.isFinite(riskPct)||riskPct<=0||riskPct>1)throw Error('Invalid capital or risk');
  if(!['legacy','next'].includes(mode)||![feeBuy,feeSell].every(v=>Number.isFinite(v)&&v>=0&&v<1))
    throw Error('Invalid execution options');
  if(!Number.isFinite(bps)||bps<0||bps>1000)throw Error('Invalid slippage');
  if(targetScale!==1&&(!next||![.5,.75,.9,1.1,1.25,1.5].includes(targetScale)))
    throw Error('Invalid target distance scenario');
  const slip=next?bps/10000:0;
  let strategyFn = null;
  try {
    strategyFn = new Function('ctx', `${code}\nif (typeof onBar === 'function') return onBar(ctx); return null;`);
  } catch (e) {
    throw new Error('Syntax Error: ' + e.message);
  }

  const candles = data.candles;
  const volumes = data.volume || [];
  const volMap = new Map(volumes.map(v => [v.time, v.value]));

  const toMapVal = (arr) => {
    const m = new Map(arr.map(x => [x.time, x.value]));
    return candles.map(c => m.get(c.time) ?? null);
  };
  const ema9 = toMapVal(calcMA(candles, 'EMA', 9));
  const ema14 = toMapVal(calcMA(candles, 'EMA', 14));
  const sma20 = toMapVal(calcMA(candles, 'SMA', 20));
  const sma50 = toMapVal(calcMA(candles, 'SMA', 50));
  const rsi = calcRSIArray(candles, 14);
  const st = calcStochRSI(candles, 10, 10, 5, 5);
  const rvol = candles.map((c, idx) => {
    const v = volMap.get(c.time) || 0;
    if (idx < 20) return next?null:1;
    let sum = 0;
    for (let j = 1; j <= 20; j++) sum += (volMap.get(candles[idx - j].time) || 0);
    const avg = sum / 20;
    return avg > 0 ? v / avg : next?null:1;
  });

  const highest = (arr, len, idx) => {
    let m = -Infinity;
    for (let k = Math.max(0, idx - len + 1); k <= idx; k++) if (arr[k] != null) m = Math.max(m, arr[k]);
    return m;
  };
  const lowest = (arr, len, idx) => {
    let m = Infinity;
    for (let k = Math.max(0, idx - len + 1); k <= idx; k++) if (arr[k] != null) m = Math.min(m, arr[k]);
    return m;
  };

  let equity = initCapital;
  let peakEquity = initCapital;
  let maxDD = 0;
  let openPos = null;
  const trades = [];
  const markers = [];
  const equityCurve = [];

  let pending=null;
  function enter(sig,bar,i,sigTime){
    const entry = next ? bar.open*(1+slip) : snapToIDXTick(sig.entry);
    const sl = snapToIDXTick(sig.sl);
    // Training sensitivity perturbs the signal target, never the realized fill.
    const tp = snapToIDXTick(targetScale===1?sig.tp:sig.entry+(sig.tp-sig.entry)*targetScale);
    const riskPerLot = Math.max(1, (entry - sl) * 100);
    const maxRiskRp = equity * riskPct;
    const maxAffordableLots = Math.floor((equity * 0.98) / (entry * 100 * (1 + feeBuy)));
    const lots = Math.max(next?0:1, Math.min(maxAffordableLots, Math.floor(maxRiskRp / riskPerLot)));

    if ((!next || (sl>0 && sl<bar.open && entry<tp)) && lots >= 1 && maxAffordableLots >= 1) {
      openPos = { signalTime:sigTime, entryIdx: i, entryDate: bar.time, entry, sl, tp, lots };
      markers.push({
        time: bar.time,
        position: 'belowBar',
        color: '#38bdf8',
        shape: 'arrowUp',
        text: `BUY @${Math.round(entry)}`
      });
    }
  }
  if(next&&volMap.size!==volumes.length)throw Error("Duplicate volume observations");
  if(next&&candles.some((b,i)=>!b||b.time==null||i&&b.time<=candles[i-1].time||
    ![b.open,b.high,b.low,b.close].every(Number.isFinite)||b.low<=0||
    b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close)||
    !Number.isFinite(volMap.get(b.time))||volMap.get(b.time)<0))throw Error('Invalid or incomplete OHLCV');
  for (let i = 0; i < candles.length; i++) {
    const bar = candles[i];

    if(pending){
      if(volMap.get(bar.time)>0)enter(pending,bar,i,pending.signalTime);
      pending=null;
    }
    if (openPos && (next ? volMap.get(bar.time)>0 : i > openPos.entryIdx)) {
      let exitPrice = null, status = null;
      if(next && bar.open<=openPos.sl){
        exitPrice=bar.open;status='SL GAP';
      }else if(next && bar.open>=openPos.tp){
        exitPrice=openPos.tp;status='TP GAP';
      }else if (bar.low <= openPos.sl) {
        exitPrice = openPos.sl;
        status = 'SL';
      } else if (bar.high >= openPos.tp) {
        exitPrice = openPos.tp;
        status = 'TP';
      } else if (i === candles.length - 1) {
        exitPrice = bar.close;
        status = 'OPEN/END';
      }

      if (exitPrice !== null) {
        if(next&&slip)exitPrice*=1-slip;
        const shares = openPos.lots * 100;
        const grossBuy = openPos.entry * shares;
        const grossSell = exitPrice * shares;
        const totalFee = (grossBuy * feeBuy) + (grossSell * feeSell);
        const netPnL = (grossSell - grossBuy) - totalFee;
        const riskAmount = Math.max(1, (openPos.entry - openPos.sl) * shares);
        const rMult = netPnL / riskAmount;
        equity += netPnL;

        trades.push({
          no: trades.length + 1,
          signalTime: openPos.signalTime, execution:mode, bps:next?bps:0, feeBuy, feeSell,
          entryDate: openPos.entryDate,
          exitDate: bar.time,
          entryIdx: openPos.entryIdx,
          exitIdx: i,
          entry: openPos.entry,
          exit: exitPrice,
          sl: openPos.sl,
          tp: openPos.tp,
          lots: openPos.lots,
          netPnL,
          rMult,
          status
        });

        markers.push({
          time: bar.time,
          position: 'aboveBar',
          color: netPnL >= 0 ? '#4af6c3' : '#ff433d',
          shape: 'arrowDown',
          text: `${status} (${rMult >= 0 ? '+' : ''}${rMult.toFixed(1)}R)`
        });
        openPos = null;
      }
    }

    if (!openPos && i < candles.length - 1) {
      let sig = null;
      try {
        sig = strategyFn({
          i, candles:candles.slice(0,i+1),
          ema9:ema9.slice(0,i+1), ema14:ema14.slice(0,i+1),
          sma20:sma20.slice(0,i+1), sma50:sma50.slice(0,i+1), rsi:rsi.slice(0,i+1),
          stochK:st.kArr.slice(0,i+1), stochD:st.dArr.slice(0,i+1), rvol:rvol.slice(0,i+1),
          highest, lowest, snapTick: snapToIDXTick, tickSize: getIDXTickSize
        });
      } catch (runtimeErr) {
        throw new Error(`Runtime Error (bar ${i}): ${runtimeErr.message}`);
      }

      if (sig && sig.action === 'BUY' && sig.entry > sig.sl && sig.tp > sig.entry) {
        if(next)pending={...sig,signalTime:bar.time};
        else enter(sig,bar,i,bar.time);
      }
    }

    peakEquity = Math.max(peakEquity, equity);
    const ddPct = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
    maxDD = Math.max(maxDD, ddPct);
    equityCurve.push({ time: bar.time, value: Math.round(equity) });
  }

  const finalEquity=equity;
  const wins = trades.filter(t => t.netPnL > 0);
  const losses = trades.filter(t => t.netPnL <= 0);
  const winRate = trades.length ? ((wins.length / trades.length) * 100).toFixed(1) : '0.0';
  const grossWin = wins.reduce((s, t) => s + t.netPnL, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnL, 0));
  const pf = grossLoss > 0 ? (grossWin / grossLoss).toFixed(2) : (grossWin > 0 ? 'INF' : '0.00');
  const netR = trades.reduce((s, t) => s + t.rMult, 0);
  const netRp = finalEquity - initCapital;

  return {strategyVersion:'gozi.execution/1.4.1',indicatorVersion:typeof precisionMode!=='undefined'&&precisionMode?mathVersion:'legacy',openPosition:openPos,execution:mode,slippageBps:slip*10000,candles, markers, equityCurve, trades, maxDD, winRate, pf, netR, netRp};
}

function renderBacktestResults({candles,markers,equityCurve,trades,maxDD,winRate,pf,netR,netRp}) {
  initBacktestCharts();
  btCandleSeries.setData(candles);
  btCandleSeries.setMarkers(markers);
  btEquitySeries.setData(equityCurve);
  btCandleSeries.priceScale().applyOptions({autoScale:true});
  btEquitySeries.priceScale().applyOptions({autoScale:true});
  btPriceChart.timeScale().fitContent();
  btEquityChart.timeScale().fitContent();

  document.getElementById('bt-kpi-trades').textContent = trades.length;
  document.getElementById('bt-kpi-winrate').textContent = `${winRate}%`;
  document.getElementById('bt-kpi-pf').textContent = pf;

  const rEl = document.getElementById('bt-kpi-netr');
  rEl.textContent = `${netR >= 0 ? '+' : ''}${netR.toFixed(2)} R`;
  rEl.style.color = netR >= 0 ? 'var(--bull)' : 'var(--bear)';

  const rpEl = document.getElementById('bt-kpi-netrp');
  rpEl.textContent = `${netRp >= 0 ? '+' : ''}${formatRupiahCompact(netRp)}`;
  rpEl.style.color = netRp >= 0 ? 'var(--bull)' : 'var(--bear)';

  document.getElementById('bt-kpi-dd').textContent = `-${maxDD.toFixed(2)}%`;

  const listEl = document.getElementById('bt-trade-list');
  if (!trades.length) {
    listEl.innerHTML = `<div class="p-6 text-center text-xs t-text-muted">Tidak ada sinyal entry yang terpicu pada periode ini.</div>`;
    return;
  }
  listEl.innerHTML = trades.map(t => {
    const isWin = t.netPnL >= 0;
    const col = isWin ? 'var(--bull)' : 'var(--bear)';
    return `
    <div onclick="focusBacktestTrade(${t.entryIdx}, ${t.exitIdx})" class="grid grid-cols-12 px-3 py-1.5 items-center cursor-pointer t-row">
      <div class="col-span-1 t-text-muted">${t.no}</div>
      <div class="col-span-2">${t.entryDate}</div>
      <div class="col-span-2">${t.exitDate}</div>
      <div class="col-span-1 text-right">${fmtIDXPrice(t.entry)}</div>
      <div class="col-span-1 text-right">${fmtIDXPrice(t.exit)}</div>
      <div class="col-span-1 text-right t-text-muted">${t.lots}</div>
      <div class="col-span-2 text-right font-bold" style="color:${col}">${isWin ? '+' : ''}${formatRupiahCompact(t.netPnL)}</div>
      <div class="col-span-1 text-right font-bold" style="color:${col}">${t.rMult >= 0 ? '+' : ''}${t.rMult.toFixed(2)}R</div>
      <div class="col-span-1 text-right font-bold" style="color:${col}">${t.status}</div>
    </div>`;
  }).join('');
}

function focusBacktestTrade(entryIdx, exitIdx) {
  if (!btPriceChart) return;
  btPriceChart.timeScale().setVisibleLogicalRange({ from: Math.max(0, entryIdx - 15), to: exitIdx + 15 });
}

function exportBacktestCSV() {
  if (!lastBacktestTrades.length) { showToast('Belum ada hasil backtest untuk diexport.'); return; }
  const headers = ['No,EntryDate,ExitDate,Entry,Exit,SL,TP,Lots,NetPnL_Rp,R_Multiple,Status,SignalTime,Execution,SlippageBps,FeeBuy,FeeSell'];
  const rows = lastBacktestTrades.map(t => `${t.no},${t.entryDate},${t.exitDate},${t.entry},${t.exit},${t.sl},${t.tp},${t.lots},${Math.round(t.netPnL)},${t.rMult.toFixed(2)},${t.status},${t.signalTime},${t.execution},${t.bps},${t.feeBuy},${t.feeSell}`);
  const blob = new Blob([headers.concat(rows).join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backtest_${document.getElementById('bt-ticker').value}_${document.getElementById('bt-tf').value}.csv`;
  a.click();
  showToast('CSV hasil backtest berhasil diunduh.');
}
