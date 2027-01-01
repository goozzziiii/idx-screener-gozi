// Read only the same daily snapshot as the screener. Never project a stale setup forward.
const DailyBrief=(()=>{
  const valid=Number.isFinite;
  function summary(index,rows,size){
    const sample=rows.filter(r=>index?.last_date&&r.last_date===index.last_date&&valid(r.change_pct));
    const up=sample.filter(r=>r.change_pct>0).length,down=sample.filter(r=>r.change_pct<0).length;
    const enough=sample.length>=Math.max(20,size/2);
    const sectors=new Map();
    for(const r of sample){
      if(!r.sector||r.sector==='-')continue;
      if(!sectors.has(r.sector))sectors.set(r.sector,[]);
      sectors.get(r.sector).push(r.change_pct);
    }
    const groups=[...sectors].filter(([,v])=>v.length>=5).map(([name,v])=>({
      name,n:v.length,mean:v.reduce((a,b)=>a+b,0)/v.length
    })).sort((a,b)=>b.mean-a.mean);
    return {up,down,flat:sample.length-up-down,n:sample.length,enough,groups:enough?groups:[]};
  }
  const rules={
    'Momentum Leaders':['rsi14',r=>r.rsi14>=55,'RSI14 ≥ 55'],
    'Relative Strength':['rel_ihsg',r=>r.rel_ihsg>0,'Relative vs IHSG > 0'],
    'Unusual Volume':['vol_ratio',r=>r.vol_ratio>=2,'RVOL ≥ 2×'],
    'Breakout Candidates':['vol_ratio',r=>!!r.breakout_high_rvol,'Breakout high RVOL'],
    'Mean Reversion':['rsi14',r=>!!r.oversold_uptrend,'Oversold uptrend',-1],
    'Trend Continuation':['change_pct',r=>!!r.perfect_alignment&&r.change_pct>0,'MA aligned · Δ > 0'],
    'Risk Watch':['change_pct',r=>r.change_pct<=-3,'Δ ≤ −3%',-1],
    'Sector Leaders':['change_pct',r=>r.change_pct>0&&!!r.sector&&r.sector!=='-','Best positive Δ per sector'],
    'Volatility Compression':['compression',r=>r.compression===1,'Squeeze flag = 1'],
    'Confirmed Breakouts':['change_pct',r=>r.patterns?.some(p=>p.stage==='CONFIRMED'&&p.breakout===r.last_date),'Confirmed on session'],
    'Confirmed Harmonics':['matchScore',r=>valid(r.matchScore),'Confirmed on session · conformity']
  };
  function rank(rows,key,date){
    const [field,pass,,sign=1]=rules[key];
    const sorted=rows.filter(r=>date&&r.last_date===date&&valid(r.tx_miliar)&&r.tx_miliar>=10&&
      valid(r[field])&&pass(r)).sort((a,b)=>sign*(b[field]-a[field])||a.ticker.localeCompare(b.ticker));
    const seen=new Set();
    return sorted.filter(r=>key!=='Sector Leaders'||(!seen.has(r.sector)&&seen.add(r.sector)));
  }
  // Direction and participation come from the same dated sample used by summary().
  function commentary(index,{enough,up,down}){
    const date=index?.last_date,change=index?.change_pct;
    if(!date||!valid(change))return {
      tone:'mixed',lead:'Arah IHSG belum tersedia',reason:'karena perubahan indeks tidak tercatat.',
      condition:'Jika data penutupan tersedia,',outlook:'arah indeks dapat dibandingkan dengan partisipasi saham pada sesi berikutnya.'
    };
    const move=change>0?'IHSG menguat':change<0?'IHSG melemah':'IHSG ditutup mendatar';
    if(!enough)return {
      tone:'mixed',lead:move,reason:'tetapi cakupan saham belum cukup untuk menilai kekuatan pergerakan ini.',
      condition:'Jika cakupan membaik',outlook:'pada sesi berikutnya, perbandingan saham naik dan turun dapat menunjukkan apakah pasar mengikuti arah indeks.'
    };
    if(change>0&&up>down)return {
      tone:'bull',lead:move,reason:'dan lebih banyak saham naik daripada turun.',
      condition:'Jika kenaikan tetap meluas',outlook:'pada sesi berikutnya, IHSG berpeluang melanjutkan penguatan. Dominasi saham turun akan melemahkan dukungan itu.'
    };
    if(change<0&&down>up)return {
      tone:'bear',lead:move,reason:'dan lebih banyak saham turun daripada naik.',
      condition:'Jika saham turun kembali mendominasi',outlook:'pada sesi berikutnya, tekanan jual bisa berlanjut. Pemulihan yang meluas akan melemahkan sinyal ini.'
    };
    return {
      tone:'mixed',lead:move,reason:up===down?'dengan jumlah saham naik dan turun yang seimbang.':
        (change===0?'sementara ':'meski ')+(up>down?'lebih banyak saham naik.':'lebih banyak saham turun.'),
      condition:'Jika partisipasi tetap beragam',outlook:'pada sesi berikutnya, arah pasar masih sulit dinilai. Pergerakan indeks yang sejalan dengan mayoritas saham akan memberi petunjuk lebih kuat.'
    };
  }
  function mount(parent,rows,size){
    const {block,select,fmt,open}=ResearchDesk;
    const index=market.getSnapshot('IHSG'),date=index?.last_date;
    const sample=summary(index,rows,size);
    const {up,down,flat,n,enough,groups}=sample;
    const box=element(parent,'article');
    box.className='pro-brief';
    const head=block(box,'digest-head');
    element(head,'h2','Daily Market Brief');
    element(head,'time',date||'—');
    const copy=commentary(index,sample);
    for(const [phrase,body] of [[copy.lead,copy.reason],[copy.condition,copy.outlook]]){
      const paragraph=element(box,'p');
      element(paragraph,'strong',phrase).className='direction-'+copy.tone;
      paragraph.append(' '+body);
    }
    if(groups.length>=2){
      const footer=element(box,'footer');
      element(footer,'span','Sectors:');
      for(const [label,group] of [['Strongest',groups[0]],['Weakest',groups.at(-1)]]){
        const chip=element(footer,'span');
        chip.className=group.mean>0?'direction-bull':group.mean<0?'direction-bear':'direction-mixed';
        element(chip,'span',label);
        const value=group.mean.toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'});
        chip.append(group.name.replace('Communication Services','Comm. Services')+' '+value+'%');
        chip.title=group.name+' · n='+group.n;
      }
    }
    const regime=element(parent,'div');
    regime.className='brief-regime';
    const mood=parent.parentElement.querySelector('.pro-mood');
    if(mood){
      mood.append(regime);
      action(mood,'View details →',()=>parent.parentElement.showDepth(true));
    }
    const metrics=block(parent,'participation');
    element(metrics,'strong','Partisipasi · '+up+' naik, '+down+' turun, '+flat+' tetap');
    if(enough){
      const lines=[];
      if(up/n>=.7)lines.push('Kenaikan meluas ≥70%');
      if(down/n>=.7)lines.push('Tekanan jual meluas ≥70%');
      if(valid(index.change_pct)&&index.change_pct>0&&down>up)lines.push('IHSG naik tetapi lebih banyak saham melemah');
      if(valid(index.change_pct)&&index.change_pct<0&&up>down)lines.push('IHSG turun meski lebih banyak saham menguat');
      for(const [field,cut,label] of [['vol_ratio',2,'RVOL ≥2×'],['rsi14',70,'RSI ≥70'],['rel_ihsg',0,'RS ≥0']]){
        const pool=rows.filter(r=>r.last_date===date&&valid(r[field]));
        if(pool.length>=Math.max(20,size/2))lines.push(label+' pada '+pool.filter(r=>r[field]>=cut).length+'/'+pool.length);
      }
      if(lines.length)element(metrics,'p',lines.join(' · '));
      if(groups.length>=2)element(metrics,'p','Sektor terkuat / terlemah · rata-rata setara ≥5 saham · '+
        [groups[0],groups.at(-1)].map(g=>g.name+' '+fmt(g.mean)+'% (n='+g.n+')').join(' / '));
    }
    const setups=block(parent,'pro-setups');
    const bar=block(setups,'intel-bar');
    element(bar,'strong','Market Opportunities');
    const picker=select(bar,'Setup',Object.fromEntries(Object.keys(rules).map(k=>[k,k])),Object.keys(rules)[0],draw);
    const sort=select(bar,'Opportunity order',{rank:'Setup rank',ticker:'Symbol A–Z',value:'Value ↓'},'rank',draw);
    const list=block(setups,'brief-list');
    let job=0;
    async function draw(){
      const id=++job,key=picker.value,[field,,reason,sign=1]=rules[key];
      list.replaceChildren();
      element(list,'small',reason+' · value proxy ≥ Rp10 bn · missing excluded');
      const pool=rows.filter(r=>valid(r.tx_miliar)&&r.tx_miliar>=10);
      let data=pool;
      if(key.startsWith('Confirmed')||field==='compression'){
        data=[];
        const progress=element(list,'p');
        for(const r of pool){
          if(id!==job||!list.isConnected)return;
          progress.textContent='Checking '+r.ticker;
          try{
            const extra=await Intelligence.enrich(r.ticker,'1d',[field==='compression'?field:'score']);
            const h=extra.harmonics?.find(h=>h.state==='CONFIRMED'&&h.confirmed===date);
            data.push({...r,...extra,matchScore:h?.score});
          }catch{/* unaligned history excluded */}
          await new Promise(resolve=>setTimeout(resolve,0));
        }
        if(id!==job)return;
        progress.textContent=data.length+'/'+pool.length+' verified histories';
      }
      const found=rank(data,key,date);
      if(!found.length)return element(list,'p','No eligible observations in this snapshot.');

      action(list,'Advanced Screener · '+found.length,()=>ResearchDesk.launch({dailySetup:reason+' · '+field+(sign===1?' ↓':' ↑')+' · Rp10 bn minimum',basket:{name:key+' · '+date,members:found.map(r=>r.ticker)}}));
      const shown=found.slice();
      if(sort.value==='ticker')shown.sort((a,b)=>a.ticker.localeCompare(b.ticker));
      if(sort.value==='value')shown.sort((a,b)=>b.tx_miliar-a.tx_miliar);
      const headings=block(list,'opportunity-row');
      for(const key of ['Ticker','Close',field,'Rp bn','Actions'])element(headings,'small',key);
      for(const r of shown.slice(0,8)){
        const line=block(list,'opportunity-row');
        action(line,r.ticker,()=>open(r.ticker)).title=[r.company_name,r.sector].filter(Boolean).join(' · ');
        for(const value of [r.close,r[field],r.tx_miliar])element(line,'span',fmt(value));
        const actions=element(line,'div');
        line.dataset.candidate=r.ticker;
        for(const route of ['Financials','News'])action(actions,route,()=>{
          goziShell.navigate(route.toLowerCase());
          const sel=document.querySelector('#shell-page [aria-label=Instrument]');
          if(sel){sel.value=r.ticker;sel.onchange();}
        });
      }
    }
    draw();
    let resolved=false;
    const gauge=element(regime,'span');
    gauge.className='sentiment-track empty';
    const score=element(gauge,'strong','—');
    const caption=element(regime,'b',enough?'Calculating…':'Insufficient coverage');
    const delta=element(regime,'small');
    if(enough&&localResearchMode())privateStatus('/regime')
      .then(pair=>{if(box.isConnected&&!resolved)report(pair.at(-1),pair.at(-2),true);})
      .catch(()=>{}); // Browser calculation remains authoritative.
    return report;
    function report(row,previous,local=false){
      if(!row||row.time!==date||!valid(row.score)){
        if(!resolved&&!local)caption.textContent=row&&row.time!==date?'Session mismatch':row?'Insufficient history / coverage':'Sentiment unavailable';
        return;
      }
      resolved=true;
      gauge.classList.remove('empty');
      const needle=gauge.querySelector('i')||element(gauge,'i');
      needle.style.transform='rotate('+(row.score*1.8-90)+'deg)';
      score.textContent=fmt(row.score);
      caption.textContent=['Strong Bearish','Bearish','Neutral','Bullish','Strong Bullish'][Math.min(4,Math.floor(row.score/20))];
      delta.textContent=valid(previous?.score)?'Prev '+fmt(previous.score)+' · Δ '+(row.score>previous.score?'+':'')+fmt(row.score-previous.score):'Previous unavailable';
      if(row.raw?.every(valid)&&previous?.raw?.every(valid)){
        const changes=[0,1,4].map(i=>{
          const sign=i===4?-1:1;
          return ['Momentum 20D','Net breadth','','','Volatilitas 20D'][i]+' '+
            fmt(100*sign*previous.raw[i])+'% → '+fmt(100*sign*row.raw[i])+'%';
        });
        const detail=metrics.querySelector('.trend-change')||element(metrics,'p');
        detail.className='trend-change';detail.textContent=changes.join(' · ');
      }
    }
  }
  return {summary,rank,commentary,mount};
})();
if(typeof module!=='undefined')module.exports=DailyBrief;
