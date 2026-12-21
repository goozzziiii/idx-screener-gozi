// Templates store styling only. Geometry and ownership stay on the selected object.
function styleOf(obj) {
  const {color,width,dash,opacity=100}=obj;
  const style={color,width,dash,opacity};
  if(manualPatterns[obj.type]) style[obj.type]={pattern:obj.pattern,showRatios:obj.showRatios,showLabel:obj.showLabel};
  return style;
}
function applyDrawingStyle(obj,style){
  const {xabcd,abcd,...base}=style;
  Object.assign(obj,base,manualPatterns[obj.type]?style[obj.type]:null);
}
function createDrawing(list) {
  const obj=list.at(-1);
  applyDrawingStyle(obj,preferences.read('drawDefault2_'+obj.type)||{});
  saveDrawingsList(list,true);
}
function editObject(id) {
  const list=loadDrawingsList(), obj=list.find(o=>o.id===id);
  if(!obj || obj.locked) return;
  const draft={name:obj.name||'',group:obj.group||''};
  editor('object-info','Organize drawing',{Object:body=>fields(body,draft,[
    ['name','Name','text',{maxLength:48}],['group','Group','text',{maxLength:32}]
  ])},()=>{
    Object.assign(obj,draft);
    saveDrawingsList(list,true);
    renderObjectTree();
  });
}
function drawingStyles() {
  const list=loadDrawingsList(),obj=list.find(o=>o.id===selectedDrawId);
  if(!obj || obj.locked) return;
  const saved=preferences.read('drawStyles2')||[];
  const {dialog}=actionManager('drawing-styles','Drawing templates',{Style:body=>{
    action(body,'Save as default for '+drawingTypes[obj.type],()=>{
      preferences.write('drawDefault2_'+obj.type,styleOf(obj));
      dialog.remove();
    });
    action(body,'Reset default',()=>{preferences.write('drawDefault2_'+obj.type,null);dialog.remove();});
    action(body,'Save template',()=>namedAction('Save template','',name=>{
      saved.push({name,style:styleOf(obj)});
      preferences.write('drawStyles2',saved);
      dialog.remove();
    }));
    saved.forEach(({name,style},i)=>{
      const row=element(body,'div');row.className='mini-row';
      action(row,name,()=>{
        applyDrawingStyle(obj,style);
        saveDrawingsList(list,true);
        selectDrawing(obj.id);
        dialog.remove();
      });
      action(row,'Delete',()=>{saved.splice(i,1);preferences.write('drawStyles2',saved);row.remove();});
    });
  }});
}
function arrangeTools() {
  const folded=new Set(preferences.read('toolGroups')||[]);
  const end=document.createComment('tool groups');
  document.getElementById('tool-trendline').before(end);
  for(const [label,keys] of Object.entries({
    'Lines & Channels':['trendline','channel','extline','extended','hline','vline','pitchfork','gann','cycles'],Fibonacci:['fib','extension','fibfan','fibtime','fibchannel'],
    'Patterns & Harmonics':['xabcd','abcd','impulse','correction'],Geometry:['rect','triangle','ellipse'],
    'Measurement & Positions':['measure','rr','short','dateRange','priceRange'],'Text & Annotations':['text']
  })) {
    const group=document.createElement('div');
    group.className='tool-section';
    group.setAttribute('role','group');
    group.ariaLabel=label;
    end.before(group);
    const toggle=action(group,'',()=>{
      if(folded.has(label)) folded.delete(label);
      else folded.add(label);
      preferences.write('toolGroups',[...folded]);
      sync();
    });
    toggle.title=toggle.ariaLabel=label==='Patterns & Harmonics'?'Manual '+label:label;
    for(const key of keys) group.append(document.getElementById('tool-'+key));
    function sync(){
      toggle.setAttribute('aria-expanded',!folded.has(label));
      const short={'Lines & Channels':'Line',Fibonacci:'Fib','Patterns & Harmonics':'Harm',Geometry:'Geo','Measurement & Positions':'Meas','Text & Annotations':'Text'};
      toggle.textContent=short[label]+(folded.has(label)?' ›':' ⌄');
    }
    sync();
  }
}
arrangeTools();

let layerOrder=preferences.read('layers2')||[];
function activeLayers() {
  const keys=INDICATOR_CATALOG_META.map(item=>item.key).filter(k=>indConfig[k]?.active);
  return [...new Set([...layerOrder,...keys])].filter(k=>keys.includes(k));
}
function indicatorStudio() {
  const configs=preferences.read('indicatorSets2')||[];
  const {dialog,render}=actionManager('indicator-studio','Indicator manager',{
    Active:body=>{
      const keys=activeLayers();
      if(!keys.length) element(body,'p','No active indicators. Add one from the catalog.');
      keys.forEach((key,i)=>{
        const row=element(body,'div');row.className='mini-row';
        action(row,getIndicatorSummaryLabel(key),()=>{dialog.remove();closeIndicatorsCatalog();openIndSettingsModal(key);});
        action(row,isIndShown(key)?'Hide':'Show',()=>{toggleIndicatorVisibility(key);render();});
        for(const step of [-1,1]) {
          const btn=action(row,step<0?'↑':'↓',()=>{
            moveItem(keys,i,i+step);
            layerOrder=keys;
            preferences.write('layers2',keys);
            renderActiveIndicatorsLegend();renderAllOverlays();render();
          });
          btn.title=step<0?'Move up':'Move down';
          btn.disabled=!keys[i+step];
        }
      });
    },
    Templates:body=>{
      action(body,'Save configuration',()=>namedAction('Save configuration','',name=>{
        configs.push({name,config:structuredClone(indConfig),order:activeLayers()});
        preferences.write('indicatorSets2',configs);
        render();
      }));
      configs.forEach(({name,config,order},i)=>{
        const row=element(body,'div');row.className='mini-row';
        action(row,name,()=>{
          indConfig=structuredClone(config);layerOrder=order;
          preferences.write('layers2',order);
          localStorage.setItem('gozi_bbg_ind_v6',JSON.stringify(indConfig));
          syncAllIndicatorStates();recomputeIndicators();renderIndicatorsCatalogList();dialog.remove();
        });
        action(row,'Rename',()=>namedAction('Rename configuration',name,next=>{configs[i].name=next;preferences.write('indicatorSets2',configs);render();}));
        action(row,'Delete',()=>{configs.splice(i,1);preferences.write('indicatorSets2',configs);render();});
      });
    }
  });
}
