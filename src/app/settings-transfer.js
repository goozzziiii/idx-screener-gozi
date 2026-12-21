// Strict allowlist. No arbitrary localStorage keys, scripts, credentials, trades or research.
function preferenceFile(){
  return {schema:'gozi.settings/1',density2:preferences.read('density2')||'Compact',
    desktopNav:preferences.read('desktopNav')||'hidden',layouts2:layouts,
    indicatorSets2:preferences.read('indicatorSets2')||[],watchlists2:lists};
}
function validatePreferences(file){
  const check=condition=>{if(!condition)throw Error('Unsupported settings or invalid data. Nothing restored.');};
  const object=(value,keys)=>check(value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).every(k=>keys.includes(k)));
  const array=(values,limit)=>check(Array.isArray(values)&&values.length<=limit);
  const name=v=>check(typeof v==='string'&&v.trim()&&v.length<=128&&!/[<>\x00-\x1f]/.test(v));
  const symbol=v=>check(typeof v==='string'&&/^[A-Z0-9]{1,12}$/.test(v));
  object(file,Object.keys(preferenceFile()));
  check(file.schema==='gozi.settings/1'&&['Compact','Comfortable'].includes(file.density2)&&
    ['expanded','icons','hidden'].includes(file.desktopNav));
  const watch=file.watchlists2;
  object(watch,['index','items']);array(watch.items,100);
  check(Number.isInteger(watch.index)&&watch.index>=0&&watch.index<watch.items.length);
  for(const w of watch.items){
    object(w,['name','symbols']);name(w.name);array(w.symbols,2000);w.symbols.forEach(symbol);
  }
  array(file.layouts2,100);
  for(const l of file.layouts2){
    object(l,['name','mode','tab','tools','width','panes','sync','sizes']);name(l.name);
    check(['1','2v','2h','3v','3h','3l','4'].includes(l.mode)&&typeof l.tools==='boolean');
    check(l.tab==null||['all','watch','screener'].includes(l.tab));
    const dimension=n=>check(n==null||Number.isFinite(n)&&n>=0&&n<=16000);
    dimension(l.width);
    if(l.panes!=null){
      array(l.panes,4);check(l.panes.length>0);
      for(const p of l.panes){
        object(p,['ticker','tf']);symbol(p.ticker);check(['1d','1w','1m'].includes(p.tf));
      }
    }
    if(l.sync!=null){object(l.sync,Object.keys(layoutSync));check(Object.values(l.sync).every(x=>typeof x==='boolean'));}
    if(l.sizes!=null){array(l.sizes,32);l.sizes.forEach(dimension);}
  }
  array(file.indicatorSets2,100);
  for(const t of file.indicatorSets2){
    object(t,['name','order','config']);name(t.name);array(t.order,100);
    check(t.order.every(k=>typeof k==='string'&&Object.hasOwn(indConfig,k)));
    object(t.config,Object.keys(indConfig));
    for(const [k,base] of Object.entries(indConfig)){
      const params=t.config[k];
      object(params,Object.keys(base));
      for(const [key,original] of Object.entries(base)){
        const v=params[key];
        check(typeof original===typeof v);
        if(typeof v==='boolean')continue;
        if(typeof v==='number'){
          check(Number.isFinite(v)&&Math.abs(v)<=100000);
          if(/period|len|smooth|fast|slow|window|lookback/i.test(key)&&original>0)check(Number.isInteger(v)&&v>0&&v<=5000);
        }else check(typeof v==='string'&&/^[a-z0-9 #.,_%+-]{1,256}$/i.test(v));
      }
    }
  }
  return file;
}
function transferSettings(page){
  const box=element(page,'article');
  element(box,'h2','Settings backup');
  element(box,'p','Desktop navigation, density, saved layouts, indicator templates and watchlists. Keep the file private. Restore replaces these settings and reloads the page.');
  const status=element(box,'p');status.role='status';
  action(box,'Export settings',()=>{
    try{downloadLocal('gozi-settings.json',JSON.stringify(validatePreferences(preferenceFile())));}
    catch(e){status.textContent=e.message;}
  });
  const file=toolInput(box,'Restore settings','','file');file.accept='.json';
  file.onchange=async()=>{
    try{
      const selected=file.files[0];
      if(!selected||selected.size>2e6)throw Error('Choose a settings file up to 2 MB');
      const {schema,...values}=validatePreferences(JSON.parse(await selected.text()));
      if(!confirm('Replace saved layouts, indicator templates, watchlists, navigation and density?'))return;
      const before=Object.keys(values).map(k=>'gozi_v1_'+k).map(k=>[k,localStorage.getItem(k)]);
      try{for(const [key,value] of Object.entries(values))savePrivate(key,value);}
      catch(e){
        for(const [key] of before)localStorage.removeItem(key);
        for(const [key,data] of before)if(data!=null)localStorage.setItem(key,data);
        throw e;
      }
      location.reload();
    }catch(e){status.textContent=e.message;}
    finally{file.value='';}
  };
}
