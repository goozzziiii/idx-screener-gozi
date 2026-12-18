// Reserved hash routes. Only register navigation once a provider is available.
const futureViews=new Map([
  ['market/correlations',['Market Correlations','heatmap']],
  ['market/network',['Market Network','network']],
  ['dividends',['Dividends','table']],
  ['workbench',['Workbench','workspace']],
  ['trading-journal',['Trading Journal','table']],
  ['portfolio',['Portfolio','table']]
]);
function analyticsRoute(hash=location.hash) {
  const path=hash.replace(/^#\/?/,'');
  const definition=futureViews.get(path);
  if(!definition) return null;
  const [title,component]=definition;
  return {path,title,component,available:false};
}

// Renderers receive already prepared data and return a cleanup callback.
function analyticsHost(root,renderers) {
  let dispose;
  function clear() {dispose?.();dispose=null;root.replaceChildren();}
  function show(route,model,onSelect) {
    clear();
    if(!route) return;
    element(root,'h2',route.title);
    const render=renderers[route.component];
    if(!route.available || !render || !model) {
      element(root,'p','Workspace planned · data unavailable');
      return;
    }
    dispose=render(element(root,'div'),model,onSelect);
  }
  return {show,clear};
}

// The caller owns units, ordering, color classification and network coordinates.
// No component estimates a missing value or derives a financial quantity.
/** @typedef {{id:string,label:string}} AxisItem */
/** @typedef {{text:string,tone?:'bull'|'bear'|'accent'}} MetricCell */
/** @typedef {{columns:AxisItem[],rows:Array<AxisItem & {cells:Record<string,MetricCell|null>}>}} GridModel */
/** @typedef {{nodes:Array<AxisItem & {x:number,y:number}>,links:Array<{source:string,target:string,label:string}>}} GraphModel */

function statisticalTable(root,model,onSelect,heatmap=false) {
  const table=element(root,'table');
  table.className='analytics-grid';
  const header=table.createTHead().insertRow();
  element(header,'th');
  for(const col of model.columns) element(header,'th',col.label).scope='col';
  const body=table.createTBody();
  for(const row of model.rows) {
    const tr=body.insertRow();
    element(tr,'th',row.label).scope='row';
    for(const col of model.columns) {
      const cell=tr.insertCell(),metric=row.cells[col.id];
      if(!metric) {cell.textContent='—';continue;}
      if(onSelect) action(cell,metric.text,()=>onSelect({row:row.id,column:col.id}));
      else cell.textContent=metric.text;
      if(heatmap && ['bull','bear','accent'].includes(metric.tone))
        cell.style.background='color-mix(in srgb,var(--'+metric.tone+') 24%,transparent)';
    }
  }
  return ()=>table.remove();
}

function networkView(root,model,onSelect) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 1000 600');
  root.append(svg);
  const nodes=new Map(model.nodes.map(node=>[node.id,node]));
  function mark(tag,attrs,label) {
    const el=document.createElementNS(svg.namespaceURI,tag);
    for(const [name,value] of Object.entries(attrs)) el.setAttribute(name,value);
    const title=document.createElementNS(svg.namespaceURI,'title');
    title.textContent=label;
    el.append(title);svg.append(el);
    return el;
  }
  for(const link of model.links) {
    const a=nodes.get(link.source),b=nodes.get(link.target);
    if(a && b) mark('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'var(--text-muted)'},link.label);
  }
  for(const node of nodes.values()) {
    const dot=mark('circle',{cx:node.x,cy:node.y,r:8,fill:'var(--accent)'},node.label);
    mark('text',{x:node.x+12,y:node.y+5,fill:'var(--text-main)'},node.label).textContent=node.label;
    if(onSelect) {
      dot.setAttribute('role','button');dot.setAttribute('tabindex','0');
      dot.setAttribute('aria-label',node.label);
      dot.onclick=()=>onSelect(node.id);
      dot.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();dot.onclick();}};
    }
  }
  return ()=>svg.remove();
}

const analyticsRenderers={
  table:statisticalTable,
  heatmap:(root,model,select)=>statisticalTable(root,model,select,true),
  network:networkView
};
function showReservedRoute() {
  const route=analyticsRoute();
  const previous=deskNode('planned-view');
  if(previous) previous.remove();
  if(!route) return;
  const dialog=element(document.body,'dialog');
  dialog.id='planned-view';dialog.className='gozi-editor';
  const host=analyticsHost(element(dialog,'section'),analyticsRenderers);
  host.show(route);
  action(dialog,'Return to chart',()=>dialog.close());
  dialog.onclose=()=>{
    host.clear();dialog.remove();
    if(analyticsRoute()?.path===route.path) history.replaceState(null,'',location.pathname+location.search);
  };
  dialog.showModal();
}
window.addEventListener('hashchange',showReservedRoute);
showReservedRoute();
