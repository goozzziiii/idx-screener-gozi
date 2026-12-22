// Metadata only. Group similar headlines, never count repetition as corroboration.
const NewsDesk=(()=>{
  const topics=[
    ['Earnings',/earnings|profit|laba|pendapatan|revenue/i],
    ['Corporate',/dividen|akuisisi|buyback|merger|rights issue|emiten/i],
    ['Policy',/suku bunga|interest rate|FOMC|monetary|regulat|kebijakan/i],
    ['Macro',/inflasi|inflation|GDP|PDB|CPI|jobs|employment/i],
    ['FX',/rupiah|dollar|valas|currency/i],
    ['Commodities',/oil\b|minyak|emas\b|gold|coal|batubara|nikel/i]
  ];
  const stamp=a=>a.published_at&&/(Z|[+-]\d\d:\d\d)$/.test(a.published_at)?Date.parse(a.published_at):NaN;
  function classify(articles,records,now=Date.now()){
    const known=new Map(records.map(r=>[r.ticker,r.sector]));
    const aliases=records.filter(r=>r.company_name?.length>=10).map(r=>[r.company_name.toLowerCase(),r.ticker]);
    const seen=new Set(),result=[];
    for(const a of articles){
      let url;
      try{url=new URL(a.url);}catch{continue;}
      if(!/^https?:$/.test(url.protocol)||url.username||url.password||!a.title||!a.source)continue;
      url.hash='';
      for(const key of [...url.searchParams.keys()])if(/^(utm_|fbclid|gclid)/i.test(key))url.searchParams.delete(key);
      const time=stamp(a);
      if(time>now||seen.has(url.href))continue;
      seen.add(url.href);
      const explicit=[...a.title.matchAll(/(?:IDX:\s*|\$)([A-Z]{4})\b/g)].map(m=>m[1]);
      const headline=a.title.toLowerCase();
      for(const [name,ticker] of aliases)if(headline.includes(name))explicit.push(ticker);
      const symbols=[...new Set([...(Array.isArray(a.tickers)?a.tickers:[]),...explicit])].filter(s=>known.has(s));
      const sectors=[...new Set(symbols.map(s=>known.get(s)).filter(Boolean))];
      const category=topics.find(([,re])=>re.test(a.title))?.[0]||'Other';
      const words=a.title.toLowerCase().match(/[\p{L}\d]+/gu)||[];
      const day=Number.isFinite(time)?new Date(time+25200000).toISOString().slice(0,10):'';
      // Conservative same-day cluster. Retain numbers and symbols to separate different releases.
      const fingerprint=words.filter(w=>!['and','the','of','dan','di','yang','untuk'].includes(w));
      const key=day?day+' '+(fingerprint.length>=5?fingerprint.sort():words).join(' '):url.href;
      result.push({...a,url:url.href,time,day,key,category,symbols,sectors,
        speculative:/rumou?r|opini|opinion|prediksi|diperkirakan|could|may\b/i.test(a.title)});
    }
    return result.sort((a,b)=>(b.time||0)-(a.time||0));
  }
  function mount(root,row,feed){
    const {block,select,open}=ResearchDesk;
    const records=market.getSymbols().map(market.getSnapshot).filter(Boolean);
    let all=classify(feed.articles,records);
    if(feed.error)element(root,'p','Private feed unavailable · archive only');
    if(feed.total>250){
      let offset=250;
      const more=action(root,'Load older · '+offset+' / '+feed.total,async()=>{
        more.disabled=true;
        try{
          const batch=await privateStatus('/news/'+offset);
          feed.articles.push(...batch.articles);
          all=classify(feed.articles,records);
          for(const [el,values] of [[category,all.map(a=>a.category)],[source,all.map(a=>a.source)]]){
            const present=new Set([...el.options].map(o=>o.value));
            for(const v of new Set(values))if(!present.has(v))el.add(new Option(v,v));
          }
          offset+=batch.articles.length;
          more.textContent='Load older · '+offset+' / '+batch.count;
          more.disabled=offset>=batch.count||!batch.articles.length;
          reset();
        }catch{more.disabled=false;more.textContent='Retry older stories';}
      });
    }
    const bar=block(root,'intel-bar');
    const own=()=>all.some(a=>a.symbols.includes(row.ticker));
    const context=element(root,'p');context.className='news-context';
    const scope=select(bar,'News scope',{ticker:'Direct · '+row.ticker,market:'Market · untagged',archive:'Archive · undated / past',all:'All coverage',official:'Official research',sector:'Same sector',id:'Indonesia',global:'Global markets',top:'Top stories'},own()?'ticker':'market',reset);
    const mode=select(bar,'Reading mode',{brief:'Brief',reader:'Reader'},'brief',reset);
    const search=element(bar,'input');search.placeholder='Search headlines';search.ariaLabel=search.placeholder;search.oninput=reset;
    function filter(label,values){
      return select(bar,label,Object.fromEntries([['','All '+label],...[...new Set(values)].sort().map(v=>[v,v])]),'',reset);
    }
    const category=filter('categories',all.map(a=>a.category)),source=filter('sources',all.map(a=>a.source));
    const day=element(bar,'input');day.type='date';day.ariaLabel='WIB date';day.onchange=reset;
    const info=element(root,'p'),themes=block(root,'intel-bar'),list=block(root,'headlines'),nav=block(root,'intel-bar');
    const desk=block(root,'news-desk'),feedPane=block(desk,'news-feed'),reader=element(desk,'aside');
    desk.prepend(bar);feedPane.append(context,info,themes,list,nav);
    reader.tabIndex=-1;
    function read(items,focus=false){
      reader.replaceChildren();
      const first=items[0];
      element(reader,'small',first.category+' · Headline only');
      element(reader,'h2',first.title);
      if(first.summary_permitted===true&&typeof first.summary==='string')element(reader,'p',first.summary);
      for(const a of items){
        const ref=element(reader,'a',a.source+' ↗');
        ref.href=a.url;ref.target='_blank';ref.rel='noopener noreferrer';
        element(reader,'small',a.day?new Date(a.time).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB':'Publication time unknown');
      }
      element(reader,'p','Coverage may repeat the same report. Open the publisher for full context.');
      for(const s of first.symbols)action(reader,s+' · Chart',()=>open(s));
      if(focus){reader.focus();reader.scrollIntoView({block:'nearest'});}
    }
    let page=0;
    function reset(){page=0;draw();}
    function draw(){
      const q=search.value.trim().toLowerCase();
      context.textContent=scope.value==='ticker'?'Direct issuer tags · '+row.ticker:
        scope.value==='sector'?'Indirect coverage · '+(row.sector||'sector unavailable'):
        (!own()?'No direct matches for '+row.ticker+' in loaded headlines. ':'')+'General coverage · not issuer-specific';
      const today=new Date(Date.now()+25200000).toISOString().slice(0,10);
      const filtered=all.filter(a=>({
        ticker:a.symbols.includes(row.ticker),market:!a.tickers?.length&&!a.symbols.length,all:true,
        archive:!a.day||a.day<today,official:a.official===true,sector:!a.symbols.includes(row.ticker)&&a.sectors.includes(row.sector),id:a.region==='ID'||/Indonesia|IHSG|rupiah/i.test(a.title),
        global:a.region==='Global',top:a.category!=='Other'
      }[scope.value])&&(!source.value||a.source===source.value)&&(!category.value||category.value===a.category)&&
        (!day.value||a.day===day.value)&&[a.title,a.source,...a.symbols,...a.sectors].join(' ').toLowerCase().includes(q));
      if(scope.value==='market')filtered.sort((a,b)=>Number(b.category!=='Other')-Number(a.category!=='Other'));
      const groups=new Map();
      for(const a of filtered){
        if(!groups.has(a.key))groups.set(a.key,[]);
        groups.get(a.key).push(a);
      }
      const recent=filtered.filter(a=>a.day===new Date(Date.now()+25200000).toISOString().slice(0,10));
      info.textContent='Daily News Brief · '+recent.length+' today WIB · '+filtered.length+' links / '+groups.size+
        ' headline groups · '+(scope.value==='market'?'financial topics first · ':'latest first · ')+(scope.value==='top'?'catalyst keywords only · ':'')+
        'Headlines only. Untimed legacy items excluded from daily counts. Repeats do not confirm events.';
      themes.replaceChildren();
      const todays=new Set(recent);
      const daily=[...groups.values()].map(group=>group[0]).filter(a=>todays.has(a));
      const counts=new Map();
      for(const a of daily)counts.set(a.category,(counts.get(a.category)||0)+1);
      if(daily.length){
        element(themes,'strong','Tema hari ini');
        for(const [name,n] of [...counts].sort((a,b)=>b[1]-a[1]))action(themes,name+' · '+n,()=>{category.value=name;reset();});
      }else element(themes,'small','No verified timestamps for today · archive or selected period only');
      list.replaceChildren();nav.replaceChildren();reader.replaceChildren();
      if(!groups.size)return element(list,'p','No matching stories. Try All coverage.');
      for(const articles of [...groups.values()].slice(page*15,page*15+15)){
        const a=articles[0],line=element(list,'section');
        element(line,'small',[a.category,a.speculative?'Possible commentary':a.official?'Official publication':'Unverified headline',
          ...a.sectors,articles.length+' link(s)',...new Set(articles.map(v=>v.source))].join(' · '));
        if(!reader.childElementCount)read(articles);
        action(line,'Read',()=>read(articles,true));
        const link=element(line,'a',a.title);
        link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';
        element(line,'small',Number.isFinite(a.time)?new Date(a.time).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB':'Time unverified');
        if(a.symbols.length)element(line,'small','Company tags · '+a.symbols.join(', '));
        if(mode.value==='reader'){
          if(a.summary_permitted===true&&typeof a.summary==='string')element(line,'p',a.summary);
          if(articles.length>1)element(line,'strong','Related coverage · newest first');
          for(const item of articles){
            const meta=element(line,'p',[item.source,item.author,item.published_at].filter(Boolean).join(' · '));
            if(item!==a){const ref=element(meta,'a',' · '+item.title+' ↗');ref.href=item.url;ref.rel='noopener noreferrer';ref.target='_blank';}
          }
          element(line,'small','Publisher text not imported · open headline for full context');
          for(const s of a.symbols)action(line,s+' · Chart',()=>open(s));
        }
      }
      const pages=Math.ceil(groups.size/15);
      action(nav,'Previous',()=>{page--;draw();}).disabled=!page;
      element(nav,'span',(page+1)+' / '+pages);
      action(nav,'Next',()=>{page++;draw();}).disabled=page+1>=pages;
    }
    draw();
  }
  return {classify,mount};
})();
if(typeof module!=='undefined')module.exports=NewsDesk;

// Queries leave the browser only when the owner follows a publisher-search link.
function discoveryLinks(parent,row={},expanded=false){
  const box=element(parent,'details');box.className='discovery';box.open=expanded;
  element(box,'summary','External news search ↗');
  const name=[row.ticker,row.company_name].filter(Boolean).join(' ')||'IHSG Bursa Efek Indonesia';
  const topics={'Latest':name,'Earnings':name+' laporan keuangan laba',
    'Corporate actions':name+' dividen rights issue','Catalysts':name+' keterbukaan informasi',
    'Sector':(row.sector&&row.sector!=='-'?row.sector:'sektor saham')+' BEI Indonesia',
    'Macro':'Indonesia inflasi suku bunga Bank Indonesia'};
  for(const [label,q] of Object.entries(topics)){
    const link=element(box,'a',label);
    link.href='https://news.google.com/search?hl=id&gl=ID&ceid=ID:id&q='+encodeURIComponent(q);
    link.target='_blank';link.rel='noopener noreferrer';link.title=q;
  }
  element(box,'small','Google News · external results, not verified by GOZI');
}
