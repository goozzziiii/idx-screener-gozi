// Filtering and score calculations remain in screener.js. Page the result only.
const stockColumns={
  ticker:['Symbol',108],close:['Price',66],change_pct:['Chg %',64],tx_value_m:['Tx M',66],
  vol_ratio:['RVOL',52],signals:['Signals',156],beta:['Beta',68],rsi14:['RSI',62],per:['PER',66],pbv:['PBV',66]
};
const baseColumns=()=>({order:Object.keys(stockColumns),hidden:['beta','rsi14','per','pbv'],widths:{}});
let tableState=preferences.read('table2')||baseColumns();
const tableBar=document.getElementById('table-controls');
const tableHeader=document.getElementById('table-header-row');
const tableBody=document.getElementById('stock-list');
let tablePage=0;
const pageSize=60;
function saveTable() {
  preferences.write('table2',tableState);
  renderStockList();
}
function editColumns() {
  const saved=preferences.read('tableViews2')||[];
  const draft=structuredClone(tableState);
  const {dialog,render}=editor('column-editor','Table settings',{
    Columns:body=>{
      for(const [i,key] of draft.order.entries()) {
        const row=element(body,'div');row.className='mini-row';
        const label=element(row,'label',stockColumns[key][0]);
        const check=element(label,'input');check.type='checkbox';
        check.checked=!draft.hidden.includes(key);check.disabled=key==='ticker';
        check.onchange=()=>{draft.hidden=draft.hidden.filter(k=>k!==key);if(!check.checked) draft.hidden.push(key);};
        for(const delta of [-1,1]) {
          const btn=action(row,delta<0?'↑':'↓',()=>{moveItem(draft.order,i,i+delta);render();});
          btn.disabled=!draft.order[i+delta];btn.title=delta<0?'Move left':'Move right';
        }
      }
      action(body,'Reset columns',()=>{tableState=baseColumns();saveTable();dialog.remove();});
    },
    Views:body=>{
      action(body,'Save view',()=>namedAction('Save table view','',name=>{
        saved.push({name,state:structuredClone(draft)});
        preferences.write('tableViews2',saved);render();
      }));
      saved.forEach(({name,state},i)=>{
        const row=element(body,'div');row.className='mini-row';
        action(row,name,()=>{tableState=structuredClone(state);saveTable();dialog.remove();});
        action(row,'Delete',()=>{saved.splice(i,1);preferences.write('tableViews2',saved);render();});
      });
    }
  },()=>{tableState=draft;saveTable();});
}
function financialNumber(n) {
  return Number.isFinite(n)?n.toLocaleString('id-ID',{maximumFractionDigits:2}):'—';
}
function stockGrid(items,badges) {
  const keys=tableState.order.filter(k=>!tableState.hidden.includes(k));
  const sort=tableState.sort;
  if(sort) items.sort((a,b)=>{
    const x=a[sort],y=b[sort];
    if(x==null || y==null) return Number(x==null)-Number(y==null);
    return (sort==='ticker'?x.localeCompare(y):x-y)*(tableState.desc?-1:1);
  });
  renderedTickersList=items.map(s=>s.ticker);
  const pages=Math.max(1,Math.ceil(items.length/pageSize));
  tablePage=Math.min(pages-1,tablePage);
  tableBar.replaceChildren();
  action(tableBar,'Columns',editColumns);
  element(tableBar,'span',items.length.toLocaleString('id-ID')+' symbols');
  const go=step=>{tablePage+=step;tableBody.scrollTop=0;renderStockList();};
  const previous=action(tableBar,'‹',()=>go(-1));
  previous.disabled=!tablePage;previous.ariaLabel='Previous page';
  element(tableBar,'span',(tablePage+1)+' / '+pages);
  const next=action(tableBar,'›',()=>go(1));
  next.disabled=tablePage===pages-1;next.ariaLabel='Next page';
  tableHeader.replaceChildren();
  function size() {
    const tracks=keys.map(k=>{
      if(k==='signals' && !tableState.widths[k]) return 'minmax(92px,1fr)';
      return (tableState.widths[k]||stockColumns[k][1])+'px';
    });
    sidebar.style.setProperty('--columns',tracks.join(' '));
  }
  size();
  for(const key of keys) {
    const cell=element(tableHeader,'div');
    const button=action(cell,stockColumns[key][0]+(sort===key?(tableState.desc?' ↓':' ↑'):''),()=>{
      if(sort===key && !tableState.desc) tableState.sort=null;
      else {tableState.desc=sort!==key;tableState.sort=key;}
      tablePage=0;saveTable();
    });
    button.disabled=key==='signals';
    const grip=element(cell,'span');
    grip.title='Drag to resize';grip.className='column-grip';
    grip.tabIndex=0;
    grip.setAttribute('role','separator');
    grip.setAttribute('aria-orientation','vertical');
    grip.ariaLabel='Resize '+stockColumns[key][0];
    grip.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      tableState.widths[key]=Math.max(key==='ticker'?108:56,Math.min(380,cell.offsetWidth+(e.key==='ArrowLeft'?-8:8)));
      size();preferences.write('table2',tableState);
    };
    grip.onpointerdown=e=>{
      grip.setPointerCapture(e.pointerId);
      const x=e.clientX,width=cell.offsetWidth;
      grip.onpointermove=ev=>{
        tableState.widths[key]=Math.max(key==='ticker'?108:56,Math.min(380,width+ev.clientX-x));
        size();
      };
      grip.onlostpointercapture=()=>{grip.onpointermove=null;preferences.write('table2',tableState);};
    };
  }
  const offset=tablePage*pageSize;
  const fragment=document.createDocumentFragment();
  for(const item of items.slice(offset,offset+pageSize)) {
    const row=element(fragment,'div'),sym=item.ticker;
    row.className='t-row stock-row'+(sym===paneStates[activePaneIdx].ticker?' t-row-active':'');
    row.onclick=()=>loadHTFChart(sym,screenerTF,activePaneIdx);
    for(const key of keys) {
      const cell=element(row,'div');
      if(key==='ticker') {
        const pin=action(cell,pinnedTickers.includes(sym)?'★':'☆',e=>togglePinTicker(e,sym));
        pin.title='Pin / unpin '+sym;
        pin.classList.toggle('t-text-muted',!pinnedTickers.includes(sym));
        const link=action(cell,sym,e=>{e.stopPropagation();row.onclick();});
        link.className='ticker-link';
        cell.title=dailySource()+' · '+dailyStatus(market.getSnapshot(sym));
        if(market.coverage?.excluded.includes(sym)) element(cell,'small','!').title='OHLC validation warning';
        if(isSyariahTicker(item)) element(cell,'small','S').title='Syariah';
        iconAction(cell,'launch','New tab '+sym,e=>{e.stopPropagation();newChartTab(sym,screenerTF);});
      } else if(key==='signals') {
        cell.className='stock-signals';
        if(badges) cell.innerHTML=badges(item);
        else cell.textContent=[item.crt,item.pattern_name,item.ifvg||item.fvg,item.sweep,item.cisd].filter(Boolean).slice(0,2).join(' · ')||'—';
        cell.title=cell.textContent;
      } else {
        const n=item[key],change=key==='change_pct';
        cell.textContent=(change && n>0?'+':'')+financialNumber(n)+(n==null?'':change?'%':key==='vol_ratio'?'×':'');
        cell.title=cell.textContent;
        if(change && n) cell.style.color=n>0?'var(--bull)':'var(--bear)';
      }
    }
  }
  if(!items.length) element(fragment,'p',activeScreenerTab==='watch'?'No matches. Pin symbols with ★.':'No matching symbols.');
  tableBody.replaceChildren(fragment);
  tableHeader.scrollLeft=tableBody.scrollLeft;
}
tableBody.addEventListener('scroll',()=>{tableHeader.scrollLeft=tableBody.scrollLeft;},{passive:true});
for(const id of ['all-sort','flt-sort']) document.getElementById(id).onchange=()=>{
  tableState.sort=null;tablePage=0;saveTable();
};

let filterTimer;
for(const id of ['all-quick-search','flt-ticker','flt-min-price','flt-min-tx']) {
  const input=document.getElementById(id);
  input.ariaLabel=input.placeholder;
  input.oninput=()=>{
    clearTimeout(filterTimer);
    tablePage=0;
    filterTimer=setTimeout(renderStockList,110);
  };
}

// Preserve applied limits when the compact filter tray closes.
const advancedToggle=document.getElementById('advanced-toggle');
const limits=document.getElementById('scan-advanced');
function toggleLimits(open){
  limits.hidden=!open;
  advancedToggle.setAttribute('aria-expanded',open);
  if(open) limits.querySelector('input').focus();
  else advancedToggle.focus();
}
advancedToggle.onclick=()=>toggleLimits(limits.hidden);
limits.onkeydown=e=>{if(e.key==='Escape') toggleLimits(false);};
limits.oninput=()=>{
  const count=[...limits.querySelectorAll('input')].filter(input=>input.valueAsNumber>0).length;
  advancedToggle.textContent=count?'Filters · '+count:'Filters';
  advancedToggle.classList.toggle('applied',!!count);
};
document.getElementById('clear-limits').onclick=()=>{
  limits.querySelectorAll('input').forEach(input=>input.value='');
  limits.oninput();
  tablePage=0;
  renderStockList();
};
